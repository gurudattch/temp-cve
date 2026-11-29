"use client";

import { useState } from "react";
import { Plus, Trash2, FileText } from "lucide-react";
import { PackageVersion, Stack } from "@/lib/cve/types";
import StackSelector from "./StackSelector";

interface ManualTabProps {
  onPackages: (pkgs: PackageVersion[], source: string) => void;
  disabled?: boolean;
}

interface Row {
  id: number;
  name: string;
  version: string;
}

let rowId = 1;

export default function ManualTab({ onPackages, disabled }: ManualTabProps) {
  const [stack, setStack] = useState<Stack>("python");
  const [rows, setRows] = useState<Row[]>([
    { id: rowId++, name: "", version: "" },
  ]);

  const addRow = () =>
    setRows((r) => [...r, { id: rowId++, name: "", version: "" }]);

  const removeRow = (id: number) =>
    setRows((r) => (r.length === 1 ? r : r.filter((row) => row.id !== id)));

  const update = (id: number, field: "name" | "version", value: string) => {
    setRows((r) => r.map((row) => (row.id === id ? { ...row, [field]: value } : row)));
    // emit packages as user types
    const valid = rows
      .map((row) =>
        row.id === id
          ? { ...row, [field]: value }
          : row
      )
      .filter((row) => row.name.trim() && row.version.trim())
      .map((row) => ({
        name: row.name.trim().toLowerCase(),
        version: row.version.trim(),
        stack,
      }));
    onPackages(valid, "manual");
  };

  const bulkPaste = (text: string) => {
    const lines = text.split(/\r?\n/);
    const newRows: Row[] = [];
    for (const line of lines) {
      const m = line.match(/^\s*([A-Za-z0-9_.:\-]+)\s*[=<>~^]*\s*([A-Za-z0-9_.+*-]+)\s*$/);
      if (m) {
        newRows.push({ id: rowId++, name: m[1], version: m[2] });
      } else {
        const bare = line.match(/^\s*([A-Za-z0-9_.:\-]+)\s*$/);
        if (bare) newRows.push({ id: rowId++, name: bare[1], version: "" });
      }
    }
    if (newRows.length > 0) {
      setRows(newRows);
      const valid = newRows
        .filter((r) => r.name.trim() && r.version.trim())
        .map((r) => ({ name: r.name.trim().toLowerCase(), version: r.version.trim(), stack }));
      onPackages(valid, "manual");
    }
  };

  const validCount = rows.filter((r) => r.name.trim() && r.version.trim()).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2">
        <label className="text-xs uppercase tracking-wider text-zinc-500">
          Stack / Ecosystem
        </label>
        <StackSelector value={stack} onChange={setStack} disabled={disabled} />
      </div>

      <div className="rounded-xl border border-zinc-800 bg-zinc-950/40 divide-y divide-zinc-800/60">
        {rows.map((row) => (
          <div key={row.id} className="flex items-center gap-2 p-2">
            <div className="flex-1 grid grid-cols-12 gap-2">
              <input
                type="text"
                placeholder="package name e.g. django"
                value={row.name}
                disabled={disabled}
                onChange={(e) => update(row.id, "name", e.target.value)}
                className="col-span-7 bg-transparent text-sm px-2 py-1.5 rounded-md border border-zinc-800 focus:border-emerald-500 focus:outline-none text-zinc-100 placeholder:text-zinc-600"
              />
              <input
                type="text"
                placeholder="version e.g. 3.2.1"
                value={row.version}
                disabled={disabled}
                onChange={(e) => update(row.id, "version", e.target.value)}
                className="col-span-5 bg-transparent text-sm px-2 py-1.5 rounded-md border border-zinc-800 focus:border-emerald-500 focus:outline-none text-zinc-100 placeholder:text-zinc-600"
              />
            </div>
            <button
              type="button"
              onClick={() => removeRow(row.id)}
              disabled={disabled || rows.length === 1}
              className="p-1.5 text-zinc-500 hover:text-rose-400 disabled:opacity-30"
              aria-label="Remove row"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          onClick={addRow}
          disabled={disabled}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md bg-zinc-800 text-zinc-200 hover:bg-zinc-700 disabled:opacity-40"
        >
          <Plus className="w-4 h-4" /> Add package
        </button>
        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-md bg-zinc-900 text-zinc-400 hover:bg-zinc-800 cursor-pointer">
          <FileText className="w-4 h-4" /> Paste list
          <input
            type="file"
            accept=".txt"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                f.text().then(bulkPaste);
              }
            }}
          />
        </label>
        <span className="text-xs text-zinc-500 ml-auto">
          {validCount} valid package{validCount === 1 ? "" : "s"}
        </span>
      </div>
    </div>
  );
}
