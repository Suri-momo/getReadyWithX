"use client";
import { useState } from "react";
import { VariationCard } from "./VariationCard";

type Variation = { text: string; hookPattern: string };

export function IdeaComposer() {
  const [idea, setIdea] = useState("");
  const [variations, setVariations] = useState<Variation[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refinement, setRefinement] = useState("");

  async function generate(refinementComment?: string) {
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
    } catch {
      setError("Couldn't generate right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto p-4">
      <textarea
        className="w-full border rounded p-2 mb-2"
        placeholder="What's the idea?"
        value={idea}
        onChange={(e) => setIdea(e.target.value)}
      />
      <button
        className="bg-black text-white px-4 py-2 rounded mb-4 disabled:opacity-50"
        disabled={loading || !idea.trim()}
        onClick={() => generate()}
      >
        {loading ? "Generating..." : "Generate"}
      </button>

      {error && (
        <div className="text-red-600 mb-2">
          {error}{" "}
          <button className="underline" onClick={() => generate(refinement || undefined)}>
            Retry
          </button>
        </div>
      )}

      {variations.map((v, i) => (
        <VariationCard key={i} text={v.text} hookPattern={v.hookPattern} onChoose={setChosen} />
      ))}

      {variations.length > 0 && (
        <div className="mt-4">
          <input
            className="w-full border rounded p-2 mb-2"
            placeholder="Not quite right? Tell me what to change..."
            value={refinement}
            onChange={(e) => setRefinement(e.target.value)}
          />
          <button
            className="bg-gray-800 text-white px-4 py-2 rounded disabled:opacity-50"
            disabled={loading || !refinement.trim()}
            onClick={() => generate(refinement)}
          >
            Refine
          </button>
        </div>
      )}

      {chosen && (
        <div className="mt-6 p-3 border-t">
          <div className="font-semibold mb-1">Chosen draft:</div>
          <textarea className="w-full border rounded p-2" value={chosen} onChange={(e) => setChosen(e.target.value)} />
        </div>
      )}
    </div>
  );
}
