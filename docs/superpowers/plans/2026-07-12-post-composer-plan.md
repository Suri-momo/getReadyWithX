# Post Composer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the v1 post composer — a chat-thread web app that turns a rough idea into several Twitter-native phrased variations, learns your voice, and publishes to X (with a clipboard fallback).

**Architecture:** Two services in one repo. `web/` is a Next.js (App Router) app on Vercel handling the chat UI, generation, history (Postgres/Neon), and the X OAuth login gate. `bridge/` is a small persistent Node/Express service (Railway or Fly.io) that shells out to the `xurl` CLI to hold the cached X OAuth session and perform the actual authenticated post, since Vercel's stateless functions can't host that long-lived session.

**Tech Stack:** Next.js (TypeScript, App Router, Tailwind), Drizzle ORM + Neon Postgres, `@anthropic-ai/sdk` (model `claude-sonnet-5`), Auth.js v5 (`next-auth@beta`) with the Twitter/X OAuth2 provider, Express + `xurl` CLI for the bridge service, Vitest for the pure-logic unit tests called out below.

**Build order:** vertical slice (generation only) → persistence/history → access control → voice profile → bridge/publish → deployment. This matches the spec's stated testing approach: automated unit tests only for pure logic (prompt building, request building); everything that touches the Anthropic API, Postgres, X's API, or the browser is verified manually against a real dev server, per `docs/superpowers/specs/2026-07-12-post-composer-design.md`.

---

## Phase 1: Vertical slice — idea → variations

No database, no auth, no publish yet. The goal is to validate that hook-pattern-driven generation actually produces good variations before investing in anything else.

### Task 1: Scaffold the Next.js app

**Files:**
- Create: `web/` (via `create-next-app`)
- Modify: `.gitignore` (repo root, already has `node_modules/`, `.next/`, `.env*` — no change needed, they match at any depth)

- [ ] **Step 1: Scaffold**

Run from the repo root:

```bash
npx create-next-app@latest web --typescript --tailwind --app --no-src-dir --import-alias "@/*" --eslint
```

- [ ] **Step 2: Install core dependencies**

```bash
cd web
npm install @anthropic-ai/sdk
npm install -D vitest
```

- [ ] **Step 3: Add a test script**

Modify `web/package.json` `"scripts"` to add:

```json
"test": "vitest run"
```

- [ ] **Step 4: Verify the app boots**

```bash
npm run dev
```

Expected: dev server starts on `http://localhost:3000` with the default Next.js starter page. Stop the server (Ctrl-C) once confirmed.

- [ ] **Step 5: Commit**

```bash
git add web/
git commit -m "chore: scaffold Next.js app"
```

---

### Task 2: Hook pattern library + prompt builder (TDD)

This is the core piece of generation logic — a pure function, so it gets real unit tests.

**Files:**
- Create: `web/lib/hookPatterns.ts`
- Test: `web/lib/hookPatterns.test.ts`

- [ ] **Step 1: Write the failing tests**

```typescript
// web/lib/hookPatterns.test.ts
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
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
cd web && npm run test
```

Expected: FAIL — `Cannot find module './hookPatterns'`.

- [ ] **Step 3: Implement**

```typescript
// web/lib/hookPatterns.ts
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
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
cd web && npm run test
```

Expected: PASS — all 6 tests green.

- [ ] **Step 5: Commit**

```bash
git add web/lib/hookPatterns.ts web/lib/hookPatterns.test.ts
git commit -m "feat: add hook pattern library and prompt builder"
```

---

### Task 3: Anthropic client + `/api/generate` route

**Files:**
- Create: `web/lib/anthropic.ts`
- Create: `web/app/api/generate/route.ts`

- [ ] **Step 1: Implement the Anthropic client wrapper**

```typescript
// web/lib/anthropic.ts
import Anthropic from "@anthropic-ai/sdk";

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export type Variation = { text: string; hookPattern: string };

export async function generateVariations(prompt: string): Promise<Variation[]> {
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
```

- [ ] **Step 2: Implement the route**

```typescript
// web/app/api/generate/route.ts
import { NextRequest, NextResponse } from "next/server";
import { buildGeneratePrompt, type VoiceProfileData, type PriorVariation } from "@/lib/hookPatterns";
import { generateVariations } from "@/lib/anthropic";

const DEFAULT_VOICE_PROFILE: VoiceProfileData = { positioning: "", voiceRules: [], redFlags: [], exampleHooks: [] };

export async function POST(req: NextRequest) {
  const body = await req.json();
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
```

- [ ] **Step 3: Add your API key and verify manually**

Add to `web/.env.local` (create if missing):

```
ANTHROPIC_API_KEY=sk-ant-...
```

```bash
cd web && npm run dev
```

In a second terminal:

```bash
curl -X POST http://localhost:3000/api/generate \
  -H "Content-Type: application/json" \
  -d '{"idea": "just shipped a feature that took way longer than expected"}'
```

Expected: JSON response with a `variations` array of 3-4 objects, each with distinct `hookPattern` values and `text` under ~280 characters.

- [ ] **Step 4: Commit**

