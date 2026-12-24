---
name: deploy-round-pages
description: >-
  Use this skill whenever pushing changes to `main` or deploying the Round web app
  (`portfolio-round`) to Cloudflare Pages. Ensures a production deployment is triggered
  after `git push`, waits for build completion, inspects logs on failure, and verifies
  the live HTML/assets on https://roundfolio.net/.
---

# Round Cloudflare Pages Deploy and Live Verification

Run this workflow end-to-end whenever committing and pushing changes to `main` in this repository.

## Steps

1. **Commit and push to `main`**
   - Review `git status -s` and `git diff --stat` to ensure no stray files or secrets are staged.
   - Stage intended files, commit using the repository's conventional commit format (e.g. `feat(web): ...`, `fix(web): ...`, `chore(ci): ...`), and run `git push origin main`.
   - Record the pushed commit SHA (`git rev-parse --short HEAD`).

2. **Verify or trigger Cloudflare Pages production deployment**
   - **Path A (Cloudflare MCP connected):** Use the `cloudflare_cloudflare` MCP `execute` tool (discover account ID dynamically via `GET /accounts`; never hardcode account IDs in repository files).
     - Check the latest deployment via `GET /accounts/${accountId}/pages/projects/portfolio-round/deployments?per_page=1` (production custom domain: `https://roundfolio.net/`, legacy default subdomain: `https://portfolio-trade.pages.dev/`).
     - If `.github/workflows/deploy-pages.yml` or a webhook has NOT already started or completed a deployment for the pushed commit SHA, trigger a new production deployment via `POST /accounts/${accountId}/pages/projects/portfolio-round/deployments` with `FormData` containing `branch: "main"`.
   - **Path B (Fallback when Cloudflare MCP is unavailable):**
     - Check `.github/workflows/deploy-pages.yml` status for the pushed commit SHA (note: `quality-gate` runs first and gates `deploy-pages` automatically; never bypass it unless the user explicitly requests an emergency rollback via `skip_gate=true`).
     - If local Wrangler auth is available, inspect deployments with `npx wrangler pages deployment list --project-name portfolio-round`, or inspect the GitHub Actions run status/logs via `gh run list --workflow deploy-pages.yml --limit 3` / `github` MCP.
     - If neither Cloudflare MCP nor GitHub Actions/Wrangler credentials can verify or trigger the deployment, do NOT report deployment success; report the exact missing credential or failed gate step.

3. **Wait for deployment completion**
   - Schedule a one-shot timer (~45 seconds via the `schedule` tool; never use shell `sleep`).
   - Query the deployment status (via Cloudflare MCP or GitHub Actions run status) until terminal status (`success` or `failure`).
   - On `failure`, fetch the build/gate logs, record recurring or production-impacting failures in `docs/incidents/LOG.md`, report the exact error to the user, and stop.

4. **Verify live production reflection**
   - Run `node scripts/smoke-prod.mjs --url https://roundfolio.net` (or fetch `https://roundfolio.net/` via `curl.exe -s`) and confirm:
     - HTTP `200 OK`
     - When web UI/assets changed, confirm at least one expected new marker, class, meta value, or `/_astro/` asset bundle hash is present in the live HTML.
   - Note: if changes affect `manifest.webmanifest` or PWA assets, remind the user to refresh or reopen the installed PWA if needed.

5. **Report completion concisely**
   - Include the pushed commit SHA, Cloudflare Pages deployment short ID, deploy completion status, and confirmed live status on `https://roundfolio.net/`.
