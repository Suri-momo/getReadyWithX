import { describe, it, expect } from "vitest";
import { HOOK_PATTERNS, buildGeneratePrompt } from "./hookPatterns";

const emptyVoiceProfile = { positioning: "", voiceRules: [], redFlags: [], exampleHooks: [] };

describe("HOOK_PATTERNS", () => {
  it("has 9 distinct patterns with ids and descriptions", () => {
    expect(HOOK_PATTERNS).toHaveLength(9);
    const ids = HOOK_PATTERNS.map((p) => p.id);
    expect(new Set(ids).size).toBe(9);
    for (const p of HOOK_PATTERNS) {
      expect(p.description.length).toBeGreaterThan(0);
    }
  });
});

describe("buildGeneratePrompt", () => {
  it("includes the idea text", () => {
    const prompt = buildGeneratePrompt({ idea: "just tried the new build tool", voiceProfile: emptyVoiceProfile });
    expect(prompt).toContain("just tried the new build tool");
  });

  it("includes every hook pattern id in the menu", () => {
    const prompt = buildGeneratePrompt({ idea: "x", voiceProfile: emptyVoiceProfile });
    for (const p of HOOK_PATTERNS) {
      expect(prompt).toContain(p.id);
    }
  });

  it("includes voice profile fields when present", () => {
    const prompt = buildGeneratePrompt({
      idea: "x",
      voiceProfile: {
        positioning: "AI builder sharing real experiments",
        voiceRules: ["short sentences", "no hype"],
        redFlags: ["corporate speak"],
        exampleHooks: ["I broke prod again"],
      },
    });
    expect(prompt).toContain("AI builder sharing real experiments");
    expect(prompt).toContain("short sentences");
    expect(prompt).toContain("corporate speak");
    expect(prompt).toContain("I broke prod again");
  });

  it("omits the refinement section when there are no prior variations", () => {
    const prompt = buildGeneratePrompt({ idea: "x", voiceProfile: emptyVoiceProfile });
    expect(prompt).not.toContain("wasn't fully satisfied");
  });

  it("includes prior variations and feedback when refining", () => {
    const prompt = buildGeneratePrompt({
      idea: "x",
      voiceProfile: emptyVoiceProfile,
      priorVariations: [{ text: "old draft", hookPattern: "contrarian" }],
      refinementComment: "make it punchier",
    });
    expect(prompt).toContain("old draft");
    expect(prompt).toContain("make it punchier");
    expect(prompt).toContain("wasn't fully satisfied");
  });

  it("includes a tone override when provided", () => {
    const prompt = buildGeneratePrompt({ idea: "x", voiceProfile: emptyVoiceProfile, toneOverride: "confession" });
    expect(prompt).toContain("confession");
  });
});