```bash
git add web/lib/anthropic.ts web/app/api/generate/
git commit -m "feat: add /api/generate route"
```

---

### Task 4: Chat UI

**Files:**
- Create: `web/components/VariationCard.tsx`
- Create: `web/components/IdeaComposer.tsx`
- Modify: `web/app/page.tsx`

- [ ] **Step 1: Implement `VariationCard`**

```tsx
// web/components/VariationCard.tsx
"use client";

type Props = {
  text: string;
  hookPattern: string;
  onChoose: (text: string) => void;
};

export function VariationCard({ text, hookPattern, onChoose }: Props) {
  return (
    <div className="rounded border border-gray-300 p-3 mb-2">
      <div className="text-xs uppercase text-gray-500 mb-1">{hookPattern}</div>
      <div className="mb-2 whitespace-pre-wrap">{text}</div>
      <button className="text-sm bg-black text-white px-3 py-1 rounded" onClick={() => onChoose(text)}>
        Use this
      </button>
    </div>
  );
}
```

- [ ] **Step 2: Implement `IdeaComposer`**

```tsx
// web/components/IdeaComposer.tsx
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
```

- [ ] **Step 3: Wire into the home page**

```tsx
// web/app/page.tsx
import { IdeaComposer } from "@/components/IdeaComposer";

export default function Home() {
  return <IdeaComposer />;
}
```

- [ ] **Step 4: Manual verification**

```bash
cd web && npm run dev
```

Open `http://localhost:3000`. Type an idea, click Generate, confirm 3-4 distinct variations render with different hook-pattern labels. Click "Use this" on one, confirm it appears editable at the bottom. Type a refinement comment and click Refine, confirm new variations appear.

- [ ] **Step 5: Commit**

```bash
git add web/components/ web/app/page.tsx
git commit -m "feat: add chat-thread composer UI"
```

---

## Phase 2: Persistence

Add Postgres (Neon) so ideas, variations, and chosen drafts survive across sessions, per the spec's `conversations`/`messages` data model.

### Task 5: Neon setup + Drizzle schema

**Files:**
- Create: `web/lib/db/schema.ts`
- Create: `web/lib/db/client.ts`
- Create: `web/drizzle.config.ts`
- Modify: `web/.env.local`, `web/.env.example`

- [ ] **Step 1: Create a Neon project**

Sign up / log in at Neon, create a project, and copy the pooled connection string (starts with `postgresql://`).

- [ ] **Step 2: Install dependencies**

```bash
cd web
npm install drizzle-orm @neondatabase/serverless
npm install -D drizzle-kit
```

- [ ] **Step 3: Add the connection string**

```
# web/.env.local
DATABASE_URL=postgresql://...
```

```
# web/.env.example
ANTHROPIC_API_KEY=
DATABASE_URL=
```

- [ ] **Step 4: Define the schema**

```typescript
// web/lib/db/schema.ts
import { pgTable, serial, integer, text, timestamp, jsonb, varchar } from "drizzle-orm/pg-core";

export const conversations = pgTable("conversations", {
  id: serial("id").primaryKey(),
  title: text("title").notNull().default(""),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  conversationId: integer("conversation_id").notNull().references(() => conversations.id),
  ideaText: text("idea_text").notNull(),
  generatedVariations: jsonb("generated_variations").notNull(),
  chosenVariation: text("chosen_variation"),
  finalText: text("final_text"),
  publishStatus: varchar("publish_status", { length: 20 }).notNull().default("draft"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const voiceProfile = pgTable("voice_profile", {
  id: serial("id").primaryKey(),
  positioning: text("positioning").notNull().default(""),
  voiceRules: jsonb("voice_rules").notNull().default([]),
  redFlags: jsonb("red_flags").notNull().default([]),
  exampleHooks: jsonb("example_hooks").notNull().default([]),
  lastRefreshedAt: timestamp("last_refreshed_at"),
});

export const voiceExamples = pgTable("voice_examples", {
  id: serial("id").primaryKey(),
  text: text("text").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
```

- [ ] **Step 5: Set up the Drizzle client**

```typescript
// web/lib/db/client.ts
import { drizzle } from "drizzle-orm/neon-http";
import { neon } from "@neondatabase/serverless";
import * as schema from "./schema";

const sql = neon(process.env.DATABASE_URL!);
export const db = drizzle(sql, { schema });
```

```typescript
// web/drizzle.config.ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
```

- [ ] **Step 6: Generate and push the migration**

```bash
cd web
npx drizzle-kit generate
npx drizzle-kit push
```

