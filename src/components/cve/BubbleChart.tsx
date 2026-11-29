"use client";

import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { BubbleNode, CveItem, PackageVersion } from "@/lib/cve/types";
import { SEVERITY_META, maxSeverity, severityRank } from "@/lib/cve/severity";

interface BubbleChartProps {
  packages: PackageVersion[];
  results: Map<string, CveItem[]>;
  onSelect: (pkg: PackageVersion, cves: CveItem[]) => void;
}

interface LayoutNode extends BubbleNode {
  targetX: number;
  targetY: number;
}

// simple deterministic packed layout - arrange bubbles in a spiral with
// size proportional to CVE count, sorted by severity then count.
function layoutBubbles(
  nodes: Array<{ id: string; cveCount: number; maxSeverity: string }>,
  width: number,
  height: number
): Map<string, { x: number; y: number; r: number }> {
  const positioned = new Map<string, { x: number; y: number; r: number }>();
  if (nodes.length === 0) return positioned;

  const maxCount = Math.max(...nodes.map((n) => n.cveCount), 1);
  const minR = 22;
  const maxR = Math.min(width, height) / 4;
  const radiusFor = (count: number) =>
    Math.max(
      minR,
      Math.round(minR + (maxR - minR) * Math.sqrt(count / maxCount))
    );

  // sort: severity rank asc, then count desc (worst first)
  const sorted = [...nodes].sort((a, b) => {
    const r =
      severityRank(a.maxSeverity as never) - severityRank(b.maxSeverity as never);
    if (r !== 0) return r;
    return b.cveCount - a.cveCount;
  });

  const cx = width / 2;
  const cy = height / 2;

  // place biggest in center, then spiral outward
  const placed: Array<{ x: number; y: number; r: number; id: string }> = [];
  for (const node of sorted) {
    const r = radiusFor(node.cveCount);
    if (placed.length === 0) {
      positioned.set(node.id, { x: cx, y: cy, r });
      placed.push({ x: cx, y: cy, r, id: node.id });
      continue;
    }
    // try spiral positions
    let best: { x: number; y: number } | null = null;
    let bestDist = Infinity;
    const step = 0.2;
    const angleStart = Math.random() * Math.PI * 2;
    for (let dist = r + 4; dist < Math.max(width, height); dist += 6) {
      for (let i = 0; i < Math.PI * 2; i += step) {
        const angle = angleStart + i;
        const x = cx + Math.cos(angle) * dist;
        const y = cy + Math.sin(angle) * dist;
        if (
          x - r < 4 ||
          x + r > width - 4 ||
          y - r < 4 ||
          y + r > height - 4
        )
          continue;
        // check no overlap
        let overlap = false;
        for (const p of placed) {
          const dx = x - p.x;
          const dy = y - p.y;
          const minDist = r + p.r + 6;
          if (dx * dx + dy * dy < minDist * minDist) {
            overlap = true;
            break;
          }
        }
        if (!overlap) {
          const d = Math.hypot(x - cx, y - cy);
          if (d < bestDist) {
            bestDist = d;
            best = { x, y };
          }
        }
      }
      if (best) break;
    }
    if (best) {
      positioned.set(node.id, { x: best.x, y: best.y, r });
      placed.push({ x: best.x, y: best.y, r, id: node.id });
    } else {
      // fallback: stack at random non-overlapping spot or just use offscreen
      positioned.set(node.id, { x: cx, y: cy, r });
    }
  }
  return positioned;
}

