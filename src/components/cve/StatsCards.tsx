"use client";

import { ScanResponse } from "@/lib/cve/types";
import { SEVERITY_META } from "@/lib/cve/severity";
import { Activity, ShieldAlert, ShieldCheck, Timer } from "lucide-react";

interface StatsCardsProps {
  stats: ScanResponse["stats"] | null;
  durationMs?: number;
}

export default function StatsCards({ stats, durationMs }: StatsCardsProps) {
  if (!stats) return null;

  const cards = [
    {
      label: "Packages scanned",
      value: stats.totalPackages,
      sub: `${stats.packagesWithCves} with CVEs`,
      icon: Activity,
      color: "#9ca3af",
    },
    {
      label: "Total CVEs",
      value: stats.totalCves,
      sub: "Across all packages",
      icon: ShieldAlert,
      color: "#ef4444",
    },
    {
      label: "Critical / High",
      value: `${stats.critical}/${stats.high}`,
      sub: "Need immediate attention",
      icon: ShieldAlert,
      color: SEVERITY_META.CRITICAL.color,
    },
    {
      label: "Scan time",
      value: durationMs != null ? `${(durationMs / 1000).toFixed(1)}s` : "—",
      sub: "Includes NVD rate-limit waits",
      icon: Timer,
      color: "#10b981",
    },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {cards.map((c) => (
        <div
          key={c.label}
          className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs text-zinc-500 uppercase tracking-wider">
                {c.label}
              </div>
              <div className="mt-1 text-2xl font-bold text-zinc-100">
                {c.value}
              </div>
              <div className="mt-0.5 text-xs text-zinc-500">{c.sub}</div>
            </div>
            <c.icon className="w-5 h-5" style={{ color: c.color }} />
          </div>
        </div>
      ))}
    </div>
  );
}