Expected: tables `conversations`, `messages`, `voice_profile`, `voice_examples` created in Neon (verify in the Neon console's table view).

- [ ] **Step 7: Commit**

```bash
git add web/lib/db/ web/drizzle.config.ts web/.env.example web/drizzle/
git commit -m "feat: add Postgres schema via Drizzle"
```

---

### Task 6: Persist conversations and messages

**Files:**
- Modify: `web/app/app/api/generate/route.ts` (path: `web/app/api/generate/route.ts`)
- Create: `web/app/api/messages/[id]/choose/route.ts`
- Modify: `web/components/IdeaComposer.tsx`

- [ ] **Step 1: Update the generate route to persist**

```typescript
// web/app/api/generate/route.ts
import { NextRequest, NextResponse } from "next/server";
import { buildGeneratePrompt, type VoiceProfileData, type PriorVariation } from "@/lib/hookPatterns";
import { generateVariations } from "@/lib/anthropic";
import { db } from "@/lib/db/client";
import { conversations, messages } from "@/lib/db/schema";

const DEFAULT_VOICE_PROFILE: VoiceProfileData = { positioning: "", voiceRules: [], redFlags: [], exampleHooks: [] };

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { idea, conversationId, toneOverride, priorVariations, refinementComment } = body as {
    idea: string;
    conversationId?: number;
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

  let variations;
  try {
    variations = await generateVariations(prompt);
  } catch {
    return NextResponse.json({ error: "Generation failed, please retry" }, { status: 502 });
  }

  let convId = conversationId;
  if (!convId) {
    const [conv] = await db.insert(conversations).values({ title: idea.slice(0, 60) }).returning();
    convId = conv.id;
  }

  const [message] = await db
    .insert(messages)
    .values({ conversationId: convId, ideaText: idea, generatedVariations: variations, publishStatus: "draft" })
    .returning();

  return NextResponse.json({ conversationId: convId, messageId: message.id, variations });
}
```

- [ ] **Step 2: Add the choose-variation route**

```typescript
// web/app/api/messages/[id]/choose/route.ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { messages } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const { finalText } = await req.json();
  if (!finalText || typeof finalText !== "string") {
    return NextResponse.json({ error: "finalText is required" }, { status: 400 });
  }
  await db.update(messages).set({ chosenVariation: finalText, finalText }).where(eq(messages.id, Number(params.id)));
  return NextResponse.json({ ok: true });
}
```

- [ ] **Step 3: Wire persistence into the UI**

Modify `web/components/IdeaComposer.tsx`: track `conversationId` and `messageId` returned from `/api/generate`, pass `conversationId` on refinement calls, and call the choose route when a variation is picked.

```tsx
// web/components/IdeaComposer.tsx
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
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messageId, setMessageId] = useState<number | null>(null);

  async function generate(refinementComment?: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idea,
          conversationId: conversationId ?? undefined,
          priorVariations: refinementComment ? variations : undefined,
          refinementComment,
        }),
      });
      if (!res.ok) throw new Error("Generation failed");
      const data = await res.json();
      setVariations(data.variations);
      setConversationId(data.conversationId);
      setMessageId(data.messageId);
      setChosen(null);
    } catch {
      setError("Couldn't generate right now.");
    } finally {
      setLoading(false);
    }
  }

  async function choose(text: string) {
    setChosen(text);
    if (messageId) {
      await fetch(`/api/messages/${messageId}/choose`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ finalText: text }),
      });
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
        <VariationCard key={i} text={v.text} hookPattern={v.hookPattern} onChoose={choose} />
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
```

- [ ] **Step 4: Manual verification**

Restart dev server, generate an idea, pick a variation, then check the Neon console — confirm rows exist in `conversations` and `messages` with `chosen_variation` and `final_text` populated.

- [ ] **Step 5: Commit**

```bash
git add web/app/api/generate/route.ts web/app/api/messages/ web/components/IdeaComposer.tsx
git commit -m "feat: persist conversations and messages"
```

---

### Task 7: History page

**Files:**
- Create: `web/app/history/page.tsx`
- Create: `web/app/api/conversations/[id]/route.ts`
- Modify: `web/components/IdeaComposer.tsx`
- Modify: `web/app/page.tsx`

- [ ] **Step 1: History list page**

```tsx
// web/app/history/page.tsx
import { db } from "@/lib/db/client";
import { conversations } from "@/lib/db/schema";
import { desc } from "drizzle-orm";
import Link from "next/link";

export default async function HistoryPage() {
  const rows = await db.select().from(conversations).orderBy(desc(conversations.createdAt));
  return (
    <div className="max-w-xl mx-auto p-4">
      <h1 className="text-xl font-semibold mb-4">History</h1>
      <ul>
        {rows.map((c) => (
          <li key={c.id} className="mb-2">
            <Link className="underline" href={`/?conversationId=${c.id}`}>
              {c.title || `Conversation #${c.id}`}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

- [ ] **Step 2: Route to load a conversation's messages**

```typescript
// web/app/api/conversations/[id]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { messages } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const rows = await db.select().from(messages).where(eq(messages.conversationId, Number(params.id)));
  return NextResponse.json({ messages: rows });
}
```

- [ ] **Step 3: Load prior conversation on open**

Modify `web/components/IdeaComposer.tsx`: read `conversationId` from the URL search params on mount (`useSearchParams` from `next/navigation`), and if present, `fetch` `/api/conversations/${id}` and seed `conversationId`, `messageId` (latest message), `variations`, and `chosen` from the most recent message so the thread continues where it left off.

```tsx
// Addition inside IdeaComposer, near the top of the component body:
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
// ...
const searchParams = useSearchParams();

useEffect(() => {
  const idParam = searchParams.get("conversationId");
  if (!idParam) return;
  fetch(`/api/conversations/${idParam}`)
    .then((r) => r.json())
    .then((data) => {
      const latest = data.messages[data.messages.length - 1];
      if (!latest) return;
      setConversationId(Number(idParam));
      setMessageId(latest.id);
      setVariations(latest.generatedVariations);
      if (latest.finalText) setChosen(latest.finalText);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, []);
```

- [ ] **Step 4: Wrap the composer in a Suspense boundary**

`useSearchParams` requires a Suspense boundary around any component that calls it, or `next build` will fail static generation for the page. Update the home page:

```tsx
// web/app/page.tsx
import { Suspense } from "react";
import { IdeaComposer } from "@/components/IdeaComposer";

export default function Home() {
  return (
    <Suspense fallback={null}>
      <IdeaComposer />
    </Suspense>
  );
}
```

- [ ] **Step 5: Manual verification**

Generate a draft, note the URL doesn't need to change for this to work — visit `/history`, confirm the conversation is listed, click it, confirm the composer reloads with the prior variations and chosen draft. Then run `cd web && npm run build` and confirm it completes without the "useSearchParams should be wrapped in a suspense boundary" error.

- [ ] **Step 6: Commit**

```bash
git add web/app/history/ web/app/api/conversations/ web/components/IdeaComposer.tsx web/app/page.tsx
git commit -m "feat: add history page and conversation reload"
```

---

## Phase 3: Access control

Gate the whole app behind X OAuth so only your account can log in, per the spec.

### Task 8: X OAuth login gate

**Files:**
- Create: `web/lib/auth.ts`
- Create: `web/app/api/auth/[...nextauth]/route.ts`
- Create: `web/middleware.ts`
- Modify: `web/.env.local`, `web/.env.example`

- [ ] **Step 1: Install Auth.js**

```bash
cd web && npm install next-auth@beta
```

- [ ] **Step 2: Register an X (Twitter) OAuth 2.0 app**

In the X Developer portal, create an app, enable OAuth 2.0, set the callback URL to `http://localhost:3000/api/auth/callback/twitter` for local dev (add the production URL later in Task 20). Copy the Client ID and Client Secret. Also note your own numeric X user ID (available via the X developer portal or by calling `xurl -X GET /2/users/me` once Task 16 sets up `xurl`).

- [ ] **Step 3: Add env vars**

```
# web/.env.local (add)
AUTH_SECRET=<run: openssl rand -base64 33>
AUTH_TWITTER_ID=<client id>
AUTH_TWITTER_SECRET=<client secret>
ALLOWED_X_USER_ID=<your numeric X user id>
```

```
# web/.env.example (add)
AUTH_SECRET=
AUTH_TWITTER_ID=
AUTH_TWITTER_SECRET=
ALLOWED_X_USER_ID=
```

- [ ] **Step 4: Configure Auth.js**

```typescript
// web/lib/auth.ts
import NextAuth from "next-auth";
import Twitter from "next-auth/providers/twitter";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Twitter({
      clientId: process.env.AUTH_TWITTER_ID!,
      clientSecret: process.env.AUTH_TWITTER_SECRET!,
    }),
  ],
  callbacks: {
    async signIn({ profile }) {
      return profile?.id === process.env.ALLOWED_X_USER_ID;
    },
  },
});
```

```typescript
// web/app/api/auth/[...nextauth]/route.ts
import { handlers } from "@/lib/auth";

export const { GET, POST } = handlers;
```

- [ ] **Step 5: Protect all routes with middleware**

```typescript
// web/middleware.ts
export { auth as middleware } from "@/lib/auth";

export const config = {
  matcher: ["/((?!api/auth|_next/static|_next/image|favicon.ico).*)"],
};
```

- [ ] **Step 6: Manual verification**

```bash
cd web && npm run dev
```

Visit `http://localhost:3000` in an incognito window — confirm you're redirected to a sign-in page. Sign in with the allowed X account — confirm access to the composer. Sign in (or attempt) with a different account if possible — confirm access is denied.

- [ ] **Step 7: Commit**

```bash
git add web/lib/auth.ts web/app/api/auth/ web/middleware.ts web/.env.example
git commit -m "feat: add X OAuth login gate"
```

---

## Phase 4: Voice profile

Replace the `DEFAULT_VOICE_PROFILE` stub with a real, structured profile blended from auto-pulled posts and manual examples.

### Task 9: Voice profile read/write helpers

**Files:**
- Create: `web/lib/voiceProfile.ts`
- Modify: `web/app/api/generate/route.ts`

- [ ] **Step 1: Implement the helpers**

```typescript
// web/lib/voiceProfile.ts
import { db } from "./db/client";
import { voiceProfile as voiceProfileTable } from "./db/schema";
import type { VoiceProfileData } from "./hookPatterns";

export const DEFAULT_VOICE_PROFILE: VoiceProfileData = { positioning: "", voiceRules: [], redFlags: [], exampleHooks: [] };

export async function getVoiceProfile(): Promise<VoiceProfileData> {
  const rows = await db.select().from(voiceProfileTable).limit(1);
  if (rows.length === 0) return DEFAULT_VOICE_PROFILE;
  const row = rows[0];
  return {
    positioning: row.positioning,
    voiceRules: row.voiceRules as string[],
    redFlags: row.redFlags as string[],
    exampleHooks: row.exampleHooks as string[],
  };
}
```

- [ ] **Step 2: Wire into the generate route**

Modify `web/app/api/generate/route.ts`: replace the `DEFAULT_VOICE_PROFILE` constant usage with a call to `getVoiceProfile()`:

```typescript
// web/app/api/generate/route.ts (relevant change)
import { getVoiceProfile } from "@/lib/voiceProfile";
// remove the local DEFAULT_VOICE_PROFILE constant and its import of VoiceProfileData if unused elsewhere in this file
// ...
export async function POST(req: NextRequest) {
  // ... existing idea/conversationId/toneOverride/priorVariations/refinementComment destructuring ...

  const voiceProfile = await getVoiceProfile();
  const prompt = buildGeneratePrompt({ idea, voiceProfile, toneOverride, priorVariations, refinementComment });
  // ... rest unchanged
}
```

- [ ] **Step 3: Manual verification**

With no `voice_profile` row yet, confirm generation still works (falls back to `DEFAULT_VOICE_PROFILE`).

- [ ] **Step 4: Commit**

```bash
git add web/lib/voiceProfile.ts web/app/api/generate/route.ts
git commit -m "feat: read voice profile from DB in generate route"
```

---

### Task 10: Auto-pull posts + summarize into a voice profile

**Files:**
- Create: `web/lib/xReadClient.ts`
- Modify: `web/lib/voiceProfile.ts`
- Create: `web/app/api/voice/refresh/route.ts`
- Modify: `web/.env.local`, `web/.env.example`

- [ ] **Step 1: Get an X app-only bearer token**

In the X Developer portal, generate an App-only Bearer Token for your app (read-only, no OAuth bridge needed for this).

```
# web/.env.local (add)
X_BEARER_TOKEN=...
```

```
# web/.env.example (add)
X_BEARER_TOKEN=
```

- [ ] **Step 2: Implement the read client**

```typescript
// web/lib/xReadClient.ts
export async function fetchRecentPosts(userId: string, count = 20): Promise<string[]> {
  const res = await fetch(`https://api.x.com/2/users/${userId}/tweets?max_results=${count}&exclude=retweets,replies`, {
    headers: { Authorization: `Bearer ${process.env.X_BEARER_TOKEN}` },
  });
  if (!res.ok) throw new Error(`X API error: ${res.status}`);
  const data = await res.json();
  return (data.data ?? []).map((t: { text: string }) => t.text);
}
```

- [ ] **Step 3: Add summarization + refresh to voiceProfile.ts**

```typescript
// web/lib/voiceProfile.ts (additions)
import Anthropic from "@anthropic-ai/sdk";
import { fetchRecentPosts } from "./xReadClient";

