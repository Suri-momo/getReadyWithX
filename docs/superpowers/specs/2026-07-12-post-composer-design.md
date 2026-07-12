# Post Composer — Design (v1)

## Purpose

A personal tool for turning a rough idea into a well-phrased X (Twitter) post. You type an idea when it strikes; the app returns several distinct, well-phrased variations drawn from proven hook patterns and tuned to your own voice, so you're never stuck staring at a blank compose box.

## Scope

This is subsystem 1 of a larger goal (the other being an influencer-strategy tracker to help emulate accounts in your niche and grow followers over 6 months). That second subsystem is explicitly **out of scope** for this spec and will be brainstormed separately once this one ships. See "Future work" below for how it's expected to connect later.

In scope for v1:
- Single-post drafting (no threads)
- Voice-aware generation (auto-learned + manually curated)
- Copy-to-clipboard and direct one-click publish to X
- Persisted history of ideas/drafts

Out of scope for v1:
- Threads / multi-tweet posts
- Influencer research, competitor tracking, or strategy planning (subsystem 2)
- Multi-user support (this is single-user, gated to one X account)
- Automated test suite (manual verification only — see Testing)

## Interface

Chat-thread UI (like a chat app), not a form. You drop an idea into an ongoing thread; the app responds with 3-4 phrased variations rendered as selectable cards in that same thread. You can ask for a refinement in natural language ("shorter," "more punchy") and it regenerates in place. History naturally lives in the same thread view, and starting a new idea starts a new conversation.

## Architecture

Two services:

### 1. Web app — Next.js (App Router) on Vercel

- Chat-thread UI as described above
- `POST /api/generate` — takes the idea (+ conversation context for refinements) and an optional tone/pattern override, builds a prompt using the current voice profile and hook-pattern library, calls the Anthropic API, returns 3-4 variations
- `POST /api/publish` — proxies to the bridge service's `/post` endpoint. On any failure (bridge unreachable, X token expired, rate-limited), returns the draft text with a flag so the UI falls back to a "copy to clipboard" affordance instead of erroring
- `POST /api/voice/refresh` — pulls your recent posts via X's simple read-only bearer-token route (no OAuth bridge needed for this) and regenerates the structured voice profile via the Anthropic API
- Postgres (Neon) — stores conversations/messages, the voice profile, and manually-pasted voice examples
- Access control: X OAuth login gate. Only your X account can log in; this is the same OAuth grant the bridge service uses for posting.

### 2. Bridge service — small persistent Node process (Railway or Fly.io)

- Runs `xurl mcp`, holding the cached OAuth session (X's write/OAuth route requires a long-lived process — not compatible with Vercel's stateless functions)
- Exposes two internal endpoints, reachable only by the Next.js backend via a shared secret:
  - `POST /post` — publish a tweet
  - `GET /read-timeline` — private timeline/mentions (reserved for future use; not required for v1's read-only voice pull, which uses the simpler bearer-token route directly from the Next.js app)
- No user-facing surface — purely infrastructure to work around X's bridge requirement

## Data flow

1. You type an idea into the chat thread.
2. `/api/generate` builds a prompt: idea + voice profile + hook-pattern menu + any tone override.
3. Anthropic API returns 3-4 variations, each generated from an explicitly different hook pattern (not just a different "tone label").
4. Variations render as selectable cards in the thread.
5. You can ask for a refinement (regenerates in place) or pick one.
6. You can edit the chosen text inline before finalizing.
7. You either **Post** (`/api/publish` → bridge → X) or **Copy**.
8. The idea, all generated variations, the final chosen/edited text, and the publish outcome (posted / copied / draft) are saved to history regardless of which path you took.

## Data model (Postgres)

Single-user, so no multi-tenant/account complexity.

- `conversations` — id, created_at, title/snippet
- `messages` — conversation_id, idea_text, generated_variations (JSON: text + hook_pattern label), chosen_variation, final_text, publish_status (`posted` | `copied` | `draft`), created_at
- `voice_profile` — single row: `positioning`, `voice_rules`, `red_flags`, `example_hooks` (structured fields, not a single free-text blob), `last_refreshed_at`
- `voice_examples` — manually pasted tweets that feed the voice profile alongside auto-pulled ones

## Generation logic

- **Hook pattern library**: a Twitter-native adaptation of a proven 9-pattern hook library (contrarian, question, story-opener, statistic/data, list-preview, bold-claim, empathy, before/after, confession) — rewritten short and punchy for X's culture rather than LinkedIn/long-form conventions. Baked into the `/api/generate` system prompt as the menu of patterns the model draws from; each of the 3-4 returned variations is explicitly generated from a different pattern, which should produce genuinely distinct options rather than superficially different tones.
- **Voice profile**: structured (not a single blob), mirroring a "positioning / voice rules / red flags / example hooks" shape. Populated from a blend of auto-pulled recent posts (via X's read-only route) and manually pasted examples you curate. Regenerated by the Anthropic API on refresh, English/X-native (as opposed to the Chinese/RedNote-oriented source pattern it's adapted from).
- **Character limit**: not hard-capped at 280 (X Premium allows up to ~25k characters). Variations default to punchy/short but can run longer when the idea genuinely needs the room. The UI shows a live character count.
- **Tone override**: you can specify a tone/pattern preference for a given generation; when not specified, the model picks patterns it judges will fit the idea, drawing from the full library.

## Publishing

- Primary path: one-click publish via the bridge service, using the X OAuth session established at login.
- Fallback: if publish fails for any reason, the UI shows the final text with a copy button instead of a hard error — you're never blocked from getting your text out.
- Every publish attempt (successful or not) results in the draft being saved to history.

## Error handling

- **Generation fails** (Anthropic API error) — inline error in the chat thread with a retry button; the typed idea is preserved in the input, never lost.
- **Publish fails** (bridge unreachable, token expired, rate-limited) — falls back to copy-to-clipboard as described above; draft still saved.
- **Voice refresh fails** (X read route down/rate-limited) — non-blocking; keep using the last successfully generated voice profile, with a small "last updated X ago, refresh failed" notice. Generation is never blocked on this.
- **Bridge service down entirely** — publish always falls back to copy; a lightweight health-check from the Next.js app can surface a status indicator so you know before attempting to publish.

## Testing

No dedicated automated test suite for v1. This is a single-user tool where the highest-value verification is manually exercising the real flow (idea → variations → publish/copy → history) against the actual deployed bridge and a real X account — the riskiest parts (OAuth bridge behavior, X API quirks) aren't meaningfully unit-testable. Manual verification pass happens once the app is built and deployed.

## Future work (not in this spec)

- **Threads / multi-tweet posts**
- **Influencer strategy tracker (subsystem 2)** — a separate tool to research accounts in your niche and help you emulate their strategy. Early exploration surfaced two strong candidate building blocks for that future spec:
  - A "distill how a person thinks" pattern (mental models, decision heuristics, expression style, anti-patterns) as the core of building an influencer profile to emulate
  - Multi-platform research/scraping capability for pulling what an account or topic is doing across the web, to ground the strategy in real, current data
- **Private timeline/mentions reads** via the bridge's reserved `/read-timeline` endpoint, if a future feature needs them beyond the read-only voice-pull.
