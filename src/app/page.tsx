"use client";

import { useCallback, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldAlert,
  Radar,
  Github,
  Download,
  ClipboardCopy,
  ExternalLink,
  Loader2,
  Zap,
  Lock,
  Database,
  Filter,
} from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import UploadTab from "@/components/cve/UploadTab";
import ManualTab from "@/components/cve/ManualTab";
import BubbleChart from "@/components/cve/BubbleChart";
import CveModal from "@/components/cve/CveModal";
import StatsCards from "@/components/cve/StatsCards";
import PackageList from "@/components/cve/PackageList";
import SeverityDistribution from "@/components/cve/SeverityDistribution";
import {
  CveItem,
  PackageVersion,
  ScanResponse,
  Severity,
} from "@/lib/cve/types";
import { SEVERITY_META } from "@/lib/cve/severity";

type Mode = "upload" | "manual";

export default function Home() {
  const [mode, setMode] = useState<Mode>("upload");
  const [packages, setPackages] = useState<PackageVersion[]>([]);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState(0);
  const [scanStatus, setScanStatus] = useState("");
  const [response, setResponse] = useState<ScanResponse | null>(null);
  const [resultsMap, setResultsMap] = useState<Map<string, CveItem[]>>(
    new Map()
  );
  const [selectedPkg, setSelectedPkg] = useState<PackageVersion | null>(null);
  const [selectedCves, setSelectedCves] = useState<CveItem[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [listFilter, setListFilter] = useState<Severity | "ALL">("ALL");
  const scanAbortRef = useRef<AbortController | null>(null);

  const handlePackages = useCallback(
    (pkgs: PackageVersion[]) => {
      setPackages(pkgs);
      // Reset previous results when input changes
      setResponse(null);
      setResultsMap(new Map());
    },
    []
  );

  const handleSelectPackage = useCallback(
    (pkg: PackageVersion, cves: CveItem[]) => {
      setSelectedPkg(pkg);
      setSelectedCves(cves);
      setModalOpen(true);
    },
    []
  );

  const runScan = async () => {
    if (packages.length === 0) {
      toast({
        title: "Nothing to scan",
        description: "Add at least one package with a pinned version first.",
        variant: "destructive",
      });
      return;
    }
    setScanning(true);
    setScanProgress(0);
    setResponse(null);
    setResultsMap(new Map());
    setScanStatus(`Initializing scan for ${packages.length} package(s)...`);

    const controller = new AbortController();
    scanAbortRef.current = controller;

    // For visual progress: we poll our own progress estimate since the scan
    // endpoint runs to completion. We use a simple time-based progress bar
    // which is approximate; real progress comes when results arrive.
    const expectedMs = packages.length * 6200; // ~6s per package due to NVD rate limit
    const startedAt = Date.now();
    const interval = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      const pct = Math.min(95, Math.round((elapsed / expectedMs) * 100));
      setScanProgress(pct);
      const idx = Math.min(
        packages.length - 1,
        Math.floor((elapsed / 6200))
      );
      setScanStatus(
        `Querying NVD for ${packages[idx]?.name}@${packages[idx]?.version}  (rate-limited, ~6s per package)`
      );
    }, 400);

    try {
      const res = await fetch("/api/cve/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packages }),
        signal: controller.signal,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error || `Scan failed (${res.status})`);
      }
      const data: ScanResponse = await res.json();
      clearInterval(interval);
      setScanProgress(100);
      setResponse(data);
      const map = new Map<string, CveItem[]>();
      for (const r of data.results) {
        map.set(`${r.package.name}|${r.package.version}`, r.cves);
      }
      setResultsMap(map);
      setScanStatus(
        `Scan complete — ${data.stats.totalCves} CVEs across ${data.stats.packagesWithCves}/${data.stats.totalPackages} packages`
      );
      toast({
        title: "Scan complete",
        description: `Found ${data.stats.totalCves} CVEs (${data.stats.critical} critical, ${data.stats.high} high).`,
      });
    } catch (err) {
      clearInterval(interval);
      if ((err as Error).name === "AbortError") {
        setScanStatus("Scan cancelled.");
      } else {
        setScanStatus(`Scan failed: ${(err as Error).message}`);
        toast({
          title: "Scan failed",
          description: (err as Error).message,
          variant: "destructive",
        });
      }
    } finally {
      setScanning(false);
      scanAbortRef.current = null;
    }
  };

  const cancelScan = () => {
    scanAbortRef.current?.abort();
  };

  const exportJson = () => {
    if (!response) return;
    const blob = new Blob([JSON.stringify(response, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cve-scan-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Exported", description: "Saved scan results as JSON." });
  };

  const copySummary = async () => {
    if (!response) return;
    const s = response.stats;
    const lines = [
      `CVE Scope - Vulnerability Scan Summary`,
      `Generated: ${new Date().toISOString()}`,
      ``,
      `Total packages scanned: ${s.totalPackages}`,
      `Packages with CVEs: ${s.packagesWithCves}`,
      `Total CVEs found: ${s.totalCves}`,
      `  - Critical: ${s.critical}`,
      `  - High: ${s.high}`,
      `  - Medium: ${s.medium}`,
      `  - Low: ${s.low}`,
      `  - Unknown: ${s.unknown}`,
      ``,
      `Top vulnerable packages:`,
      ...response.results
        .filter((r) => r.cves.length > 0)
        .sort((a, b) => b.cves.length - a.cves.length)
        .slice(0, 10)
        .map(
          (r) =>
            `  - ${r.package.name}@${r.package.version}: ${r.cves.length} CVEs`
        ),
    ].join("\n");
    try {
      await navigator.clipboard.writeText(lines);
      toast({ title: "Copied", description: "Summary copied to clipboard." });
    } catch {
      toast({
        title: "Copy failed",
        description: "Clipboard not available.",
        variant: "destructive",
      });
    }
  };

  const allCves = Array.from(resultsMap.values()).flat();
  const hasResults = response != null;

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100">
      {/* HEADER */}
      <header className="border-b border-zinc-900 sticky top-0 z-30 bg-zinc-950/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Radar className="w-5 h-5 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-base font-bold tracking-tight">CVE Scope</h1>
            <p className="text-[11px] text-zinc-500 -mt-0.5">
              Live dependency vulnerability intelligence
            </p>
          </div>
          <a
            href="https://nvd.nist.gov/developers/vulnerabilities"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden md:inline-flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-300"
          >
            <Database className="w-3.5 h-3.5" /> NVD API docs
            <ExternalLink className="w-3 h-3" />
          </a>
          <a
            href="https://github.com"
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-500 hover:text-zinc-300"
            aria-label="Source"
          >
            <Github className="w-4 h-4" />
          </a>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 space-y-6">
        {/* HERO */}
        <section className="relative overflow-hidden rounded-2xl border border-zinc-900 bg-gradient-to-br from-zinc-950 via-zinc-950 to-zinc-900/40 p-6 md:p-8">
          <div
            className="absolute inset-0 opacity-30 pointer-events-none"
            style={{
              backgroundImage:
                "radial-gradient(circle at 15% 20%, rgba(16,185,129,0.18), transparent 40%), radial-gradient(circle at 85% 80%, rgba(239,68,68,0.15), transparent 45%)",
            }}
          />
          <div className="relative flex flex-col md:flex-row md:items-end gap-6">
            <div className="flex-1">
              <div className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-400 mb-3">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 scan-pulse" />
                Live NVD feed
              </div>
              <h2 className="text-2xl md:text-4xl font-bold tracking-tight leading-tight">
                Visualize every known CVE for the{" "}
                <span className="bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
                  exact versions
                </span>{" "}
                you depend on.
              </h2>
              <p className="mt-3 text-sm md:text-base text-zinc-400 max-w-2xl">
                Drop a dependency file or paste your packages. CVE Scope queries
                the NIST National Vulnerability Database in real time and renders
                an interactive bubble map of every CVE — color-coded by severity,
                sized by count, click any bubble for the full advisory.
              </p>
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-zinc-500">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Read-only, server-side queries
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5" /> NVD CVE API 2.0
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5" /> 8 ecosystems supported
                </span>
              </div>
            </div>
            <div className="flex-shrink-0 grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-4 py-3">
                <div className="text-xs text-zinc-500">Today</div>
                <div className="text-sm font-semibold">
                  {new Date().toLocaleDateString("en-US", {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  })}
                </div>
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 px-4 py-3">
                <div className="text-xs text-zinc-500">NVD records</div>
                <div className="text-sm font-semibold text-emerald-400">240k+</div>
              </div>
            </div>
          </div>
        </section>

        {/* INPUT */}
        <section className="grid lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 rounded-2xl border border-zinc-900 bg-zinc-950/60 p-5">
            <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)}>
              <TabsList className="bg-zinc-900/70 border border-zinc-800">
                <TabsTrigger
                  value="upload"
                  className="data-[state=active]:bg-emerald-500 data-[state=active]:text-zinc-950"
                >
                  Upload dependency file
                </TabsTrigger>
                <TabsTrigger
                  value="manual"
                  className="data-[state=active]:bg-emerald-500 data-[state=active]:text-zinc-950"
                >
                  Manual package input
                </TabsTrigger>
              </TabsList>
              <TabsContent value="upload" className="mt-4">
                <UploadTab
                  onPackages={(p) => handlePackages(p)}
                  disabled={scanning}
                />
              </TabsContent>
              <TabsContent value="manual" className="mt-4">
                <ManualTab
                  onPackages={(p) => handlePackages(p)}
                  disabled={scanning}
                />
              </TabsContent>
            </Tabs>
          </div>

          <div className="rounded-2xl border border-zinc-900 bg-zinc-950/60 p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold">Run scan</h3>
            </div>
            <div className="text-xs text-zinc-500 leading-relaxed">
              CVE Scope will query the NIST NVD API for each package+version you
              provided. Public API rate limits are{" "}
              <span className="text-zinc-300">5 requests per 30s</span>, so we
              throttle to roughly one package every 6 seconds.
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-950/70 p-3">
              <div className="text-[11px] text-zinc-500 uppercase tracking-wider">
                Ready to scan
              </div>
              <div className="mt-1 text-2xl font-bold">
                {packages.length}{" "}
                <span className="text-xs font-normal text-zinc-500">
                  package{packages.length === 1 ? "" : "s"}
                </span>
              </div>
            </div>
            {scanning ? (
              <Button
                onClick={cancelScan}
                variant="outline"
                className="bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800 hover:text-zinc-100"
              >
                Cancel scan
              </Button>
            ) : (
              <Button
                onClick={runScan}
                disabled={packages.length === 0}
                className="bg-emerald-500 text-zinc-950 hover:bg-emerald-400 disabled:opacity-40"
              >
                <Radar className="w-4 h-4 mr-1.5" /> Scan for CVEs
              </Button>
            )}
            <p className="text-[10px] text-zinc-600 leading-relaxed">
              Note: for very large monorepos, scan in batches of 20-30 packages.
            </p>
          </div>
        </section>

        {/* SCAN PROGRESS */}
        <AnimatePresence>
          {scanning && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-5"
            >
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-emerald-400 animate-spin" />
                <div className="flex-1">
                  <div className="text-sm font-medium text-emerald-300">
                    {scanStatus}
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 transition-all"
                      style={{ width: `${scanProgress}%` }}
                    />
                  </div>
                </div>
                <div className="text-2xl font-bold text-emerald-300 tabular-nums">
                  {scanProgress}%
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* RESULTS */}
        {hasResults && (
          <section className="space-y-5">
            {/* Header + export actions */}
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-lg font-bold">Scan results</h2>
                <p className="text-xs text-zinc-500">
                  {response?.stats.packagesWithCves} of{" "}
                  {response?.stats.totalPackages} packages have known
                  vulnerabilities.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  onClick={copySummary}
                  variant="outline"
                  size="sm"
                  className="bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800"
                >
                  <ClipboardCopy className="w-4 h-4 mr-1.5" /> Copy summary
                </Button>
                <Button
                  onClick={exportJson}
                  variant="outline"
                  size="sm"
                  className="bg-zinc-900 border-zinc-800 text-zinc-300 hover:bg-zinc-800"
                >
                  <Download className="w-4 h-4 mr-1.5" /> Export JSON
                </Button>
              </div>
            </div>

            <StatsCards stats={response!.stats} durationMs={response!.durationMs} />

            {/* Bubble chart + side panel */}
            <div className="grid lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <BubbleChart
                  packages={packages}
                  results={resultsMap}
                  onSelect={handleSelectPackage}
                />
              </div>
              <div className="space-y-4">
                <SeverityDistribution cves={allCves} />
                <div>
                  <div className="flex items-center gap-2 mb-2">
                    <Filter className="w-3.5 h-3.5 text-zinc-500" />
                    <span className="text-xs uppercase tracking-wider text-zinc-500">
                      Filter list
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      onClick={() => setListFilter("ALL")}
                      className={`px-2 py-0.5 text-[11px] rounded-md ${
                        listFilter === "ALL"
                          ? "bg-zinc-100 text-zinc-900"
                          : "bg-zinc-900 text-zinc-400"
                      }`}
                    >
                      All
                    </button>
                    {(["CRITICAL", "HIGH", "MEDIUM", "LOW"] as Severity[]).map(
                      (s) => (
                        <button
                          key={s}
                          onClick={() => setListFilter(s)}
                          className={`px-2 py-0.5 text-[11px] rounded-md ${
                            listFilter === s
                              ? "text-zinc-900"
                              : "bg-zinc-900 text-zinc-400"
                          }`}
                          style={
                            listFilter === s
                              ? { backgroundColor: SEVERITY_META[s].color }
                              : undefined
                          }
                        >
                          {SEVERITY_META[s].label}
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </div>

            <PackageList
              packages={packages}
              results={resultsMap}
              onSelect={handleSelectPackage}
              filter={listFilter}
            />

            {/* Errors */}
            {response!.errors.length > 0 && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4">
                <div className="text-sm font-semibold text-amber-400 mb-1">
                  {response!.errors.length} non-fatal error(s) during scan
                </div>
                <ul className="text-xs text-amber-300/80 space-y-1 max-h-32 overflow-y-auto">
                  {response!.errors.slice(0, 10).map((e, i) => (
                    <li key={i}>- {e}</li>
                  ))}
                  {response!.errors.length > 10 && (
                    <li>... and {response!.errors.length - 10} more</li>
                  )}
                </ul>
                <p className="text-[11px] text-amber-300/60 mt-2">
                  These packages were skipped — usually because NVD returned a
                  transient rate-limit or network error. Retry the scan to fill
                  them in.
                </p>
              </div>
            )}
          </section>
        )}

        {/* HOW IT WORKS */}
        {!hasResults && !scanning && (
          <section className="rounded-2xl border border-zinc-900 bg-zinc-950/40 p-6">
            <h3 className="text-sm font-semibold mb-4 text-zinc-300">
              How it works
            </h3>
            <div className="grid md:grid-cols-3 gap-4">
              {[
                {
                  step: "1",
                  title: "Provide your dependencies",
                  body:
                    "Drag in a requirements.txt, package.json, pom.xml, Gemfile, go.mod, composer.json, Cargo.toml or .csproj — or just type name + version pairs in the Manual tab.",
                },
                {
                  step: "2",
                  title: "We query NVD per version",
                  body:
                    "For every pinned version, CVE Scope calls the official NIST NVD CVE API 2.0 with a CPE virtual match string scoped to that exact product + version.",
                },
                {
                  step: "3",
                  title: "Explore the bubble map",
                  body:
                    "Each package becomes a bubble: size = number of CVEs, color = worst severity. Click any bubble to see every CVE with CVSS score, description, references and patch hints.",
                },
              ].map((s) => (
                <div
                  key={s.step}
                  className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-4"
                >
                  <div className="w-7 h-7 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-bold flex items-center justify-center mb-2">
                    {s.step}
                  </div>
                  <div className="text-sm font-semibold text-zinc-200">
                    {s.title}
                  </div>
                  <div className="mt-1 text-xs text-zinc-500 leading-relaxed">
                    {s.body}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 grid md:grid-cols-2 gap-3 text-xs text-zinc-500">
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
                <span className="text-zinc-300 font-medium">
                  Try it with a sample:
                </span>{" "}
                Switch to Manual tab, select Python, and add{" "}
                <code className="text-emerald-400">django==3.2.0</code> and{" "}
                <code className="text-emerald-400">requests==2.19.0</code> to see
                real CVEs.
              </div>
              <div className="rounded-lg border border-zinc-800 bg-zinc-950/40 p-3">
                <span className="text-zinc-300 font-medium">
                  Rate limit friendly:
                </span>{" "}
                Public NVD access allows 5 requests per 30 seconds. We throttle
                automatically and cache results for 30 minutes to keep repeated
                scans fast.
              </div>
            </div>
          </section>
        )}
      </main>

      {/* FOOTER */}
      <footer className="mt-auto border-t border-zinc-900 bg-zinc-950">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500">
          <span>
            CVE Scope — data sourced live from{" "}
            <a
              href="https://nvd.nist.gov"
              target="_blank"
              rel="noopener noreferrer"
              className="text-zinc-400 hover:text-zinc-200 underline"
            >
              NIST NVD
            </a>
            . No data leaves your browser beyond the scan request.
          </span>
          <span className="font-mono">
            API: services.nvd.nist.gov/rest/json/cves/2.0
          </span>
        </div>
      </footer>

      {/* CVE DETAIL MODAL */}
      <CveModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        pkg={selectedPkg}
        cves={selectedCves}
      />
    </div>
  );
}