const anthropicClient = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function summarizeVoiceProfile(posts: string[]): Promise<VoiceProfileData> {
  const prompt = [
    "Analyze these X posts and extract a structured voice profile. Respond with ONLY JSON in this shape:",
    '{"positioning": "...", "voiceRules": ["..."], "redFlags": ["..."], "exampleHooks": ["..."]}',
    "",
    "Posts:",
    posts.map((p) => `- ${p}`).join("\n"),
  ].join("\n");

  const response = await anthropicClient.messages.create({
    model: "claude-sonnet-5",
    max_tokens: 1024,
    messages: [{ role: "user", content: prompt }],
  });
  const block = response.content.find((b) => b.type === "text");
  if (!block || block.type !== "text") throw new Error("No text content returned");
  return JSON.parse(block.text) as VoiceProfileData;
}

export async function refreshVoiceProfile(userId: string, manualExamples: string[]): Promise<VoiceProfileData> {
  const autoPulled = await fetchRecentPosts(userId);
  const profile = await summarizeVoiceProfile([...autoPulled, ...manualExamples]);

  await db.delete(voiceProfileTable);
  await db.insert(voiceProfileTable).values({
    positioning: profile.positioning,
    voiceRules: profile.voiceRules,
    redFlags: profile.redFlags,
    exampleHooks: profile.exampleHooks,
    lastRefreshedAt: new Date(),
  });

  return profile;
}
```

- [ ] **Step 4: Add the refresh route**

```typescript
// web/app/api/voice/refresh/route.ts
import { NextResponse } from "next/server";
import { refreshVoiceProfile } from "@/lib/voiceProfile";
import { db } from "@/lib/db/client";
import { voiceExamples } from "@/lib/db/schema";

