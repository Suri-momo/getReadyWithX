# Repository Guide

Guidance for AI agents (Claude Code, Codex, and others) working in this repository. `AGENTS.md` is a symlink to this file, so this is the single source of truth — keep all repo-wide guidance here rather than splitting it across parallel files.

This repo is **getReadyWithX** — a personal tool for turning rough ideas into well-phrased X (Twitter) posts. It has two subsystems: the **post composer** (v1, in active development) and a future **influencer strategy tracker** (not started; see the spec's "Future work"). It is a single-user product — no multi-tenant concerns anywhere.

## Behavioral guidelines

Bias toward caution over speed; for trivial tasks, use judgment.

1. **Think before coding.** State assumptions explicitly; if multiple interpretations exist, present them instead of picking silently. If a simpler approach exists than what was asked, say so. If something is unclear, stop and ask.
2. **Simplicity first.** Minimum code that solves the problem. No speculative features, no abstractions for single-use code, no configurability nobody requested, no error handling for impossible scenarios.
3. **Surgical changes.** Every changed line should trace to the request. Don't "improve" adjacent code or reformat things you aren't changing; match existing style. Remove only the orphans *your* change created; mention (don't delete) pre-existing dead code.
4. **Goal-driven execution.** Turn tasks into verifiable goals ("fix the bug" → "write a test that reproduces it, then make it pass") and loop until verified, per the verification rules below.

## Repo layout — read this first

Active app development happens on the **`feature/post-composer`** branch checked out at **`.worktrees/post-composer/`** (a git worktree). The `master` checkout at the repo root holds docs, skills, and this guide — app code lives in the worktree until the feature branch merges. If you're implementing plan tasks, work in the worktree; if you're editing docs/skills, work at the root.

- `web/` (in the worktree) — Next.js (App Router, TypeScript, Tailwind v4) app; the composer UI + API routes
- `bridge/` (planned, Task 12+) — small persistent Express service wrapping the `xurl` CLI for X OAuth posting
- `docs/superpowers/specs/` — design specs (what & why)
- `docs/superpowers/plans/` — implementation plans (how; task-by-task with exact code)
- `.claude/skills/drafting-x-posts/` — project skill for drafting/revising X posts with research grounding
- `.claude/launch.json` — preview server config (`post-composer-web`, runs the worktree's dev server on port 3000)

## Documentation map

| Topic | Doc |
|-------|-----|
| Product design: scope, architecture, data model, error handling | [docs/superpowers/specs/2026-07-12-post-composer-design.md](docs/superpowers/specs/2026-07-12-post-composer-design.md) |
| Implementation plan: 17 tasks across 6 phases, exact code per step | [docs/superpowers/plans/2026-07-12-post-composer-plan.md](docs/superpowers/plans/2026-07-12-post-composer-plan.md) |
| Next.js version caveats (generated) | `web/AGENTS.md` in the worktree — non-standard Next.js; check `node_modules/next/dist/docs/` before assuming API shapes |

The plan's later-task code snippets were written against the pre-redesign UI; the logic they add still applies, but adapt integration points to the current components rather than pasting verbatim.

## Commands

Run from `.worktrees/post-composer/web/`:

```bash
npm run dev        # dev server on :3000 (prefer the launch.json preview server for browser verification)
npm run test       # vitest run — pure-logic unit tests only
npm run build      # production build (also validates Suspense/prerender constraints)
npx tsc --noEmit   # typecheck
npx eslint .       # lint
```

Secrets live in `web/.env.local` (gitignored, never commit): `ANTHROPIC_API_KEY` today; `DATABASE_URL`, Auth.js vars, `X_BEARER_TOKEN`, bridge vars as later tasks land.

## Architecture at a glance

Full detail in the spec. The essentials:

- **Generation flow:** `IdeaComposer` (client) → `POST /api/generate` → `buildGeneratePrompt` (`web/lib/hookPatterns.ts`, pure) → `generateVariations` (`web/lib/anthropic.ts`, model `claude-sonnet-5`) → 3-4 variations JSON, each from a **different hook pattern** (contrarian/question/story/stat/list/bold-claim/empathy/before-after/confession).
- **Refinement:** same endpoint; the client passes `priorVariations` + `refinementComment` and the prompt builder includes them. Iteration is a first-class flow, not a separate API.
- **UI:** two states in `IdeaComposer` — landing (CTA cards seed the textarea) and conversation (variation cards → editable draft panel, sticky refine bar).
- **Planned (Tasks 5-17):** Neon Postgres via Drizzle (`conversations`/`messages`/`voice_profile`/`voice_examples`), Auth.js v5 X-OAuth gate (single allowed user id), voice-profile auto-pull via X read API, publish via the `bridge/` service with copy-to-clipboard fallback. Publish must **degrade, never block**: any bridge failure returns the text for manual copy.

## Conventions

- **🚨 Testing philosophy — from the spec, don't "fix" it 🚨:** vitest unit tests for pure logic only (prompt building, arg building). Anything touching the Anthropic API, Postgres, X, or the browser is verified manually against a running dev server. Don't add integration-test scaffolding or mock-heavy API tests — mocked API tests here verify the mock, not the product, and the spec explicitly traded them away for manual verification of the risky integrations.
- **🚨 Publish must degrade, never block 🚨:** any failure in the publish path (bridge down, token expired, rate limit) returns the draft text for manual copy — never a dead-end error. The user's words are never held hostage by infrastructure. Same spirit elsewhere: generation failures keep the typed idea intact; voice-refresh failures fall back to the last good profile.
- **Git rules:** app code lands on `feature/post-composer` (worktree), docs/skills on `master`. Never force-push — prefer a fixup commit over rewriting pushed history. Never commit secrets; `web/.env.local` stays untracked.
- **Design tokens, not raw colors.** `web/app/globals.css` defines Notion-style semantic tokens mapped to Tailwind utilities: `bg-background`/`bg-surface`/`bg-hover`, `text-ink`/`text-ink-secondary`/`text-ink-faint`, `border-line`, `bg-accent`/`text-accent-text`/`text-on-accent`, shadow via `var(--shadow-card)`. Use these — never `gray-*` or raw hex in components. Light/dark both come from the tokens (`prefers-color-scheme`); test both.
- **Icons:** `lucide-react` SVG icons only. No emoji as icons.
- **Micro-interactions:** 150ms `transition-colors`/`transition-opacity`; `motion-safe:` prefix for anything larger (e.g. skeleton pulse). `cursor-pointer` on all clickables; icon-only buttons need `aria-label`.
- **Plan-driven execution:** implementation follows the plan doc task-by-task (typically via subagents with spec-compliance + code-quality review per task). Deviations from the plan are fine when reality demands them — note them and keep moving; update the plan doc only for structural changes.
- **Model id** is `claude-sonnet-5` (set in `web/lib/anthropic.ts`). Don't silently swap models.
- **Commits:** imperative subject, body explains why, `Co-Authored-By: Claude <model> <noreply@anthropic.com>` trailer.

## Working rules

- Read before writing — the spec and plan answer most "should I…" questions; the plan self-review notes track intentional scope cuts.
- Before finishing any `web/` change: `npx tsc --noEmit`, `npx eslint .`, `npm run test`, and for UI changes verify in the browser via the `post-composer-web` preview server (both color schemes for styling work).
- Never hand-edit `web/.env.local` values into committed files, and never fabricate API keys or skip live verification silently — flag it instead.
- Keep personal agent-orchestration instructions and user-specific tool setup out of this file — put those in local user configuration.
