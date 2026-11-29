"use client";

import { STACKS, Stack } from "@/lib/cve/types";
import { cn } from "@/lib/utils";

interface StackSelectorProps {
  value: Stack;
  onChange: (s: Stack) => void;
  className?: string;
}

export default function StackSelector({ value, onChange, className }: StackSelectorProps) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {STACKS.map((s) => (
        <button
          key={s.id}
          type="button"
          onClick={() => onChange(s.id)}
          className={cn(
            "px-3 py-1.5 rounded-full text-xs font-medium border transition-all",
            value === s.id
              ? "bg-zinc-100 text-zinc-900 border-zinc-100"
              : "bg-zinc-900/50 text-zinc-400 border-zinc-800 hover:border-zinc-700 hover:text-zinc-200"
          )}
          style={
            value === s.id
              ? { backgroundColor: s.accent, borderColor: s.accent, color: "#fff" }
              : undefined
          }
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
