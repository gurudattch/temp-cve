import { Severity } from "./types";

export const SEVERITY_ORDER: Severity[] = [
  "CRITICAL",
  "HIGH",
  "MEDIUM",
  "LOW",
  "UNKNOWN",
];

export const SEVERITY_META: Record<
  Severity,
  { color: string; bg: string; label: string; glow: string }
> = {
  CRITICAL: {
    color: "#ff3b5c",
    bg: "rgba(255, 59, 92, 0.18)",
    label: "Critical",
    glow: "rgba(255, 59, 92, 0.55)",
  },
  HIGH: {
    color: "#ff8a3d",
    bg: "rgba(255, 138, 61, 0.18)",
    label: "High",
    glow: "rgba(255, 138, 61, 0.45)",
  },
  MEDIUM: {
    color: "#ffd23f",
    bg: "rgba(255, 210, 63, 0.18)",
    label: "Medium",
    glow: "rgba(255, 210, 63, 0.4)",
  },
  LOW: {
    color: "#4cc9f0",
    bg: "rgba(76, 201, 240, 0.18)",
    label: "Low",
    glow: "rgba(76, 201, 240, 0.35)",
  },
  UNKNOWN: {
    color: "#8b95a7",
    bg: "rgba(139, 149, 167, 0.15)",
    label: "Unknown",
    glow: "rgba(139, 149, 167, 0.3)",
  },
};

export function maxSeverity(severities: Severity[]): Severity {
  if (severities.length === 0) return "UNKNOWN";
  for (const s of SEVERITY_ORDER) {
    if (severities.includes(s)) return s;
  }
  return "UNKNOWN";
}

export function severityFromScore(score: number | null): Severity {
  if (score == null) return "UNKNOWN";
  if (score >= 9) return "CRITICAL";
  if (score >= 7) return "HIGH";
  if (score >= 4) return "MEDIUM";
  if (score > 0) return "LOW";
  return "UNKNOWN";
}

export function severityRank(s: Severity): number {
  return SEVERITY_ORDER.indexOf(s);
}
