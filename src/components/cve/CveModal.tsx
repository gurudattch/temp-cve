"use client";

import { useMemo, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ExternalLink, ShieldAlert, Search } from "lucide-react";
import { CveItem, PackageVersion, Severity } from "@/lib/cve/types";
import { SEVERITY_META } from "@/lib/cve/severity";

interface CveModalProps {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  pkg: PackageVersion | null;
  cves: CveItem[];
}

export default function CveModal({ open, onOpenChange, pkg, cves }: CveModalProps) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Severity | "ALL">("ALL");

  const filtered = useMemo(() => {
    return cves
      .filter((c) => filter === "ALL" || c.severity === filter)
      .filter((c) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
          c.id.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const order: Severity[] = ["CRITICAL", "HIGH", "MEDIUM", "LOW", "UNKNOWN"];
        const r = order.indexOf(a.severity) - order.indexOf(b.severity);
        if (r !== 0) return r;
        return (b.cvssScore ?? 0) - (a.cvssScore ?? 0);
      });
  }, [cves, search, filter]);

  const counts = useMemo(() => {
    const c = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, UNKNOWN: 0 } as Record<Severity, number>;
    for (const item of cves) c[item.severity]++;
    return c;
  }, [cves]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] bg-zinc-950 border-zinc-800 text-zinc-100 p-0 overflow-hidden">
        <DialogHeader className="p-5 border-b border-zinc-800">
          <DialogTitle className="flex items-center gap-2 flex-wrap">
            <ShieldAlert className="w-5 h-5 text-rose-400" />
            <span className="text-lg font-semibold">
              {pkg?.name}
              {pkg?.version && (
                <span className="text-zinc-500 font-normal">@{pkg.version}</span>
              )}
            </span>
            <Badge variant="outline" className="ml-2 bg-zinc-900 border-zinc-700 text-zinc-300">
              {cves.length} CVE{cves.length === 1 ? "" : "s"}
            </Badge>
          </DialogTitle>
          <DialogDescription className="text-zinc-500 text-xs">
            Sourced live from the NIST National Vulnerability Database (NVD) API 2.0.
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-3 border-b border-zinc-800 flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search CVE id or description..."
              className="pl-8 bg-zinc-900 border-zinc-800 text-zinc-100 placeholder:text-zinc-600"
            />
          </div>
          <div className="flex gap-1">
            <button
              onClick={() => setFilter("ALL")}
              className={`px-2.5 py-1 text-xs rounded-md ${
                filter === "ALL"
                  ? "bg-zinc-100 text-zinc-900"
                  : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              All ({cves.length})
            </button>
            {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as Severity[]).map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-2.5 py-1 text-xs rounded-md inline-flex items-center gap-1 ${
                  filter === s
                    ? "text-zinc-900"
                    : "bg-zinc-900 text-zinc-400 hover:text-zinc-200"
                }`}
                style={
                  filter === s
                    ? { backgroundColor: SEVERITY_META[s].color }
                    : undefined
                }
              >
                <span
                  className="inline-block w-2 h-2 rounded-full"
                  style={{ backgroundColor: SEVERITY_META[s].color }}
                />
                {SEVERITY_META[s].label} ({counts[s]})
              </button>
            ))}
          </div>
        </div>

        <ScrollArea className="max-h-[60vh]">
          <div className="divide-y divide-zinc-900">
            {filtered.length === 0 ? (
              <div className="p-8 text-center text-zinc-500 text-sm">
                No CVEs match your search.
              </div>
            ) : (
              filtered.map((cve) => (
                <div
                  key={cve.id}
                  className="p-4 hover:bg-zinc-900/40 transition-colors"
                >
                  <div className="flex items-start gap-3 flex-wrap">
                    <a
                      href={`https://nvd.nist.gov/vuln/detail/${cve.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-sm font-semibold text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      {cve.id}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <span
                      className="px-2 py-0.5 text-[10px] font-bold rounded-md"
                      style={{
                        backgroundColor: SEVERITY_META[cve.severity].bg,
                        color: SEVERITY_META[cve.severity].color,
                        border: `1px solid ${SEVERITY_META[cve.severity].color}40`,
                      }}
                    >
                      {SEVERITY_META[cve.severity].label.toUpperCase()}
                    </span>
                    {cve.cvssScore != null && (
                      <span className="text-xs text-zinc-400">
                        CVSS <span className="font-mono font-semibold text-zinc-200">{cve.cvssScore.toFixed(1)}</span>
                        {cve.cvssVector && (
                          <span className="ml-2 text-zinc-600 font-mono text-[10px]">
                            {cve.cvssVector}
                          </span>
                        )}
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-zinc-300 leading-relaxed">
                    {cve.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500">
                    {cve.publishedDate && (
                      <span>
                        Published:{" "}
                        {new Date(cve.publishedDate).toLocaleDateString()}
                      </span>
                    )}
                    {cve.lastModifiedDate && (
                      <span>
                        Modified:{" "}
                        {new Date(cve.lastModifiedDate).toLocaleDateString()}
                      </span>
                    )}
                    {cve.patchedVersion && (
                      <span className="text-emerald-400">
                        Fix available: upgrade to &ge; {cve.patchedVersion}
                      </span>
                    )}
                  </div>
                  {cve.references.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                      {cve.references.slice(0, 4).map((ref, i) => (
                        <a
                          key={i}
                          href={ref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-sky-400 hover:underline truncate max-w-[280px] inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          {ref.replace(/^https?:\/\//, "").split("/")[0]}
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
