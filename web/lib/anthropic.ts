import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export type Variation = { text: string; hookPattern: string };

export async function generateVariations(prompt: string): Promise<Variation[]> {
  console.log(`[generate] prompt →\n${prompt}\n[generate] end of prompt`);
  const response = await client.messages.create({
    model: "claude-sonnet-5",
    max_tokens: 2048,
    messages: [{ role: "user", content: prompt }],
  });

  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") {
    throw new Error("No text content returned from Anthropic API");
  }

  const parsed = JSON.parse(block.text);
  if (!Array.isArray(parsed)) {
    throw new Error("Expected a JSON array of variations");
  }
  return parsed as Variation[];
}