export async function POST() {
  const examples = await db.select().from(voiceExamples);
  try {
    const profile = await refreshVoiceProfile(process.env.ALLOWED_X_USER_ID!, examples.map((e) => e.text));
    return NextResponse.json({ profile });
  } catch (err) {
    return NextResponse.json({ error: "Voice refresh failed", detail: String(err) }, { status: 502 });
  }
}
```

- [ ] **Step 5: Manual verification**

```bash
curl -X POST http://localhost:3000/api/voice/refresh
```

Expected: JSON with a populated `profile`. Check Neon — confirm the `voice_profile` table has exactly one row with the new data and `last_refreshed_at` set. Generate a new idea and confirm the output style shifts to reflect the profile.

- [ ] **Step 6: Commit**

```bash
git add web/lib/xReadClient.ts web/lib/voiceProfile.ts web/app/api/voice/refresh/ web/.env.example
git commit -m "feat: auto-pull posts and summarize voice profile"
```

---

### Task 11: Manual voice examples

**Files:**
- Create: `web/app/api/voice/examples/route.ts`
- Create: `web/app/voice/page.tsx`

- [ ] **Step 1: CRUD route for examples**

```typescript
// web/app/api/voice/examples/route.ts
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db/client";
import { voiceExamples } from "@/lib/db/schema";

