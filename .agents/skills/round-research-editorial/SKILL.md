---
name: round-research-editorial
description: >-
  Use this skill when researching, drafting, refining, or reviewing Round (roundfolio.net)
  articles, titles, summaries, subheadings, charts/tables, editorial pen-and-wash sketches,
  or updating writing taste rules in AGENTS.md and editorial/taste-profile.json.
---

# Round Research Editorial Workflow

Follow this procedure to keep Round research notes aligned with the editorial identity in `AGENTS.md`, `docs/brand-identity-round.md`, and `editorial/taste-profile.json`.

## Steps

1. **Load current editorial SSOT**
   - Read `AGENTS.md` (11 forbidden AI habits, human tone standards) and `editorial/taste-profile.json` (`confirmedRules`, `activeHypotheses`).
   - Respect the research-assistant boundary: do not ghostwrite full-length articles unless the user explicitly asks; focus on 2nd-order number checks, historical parallels, beginner-friendly translations, counter-scenarios, and A/B title/lead/subheading options.

2. **Apply Round's 4-pillar research identity**
   - **Flip first-order numbers:** go one calculation deeper than headline figures.
   - **Historical mirror:** include a standalone past-case section only when it creates a sharp investment distinction; otherwise omit and tighten.
   - **Preserve biased thesis & author voice:** never dilute the operator's sharp hypothesis into bland "both sides" summaries, and never polish away human colloquial endings or metaphors written directly by the operator.
   - **Beginner translation + bottom 360-degree balance:** translate advanced financial/geopolitical jargon into everyday actions before adding the term in parentheses; place counter-scenarios, bias checks, and checkpoints in the dedicated bottom cards.

3. **Check visual, formatting, and currency conventions**
   - Emphasis hierarchy: 1-2 short bold (`**...**`) numbers/keywords per paragraph, and exactly 1 bold + coral underline (`==**...**==`) core takeaway per section. Verify zero raw `**` leaks before Korean particles (`)**이`, `%**가`).
   - Currency consistency: use one currency when comparing two entities; for USD-based notes, attach a KRW scale anchor to the first headline figure only (`7,400억 달러(약 980조 원)`).
   - Editorial illustration spec (when planning or generating a pen-and-wash sketch): 16:9 ratio, `#F9F8F6` paper base, `#1F1E1C` fountain-pen ink, restrained `#D96B4F` coral and `#2B5CE6` slate washes, zero text/numbers/speech bubbles/watermarks, saved as WebP <= 120KB under `apps/web/public/illustrations/<slug>.webp`.

4. **Record A/B choices and prevent template drift**
   - When the user picks or edits an A/B option, infer the reason in one line and append it to `editorial/taste-profile.json` (`choiceLog` -> `activeHypotheses` -> promote to `confirmedRules` + `AGENTS.md` after 2 repeats or explicit confirmation).
   - Keep `choiceLog` compact (compress around 15-20 entries).
   - After modifying `AGENTS.md` or `editorial/taste-profile.json`, run `npm run check:writing-kit` to verify `docs/writing-kit/` schema health and decide whether any universal rules should be backported.
