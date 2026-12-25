---
name: round-d1-content-migration
description: >-
  Use this skill when creating or applying Cloudflare D1 SQL migrations, registering
  or updating listed companies/tickers, or seeding/updating Round briefings and content
  directly via D1 and Git (without /admin web CMS).
---

# Round D1 Schema and Content Migration Workflow

Round manages D1 schema changes and curated content directly through Git migrations and Wrangler D1 commands (there is no `/admin` web CMS in production).

## Steps

1. **Follow strict monotonic migration naming**
   - Inspect `apps/web/migrations/` and pick the next sequential 4-digit prefix (`NNNN_<snake_case>.sql`).
   - Never reorder, renumber, or delete previously applied migration files; `scripts/app-rsi/collectors/static-audit.ts` enforces strictly sequential numbering.
   - Keep schema changes aligned with Zod contracts in `packages/shared/src/schemas.ts`.

2. **Enforce ADR-first ticker rules for non-US/KR companies**
   - Before inserting or updating foreign listed stocks in `companies`, verify `GEMINI.md`:
     - If an official ADR trades on NYSE or NASDAQ, use the US ADR ticker (`NYSE:TM`, `NYSE:TSM`, `NASDAQ:ASML`, `NYSE:SONY`, `NYSE:HMC`, `NYSE:NVO`) rather than the home-market ticker.
     - If only OTC ADRs exist, keep the official home exchange ticker (`TSE:6981`, `TSE:8035`, `HKEX:1211`, `EURONEXT:AIR`).
   - Unlisted or non-tradable reference entities must use `entity_type = 'contextual_entity'` with `ticker = NULL` and `tv_symbol = NULL`.

3. **Validate locally before touching remote D1**
   - Apply migrations and seed locally:
     - `npm run db:migrate:local`
     - `npm run db:seed:local`
   - Run targeted schema/query tests and typechecks:
     - `npm run typecheck`
     - `npm test`

4. **Apply to remote D1 and verify production**
   - Run `npm run sync:check` first to verify `origin/main` is up to date and no sibling branch has overlapping `apps/web/migrations/` changes or duplicate migration prefixes.
   - Only one environment (Local OR Remote) may run remote D1 migrations/writes at a time: finish the `main` push + remote D1 apply on one side, then `git pull` on the other side before starting the next DB change.
   - Confirm explicit user approval before executing remote D1 writes (`wrangler d1 migrations apply second-order-db --remote` or `--remote --file=...`).
   - After remote changes (and any required Pages deploy), verify live endpoints via `node scripts/smoke-prod.mjs --url https://roundfolio.net`.
   - If a migration or data write fails in production, record root cause and prevention steps in `docs/incidents/LOG.md`.
