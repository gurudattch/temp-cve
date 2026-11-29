// Core types for the CVE analyzer

export type Stack =
  | "python"
  | "node"
  | "java"
  | "ruby"
  | "go"
  | "php"
  | "rust"
  | "dotnet";

export interface StackInfo {
  id: Stack;
  label: string;
  fileNames: string[];
  fileHint: string;
  accent: string;
}

export const STACKS: StackInfo[] = [
  {
    id: "python",
    label: "Python",
    fileNames: ["requirements.txt", "Pipfile", "pyproject.toml", "poetry.lock"],
    fileHint: "requirements.txt / Pipfile / pyproject.toml",
    accent: "#3776ab",
  },
  {
    id: "node",
    label: "Node.js",
    fileNames: ["package.json", "package-lock.json", "yarn.lock"],
    fileHint: "package.json / yarn.lock / package-lock.json",
    accent: "#68a063",
  },
  {
    id: "java",
    label: "Java (Maven)",
    fileNames: ["pom.xml"],
    fileHint: "pom.xml",
    accent: "#e76f00",
  },
  {
    id: "ruby",
    label: "Ruby",
    fileNames: ["Gemfile", "Gemfile.lock"],
    fileHint: "Gemfile / Gemfile.lock",
    accent: "#cc342d",
  },
  {
    id: "go",
    label: "Go",
    fileNames: ["go.mod", "go.sum"],
    fileHint: "go.mod",
    accent: "#00add8",
  },
  {
    id: "php",
    label: "PHP",
    fileNames: ["composer.json", "composer.lock"],
    fileHint: "composer.json / composer.lock",
    accent: "#777bb4",
  },
  {
    id: "rust",
    label: "Rust",
    fileNames: ["Cargo.toml", "Cargo.lock"],
    fileHint: "Cargo.toml / Cargo.lock",
    accent: "#dea584",
  },
  {
    id: "dotnet",
    label: ".NET",
    fileNames: ["packages.config", ".csproj"],
    fileHint: "packages.config / *.csproj",
    accent: "#512bd4",
  },
];

export interface PackageVersion {
  name: string;
  version: string;
  stack: Stack;
}

export type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN";

export interface CveItem {
  id: string;
  severity: Severity;
  cvssScore: number | null;
  cvssVector: string | null;
  description: string;
  publishedDate: string;
  lastModifiedDate: string;
  references: string[];
  vulnerableVersions?: string;
  patchedVersion?: string | null;
}

export interface PackageScanResult {
  package: PackageVersion;
  cves: CveItem[];
  totalResults: number;
  error?: string;
  cached?: boolean;
}

export interface ScanRequest {
  packages: PackageVersion[];
}

export interface ScanResponse {
  results: PackageScanResult[];
  stats: {
    totalPackages: number;
    packagesWithCves: number;
    totalCves: number;
    critical: number;
    high: number;
    medium: number;
    low: number;
    unknown: number;
  };
  durationMs: number;
  errors: string[];
}

export interface BubbleNode {
  id: string;
  name: string;
  version: string;
  stack: Stack;
  cveCount: number;
  maxSeverity: Severity;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  lowCount: number;
  radius: number;
  x: number;
  y: number;
  color: string;
  cves: CveItem[];
}
