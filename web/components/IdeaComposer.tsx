"use client";
import { useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Copy,
  CornerDownLeft,
  Lightbulb,
  Newspaper,
  RotateCcw,
  Shuffle,
} from "lucide-react";
import { VariationCard } from "./VariationCard";

type Variation = { text: string; hookPattern: string };

const CTAS = [
  {
    icon: Lightbulb,
    title: "Polish an idea",
    desc: "Turn a rough thought into post-ready phrasing",
    seed: "Rough idea: ",
  },
  {
    icon: Newspaper,
    title: "React to news",
    desc: "Share your take on something happening",
    seed: "News I want to react to: \nMy take: ",
  },
  {
    icon: Shuffle,
    title: "Explore angles",
    desc: "See the same idea through different hooks",
    seed: "Idea I want angles on: ",
  },
];

export function IdeaComposer() {
  const [idea, setIdea] = useState("");
  const [variations, setVariations] = useState<Variation[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refinement, setRefinement] = useState("");
  const [started, setStarted] = useState(false);
  const [copied, setCopied] = useState(false);
  const ideaRef = useRef<HTMLTextAreaElement>(null);

  async function generate(refinementComment?: string) {
    setStarted(true);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea,
          priorVariations: refinementComment ? variations : undefined,
          refinementComment,
        }),
      });
      if (!res.ok) throw new Error("Generation failed");
      const data = await res.json();
      setVariations(data.variations);
      setChosen(null);
      setCopied(false);
      setRefinement("");
    } catch {
      setError("Couldn't generate right now.");
    } finally {
      setLoading(false);
    }
  }

  function choose(text: string) {
    setChosen(text);
    setCopied(false);
  }

  function reset() {
    setIdea("");
    setVariations([]);
    setChosen(null);
    setError(null);
    setRefinement("");
    setStarted(false);
    setCopied(false);
  }

  async function copyChosen() {
    if (!chosen) return;
    await navigator.clipboard.writeText(chosen);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (!started) {
    return (
      <div className="mx-auto flex min-h-dvh w-full max-w-2xl flex-col justify-center px-6 pb-24 pt-16">
        <h1 className="text-3xl font-semibold tracking-tight text-ink">
          What do you want to post?
        </h1>
        <p className="mt-2 text-[15px] text-ink-secondary">
          Drop a rough idea — get back phrased options worth publishing.
        </p>

        <div
          className="mt-8 rounded-xl border border-line bg-surface"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <textarea
            ref={ideaRef}
            rows={4}
            className="w-full resize-none bg-transparent p-4 text-[15px] leading-relaxed text-ink outline-none placeholder:text-ink-faint"
            placeholder="e.g. just shipped a feature that took 3x longer than planned…"
            value={idea}
            onChange={(e) => setIdea(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && idea.trim() && !loading) {
                generate();
              }
            }}
          />
          <div className="flex items-center justify-between px-4 pb-3">
            <span className="text-xs text-ink-faint">
              <kbd className="rounded border border-line bg-hover px-1.5 py-0.5 font-sans">
                ⌘ Enter
              </kbd>{" "}
              to generate
            </span>
            <button
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-medium text-on-accent transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={loading || !idea.trim()}
              onClick={() => generate()}
            >
              Generate
              <ArrowUp size={15} strokeWidth={2.5} aria-hidden />
            </button>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink">
            {error}
            <button
              className="cursor-pointer font-medium text-accent-text hover:underline"
              onClick={() => generate()}
            >
              Retry
            </button>
          </div>
        )}

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {CTAS.map((cta) => (
            <button
              key={cta.title}
              aria-label={cta.title}
              onClick={() => {
                setIdea(cta.seed);
                ideaRef.current?.focus();
              }}
              className="cursor-pointer rounded-lg border border-line bg-surface p-4 text-left transition-colors duration-150 hover:bg-hover"
            >
              <cta.icon size={18} className="text-ink-secondary" aria-hidden />
              <div className="mt-2.5 text-sm font-medium text-ink">{cta.title}</div>
              <div className="mt-1 text-xs leading-relaxed text-ink-secondary">{cta.desc}</div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-2xl px-6 pb-40 pt-10">
      <div className="mb-8 flex items-center justify-between">
        <div className="text-sm font-medium text-ink-secondary">Post Composer</div>
        <button
          onClick={reset}
          className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-sm text-ink-secondary transition-colors duration-150 hover:bg-hover"
        >
          <RotateCcw size={14} aria-hidden />
          New idea
        </button>
      </div>

      <section className="mb-6">
        <div className="mb-1.5 text-[11px] font-medium uppercase tracking-wide text-ink-faint">
          Your idea
        </div>
        <div className="whitespace-pre-wrap rounded-lg bg-hover px-4 py-3 text-[15px] leading-relaxed text-ink-secondary">
          {idea}
        </div>
      </section>

      {error && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-3 text-sm text-ink">
          {error}
          <button
            className="cursor-pointer font-medium text-accent-text hover:underline"
            onClick={() => generate(refinement || undefined)}
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-hidden>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-28 rounded-lg border border-line bg-hover motion-safe:animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {variations.map((v, i) => (
            <VariationCard
              key={i}
              text={v.text}
              hookPattern={v.hookPattern}
              selected={chosen === v.text}
              onChoose={choose}
            />
          ))}
        </div>
      )}

      {chosen !== null && (
        <section
          className="mt-8 rounded-xl border border-line bg-surface p-4"
          style={{ boxShadow: "var(--shadow-card)" }}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Your draft</h2>
            <button
              onClick={copyChosen}
              className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-sm text-ink-secondary transition-colors duration-150 hover:bg-hover"
            >
              {copied ? (
                <Check size={15} className="text-accent-text" aria-hidden />
              ) : (
                <Copy size={15} aria-hidden />
              )}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <textarea
            value={chosen}
            onChange={(e) => setChosen(e.target.value)}
            rows={4}
            className="mt-2 w-full resize-y rounded-lg border border-line bg-background p-3 text-[15px] leading-relaxed text-ink outline-none focus:border-accent"
          />
          <div className="mt-1 text-right text-xs text-ink-secondary">
            {chosen.length} characters
          </div>
        </section>
      )}

      {!loading && variations.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-line bg-background/95 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center gap-2 px-6 py-3">
            <input
              className="flex-1 rounded-lg border border-line bg-surface px-3 py-2.5 text-[15px] text-ink outline-none placeholder:text-ink-faint focus:border-accent"
              placeholder="Not quite right? Say what to change…"
              value={refinement}
              onChange={(e) => setRefinement(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && refinement.trim() && !loading) {
                  generate(refinement);
                }
              }}
            />
            <button
              onClick={() => generate(refinement)}
              disabled={loading || !refinement.trim()}
              aria-label="Refine"
              className="cursor-pointer rounded-lg bg-accent p-2.5 text-on-accent transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CornerDownLeft size={18} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
