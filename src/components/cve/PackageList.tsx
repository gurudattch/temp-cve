"use client";

import { useMemo, useState } from "react";
import { CveItem, PackageVersion, Severity } from "@/lib/cve/types";
import { SEVERITY_META, severityRank } from "@/lib/cve/severity";
import { ChevronRight, ShieldCheck, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface PackageListProps {
  packages: PackageVersion[];
  results: Map<string, CveItem[]>;
  onSelect: (pkg: PackageVersion, cves: CveItem[]) => void;
  filter: Severity | "ALL";
}

export default function PackageList({
  packages,
  results,
  onSelect,
  filter,
}: PackageListProps) {
  const [sort, setSort] = useState<"severity" | "name" | "count">("severity");

  const items = useMemo(() => {
    const list = packages.map((pkg) => {
      const key = `${pkg.name}|${pkg.version}`;
      const cves = results.get(key) ?? [];
      const maxSev =
        cves.length === 0
          ? ("NONE" as const)
          : (cves
              .map((c) => c.severity)
              .sort((a, b) => severityRank(a) - severityRank(b))[0] ?? "UNKNOWN");
      return { pkg, cves, maxSev };
    });
    if (filter !== "ALL") {
      // show packages that have at least one CVE of the filtered severity
      const filtered = list.filter((l) =>
        l.cves.some((c) => c.severity === filter)
      );
      return filtered.sort((a, b) => {
        if (sort === "name") return a.pkg.name.localeCompare(b.pkg.name);
        if (sort === "count") return b.cves.length - a.cves.length;
        return severityRank(a.maxSev as never) - severityRank(b.maxSev as never);
      });
    }
    return list.sort((a, b) => {
      if (sort === "name") return a.pkg.name.localeCompare(b.pkg.name);
      if (sort === "count") return b.cves.length - a.cves.length;
      // severity: but put NONE at the end
      if (a.maxSev === "NONE") return 1;
      if (b.maxSev === "NONE") return -1;
      return severityRank(a.maxSev as never) - severityRank(b.maxSev as never);
    });
  }, [packages, results, filter, sort]);

  if (packages.length === 0) return null;

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/40">
      <div className="flex items-center justify-between p-3 border-b border-zinc-800">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-zinc-200">
            Packages ({items.length})
          </h3>
        </div>
        <div className="flex gap-1 text-[11px]">
          {(["severity", "count", "name"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSort(s)}
              className={cn(
                "px-2 py-0.5 rounded capitalize",
                sort === s
                  ? "bg-zinc-100 text-zinc-900"
                  : "text-zinc-500 hover:text-zinc-300"
              )}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="max-h-[480px] overflow-y-auto divide-y divide-zinc-900/80">
        {items.map(({ pkg, cves, maxSev }) => {
          const key = `${pkg.name}|${pkg.version}`;
          const counts = {
            CRITICAL: cves.filter((c) => c.severity === "CRITICAL").length,
            HIGH: cves.filter((c) => c.severity === "HIGH").length,
            MEDIUM: cves.filter((c) => c.severity === "MEDIUM").length,
            LOW: cves.filter((c) => c.severity === "LOW").length,
          };
          const sevColor =
            maxSev === "NONE" ? "#22c55e" : SEVERITY_META[maxSev as Severity].color;
          return (
            <button
              key={key}
              onClick={() => onSelect(pkg, cves)}
              className="w-full text-left p-3 hover:bg-zinc-900/40 transition-colors flex items-center gap-3"
            >
              <span
                className="w-1.5 h-10 rounded-full flex-shrink-0"
                style={{ backgroundColor: sevColor }}
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-zinc-200 truncate">
                    {pkg.name}
                  </span>
                  <span className="text-xs text-zinc-500 font-mono">
                    v{pkg.version}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  {cves.length === 0 ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                      <ShieldCheck className="w-3 h-3" /> No CVEs
                    </span>
                  ) : (
                    <>
                      <span className="text-[11px] text-zinc-500">
                        {cves.length} CVE{cves.length === 1 ? "" : "s"}
                      </span>
                      <div className="flex gap-1">
                        {counts.CRITICAL > 0 && (
                          <span className="px-1.5 text-[10px] rounded-sm font-semibold text-white" style={{ backgroundColor: SEVERITY_META.CRITICAL.color }}>
                            C {counts.CRITICAL}
                          </span>
                        )}
                        {counts.HIGH > 0 && (
                          <span className="px-1.5 text-[10px] rounded-sm font-semibold text-white" style={{ backgroundColor: SEVERITY_META.HIGH.color }}>
                            H {counts.HIGH}
                          </span>
                        )}
                        {counts.MEDIUM > 0 && (
                          <span className="px-1.5 text-[10px] rounded-sm font-semibold text-zinc-900" style={{ backgroundColor: SEVERITY_META.MEDIUM.color }}>
                            M {counts.MEDIUM}
                          </span>
                        )}
                        {counts.LOW > 0 && (
                          <span className="px-1.5 text-[10px] rounded-sm font-semibold text-zinc-900" style={{ backgroundColor: SEVERITY_META.LOW.color }}>
                            L {counts.LOW}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
              {cves.length === 0 && (
                <AlertCircle className="w-3.5 h-3.5 text-zinc-600" />
              )}
              {cves.length > 0 && (
                <ChevronRight className="w-4 h-4 text-zinc-600" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