export async function GET() {
  const examples = await db.select().from(voiceExamples);
  return NextResponse.json({ examples });
}

export async function POST(req: NextRequest) {
  const { text } = await req.json();
  if (!text || typeof text !== "string") {
    return NextResponse.json({ error: "text is required" }, { status: 400 });
  }
  const [example] = await db.insert(voiceExamples).values({ text }).returning();
  return NextResponse.json({ example });
}
```

- [ ] **Step 2: Simple management page**

```tsx
// web/app/voice/page.tsx
"use client";
import { useEffect, useState } from "react";

export default function VoicePage() {
  const [examples, setExamples] = useState<{ id: number; text: string }[]>([]);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    fetch("/api/voice/examples")
      .then((r) => r.json())
      .then((d) => setExamples(d.examples));
  }, []);

  async function add() {
    const res = await fetch("/api/voice/examples", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: draft }),
    });
    const { example } = await res.json();
    setExamples((prev) => [...prev, example]);
    setDraft("");
  }

  return (
    <div className="max-w-xl mx-auto p-4">
      <h1 className="text-xl font-semibold mb-4">Voice examples</h1>
      <textarea className="w-full border rounded p-2 mb-2" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button className="bg-black text-white px-4 py-2 rounded mb-4 disabled:opacity-50" onClick={add} disabled={!draft.trim()}>
        Add example
      </button>
      <ul>
        {examples.map((e) => (
          <li key={e.id} className="mb-2 border-b pb-2">
            {e.text}
          </li>
        ))}
      </ul>
      <button className="mt-4 bg-gray-800 text-white px-4 py-2 rounded" onClick={() => fetch("/api/voice/refresh", { method: "POST" })}>
        Refresh voice profile now
      </button>
    </div>
  );
}
```

- [ ] **Step 3: Manual verification**

Visit `/voice`, add an example tweet, confirm it appears in the list. Click "Refresh voice profile now," confirm the request succeeds (check network tab or Neon).

- [ ] **Step 4: Commit**

```bash
git add web/app/api/voice/examples/ web/app/voice/
git commit -m "feat: add manual voice examples page"
```

---

## Phase 5: Bridge service + publish

### Task 12: Scaffold the bridge service and authenticate `xurl`

**Files:**
- Create: `bridge/package.json`, `bridge/tsconfig.json`
- Modify: `.gitignore` (repo root)

- [ ] **Step 1: Scaffold**

```bash
mkdir -p bridge/src
cd bridge
npm init -y
npm install express
npm install -D typescript tsx @types/express @types/node vitest
npx tsc --init
```

- [ ] **Step 2: Add scripts to `bridge/package.json`**

```json
"scripts": {
  "dev": "tsx watch src/server.ts",
  "build": "tsc",
  "start": "node dist/server.js",
  "test": "vitest run"
}
```

- [ ] **Step 3: Add `dist/` to the repo's gitignore**

```
# repo root .gitignore (add line)
dist/
```

- [ ] **Step 4: Install and authenticate `xurl` locally**

```bash
npm install -g @xdevplatform/xurl
xurl auth apps add composer-bridge --client-id YOUR_CLIENT_ID --client-secret YOUR_CLIENT_SECRET
xurl auth oauth2 --app composer-bridge
```

This opens a browser for you to authorize as your own X account. Confirm success:

```bash
xurl -X GET /2/users/me
```

Expected: JSON with your account's `id` and `username`. Note the config file path `xurl` reports or writes to (typically under your home directory, e.g. `~/.xurl` or `~/.config/xurl` — check with `find ~ -iname '*xurl*' -newer /tmp -maxdepth 4 2>/dev/null` right after running the auth command) — this path needs to be on a persistent volume once deployed in Task 21, or the bridge will lose auth on every restart.

- [ ] **Step 5: Commit**

```bash
git add bridge/package.json bridge/tsconfig.json .gitignore
git commit -m "chore: scaffold bridge service"
```

---

### Task 13: `/post` endpoint (TDD for the pure arg-building logic)

**Files:**
- Create: `bridge/src/postHandler.ts`
- Test: `bridge/src/postHandler.test.ts`
- Create: `bridge/src/server.ts`
- Create: `bridge/.env.example`

- [ ] **Step 1: Write the failing test**

```typescript
// bridge/src/postHandler.test.ts
import { describe, it, expect } from "vitest";
import { buildPostArgs } from "./postHandler";

