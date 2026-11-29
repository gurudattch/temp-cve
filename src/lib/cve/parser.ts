import { PackageVersion, Stack } from "./types";

export interface ParseResult {
  packages: PackageVersion[];
  warnings: string[];
  detectedStack?: Stack;
}

const cleanVersion = (v: string): string => v.trim().replace(/^[=<>~^]+/, "").trim();

// ---------- Python ----------
function parseRequirementsTxt(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.split("#")[0].trim();
    if (!line) continue;
    // skip option lines like -r, --index-url, etc.
    if (/^[-]/.test(line)) continue;
    // match "name==version", "name>=version", "name~=version", "name===version"
    const m = line.match(/^([A-Za-z0-9_.-]+)\s*[=<>~!]+\s*([A-Za-z0-9_.+*-]+)/);
    if (m) {
      pkgs.push({ name: m[1].toLowerCase(), version: cleanVersion(m[2]), stack: "python" });
    } else {
      // bare name with no version - record with empty version
      const bare = line.match(/^([A-Za-z0-9_.-]+)$/);
      if (bare) pkgs.push({ name: bare[1].toLowerCase(), version: "", stack: "python" });
    }
  }
  return pkgs;
}

function parsePyproject(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  // very small TOML-ish parser focused on [project.dependencies] / [tool.poetry.dependencies]
  const depSection = content.match(/\[project\][\s\S]*?dependencies\s*=\s*\[([\s\S]*?)\]/);
  if (depSection) {
    for (const m of depSection[1].matchAll(/"([^"]+)"/g)) {
      const token = m[1];
      const parsed = token.match(/^([A-Za-z0-9_.-]+)\s*[=<>~^]+\s*([A-Za-z0-9_.+*-]+)/);
      if (parsed) {
        pkgs.push({
          name: parsed[1].toLowerCase(),
          version: cleanVersion(parsed[2]),
          stack: "python",
        });
      }
    }
  }
  const poetrySection = content.match(/\[tool\.poetry\.dependencies\]([\s\S]*?)\n\[/);
  const poetryBlock = poetrySection ? poetrySection[1] : "";
  for (const m of poetryBlock.matchAll(/([A-Za-z0-9_.-]+)\s*=\s*"([^"]+)"/g)) {
    if (m[1].toLowerCase() === "python") continue;
    pkgs.push({ name: m[1].toLowerCase(), version: cleanVersion(m[2]), stack: "python" });
  }
  return pkgs;
}

// ---------- Node ----------
function parsePackageJson(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  try {
    const data = JSON.parse(content);
    for (const depType of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      const deps = data[depType];
      if (deps && typeof deps === "object") {
        for (const [name, version] of Object.entries(deps)) {
          if (typeof version === "string") {
            const clean = version.replace(/^[^0-9]+/, "");
            pkgs.push({ name: name.toLowerCase(), version: cleanVersion(clean), stack: "node" });
          }
        }
      }
    }
  } catch {
    // ignore JSON errors
  }
  return pkgs;
}

// ---------- Java (Maven pom.xml) ----------
function parsePomXml(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  // collect <properties> for property substitution
  const props: Record<string, string> = {};
  const propRegex = /<([A-Za-z0-9_.-]+)>([^<]+)<\/\1>/g;
  const propsBlock = content.match(/<properties>([\s\S]*?)<\/properties>/);
  if (propsBlock) {
    let pm: RegExpExecArray | null;
    const re = /<([A-Za-z0-9_.-]+)>([^<]+)<\/\1>/g;
    while ((pm = re.exec(propsBlock[1])) !== null) {
      props[pm[1]] = pm[2].trim();
    }
  }
  const depRegex = /<dependency>([\s\S]*?)<\/dependency>/g;
  let m: RegExpExecArray | null;
  while ((m = depRegex.exec(content)) !== null) {
    const block = m[1];
    const gId = block.match(/<groupId>([^<]+)<\/groupId>/)?.[1]?.trim();
    const aId = block.match(/<artifactId>([^<]+)<\/artifactId>/)?.[1]?.trim();
    let ver = block.match(/<version>([^<]+)<\/version>/)?.[1]?.trim();
    if (!gId || !aId) continue;
    if (ver && ver.includes("${")) {
      ver = ver.replace(/\$\{([^}]+)\}/g, (_, k) => props[k] || "");
    }
    if (ver) {
      pkgs.push({
        // Maven packages are usually referenced as groupId:artifactId
        name: `${gId}:${aId}`.toLowerCase(),
        version: cleanVersion(ver),
        stack: "java",
      });
    }
  }
  return pkgs;
}

// ---------- Ruby Gemfile ----------
function parseGemfile(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  const regex = /gem\s+["']([^"']+)["'](?:\s*,\s*["']([^"']+)["'])?/g;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(content)) !== null) {
    pkgs.push({
      name: m[1].toLowerCase(),
      version: m[2] ? cleanVersion(m[2]) : "",
      stack: "ruby",
    });
  }
  return pkgs;
}

