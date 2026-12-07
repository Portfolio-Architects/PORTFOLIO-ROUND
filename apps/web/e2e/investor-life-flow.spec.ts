import fs from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.describe('Flagship Korean Investor Life Simulation (/investor-life) E2E', () => {
  test('Home entry, /tools cross-link, /sitemap.xml & /privacy expose /investor-life cleanly', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.route('**/api/market-pulse', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );
    await page.route('**/api/sector-flow', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );

    await page.goto('/');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    // Preserve existing 3-tab navigation (home, tools, research)
    const navTabs = page.locator('header[data-site-nav] a[data-nav-tab]');
    await expect(navTabs).toHaveCount(3);

    // Home featured investor-life entry section navigates to /investor-life
    await expect(page.getByTestId('home-investor-life-section')).toBeVisible();
    await page.getByTestId('home-open-investor-life').click();
    await expect(page).toHaveURL(/\/investor-life$/);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('investor-life-sim')).toBeVisible();

    // /tools cross-links to /investor-life
    await page.goto('/tools');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('tools-open-investor-life')).toHaveAttribute(
      'href',
      '/investor-life',
    );

    // /sitemap.xml includes /investor-life and omits /bear-market
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain('/investor-life</loc>');
    expect(sitemapText).not.toContain('/bear-market</loc>');

    // /privacy discloses /investor-life anonymous hashed stats & batch telemetry
    await page.goto('/privacy');
    await expect(page.locator('main')).toContainText('/investor-life');
    await expect(page.locator('main')).toContainText('단방향 해시(SHA-256)');
    await expect(page.locator('main')).toContainText('5세 단위 연령 구간');
    await expect(page.locator('main')).toContainText('엔딩 반응');

    expect(consoleErrors).toEqual([]);
  });

  test('Birth roll & reroll -> 10-to-60 yearly play with 1-click & keyboard -> portfolio adjustment -> epilogue SVG chart, codex persistence, PNG card & API', async ({
    page,
    request,
    baseURL,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/investor-life');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.evaluate(() => {
      window.localStorage.removeItem('round-investor-life-codex-v1');
      window.localStorage.removeItem('round-investor-life-session-v1');
    });
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    // Codex starts at 0 / 46 and expands cleanly
    await expect(page.getByTestId('il-codex-count')).toHaveText('0 / 46');
    await page.getByTestId('il-codex-toggle').click();
    await expect(page.getByTestId('il-codex-list')).toBeVisible();
    await expect(page.getByTestId('il-codex-item-early_fire_quiet')).toHaveAttribute(
      'data-unlocked',
      'false',
    );
    await page.getByTestId('il-codex-toggle').click();

    // Roll birth & test reroll button
    await page.getByTestId('il-birth-btn').click();
    await expect(page.getByTestId('il-birth-card')).toBeVisible();
    await expect(page.getByTestId('il-birth-year')).toBeVisible();
    await expect(page.getByTestId('il-birth-region')).toBeVisible();
    await expect(page.getByTestId('il-birth-tier')).toBeVisible();

    await page.getByTestId('il-reroll-btn').click();
    await expect(page.getByTestId('il-birth-card')).toBeVisible();

    // Start playing from deterministic seed so flow is smooth & fast
    await page.goto('/investor-life?seed=20260401');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('il-birth-card')).toBeVisible();
    await page.getByTestId('il-start-life-btn').click();

    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    await expect(page.getByTestId('il-age-display')).toContainText('10세');
    await expect(page.getByTestId('il-event-title')).toContainText('열 살 설날 세뱃돈 봉투');

    // Choice 1 via mouse click -> advances immediately to age 11 + records chronicle + updates stats
    await page.getByTestId('il-choice-0').click();
    await expect(page.getByTestId('il-age-display')).toContainText('11세');
    await expect(page.getByTestId('il-last-feedback')).toBeVisible();
    const mobileChronicleToggle = page.getByTestId('il-mobile-chronicle-toggle');
    if (await mobileChronicleToggle.isVisible()) {
      await mobileChronicleToggle.click();
      await expect(page.getByTestId('il-chronicle-feed')).toBeVisible();
      await page.getByTestId('il-mobile-sheet-close').click();
    } else {
      await expect(page.getByTestId('il-chronicle-feed')).toBeVisible();
    }

    // Choice 2 via keyboard shortcut '1' -> advances cleanly to age 12
    await page.keyboard.press('1');
    await expect(page.getByTestId('il-age-display')).toContainText('12세');

    // Play rapidly through to age 20 using 1-click / keyboard cadence
    for (let step = 0; step < 8; step += 1) {
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-age-display')).toContainText('20세');

    // At age 20+, test quick portfolio preset toggle
    const mobileToggle = page.getByTestId('il-mobile-panel-toggle');
    if (await mobileToggle.isVisible()) {
      await mobileToggle.click();
    }
    await page.getByTestId('il-preset-us_focus').click();
    await expect(page.getByTestId('il-alloc-usStockPct')).toHaveText('65%');
    await expect(page.getByTestId('il-alloc-cashPct')).toHaveText('15%');
    await expect(page.getByTestId('il-alloc-summary')).toContainText('고위험 5%');
    if (await mobileToggle.isVisible()) {
      await page.getByTestId('il-mobile-sheet-close').click();
    }

    // Track automatic 1-time completion telemetry batch dispatched when epilogue is reached
    const telemetryRequests: Array<{ body: Record<string, unknown>; status: number }> = [];
    page.on('response', (res) => {
      if (
        res.url().includes('/api/investor-life/telemetry') &&
        res.request().method() === 'POST'
      ) {
        const raw = res.request().postData();
        let parsed: Record<string, unknown>;
        try {
          parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
        } catch {
          parsed = {};
        }
        telemetryRequests.push({ body: parsed, status: res.status() });
      }
    });

    // Complete remaining years up to epilogue (60세 은퇴 or early ending)
    for (let guard = 0; guard < 45; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) {
        break;
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      const count = await choices.count();
      if (count === 0) break;
      await choices.nth(guard % count).click();
    }

    // Verify Epilogue Stage
    const epilogue = page.getByTestId('il-epilogue-stage');
    await expect(epilogue).toBeVisible();
    await expect(page.getByTestId('il-ending-title')).toBeVisible();
    await expect(page.getByTestId('il-ending-newly-unlocked')).toBeVisible();
    await expect(page.getByTestId('il-final-networth')).toBeVisible();
    await expect(page.getByTestId('il-butterfly-report')).toBeVisible();
    await expect(page.getByTestId('il-networth-chart')).toBeVisible();
    await expect(page.getByTestId('il-chart-player-path')).toBeVisible();

    // Verify 1-time anonymous completion batch telemetry fired cleanly with zero KRW amounts
    await expect
      .poll(() => telemetryRequests.filter((r) => r.body.kind === 'run_batch').length, {
        timeout: 5000,
      })
      .toBe(1);
    const completionBatch = telemetryRequests.find((r) => r.body.kind === 'run_batch')!;
    expect(completionBatch.status).toBe(201);
    expect(completionBatch.body.outcomeType).toBe('completed');
    expect(Array.isArray(completionBatch.body.picks)).toBe(true);
    expect((completionBatch.body.picks as unknown[]).length).toBeGreaterThanOrEqual(10);
    expect('finalNetWorthMan' in completionBatch.body).toBe(false);
    expect('cashMan' in completionBatch.body).toBe(false);

    // Minimal 1-line hairline ending reaction UI
    await expect(page.getByTestId('il-ending-reaction')).toBeVisible();
    const [reactionRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/investor-life/telemetry') &&
          res.request().method() === 'POST',
      ),
      page.getByTestId('il-reaction-moved').click(),
    ]);
    expect(reactionRes.status()).toBe(201);
    await expect(page.getByTestId('il-reaction-feedback')).toContainText('의견을 남겼습니다');
    await expect(page.getByTestId('il-reaction-fun')).toBeDisabled();

    // Codex updated to 1 / 46
    await expect(page.getByTestId('il-codex-count')).toHaveText('1 / 46');

    // Anonymous stats record button
    const [statsRes] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes('/api/investor-life/stats') && res.request().method() === 'POST',
      ),
      page.getByTestId('il-record-stats-btn').click(),
    ]);
    expect([201, 409, 429]).toContain(statsRes.status());
    await expect(page.getByTestId('il-record-stats-feedback')).toBeVisible();

    // Copy share text button
    await page.getByTestId('il-copy-text-btn').click();
    await expect(page.getByTestId('il-copy-text-btn')).toHaveText('복사됨');

    // Download 1200x630 PNG life chronicle card & verify IHDR dimensions
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('il-download-png-btn').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^round-investor-life-\d{4}-.+\.png$/);
    const downloadedPath = await download.path();
    expect(downloadedPath).toBeTruthy();
    if (downloadedPath) {
      const pngBytes = await fs.readFile(downloadedPath);
      expect(pngBytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(pngBytes.readUInt32BE(16)).toBe(1200);
      expect(pngBytes.readUInt32BE(20)).toBe(630);
    }

    // Tier 2 guide check: >= 1,500 chars, table visible, zero raw ** or ==
    const guideText = (await page.getByTestId('investor-life-guide-section').textContent()) ?? '';
    expect(guideText.length).toBeGreaterThan(1500);
    expect(guideText).not.toContain('**');
    expect(guideText).not.toContain('==');
    await expect(page.locator('[data-testid="investor-life-guide-section"] table')).toBeVisible();

    // JSON-LD has WebApplication + FAQPage
    const jsonLdRaw = await page.locator('script[type="application/ld+json"]').textContent();
    const jsonLd = JSON.parse(jsonLdRaw || '{}') as { '@graph'?: Array<{ '@type': string }> };
    const types = (jsonLd['@graph'] ?? []).map((n) => n['@type']);
    expect(types).toContain('WebApplication');
    expect(types).toContain('FAQPage');

    // Reload and confirm codex persists 1 / 46
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('il-codex-count')).toHaveText('1 / 46');

    // Direct API security checks
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const uniqueSess = `e2e-il-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const getApi = await request.get('/api/investor-life/stats?tier=middle');
    expect(getApi.status()).toBe(200);

    const postBadFields = await request.post('/api/investor-life/stats', {
      headers: { Origin: origin },
      data: {
        birthTier: 'middle',
        endingId: 'steady_ordinary_life',
        sessionId: `${uniqueSess}-bad`,
        finalNetWorthMan: 80000,
      },
    });
    expect(postBadFields.status()).toBe(400);

    const postBadOrigin = await request.post('/api/investor-life/stats', {
      headers: { Origin: 'https://evil.example.com' },
      data: {
        birthTier: 'middle',
        endingId: 'steady_ordinary_life',
        sessionId: `${uniqueSess}-cors`,
      },
    });
    expect(postBadOrigin.status()).toBe(403);

    // Telemetry endpoint security checks
    const unauthTelemetryGet = await request.get('/api/investor-life/telemetry');
    expect(unauthTelemetryGet.status()).toBe(401);

    const badTelemetryPayload = await request.post('/api/investor-life/telemetry', {
      headers: { Origin: origin },
      data: {
        kind: 'reaction',
        runId: `${uniqueSess}-tel`,
        endingId: 'steady_ordinary_life',
        reactionCode: 'fun',
        finalNetWorthMan: 50000,
      },
    });
    expect(badTelemetryPayload.status()).toBe(400);

    const badTelemetryOrigin = await request.post('/api/investor-life/telemetry', {
      headers: { Origin: 'https://evil.example.com' },
      data: {
        kind: 'reaction',
        runId: `${uniqueSess}-tel-cors`,
        endingId: 'steady_ordinary_life',
        reactionCode: 'fun',
      },
    });
    expect(badTelemetryOrigin.status()).toBe(403);

    expect(consoleErrors).toEqual([]);
  });

  test('Mobile 390x780 zero-swipe 1-screen play, equal-weight shuffled choices, bottom-sheet drawers & dark mode audit', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 780 });
    await page.emulateMedia({ colorScheme: 'light' });
    // Seed 4 -> 1998 GenZ birth so split_us_etf_genz is unlocked at age 10 and shuffled to index 2 (not last)
    await page.goto('/investor-life?seed=4');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    const runLayoutAudit = async () =>
      page.evaluate(() => {
        const overflowPx = document.documentElement.scrollWidth - window.innerWidth;
        const unauthorizedShadows: string[] = [];
        const monoHangul: string[] = [];
        for (const el of document.querySelectorAll('*')) {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) continue;
          const style = getComputedStyle(el);
          if (style.boxShadow && style.boxShadow !== 'none') {
            const allowed =
              el.classList.contains('round-anchor-card') || el.classList.contains('editorial-chart');
            if (!allowed) unauthorizedShadows.push(`${el.tagName}.${el.className}`);
          }
          if (style.fontFamily.includes('JetBrains Mono')) {
            let direct = '';
            for (const node of el.childNodes) {
              if (node.nodeType === 3) direct += node.textContent || '';
            }
            if (/[가-힣]/.test(direct)) monoHangul.push(direct.trim());
          }
        }
        return {
          bodyBg: getComputedStyle(document.body).backgroundColor,
          overflowPx,
          unauthorizedShadows,
          monoHangul,
        };
      });

    // Birth card light audit (with codex open)
    await page.getByTestId('il-codex-toggle').click();
    const birthLight = await runLayoutAudit();
    expect(birthLight.bodyBg).toBe('rgb(244, 242, 235)');
    expect(birthLight.overflowPx).toBeLessThanOrEqual(1);
    expect(birthLight.unauthorizedShadows).toEqual([]);
    expect(birthLight.monoHangul).toEqual([]);

    // Enter playing phase -> bulky top Astro header collapses on mobile
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    await expect(page.locator('[data-il-page-header]')).toBeHidden();

    // 1. Unlocked special choice has identical styling, zero '해금' badge, zero spoiler detail, and is shuffled
    await page.mouse.move(0, 0);
    const choicesCheck = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-testid^="il-choice-"]'));
      return buttons.map((btn) => ({
        choiceId: btn.getAttribute('data-choice-id'),
        text: (btn.textContent ?? '').trim(),
        className: btn.className,
      }));
    });
    expect(choicesCheck).toHaveLength(4);
    const specialChoiceIdx = choicesCheck.findIndex((c) => c.choiceId === 'split_us_etf_genz');
    expect(specialChoiceIdx).toBeGreaterThanOrEqual(0);
    expect(specialChoiceIdx).toBeLessThan(3); // Shuffled away from last position
    for (let idx = 0; idx < choicesCheck.length; idx += 1) {
      const c = choicesCheck[idx]!;
      expect(c.text).not.toContain('해금');
      expect(c.text).not.toContain('전용 선택지');
      expect(c.text).not.toContain('변동성을 처음 겪습니다');
      expect(c.className).toBe(choicesCheck[0]!.className);
      await expect(page.getByTestId(`il-choice-${idx}`)).toHaveCSS(
        'background-color',
        'rgb(250, 249, 245)',
      );
      await expect(page.getByTestId(`il-choice-${idx}`)).toHaveCSS(
        'border-color',
        'rgb(220, 215, 202)',
      );
    }

    // 2. Verify Turn 1 AND Turn 2 (with 직전 결과) fit cleanly inside 390x780 without vertical swipe
    const assertFitsSingleMobileScreen = async () => {
      const metrics = await page.evaluate(() => {
        const masthead = document.querySelector('[data-site-masthead]')!.getBoundingClientRect();
        const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
        const hud = document.querySelector('[data-testid="il-hud"]')!.getBoundingClientRect();
        const eventCard = document.querySelector('[data-testid="il-event-card"]')!.getBoundingClientRect();
        const choiceRects = Array.from(document.querySelectorAll('[data-testid^="il-choice-"]')).map(
          (el) => el.getBoundingClientRect(),
        );
        return {
          mastheadBottom: masthead.bottom,
          bottomNavTop: bottomNav.top,
          hudTop: hud.top,
          eventCardBottom: eventCard.bottom,
          maxChoiceBottom: Math.max(...choiceRects.map((r) => r.bottom)),
          choiceCount: choiceRects.length,
        };
      });
      expect(metrics.choiceCount).toBeGreaterThanOrEqual(3);
      expect(metrics.hudTop).toBeGreaterThanOrEqual(metrics.mastheadBottom - 1);
      expect(metrics.maxChoiceBottom).toBeLessThanOrEqual(metrics.bottomNavTop + 1);
      expect(metrics.eventCardBottom).toBeLessThanOrEqual(metrics.bottomNavTop + 1);
    };

    await assertFitsSingleMobileScreen();

    const playLight = await runLayoutAudit();
    expect(playLight.overflowPx).toBeLessThanOrEqual(1);
    expect(playLight.unauthorizedShadows).toEqual([]);
    expect(playLight.monoHangul).toEqual([]);

    // 3. Age 10: tapping 자산·부동산 opens visible in-viewport bottom sheet with 20세 notice, closes via Escape
    await page.getByTestId('il-mobile-panel-toggle').click();
    const age10Sheet = page.getByTestId('il-mobile-sheet-assets');
    await expect(age10Sheet).toBeVisible();
    await expect(page.getByTestId('il-age20-notice')).toBeVisible();
    const age10NoticeBox = await page.getByTestId('il-age20-notice').boundingBox();
    expect(age10NoticeBox).not.toBeNull();
    expect(age10NoticeBox!.y).toBeGreaterThan(0);
    expect(age10NoticeBox!.y + age10NoticeBox!.height).toBeLessThanOrEqual(780);
    await page.keyboard.press('Escape');
    await expect(age10Sheet).toBeHidden();

    // Advance 1 turn -> Turn 2 with 직전 결과 still fits inside ONE 390x780 viewport!
    await page.getByTestId('il-choice-0').click();
    await expect(page.getByTestId('il-age-display')).toContainText('11세');
    await expect(page.getByTestId('il-last-feedback')).toBeVisible();
    await assertFitsSingleMobileScreen();

    // 4. Tapping 연대기 opens mobile chronicle bottom sheet cleanly in viewport
    await page.getByTestId('il-mobile-chronicle-toggle').click();
    const chronSheet = page.getByTestId('il-mobile-sheet-chronicle');
    await expect(chronSheet).toBeVisible();
    await expect(page.getByTestId('il-chronicle-feed')).toBeVisible();
    await expect(page.getByTestId('il-chronicle-feed')).toContainText('10세');
    await page.getByTestId('il-mobile-sheet-close').click();
    await expect(chronSheet).toBeHidden();

    // Advance to age 20 to verify adult 4-asset allocation bottom sheet & housing panel
    for (let step = 0; step < 9; step += 1) {
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-age-display')).toContainText('20세');

    // 5. Open 자산·부동산 at age 20+: immediately visible in viewport, 4 assets sum to 100%, preset & +10% work
    await page.getByTestId('il-mobile-panel-toggle').click();
    await expect(page.getByTestId('il-mobile-sheet-assets')).toBeVisible();

    const summaryBefore = (await page.getByTestId('il-alloc-summary').textContent()) ?? '';
    expect(summaryBefore).toContain('예금');
    expect(summaryBefore).toContain('국내');
    expect(summaryBefore).toContain('미국');
    expect(summaryBefore).toContain('고위험');
    const pctsBefore = [...summaryBefore.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
    expect(pctsBefore).toHaveLength(4);
    expect(pctsBefore.reduce((a, b) => a + b, 0)).toBe(100);

    await page.getByTestId('il-preset-us_focus').click();
    await expect(page.getByTestId('il-alloc-usStockPct')).toHaveText('65%');
    await expect(page.getByTestId('il-alloc-cashPct')).toHaveText('15%');
    await expect(page.getByTestId('il-alloc-highRiskPct')).toHaveText('5%');

    await page.getByTestId('il-alloc-inc-cashPct').click();
    await expect(page.getByTestId('il-alloc-cashPct')).toHaveText('25%');
    const summaryAfter = (await page.getByTestId('il-alloc-summary').textContent()) ?? '';
    const pctsAfter = [...summaryAfter.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
    expect(pctsAfter.reduce((a, b) => a + b, 0)).toBe(100);

    // Audit open bottom sheet layout in light & dark mode (zero shadow, zero overflow, zero mono Hangul)
    const sheetLightAudit = await runLayoutAudit();
    expect(sheetLightAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(sheetLightAudit.unauthorizedShadows).toEqual([]);
    expect(sheetLightAudit.monoHangul).toEqual([]);

    // Keyboard shortcut '1' must stay paused while bottom sheet is open
    await page.keyboard.press('1');
    await expect(page.getByTestId('il-age-display')).toContainText('20세');
    // Housing action button is rendered inside the adult bottom sheet
    await expect(page.getByTestId('il-quick-buy-home')).toBeAttached();

    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveClass(/dark/);
    const sheetDarkAudit = await runLayoutAudit();
    expect(sheetDarkAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(sheetDarkAudit.unauthorizedShadows).toEqual([]);
    expect(sheetDarkAudit.monoHangul).toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    // Close via backdrop click at top of viewport (above the bottom sheet)
    await page.getByTestId('il-mobile-sheet-backdrop').click({ position: { x: 195, y: 40 } });
    await expect(page.getByTestId('il-mobile-sheet-assets')).toBeHidden();

    // 6. Stress-verify 5-choice unlocked turn + 직전 결과 on both 390x780 & 390x664 (iPhone Safari height)
    // and verify 1억+ net worth never truncates on 360x640
    await page.goto('/investor-life?seed=5');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    for (const idx of [2, 2, 0, 1, 2, 1, 2, 0, 0, 0, 2, 2]) {
      await page.getByTestId(`il-choice-${idx}`).click();
    }
    await expect(page.getByTestId('il-event-title')).toContainText('첫 직장 입사와 커리어 출발선');
    await expect(page.locator('[data-testid^="il-choice-"]')).toHaveCount(5);
    await expect(page.getByTestId('il-last-feedback')).toBeVisible();
    await assertFitsSingleMobileScreen();

    // Also fits inside compact 390x664 (iPhone Safari visible toolbar height)
    await page.setViewportSize({ width: 390, height: 664 });
    await assertFitsSingleMobileScreen();

    // Verify 360x640 narrow screen has zero horizontal overflow and zero net worth clipping at 1억+
    await page.setViewportSize({ width: 360, height: 640 });
    for (let step = 0; step < 6; step += 1) {
      await page.getByTestId('il-choice-0').click();
    }
    const narrowCheck = await page.evaluate(() => {
      const nw = document.querySelector('[data-testid="il-networth-display"]');
      const mkt = document.querySelector('[data-testid="il-market-strip"]');
      return {
        docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        nwTruncated: nw ? nw.scrollWidth > nw.clientWidth + 1 : false,
        mktOverflow: mkt ? mkt.scrollWidth > mkt.clientWidth + 1 : false,
      };
    });
    expect(narrowCheck.docOverflow).toBeLessThanOrEqual(1);
    expect(narrowCheck.nwTruncated).toBe(false);
    expect(narrowCheck.mktOverflow).toBe(false);

    // Restore 390x780, advance rapidly to epilogue and audit dark mode
    await page.setViewportSize({ width: 390, height: 780 });
    for (let guard = 0; guard < 45; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
    await expect(page.locator('[data-il-page-header]')).toBeVisible();
    await page.getByTestId('il-codex-toggle').click();

    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveClass(/dark/);
    const epilogueDark = await runLayoutAudit();
    expect(epilogueDark.bodyBg).toBe('rgb(20, 19, 18)');
    expect(epilogueDark.overflowPx).toBeLessThanOrEqual(1);
    expect(epilogueDark.unauthorizedShadows).toEqual([]);
    expect(epilogueDark.monoHangul).toEqual([]);

    await page.emulateMedia({ colorScheme: 'light' });
    expect(consoleErrors).toEqual([]);
  });

  test('Mid-run pagehide after >= 3 turns dispatches 1-time anonymous abandonment telemetry batch via sendBeacon', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Spy on Blob payload handed to navigator.sendBeacon while keeping real network delivery intact
    await page.addInitScript(() => {
      const captured: string[] = [];
      (window as unknown as { __capturedBeacons?: string[] }).__capturedBeacons = captured;
      const origBeacon = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = ((url: string | URL, data?: BodyInit | null) => {
        if (String(url).includes('/api/investor-life/telemetry') && data instanceof Blob) {
          void data.text().then((txt) => captured.push(txt));
        }
        return origBeacon(url, data);
      }) as typeof navigator.sendBeacon;
    });

    await page.goto('/investor-life?seed=20260401');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();

    // Play 4 turns (ages 10 -> 14) so picks.length === 4 >= 3
    for (let step = 0; step < 4; step += 1) {
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-age-display')).toContainText('14세');

    // Trigger pagehide so the real navigator.sendBeacon handler fires and hits the real API (201)
    const [beaconRes] = await Promise.all([
      page.waitForResponse(
        (res) =>
          res.url().includes('/api/investor-life/telemetry') &&
          res.request().method() === 'POST',
      ),
      page.evaluate(() => {
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
      }),
    ]);

    expect(beaconRes.status()).toBe(201);
    const serverAck = (await beaconRes.json()) as {
      accepted: boolean;
      reason: string;
      kind: string;
    };
    expect(serverAck).toEqual({ accepted: true, reason: 'recorded', kind: 'run_batch' });

    await expect
      .poll(
        () =>
          page.evaluate(
            () =>
              ((window as unknown as { __capturedBeacons?: string[] }).__capturedBeacons ?? [])
                .length,
          ),
        { timeout: 3000 },
      )
      .toBe(1);
    const rawBody = await page.evaluate(
      () =>
        ((window as unknown as { __capturedBeacons?: string[] }).__capturedBeacons ?? [])[0] ?? '',
    );
    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    expect(payload.kind).toBe('run_batch');
    expect(payload.outcomeType).toBe('abandoned');
    expect(payload.finalAge).toBe(14);
    expect(Array.isArray(payload.picks)).toBe(true);
    expect((payload.picks as unknown[]).length).toBe(4);
    expect('finalNetWorthMan' in payload).toBe(false);
    expect('cashMan' in payload).toBe(false);
    expect('annualIncomeMan' in payload).toBe(false);

    // Firing pagehide a second time must be deduplicated client-side (zero duplicate telemetry requests)
    let extraTelemetryPosts = 0;
    page.on('request', (req) => {
      if (req.url().includes('/api/investor-life/telemetry') && req.method() === 'POST') {
        extraTelemetryPosts += 1;
      }
    });
    await page.evaluate(() => {
      window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
    });
    await page.waitForTimeout(300);
    expect(extraTelemetryPosts).toBe(0);
    expect(consoleErrors).toEqual([]);
  });
});