describe("buildPostArgs", () => {
  it("builds xurl args with JSON-encoded text", () => {
    const args = buildPostArgs("hello world");
    expect(args).toEqual(["-X", "POST", "/2/tweets", "-d", JSON.stringify({ text: "hello world" })]);
  });

  it("safely encodes special characters without shell interpretation", () => {
    const args = buildPostArgs('say "hi" & bye; rm -rf /');
    expect(JSON.parse(args[4])).toEqual({ text: 'say "hi" & bye; rm -rf /' });
  });
});
```

- [ ] **Step 2: Run to verify it fails**

```bash
cd bridge && npm run test
```

Expected: FAIL — `Cannot find module './postHandler'`.

- [ ] **Step 3: Implement**

```typescript
// bridge/src/postHandler.ts
export function buildPostArgs(text: string): string[] {
  return ["-X", "POST", "/2/tweets", "-d", JSON.stringify({ text })];
}
```

- [ ] **Step 4: Run to verify it passes**

```bash
cd bridge && npm run test
```

Expected: PASS.

- [ ] **Step 5: Wire it into the Express server**

```typescript
// bridge/src/server.ts
import express from "express";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { buildPostArgs } from "./postHandler";

const execFileAsync = promisify(execFile);
const app = express();
app.use(express.json());

app.use((req, res, next) => {
  if (req.header("x-bridge-secret") !== process.env.BRIDGE_SHARED_SECRET) {
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
});

app.post("/post", async (req, res) => {
  const { text } = req.body as { text?: string };
  if (!text) return res.status(400).json({ error: "text is required" });

  try {
    const { stdout } = await execFileAsync("xurl", buildPostArgs(text));
    res.json({ ok: true, result: JSON.parse(stdout) });
  } catch (err) {
    res.status(502).json({ ok: false, error: String(err) });
  }
});

app.get("/health", (_req, res) => res.json({ ok: true }));

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => console.log(`bridge listening on ${port}`));
```

```
# bridge/.env.example
BRIDGE_SHARED_SECRET=
PORT=3001
```

- [ ] **Step 6: Manual verification**

```bash
cd bridge
echo "BRIDGE_SHARED_SECRET=devsecret" > .env
npm run dev
```

In another terminal:

```bash
curl -X POST http://localhost:3001/post \
  -H "Content-Type: application/json" \
  -H "x-bridge-secret: devsecret" \
  -d '{"text": "test post from bridge service — will delete"}'
```

Expected: `{"ok":true,"result":{...}}` with the created tweet's data. Verify the post appears on your X account, then delete it manually. Also confirm a request with a wrong/missing `x-bridge-secret` header gets a 401.

- [ ] **Step 7: Commit**

```bash
git add bridge/src/ bridge/.env.example
git commit -m "feat: add bridge /post endpoint"
```

---

### Task 14: `/api/publish` route + publish UI

**Files:**
- Create: `web/lib/bridgeClient.ts`
- Create: `web/app/api/publish/route.ts`
- Modify: `web/components/IdeaComposer.tsx`
- Modify: `web/.env.local`, `web/.env.example`

- [ ] **Step 1: Add bridge env vars**

```
# web/.env.local (add)
BRIDGE_URL=http://localhost:3001
BRIDGE_SHARED_SECRET=devsecret
```

```
# web/.env.example (add)
BRIDGE_URL=
BRIDGE_SHARED_SECRET=
```

- [ ] **Step 2: Implement the bridge client**

```typescript
// web/lib/bridgeClient.ts
export async function publishToX(text: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const res = await fetch(`${process.env.BRIDGE_URL}/post`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-bridge-secret": process.env.BRIDGE_SHARED_SECRET! },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return { ok: false, reason: `bridge returned ${res.status}` };
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: String(err) };
  }
}
```

- [ ] **Step 3: Implement the publish route**

```typescript
// web/app/api/publish/route.ts
import { NextRequest, NextResponse } from "next/server";
import { publishToX } from "@/lib/bridgeClient";
import { db } from "@/lib/db/client";
import { messages } from "@/lib/db/schema";
import { eq } from "drizzle-orm";

export async function POST(req: NextRequest) {
  const { messageId, text } = await req.json();
  if (!messageId || !text) {
    return NextResponse.json({ error: "messageId and text are required" }, { status: 400 });
  }

  const result = await publishToX(text);

  await db
    .update(messages)
    .set({ publishStatus: result.ok ? "posted" : "draft", finalText: text })
    .where(eq(messages.id, Number(messageId)));

  if (!result.ok) {
    return NextResponse.json({ published: false, reason: result.reason, text });
  }
  return NextResponse.json({ published: true });
}
```

- [ ] **Step 4: Add Post/Copy buttons to the UI**

Modify `web/components/IdeaComposer.tsx`: add publish state and buttons in the "Chosen draft" block:

```tsx
// Additions inside IdeaComposer:
const [publishResult, setPublishResult] = useState<string | null>(null);

async function publish() {
  if (!chosen || !messageId) return;
  const res = await fetch("/api/publish", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messageId, text: chosen }),
  });
  const data = await res.json();
  if (data.published) {
    setPublishResult("Posted!");
  } else {
    setPublishResult("Couldn't post — copy it instead.");
  }
}

