---
name: drafting-x-posts
description: Use when the user wants to draft, write, phrase, or revise an X/Twitter post — about news, a rough idea, in someone else's style, or on a topic where no context/reference was provided. Triggers include "tweet about", "draft a post about", "write this like @someone", "make this post punchier/shorter", feedback on a previous draft, or a posting idea that needs current context.
---

# Drafting X Posts

## Overview

Turn an idea, news item, or style reference into ready-to-post X drafts grounded in verified context. Core principle: **every specific claim traces to a source you read; every personal statement traces to something the user actually said.**

## Entry modes

Route by what the user gave you:

1. **Idea or news given** — verify the context before drafting (see Research).
2. **"Write like [person]"** — research that person's recent posts first (see Style simulation).
3. **Vague or no reference** — research the topic, present what you found in 2-3 bullets, confirm the angle with the user, then draft.
4. **Feedback on an existing draft** — iterate in place (see Iterating); required steps 1, 2, and 4 below apply only to fresh drafts, not iterations.

## Required steps (fresh drafts)

1. **Research before drafting.** Web-search the topic even if you think you know it — your training knowledge is stale for news. Prefer primary sources (official announcement, the actual post/thread being discussed) over aggregator or scraper sites. Every number, date, quote, or specific claim in a draft must come from a source you actually read. Can't verify it → leave it out of the draft.
   - **Figures need primary sources.** Pricing, benchmarks, percentages, and dates only go in a draft if backed by the vendor's own announcement/docs or a major outlet. A blog or aggregator repeating a figure is not verification — drop the figure or rewrite the draft without it. A post that's vaguer but true beats one that's specific but wrong.
2. **Ask about voice before drafting.** Always ask the user: "Is there an account's voice you want to adopt?" Three answers: their own voice (if a personal style skill like `suri-x-style` is available, invoke it), a named account (→ Style simulation), or neutral/no preference.
3. **Never invent the user's take or history.** If they asked for "my take" but didn't state one, ask what it is — or offer 2-3 candidate angles as a quick pick-list. Never write first-person experience ("I've been using this since...", "we shipped...") that the user didn't actually tell you.
4. **Deliver 3-4 structurally distinct variations**, each labeled with its hook pattern and character count. Patterns: contrarian, question, story, stat, list, bold-claim, empathy, before-after, confession (full library with descriptions: `web/lib/hookPatterns.ts` in this repo). Distinct means different structural approach — not the same angle reworded.

## Iterating (feedback on a draft you already delivered)

When the user gives feedback on an existing draft ("punchier", "cut the last line", "different angle"):

- **Keep established context.** Don't re-ask about voice or their take, and don't redo research — those carry over from the fresh-draft flow. Re-ask only if the feedback itself changes them ("actually, write it like @someone" → Style simulation).
- **Iterate the draft they pointed at.** One revised draft is the right response to targeted feedback. Only produce multiple variations again if they reject the whole batch or ask for new angles.
- **New claims re-trigger verification.** If the feedback asks to add a fact you haven't verified ("mention the pricing", "compare it to the competitor") — the figures-need-primary-sources rule applies to the addition before it enters the draft. Rewording already-verified claims is fine; don't let paraphrasing drift a claim beyond what the source supports.
- **Say what changed.** List the edits you made so they can react to specifics.

## Style simulation ("write like @someone")

- Search the person's actual recent posts (roughly last 90 days) — real post text, not articles describing them.
- Extract: sentence length and rhythm, formatting habits (line breaks, lists, lowercase, emoji), signature phrases, recurring framings, and what they never do.
- Draft as they would phrase it. Tell the user which traits you inferred from thin evidence.
- If you can't find enough of their real posts to ground the style, say so and ask for examples rather than guessing from reputation.

## Red flags — stop and fix before delivering

- A specific claim in a draft you can't point to a source for
- A price/benchmark/percentage whose best source is a blog or aggregator
- First-person experience or anecdote the user never stated
- All variations share one structure with different words
- You drafted fresh without asking about voice — or re-asked it on a simple iteration
- An iteration added a new figure without verifying it first
- Your only sources are aggregators/scraper sites (releasebot-style pages, "timeline of X" blogs)

## Common mistakes

| Mistake | Fix |
|---|---|
| Drafting "recent news" from training memory | Search first — knowledge cutoff makes it stale |
| Inventing the user's opinion for "my take" posts | Ask, or offer candidate angles to pick |
| Treating aggregator sites as ground truth | Find the primary source; drop unverifiable details |
| Multiple drafts, one angle | Use different hook patterns per variation |
| Guessing a person's style from reputation | Ground in their actual recent posts or ask for examples |
