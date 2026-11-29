import { CveItem, PackageVersion, Severity } from "./types";
import { severityFromScore } from "./severity";

// NVD API 2.0 endpoints
const NVD_BASE = "https://services.nvd.nist.gov/rest/json/cves/2.0";

// In-memory cache (per process). Key: `${name}|${version}`
const cache = new Map<string, { cves: CveItem[]; total: number; ts: number }>();
const CACHE_TTL_MS = 1000 * 60 * 30; // 30 minutes

// NVD public rate limit without an API key is 5 requests per 30s.
// We use a 6s delay between live calls to stay well within the limit.
const RATE_LIMIT_MS = 6000;

let lastCallAt = 0;

async function respectRateLimit() {
  const now = Date.now();
  const wait = RATE_LIMIT_MS - (now - lastCallAt);
  if (wait > 0) {
    await new Promise((r) => setTimeout(r, wait));
  }
  lastCallAt = Date.now();
}

interface NvdResponse {
  totalResults?: number;
  vulnerabilities?: Array<{
    cve?: {
      id?: string;
      descriptions?: Array<{ lang: string; value: string }>;
      published?: string;
      lastModified?: string;
      metrics?: {
        cvssMetricV31?: Array<{
          cvssData?: {
            baseScore?: number;
            vectorString?: string;
            baseSeverity?: string;
          };
        }>;
        cvssMetricV30?: Array<{
          cvssData?: {
            baseScore?: number;
            vectorString?: string;
            baseSeverity?: string;
          };
        }>;
        cvssMetricV2?: Array<{
          cvssData?: { baseScore?: number; vectorString?: string };
          baseSeverity?: string;
        }>;
      };
      references?: Array<{ url?: string; source?: string }>;
      configurations?: Array<{
        nodes?: Array<{
          cpeMatch?: Array<{
            vulnerable?: boolean;
            criteria?: string;
            versionStartIncluding?: string;
            versionStartExcluding?: string;
            versionEndIncluding?: string;
            versionEndExcluding?: string;
          }>;
        }>;
      }>;
    };
  }>;
}

function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

function buildCpeMatchString(name: string, version: string): string {
  const product = normalizeName(name);
  // cpe:2.3:a:<vendor>:<product>:<version>:<update>:<edition>:<language>:<sw_edition>:<target_sw>:<target_hw>:<other>
  // Use * for unknown fields. virtualMatchString accepts wildcards.
  return `cpe:2.3:a:*:${product}:${version}:*:*:*:*:*:*:*`;
}

function extractCveItem(v: NvdResponse["vulnerabilities"][number]): CveItem | null {
  const cve = v.cve;
  if (!cve || !cve.id) return null;

  const desc =
    cve.descriptions?.find((d) => d.lang === "en")?.value ??
    cve.descriptions?.[0]?.value ??
    "No description available.";

  let score: number | null = null;
  let vector: string | null = null;
  let severity: Severity = "UNKNOWN";

  const m31 = cve.metrics?.cvssMetricV31?.[0];
  const m30 = cve.metrics?.cvssMetricV30?.[0];
  const m2 = cve.metrics?.cvssMetricV2?.[0];

  if (m31?.cvssData) {
    score = m31.cvssData.baseScore ?? null;
    vector = m31.cvssData.vectorString ?? null;
    severity = (m31.cvssData.baseSeverity as Severity) ?? severityFromScore(score);
  } else if (m30?.cvssData) {
    score = m30.cvssData.baseScore ?? null;
    vector = m30.cvssData.vectorString ?? null;
    severity = (m30.cvssData.baseSeverity as Severity) ?? severityFromScore(score);
  } else if (m2?.cvssData) {
    score = m2.cvssData.baseScore ?? null;
    vector = m2.cvssData.vectorString ?? null;
    severity = (m2.baseSeverity as Severity) ?? severityFromScore(score);
  }

  if (!severity || severity === "UNKNOWN") {
    severity = severityFromScore(score);
  }

  // Find patched version hint by scanning configurations for non-vulnerable matches
  let patchedVersion: string | null = null;
  let vulnerableVersions = "";
  for (const cfg of cve.configurations ?? []) {
    for (const node of cfg.nodes ?? []) {
      for (const m of node.cpeMatch ?? []) {
        if (m.vulnerable && m.versionEndExcluding) {
          vulnerableVersions = vulnerableVersions
            ? `${vulnerableVersions}, <${m.versionEndExcluding}`
            : `<${m.versionEndExcluding}`;
          patchedVersion = m.versionEndExcluding;
        } else if (m.vulnerable && m.versionEndIncluding) {
          vulnerableVersions = vulnerableVersions
            ? `${vulnerableVersions}, <=${m.versionEndIncluding}`
            : `<=${m.versionEndIncluding}`;
        }
      }
    }
  }

  const references = (cve.references ?? [])
    .map((r) => r.url)
    .filter((u): u is string => Boolean(u))
    .slice(0, 8);

  return {
    id: cve.id,
    severity,
    cvssScore: score,
    cvssVector: vector,
    description: desc,
    publishedDate: cve.published ?? "",
    lastModifiedDate: cve.lastModified ?? "",
    references,
    patchedVersion,
    vulnerableVersions,
  };
}

export async function fetchCvesForPackage(
  pkg: PackageVersion,
  opts: { signal?: AbortSignal; onProgress?: (msg: string) => void } = {}
): Promise<{ cves: CveItem[]; total: number; cached: boolean }> {
  const key = `${pkg.name.toLowerCase()}|${pkg.version}`;
  const cached = cache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    opts.onProgress?.(`cache hit: ${pkg.name}@${pkg.version}`);
    return { cves: cached.cves, total: cached.total, cached: true };
  }

  const cpe = buildCpeMatchString(pkg.name, pkg.version);
  const url = `${NVD_BASE}?virtualMatchString=${encodeURIComponent(
    cpe
  )}&resultsPerPage=100`;

  opts.onProgress?.(`querying NVD: ${pkg.name}@${pkg.version}`);

  await respectRateLimit();

  try {
    const res = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "CVE-Analyzer/1.0 (security scanning tool)",
      },
      signal: opts.signal,
    });

    if (!res.ok) {
      if (res.status === 404) {
        cache.set(key, { cves: [], total: 0, ts: Date.now() });
        return { cves: [], total: 0, cached: false };
      }
      throw new Error(`NVD responded ${res.status}`);
    }

    const data: NvdResponse = await res.json();
    const total = data.totalResults ?? 0;
    const cves: CveItem[] = (data.vulnerabilities ?? [])
      .map(extractCveItem)
      .filter((c): c is CveItem => c !== null);

    cache.set(key, { cves, total, ts: Date.now() });
    return { cves, total, cached: false };
  } catch (err) {
    if ((err as Error).name === "AbortError") throw err;
    // Re-throw with a useful message; cache empty result to avoid hammering NVD on retry
    cache.set(key, { cves: [], total: 0, ts: Date.now() });
    throw new Error(
      `NVD request failed for ${pkg.name}@${pkg.version}: ${(err as Error).message}`
    );
  }
}

export async function fetchCveById(
  cveId: string,
  opts: { signal?: AbortSignal } = {}
): Promise<CveItem | null> {
  const url = `${NVD_BASE}?cveId=${encodeURIComponent(cveId)}`;
  await respectRateLimit();
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: opts.signal,
  });
  if (!res.ok) return null;
  const data: NvdResponse = await res.json();
  const vuln = data.vulnerabilities?.[0];
  if (!vuln) return null;
  return extractCveItem(vuln);
}
