import { NextRequest, NextResponse } from "next/server";
import { fetchCvesForPackage } from "@/lib/cve/nvd";
import {
  PackageVersion,
  ScanResponse,
  PackageScanResult,
} from "@/lib/cve/types";

export const runtime = "nodejs";
// Vercel Hobby allows up to 60s per function; increase on Pro if scanning large batches.
export const maxDuration = 60;

function buildStats(results: PackageScanResult[]) {
  let critical = 0,
    high = 0,
    medium = 0,
    low = 0,
    unknown = 0,
    totalCves = 0;
  let packagesWithCves = 0;
  for (const r of results) {
    if (r.cves.length > 0) packagesWithCves += 1;
    totalCves += r.cves.length;
    for (const c of r.cves) {
      switch (c.severity) {
        case "CRITICAL":
          critical++;
          break;
        case "HIGH":
          high++;
          break;
        case "MEDIUM":
          medium++;
          break;
        case "LOW":
          low++;
          break;
        default:
          unknown++;
      }
    }
  }
  return {
    totalPackages: results.length,
    packagesWithCves,
    totalCves,
    critical,
    high,
    medium,
    low,
    unknown,
  };
}

export async function POST(req: NextRequest) {
  let body: { packages?: PackageVersion[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const packages = Array.isArray(body.packages) ? body.packages : [];
  if (packages.length === 0) {
    return NextResponse.json(
      { error: "No packages provided. Add at least one package+version." },
      { status: 400 }
    );
  }
  if (packages.length > 30) {
    return NextResponse.json(
      {
        error:
          "Too many packages (max 30). NVD public rate limit allows 5 requests/30s without an API key. Split your scan into smaller batches.",
      },
      { status: 400 }
    );
  }

  const started = Date.now();
  const results: PackageScanResult[] = [];
  const errors: string[] = [];

  for (const pkg of packages) {
    if (!pkg.name || !pkg.version) {
      results.push({
        package: pkg,
        cves: [],
        totalResults: 0,
        error: "Missing name or version",
      });
      continue;
    }
    try {
      const { cves, total, cached } = await fetchCvesForPackage(pkg);
      results.push({ package: pkg, cves, totalResults: total, cached });
    } catch (err) {
      const msg = (err as Error).message;
      errors.push(msg);
      results.push({
        package: pkg,
        cves: [],
        totalResults: 0,
        error: msg,
      });
    }
  }

  const durationMs = Date.now() - started;
  const response: ScanResponse = {
    results,
    stats: buildStats(results),
    durationMs,
    errors,
  };
  return NextResponse.json(response);
}
