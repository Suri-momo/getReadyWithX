import { NextRequest, NextResponse } from "next/server";
import { buildGeneratePrompt, type VoiceProfileData, type PriorVariation } from "@/lib/hookPatterns";
import { generateVariations } from "@/lib/anthropic";

const DEFAULT_VOICE_PROFILE: VoiceProfileData = { positioning: "", voiceRules: [], redFlags: [], exampleHooks: [] };

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const { idea, toneOverride, priorVariations, refinementComment } = body as {
    idea: string;
    toneOverride?: string;
    priorVariations?: PriorVariation[];
    refinementComment?: string;
  };

  if (!idea || typeof idea !== "string") {
    return NextResponse.json({ error: "idea is required" }, { status: 400 });
  }

  const prompt = buildGeneratePrompt({
    idea,
    voiceProfile: DEFAULT_VOICE_PROFILE,
    toneOverride,
    priorVariations,
    refinementComment,
  });

  try {
    const variations = await generateVariations(prompt);
    return NextResponse.json({ variations });
  } catch {
    return NextResponse.json({ error: "Generation failed, please retry" }, { status: 502 });
  }
}