export default function BubbleChart({
  packages,
  results,
  onSelect,
}: BubbleChartProps) {
  const [hovered, setHovered] = useState<string | null>(null);

  // Build bubble nodes from packages + results
  const nodes: LayoutNode[] = useMemo(() => {
    const list: LayoutNode[] = [];
    for (const pkg of packages) {
      const key = `${pkg.name}|${pkg.version}`;
      const cves = results.get(key) ?? [];
      if (cves.length === 0) continue;
      const severities = cves.map((c) => c.severity);
      const maxSev = maxSeverity(severities);
      const counts = {
        critical: cves.filter((c) => c.severity === "CRITICAL").length,
        high: cves.filter((c) => c.severity === "HIGH").length,
        medium: cves.filter((c) => c.severity === "MEDIUM").length,
        low: cves.filter((c) => c.severity === "LOW").length,
      };
      list.push({
        id: key,
        name: pkg.name,
        version: pkg.version,
        stack: pkg.stack,
        cveCount: cves.length,
        maxSeverity: maxSev,
        criticalCount: counts.critical,
        highCount: counts.high,
        mediumCount: counts.medium,
        lowCount: counts.low,
        radius: 30,
        x: 0,
        y: 0,
        color: SEVERITY_META[maxSev].color,
        cves,
        targetX: 0,
        targetY: 0,
      });
    }
    return list;
  }, [packages, results]);

  // Responsive SVG viewport
  const width = 900;
  const height = 560;

  const positions = useMemo(
    () =>
      layoutBubbles(
        nodes.map((n) => ({
          id: n.id,
          cveCount: n.cveCount,
          maxSeverity: n.maxSeverity,
        })),
        width,
        height
      ),
    [nodes]
  );

  if (nodes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-[400px] text-muted-foreground">
        <div className="w-16 h-16 rounded-full border-2 border-dashed border-muted-foreground/30 mb-4" />
        <p className="text-sm">
          No vulnerabilities detected for the scanned packages.
        </p>
        <p className="text-xs mt-1 text-muted-foreground/70">
          Either your dependencies are clean, or the NVD database has no CVE
          records for the exact versions you submitted.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-xl bg-gradient-to-br from-zinc-950 to-zinc-900 border border-zinc-800">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full h-auto"
        style={{ maxHeight: 560 }}
      >
        <defs>
          {nodes.map((n) => (
            <radialGradient
              key={`grad-${n.id}`}
              id={`grad-${n.id.replace(/[^a-zA-Z0-9_-]/g, "")}`}
              cx="35%"
              cy="30%"
              r="80%"
            >
              <stop offset="0%" stopColor={n.color} stopOpacity="0.95" />
              <stop offset="60%" stopColor={n.color} stopOpacity="0.55" />
              <stop offset="100%" stopColor={n.color} stopOpacity="0.18" />
            </radialGradient>
          ))}
          <filter id="bubbleGlow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* subtle grid */}
        <g opacity="0.07">
          {Array.from({ length: 9 }).map((_, i) => (
            <line
              key={`v-${i}`}
              x1={(i + 1) * (width / 10)}
              y1="0"
              x2={(i + 1) * (width / 10)}
              y2={height}
              stroke="#ffffff"
              strokeWidth="1"
            />
          ))}
          {Array.from({ length: 5 }).map((_, i) => (
            <line
              key={`h-${i}`}
              x1="0"
              y1={(i + 1) * (height / 6)}
              x2={width}
              y2={(i + 1) * (height / 6)}
              stroke="#ffffff"
              strokeWidth="1"
            />
          ))}
        </g>

        {nodes.map((n) => {
          const pos = positions.get(n.id);
          if (!pos) return null;
          const gradId = `grad-${n.id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
          const isHovered = hovered === n.id;
          const ringColor = SEVERITY_META[n.maxSeverity].color;
          return (
            <motion.g
              key={n.id}
              initial={{ opacity: 0, scale: 0 }}
              animate={{
                opacity: 1,
                scale: 1,
                x: pos.x - 0,
                y: pos.y - 0,
              }}
              transition={{
                type: "spring",
                stiffness: 80,
                damping: 14,
                delay: nodes.indexOf(n) * 0.04,
              }}
              style={{ cursor: "pointer" }}
              onClick={() => onSelect({ name: n.name, version: n.version, stack: n.stack }, n.cves)}
              onMouseEnter={() => setHovered(n.id)}
              onMouseLeave={() => setHovered(null)}
            >
              {/* glow ring */}
              {isHovered && (
                <circle
                  r={pos.r + 6}
                  fill="none"
                  stroke={ringColor}
                  strokeWidth="2"
                  opacity="0.6"
                  filter="url(#bubbleGlow)"
                />
              )}
              <circle
                r={pos.r}
                fill={`url(#${gradId})`}
                stroke={ringColor}
                strokeWidth={isHovered ? 2.5 : 1.5}
                className="transition-all"
              />
              {/* CVE count (large) */}
              <text
                textAnchor="middle"
                dominantBaseline="central"
                y={-4}
                fill="#ffffff"
                fontSize={Math.max(14, pos.r * 0.45)}
                fontWeight="700"
                style={{ pointerEvents: "none" }}
              >
                {n.cveCount}
              </text>
              {/* label */}
              <text
                textAnchor="middle"
                dominantBaseline="central"
                y={pos.r * 0.4}
                fill="#ffffff"
                fontSize="10"
                fontWeight="500"
                opacity="0.85"
                style={{ pointerEvents: "none" }}
              >
                {n.name.length > 14
                  ? `${n.name.slice(0, 12)}..`
                  : n.name}
              </text>
              {/* severity mini badges */}
              {n.criticalCount > 0 && pos.r > 26 && (
                <g transform={`translate(${-pos.r * 0.55}, ${-pos.r * 0.55})`}>
                  <circle r="7" fill={SEVERITY_META.CRITICAL.color} />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#fff"
                    fontSize="8"
                    fontWeight="700"
                    style={{ pointerEvents: "none" }}
                  >
                    {n.criticalCount}
                  </text>
                </g>
              )}
            </motion.g>
          );
        })}
      </svg>

      {/* legend */}
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-t border-zinc-800 bg-zinc-950/60">
        <span className="text-xs text-zinc-400 mr-1">Severity:</span>
        {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const).map((s) => (
          <div
            key={s}
            className="flex items-center gap-1.5 text-xs text-zinc-300"
          >
            <span
              className="inline-block w-3 h-3 rounded-full"
              style={{ backgroundColor: SEVERITY_META[s].color }}
            />
            {SEVERITY_META[s].label}
          </div>
        ))}
        <div className="ml-auto text-xs text-zinc-500">
          Bubble size = CVE count &middot; Click any bubble for details
        </div>
      </div>
    </div>
  );
}
