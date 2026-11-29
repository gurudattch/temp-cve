"use client";

import { useCallback, useRef, useState } from "react";
import { Upload, FileText, X, Loader2 } from "lucide-react";
import { PackageVersion, Stack, STACKS } from "@/lib/cve/types";
import StackSelector from "./StackSelector";
import { cn } from "@/lib/utils";

interface UploadTabProps {
  onPackages: (pkgs: PackageVersion[], filename: string) => void;
  disabled?: boolean;
}

export default function UploadTab({ onPackages, disabled }: UploadTabProps) {
  const [stack, setStack] = useState<Stack>("python");
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsedCount, setParsedCount] = useState<number>(0);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastPackagesRef = useRef<PackageVersion[]>([]);

  const activeStack = STACKS.find((s) => s.id === stack)!;

  const parseFile = useCallback(
    async (file: File) => {
      setParsing(true);
      setError(null);
      setWarnings([]);
      setFileName(file.name);
      try {
        const form = new FormData();
        form.append("file", file);
        form.append("stack", stack);
        const res = await fetch("/api/parse/file", { method: "POST", body: form });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || `Parse failed (${res.status})`);
        }
        const data = await res.json();
        const pkgs: PackageVersion[] = (data.packages || []).map(
          (p: PackageVersion) => ({ ...p, stack: data.detectedStack || stack })
        );
        lastPackagesRef.current = pkgs;
        setParsedCount(pkgs.length);
        setWarnings(data.warnings || []);
        onPackages(pkgs, file.name);
      } catch (err) {
        setError((err as Error).message);
        setParsedCount(0);
        lastPackagesRef.current = [];
        onPackages([], file.name);
      } finally {
        setParsing(false);
      }
    },
    [stack, onPackages]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      if (disabled) return;
      const file = e.dataTransfer.files?.[0];
      if (file) parseFile(file);
    },
    [parseFile, disabled]
  );

  const reset = () => {
    setFileName(null);
    setParsedCount(0);
    setWarnings([]);
    setError(null);
    lastPackagesRef.current = [];
    onPackages([], "");
    if (inputRef.current) inputRef.current.value = "";
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2">
        <label className="text-xs uppercase tracking-wider text-zinc-500">
          Stack / Ecosystem
        </label>
        <StackSelector value={stack} onChange={setStack} />
        <p className="text-xs text-zinc-500">
          Hint: {activeStack.fileHint}. Stack is auto-detected from filename if it
          matches.
        </p>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        className={cn(
          "relative border-2 border-dashed rounded-2xl p-8 text-center transition-all",
          dragOver
            ? "border-emerald-400 bg-emerald-400/5"
            : "border-zinc-800 bg-zinc-950/40 hover:border-zinc-700",
          disabled && "opacity-50 pointer-events-none"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept=".txt,.toml,.lock,.json,.xml,.mod,.csproj,config"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) parseFile(f);
          }}
        />
        {parsing ? (
          <div className="flex flex-col items-center gap-2 py-4">
            <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
            <p className="text-sm text-zinc-400">Parsing {fileName}...</p>
          </div>
        ) : fileName ? (
          <div className="flex flex-col items-center gap-2 py-2">
            <div className="flex items-center gap-2 text-emerald-400">
              <FileText className="w-6 h-6" />
              <span className="text-sm font-medium">{fileName}</span>
            </div>
            <p className="text-sm text-zinc-300">
              Parsed <span className="font-bold text-zinc-100">{parsedCount}</span>{" "}
              package{parsedCount === 1 ? "" : "s"}
            </p>
            {warnings.length > 0 && (
              <div className="mt-2 max-w-md text-xs text-amber-400/80 space-y-1">
                {warnings.map((w, i) => (
                  <p key={i}>- {w}</p>
                ))}
              </div>
            )}
            <div className="flex gap-2 mt-3">
              <button
                onClick={() => inputRef.current?.click()}
                className="px-3 py-1.5 text-xs rounded-md bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
              >
                Replace file
              </button>
              <button
                onClick={reset}
                className="px-3 py-1.5 text-xs rounded-md bg-zinc-900 text-zinc-400 hover:bg-zinc-800 inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" /> Clear
              </button>
            </div>
          </div>
        ) : (
          <button
            onClick={() => inputRef.current?.click()}
            className="flex flex-col items-center gap-2 py-4 w-full"
          >
            <div className="w-14 h-14 rounded-full bg-zinc-800/70 flex items-center justify-center">
              <Upload className="w-6 h-6 text-zinc-400" />
            </div>
            <p className="text-sm text-zinc-300 font-medium">
              Drop your dependency file here, or click to browse
            </p>
            <p className="text-xs text-zinc-500">
              Supports {activeStack.fileHint} and other formats for the selected
              stack.
            </p>
          </button>
        )}
      </div>

      {error && (
        <div className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
          {error}
        </div>
      )}
    </div>
  );
}
