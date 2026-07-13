export type HookPattern = {
  id: string;
  name: string;
  description: string;
};

export type VoiceProfileData = {
  positioning: string;
  voiceRules: string[];
  redFlags: string[];
  exampleHooks: string[];
};

export type PriorVariation = { text: string; hookPattern: string };

export const HOOK_PATTERNS: HookPattern[] = [
  { id: "contrarian", name: "Contrarian", description: "Challenges conventional wisdom in one punchy line." },
  { id: "question", name: "Question", description: "A specific, non-obvious question that provokes curiosity." },
  { id: "story", name: "Story Opener", description: "Drops the reader into a real, specific moment, no setup." },
  { id: "stat", name: "Statistic", description: "Leads with a precise, surprising number." },
  { id: "list", name: "List Preview", description: "Promises a short, scannable list of concrete items." },
  { id: "bold-claim", name: "Bold Claim", description: "A strong declarative statement backed by the body." },
  { id: "empathy", name: "Empathy", description: "Opens with the reader's specific pain, not your message." },
  { id: "before-after", name: "Before/After", description: "Shows a concrete transformation with a real gap." },
  { id: "confession", name: "Confession", description: "Leads with a genuine, useful admission." },
];

export function buildGeneratePrompt(params: {
  idea: string;
  voiceProfile: VoiceProfileData;
  toneOverride?: string;
  priorVariations?: PriorVariation[];
  refinementComment?: string;
}): string {
  const { idea, voiceProfile, toneOverride, priorVariations, refinementComment } = params;

  const patternMenu = HOOK_PATTERNS.map((p) => `- ${p.id}: ${p.description}`).join("\n");

  const voiceSection = [
    `Positioning: ${voiceProfile.positioning || "Not yet established — write in a clear, direct, X-native voice."}`,
    "Voice rules:",
    voiceProfile.voiceRules.length ? voiceProfile.voiceRules.map((r) => `- ${r}`).join("\n") : "- No specific rules yet.",
    "Avoid:",
    voiceProfile.redFlags.length ? voiceProfile.redFlags.map((r) => `- ${r}`).join("\n") : "- Generic corporate phrasing, empty hype.",
    "Example hooks in this voice:",
    voiceProfile.exampleHooks.length ? voiceProfile.exampleHooks.map((r) => `- ${r}`).join("\n") : "- (none yet)",
  ].join("\n");

  const refinementSection =
    priorVariations && priorVariations.length
      ? [
          "The user already saw these variations and wasn't fully satisfied:",
          priorVariations.map((v) => `- [${v.hookPattern}] ${v.text}`).join("\n"),
          `Their feedback: "${refinementComment ?? ""}"`,
          "Generate new variations that address this feedback directly.",
        ].join("\n\n")
      : "";

  return [
    "You are drafting X (Twitter) posts for the user described below. Return 3-4 distinct post variations for the idea given, each drawn from a DIFFERENT hook pattern from the menu below. Do not just vary tone — vary the actual structural approach.",
    "",
    "Hook pattern menu:",
    patternMenu,
    "",
    toneOverride ? `The user specifically requested this pattern/tone be used for at least one variation: ${toneOverride}` : "",
    "",
    "User voice profile:",
    voiceSection,
    "",
    refinementSection,
    "",
    `Idea: "${idea}"`,
    "",
    'Respond with ONLY a JSON array, no prose, no markdown fences, in this exact shape:',
    '[{"text": "...", "hookPattern": "contrarian"}, ...]',
    "Each \"text\" must be a complete, ready-to-post X post (not a template), matching the voice profile and under 280 characters unless the idea genuinely requires more room (max 2000 characters).",
  ]
    .filter((line) => line !== "")
    .join("\n");
}
