"use client";
import { Check } from "lucide-react";

type Props = {
  text: string;
  hookPattern: string;
  selected: boolean;
  onChoose: (text: string) => void;
};

export function VariationCard({ text, hookPattern, selected, onChoose }: Props) {
  return (
    <button
      type="button"
      onClick={() => onChoose(text)}
      aria-pressed={selected}
      aria-label={`Use this ${hookPattern} variation`}
      className={`group w-full cursor-pointer rounded-lg border bg-surface p-4 text-left transition-colors duration-150 hover:bg-hover ${
        selected ? "border-accent ring-1 ring-accent" : "border-line"
      }`}
      style={{ boxShadow: "var(--shadow-card)" }}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="rounded-full bg-hover px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-ink-secondary">
          {hookPattern}
        </span>
        <span
          className={`flex items-center gap-1 text-xs font-medium transition-opacity duration-150 ${
            selected
              ? "text-accent-text opacity-100"
              : "text-ink-secondary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          }`}
        >
          <Check size={14} strokeWidth={2.5} aria-hidden />
          {selected ? "Selected" : "Use this"}
        </span>
      </div>
      <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-ink">{text}</p>
      <div className="mt-2 text-xs text-ink-secondary">{text.length} characters</div>
    </button>
  );
}
