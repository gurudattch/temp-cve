"use client";

import { CveItem, Severity } from "@/lib/cve/types";
import { SEVERITY_META } from "@/lib/cve/severity";

interface SeverityDistributionProps {
  cves: CveItem[];
}

export default function SeverityDistribution({ cves }: SeverityDistributionProps) {
  if (cves.length === 0) return null;

  const order: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"];
  const counts = order.map((s) => ({
    sev: s,
    count: cves.filter((c) => c.severity === s).length,
  }));
  const max = Math.max(...counts.map((c) => c.count), 1);

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 p-4">
      <h3 className="text-sm font-semibold text-zinc-200 mb-3">
        Severity distribution
      </h3>
      <div className="space-y-2">
        {counts.map(({ sev, count }) => {
          const meta = SEVERITY_META[sev];
          const pct = (count / max) * 100;
          const totalPct = cves.length > 0 ? (count / cves.length) * 100 : 0;
          return (
            <div key={sev} className="flex items-center gap-3">
              <div className="flex items-center gap-1.5 w-24 text-xs text-zinc-400">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: meta.color }}
                />
                {meta.label}
              </div>
              <div className="flex-1 h-5 rounded-sm bg-zinc-900 overflow-hidden relative">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${pct}%`,
                    backgroundColor: meta.color,
                    opacity: 0.85,
                  }}
                />
              </div>
              <div className="text-xs text-zinc-300 font-mono w-20 text-right">
                {count}{" "}
                <span className="text-zinc-600 text-[10px]">
                  ({totalPct.toFixed(0)}%)
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