// ---------- Go go.mod ----------
function parseGoMod(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  for (const line of content.split(/\r?\n/)) {
    const m = line.match(/^\s*(\S+)\s+(\S+)\s*$/);
    if (!m) continue;
    if (line.startsWith("require ") || (!line.startsWith("require") && false)) {
      const inner = line.replace(/^require\s+/, "");
      const mm = inner.match(/^(\S+)\s+(\S+)$/);
      if (mm) {
        pkgs.push({ name: mm[1], version: mm[2].replace(/^v/, ""), stack: "go" });
      }
    }
  }
  // handle block form: require ( ... )
  const block = content.match(/require\s*\(([\s\S]*?)\)/);
  if (block) {
    for (const line of block[1].split(/\r?\n/)) {
      const m = line.trim().match(/^(\S+)\s+(\S+)$/);
      if (m) {
        pkgs.push({ name: m[1], version: m[2].replace(/^v/, ""), stack: "go" });
      }
    }
  }
  return pkgs;
}

// ---------- PHP composer.json ----------
function parseComposerJson(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  try {
    const data = JSON.parse(content);
    for (const depType of ["require", "require-dev"]) {
      const deps = data[depType];
      if (deps && typeof deps === "object") {
        for (const [name, version] of Object.entries(deps)) {
          if (name === "php") continue;
          if (typeof version === "string") {
            pkgs.push({
              name: name.toLowerCase(),
              version: cleanVersion(version),
              stack: "php",
            });
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return pkgs;
}

// ---------- Rust Cargo.toml ----------
function parseCargoToml(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  for (const section of ["dependencies", "dev-dependencies", "build-dependencies"]) {
    const re = new RegExp(`\\[${section}\\]([\\s\\S]*?)(?:\\n\\[|$)`);
    const block = content.match(re);
    if (!block) continue;
    const body = block[1];
    // simple "name = "version"" form
    for (const m of body.matchAll(/([A-Za-z0-9_-]+)\s*=\s*"([^"]+)"/g)) {
      pkgs.push({ name: m[1].toLowerCase(), version: cleanVersion(m[2]), stack: "rust" });
    }
    // inline-table form "name = { version = "1.2.3", ... }"
    for (const m of body.matchAll(/([A-Za-z0-9_-]+)\s*=\s*\{[^}]*version\s*=\s*"([^"]+)"/g)) {
      pkgs.push({ name: m[1].toLowerCase(), version: cleanVersion(m[2]), stack: "rust" });
    }
  }
  return pkgs;
}

// ---------- .NET packages.config / csproj ----------
function parsePackagesConfig(content: string): PackageVersion[] {
  const pkgs: PackageVersion[] = [];
  const re = /<package\s+[^>]*id="([^"]+)"[^>]*version="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content)) !== null) {
    pkgs.push({ name: m[1].toLowerCase(), version: cleanVersion(m[2]), stack: "dotnet" });
  }
  // also handle csproj PackageReference
  const re2 = /<PackageReference\s+[^>]*Include="([^"]+)"[^>]*Version="([^"]+)"/g;
  while ((m = re2.exec(content)) !== null) {
    pkgs.push({ name: m[1].toLowerCase(), version: cleanVersion(m[2]), stack: "dotnet" });
  }
  return pkgs;
}

// ---------- Public API ----------

export function detectStackFromFileName(filename: string): Stack | null {
  const lower = filename.toLowerCase();
  if (
    lower.endsWith("requirements.txt") ||
    lower === "pipfile" ||
    lower.endsWith("pyproject.toml") ||
    lower.endsWith("poetry.lock")
  )
    return "python";
  if (
    lower === "package.json" ||
    lower === "package-lock.json" ||
    lower === "yarn.lock"
  )
    return "node";
  if (lower.endsWith("pom.xml")) return "java";
  if (lower === "gemfile" || lower === "gemfile.lock") return "ruby";
  if (lower === "go.mod" || lower === "go.sum") return "go";
  if (lower === "composer.json" || lower === "composer.lock") return "php";
  if (lower === "cargo.toml" || lower === "cargo.lock") return "rust";
  if (lower === "packages.config" || lower.endsWith(".csproj")) return "dotnet";
  return null;
}

export function parseDependencyFile(
  content: string,
  filename: string,
  fallbackStack?: Stack
): ParseResult {
  const warnings: string[] = [];
  let stack = detectStackFromFileName(filename) ?? fallbackStack ?? "python";
  let packages: PackageVersion[] = [];

  switch (stack) {
    case "python":
      if (filename.toLowerCase().endsWith("pyproject.toml")) {
        packages = parsePyproject(content);
        if (packages.length === 0) packages = parseRequirementsTxt(content);
      } else {
        packages = parseRequirementsTxt(content);
      }
      break;
    case "node":
      packages = parsePackageJson(content);
      break;
    case "java":
      packages = parsePomXml(content);
      break;
    case "ruby":
      packages = parseGemfile(content);
      break;
    case "go":
      packages = parseGoMod(content);
      break;
    case "php":
      packages = parseComposerJson(content);
      break;
    case "rust":
      packages = parseCargoToml(content);
      break;
    case "dotnet":
      packages = parsePackagesConfig(content);
      break;
  }

  if (packages.length === 0) {
    warnings.push(
      `No dependencies parsed from ${filename}. Check the file format matches the selected stack (${stack}).`
    );
  }

  // Filter out packages with empty versions (we can't query NVD without a version)
  const noVersion = packages.filter((p) => !p.version);
  if (noVersion.length > 0) {
    warnings.push(
      `${noVersion.length} package(s) had no version pinned and will be skipped during the scan.`
    );
  }
  packages = packages.filter((p) => p.version);

  // Deduplicate by name+version
  const seen = new Set<string>();
  packages = packages.filter((p) => {
    const k = `${p.name}|${p.version}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  return { packages, warnings, detectedStack: stack };
}
