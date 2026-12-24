---
name: round-rsi-and-analytics
description: >-
  Use this skill when running Round's RSI verification/improvement suites (rsi:app,
  rsi:pipeline, rsi:growth), checking GA4/Google Search Console remote analytics,
  or triaging quality-gate and engineering-budget regressions.
---

# Round RSI Gates and Remote Analytics Workflow

Use this runbook to measure engineering health, pipeline quality, growth/SEO signals, and live GA4/GSC traffic without violating Anti-Goodhart constraints.

## Steps

1. **Choose the right diagnostic command**
   - **App-wide engineering hard gates (offline):**
     `npm run rsi:app -- --verify --offline --no-history --with-pipeline`
   - **App-wide report including live production probe:**
     `npm run report:engineering`
   - **Pipeline RSI check / edit-log mining:**
     `npm run rsi:pipeline`
   - **Growth / SEO / AdSense maturation check:**
     `npm run rsi:growth`
   - **Remote GA4 + Search Console diagnostics:**
     - Credential sanity check: `npm run analytics:check`
     - Fetch report: `npm run analytics:remote` (requires OAuth/key files in `.secrets/`; never commit `.secrets/` or `.env`).

2. **Enforce Anti-Goodhart budgets**
   - Inspect `editorial/app-engineering-budgets.json` before changing thresholds.
   - Never raise `maxSuppressionCount` (0), raise `maxSkippedTests` (0), delete assertions, skip tests, or loosen bundle/score floors just to make a gate pass.
   - Keep newly added scripts modular and well under `oversizedFileLineThreshold` (800 lines).

3. **Close the feedback loop on failures**
   - When a hard gate, live probe, or production deploy fails due to a recurring mistake or missing guard:
     1. Log the incident in `docs/incidents/LOG.md` using `docs/incidents/TEMPLATE.md`.
     2. Patch at least one mechanical defense (`scripts/hooks/guard-rules.mjs`, `scripts/app-rsi/collectors/static-audit.ts`, or a regression test in `apps/web/tests/`).
     3. Re-run `npm run lint`, `npm run typecheck`, `npm test`, and `npm run rsi:app -- --verify --offline --no-history --with-pipeline` to confirm green status.