async function copy() {
  if (!chosen) return;
  await navigator.clipboard.writeText(chosen);
  setPublishResult("Copied to clipboard.");
}
```

```tsx
// Replace the existing "chosen" block's closing content with:
{chosen && (
  <div className="mt-6 p-3 border-t">
    <div className="font-semibold mb-1">Chosen draft:</div>
    <textarea className="w-full border rounded p-2 mb-2" value={chosen} onChange={(e) => setChosen(e.target.value)} />
    <div className="flex gap-2">
      <button className="bg-black text-white px-4 py-2 rounded" onClick={publish}>
        Post
      </button>
      <button className="bg-gray-200 px-4 py-2 rounded" onClick={copy}>
        Copy
      </button>
    </div>
    {publishResult && <div className="mt-2 text-sm text-gray-600">{publishResult}</div>}
  </div>
)}
```

- [ ] **Step 5: Manual verification**

With the bridge service running locally (`cd bridge && npm run dev`) and web dev server running, generate a draft, choose it, click Post — confirm it publishes and `publishResult` shows "Posted!". Check Neon — `publish_status` on that message should be `posted`. Stop the bridge service, try publishing again — confirm it falls back to the "couldn't post" message rather than crashing, and Copy still works.

- [ ] **Step 6: Commit**

```bash
git add web/lib/bridgeClient.ts web/app/api/publish/ web/components/IdeaComposer.tsx web/.env.example
git commit -m "feat: add publish flow with clipboard fallback"
```

---

## Phase 6: Deployment

### Task 15: Deploy the web app to Vercel

**Files:** None (deployment configuration, no code changes)

- [ ] **Step 1: Push the repo to a GitHub remote** (create one if you don't have it yet, then `git remote add origin <url> && git push -u origin master`)

- [ ] **Step 2: Import the project in Vercel**, setting the root directory to `web/`.

- [ ] **Step 3: Add all environment variables** from `web/.env.local` to the Vercel project settings (Production + Preview): `ANTHROPIC_API_KEY`, `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TWITTER_ID`, `AUTH_TWITTER_SECRET`, `ALLOWED_X_USER_ID`, `X_BEARER_TOKEN`, `BRIDGE_URL` (production bridge URL from Task 16), `BRIDGE_SHARED_SECRET`.

- [ ] **Step 4: Update the X app's OAuth callback URL** to include the production domain: `https://<your-domain>/api/auth/callback/twitter`.

- [ ] **Step 5: Deploy and verify**

Visit the production URL, confirm the login gate works, generate a draft, confirm it saves to the same Neon database.

---

### Task 16: Deploy the bridge service

**Files:** None (deployment configuration)

- [ ] **Step 1: Create a Railway (or Fly.io) service** pointing at the `bridge/` directory, with build command `npm install && npm run build` and start command `npm run start`.

- [ ] **Step 2: Attach a persistent volume** mounted at the config directory `xurl` uses (identified in Task 12, Step 4) so the OAuth session survives restarts and redeploys.

- [ ] **Step 3: Set environment variables**: `BRIDGE_SHARED_SECRET` (must match the value set in Vercel), `PORT`.

- [ ] **Step 4: Authenticate `xurl` on the deployed instance** — shell into the running container/instance and run `xurl auth apps add ...` and `xurl auth oauth2 --headless --app composer-bridge`, following the printed URL to authorize from your own browser, then pasting back the resulting code.

- [ ] **Step 5: Verify**

```bash
curl https://<bridge-domain>/health
```

Expected: `{"ok":true}`. Update `BRIDGE_URL` in Vercel's env vars to this domain if not already set, then redeploy the web app.

---

### Task 17: End-to-end verification

**Files:** None

- [ ] **Step 1:** From the production URL, sign in, type a real idea, generate variations, confirm they reflect your (possibly still-default) voice profile.
- [ ] **Step 2:** Trigger a voice refresh (`/voice` page), confirm it pulls your real recent posts and updates the profile.
- [ ] **Step 3:** Generate again, confirm the output style visibly shifts toward your voice.
- [ ] **Step 4:** Choose a draft, click Post, confirm it appears on your X account, and confirm it's recorded in history as `posted`.
- [ ] **Step 5:** Generate another draft, temporarily stop the bridge service (or revoke `BRIDGE_SHARED_SECRET` on one side) to confirm the Copy fallback still works end-to-end, then restore it.

---

## Plan self-review notes

- **Spec coverage:** chat-thread UI (Task 4/6/7), voice-aware generation with hook patterns (Task 2/3), single-post-only scope (no thread tasks included), copy + direct publish (Task 14), persisted history (Task 5-7), X OAuth access gate (Task 8), two-service architecture with bridge for the OAuth write path (Task 12-14, 16), error handling for generation/publish/voice-refresh failures (built into Tasks 3, 10, 14 via try/catch and fallback branches), manual-verification-only testing philosophy (every non-pure-logic task ends in a manual verification step rather than an automated integration test, matching the spec's explicit v1 testing decision).
- **Deferred per spec's "Future work":** threads, influencer tracker (subsystem 2) — correctly excluded from this plan.
