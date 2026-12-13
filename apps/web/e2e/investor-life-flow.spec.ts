import fs from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.describe('Flagship Korean 250-Year Full-Life Simulation (/investor-life v4.0) E2E', () => {
  test('Home entry, /tools cross-link, /sitemap.xml & /privacy expose /investor-life v4.0 cleanly', async ({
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

    // 4-tab main navigation order: home -> life (2nd tab) -> tools -> research
    const navTabs = page.locator('header[data-site-nav] a[data-nav-tab]');
    await expect(navTabs).toHaveCount(4);
    const tabOrder = await navTabs.evaluateAll((els) =>
      els.map((el) => ({
        id: el.getAttribute('data-nav-tab'),
        href: el.getAttribute('href'),
        label: (el.textContent ?? '').trim(),
      })),
    );
    expect(tabOrder).toEqual([
      { id: 'home', href: '/', label: '라운드 홈' },
      { id: 'life', href: '/investor-life', label: '투자 인생' },
      { id: 'tools', href: '/tools', label: '계산기' },
      { id: 'research', href: '/research', label: '리서치' },
    ]);

    // Home featured life simulation entry section navigates to /investor-life
    await expect(page.getByTestId('home-investor-life-section')).toBeVisible();
    await expect(page.getByTestId('home-investor-life-section')).toContainText('투자 인생 시뮬레이션');
    await expect(page.getByTestId('home-investor-life-section')).toContainText('한 평생');
    await page.getByTestId('home-open-investor-life').click();
    await expect(page).toHaveURL(/\/investor-life$/);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('investor-life-sim')).toBeVisible();
    await expect(page.locator('header[data-site-nav] a[data-nav-tab="life"]')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.locator('[data-site-masthead] h1')).toContainText('투자 인생 시뮬레이션');
    await expect(page.locator('main a[href="/tools/tax-saving-accounts"] h3')).toHaveText(
      '절세계좌 시뮬레이터',
    );
    const footerNavHrefs = await page
      .locator('footer a')
      .evaluateAll((els) => els.slice(0, 4).map((el) => el.getAttribute('href')));
    expect(footerNavHrefs).toEqual(['/', '/investor-life', '/tools', '/research']);

    // /tools cross-links to /investor-life with unified title & no internal baseline threshold wording
    await page.goto('/tools');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('tools-open-investor-life')).toHaveAttribute(
      'href',
      '/investor-life',
    );
    await expect(page.getByTestId('tools-open-investor-life')).toContainText('투자 인생 시뮬레이션');
    await expect(page.getByTestId('tools-open-investor-life')).toContainText('0세로 태어나');
    await expect(page.locator('main')).not.toContainText('기준선 1위 전략');
    await expect(page.locator('main')).not.toContainText('실집계 1위 전략');

    // /sitemap.xml includes /investor-life and omits /bear-market
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain('/investor-life</loc>');
    expect(sitemapText).not.toContain('/bear-market</loc>');

    // /privacy discloses /investor-life v4.0 local archive, 10-year age buckets & hashed stats
    await page.goto('/privacy');
    await expect(page.locator('main')).toContainText('투자 인생 시뮬레이션');
    await expect(page.locator('main')).toContainText('/investor-life');
    await expect(page.locator('main')).toContainText('내 인생 아카이브');
    await expect(page.locator('main')).toContainText('단방향 해시(SHA-256)');
    await expect(page.locator('main')).toContainText('10세 단위 연령 구간');
    await expect(page.locator('main')).toContainText('엔딩 반응');

    expect(consoleErrors).toEqual([]);
  });

  test('Desktop v4.0 full-life play: v1->v2 archive migration, 0-to-end variable skip, 2-layer ledger, open ending SVG chart, infinite archive, PNG card & 0014 D1 API', async ({
    page,
    context,
    request,
    baseURL,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/investor-life');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    // 1. Verify safe one-time v1 codex -> v2 infinite archive localStorage migration
    await page.evaluate(() => {
      window.localStorage.removeItem('round-investor-life-archive-v2');
      window.localStorage.removeItem('round-investor-life-session-v1');
      window.localStorage.setItem(
        'round-investor-life-codex-v1',
        JSON.stringify({
          unlocked: {
            early_fire_quiet: {
              count: 2,
              firstUnlockedAt: '2026-12-01T00:00:00.000Z',
              bestNetWorthMan: 120000,
            },
          },
        }),
      );
    });
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('il-archive-count')).toHaveText('1편');
    await page.getByTestId('il-archive-toggle').click();
    await expect(page.getByTestId('il-archive-list')).toBeVisible();
    await expect(page.getByTestId('il-archive-item-v1_early_fire_quiet')).toBeVisible();
    const v1StillPreserved = await page.evaluate(() =>
      Boolean(window.localStorage.getItem('round-investor-life-codex-v1')),
    );
    expect(v1StillPreserved).toBe(true);

    // Clear storage for a clean fresh run
    await page.evaluate(() => {
      window.localStorage.removeItem('round-investor-life-archive-v2');
      window.localStorage.removeItem('round-investor-life-codex-v1');
      window.localStorage.removeItem('round-investor-life-session-v1');
      window.localStorage.removeItem('round-il-recent-openings');
      window.sessionStorage.removeItem('round-il-recent-openings');
    });
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('il-archive-count')).toHaveText('0편');

    // Exercise streamlined Phase 1 character entry: uniform 0-year-old baby preview + Gender toggle + optional Name (zero upfront hair/face selectors)
    await expect(page.getByTestId('il-avatar-maker')).toBeVisible();
    await expect(page.getByTestId('il-maker-preview-svg')).toBeVisible();
    await expect(page.getByTestId('il-maker-preview-svg')).toHaveAttribute('data-age-stage', 'baby');
    await expect(page.getByTestId('il-hair-select')).toHaveCount(0);
    await expect(page.getByTestId('il-face-select')).toHaveCount(0);
    await expect(page.getByTestId('il-avatar-random-btn')).toHaveCount(0);

    await expect(page.getByTestId('il-maker-preview-svg')).toHaveAttribute(
      'data-avatar-gender',
      'male',
    );
    await page.getByTestId('il-gender-opt-female').click();
    await expect(page.getByTestId('il-maker-preview-svg')).toHaveAttribute(
      'data-avatar-gender',
      'female',
    );

    const activeNameInput = page.getByTestId('il-name-input');
    // Stripped-only invalid characters stay honest in live preview ("시대 자동 작명")
    await activeNameInput.fill('<>"""');
    await expect(page.getByTestId('il-maker-name-preview')).toHaveText('시대 자동 작명');
    await activeNameInput.fill('서연');
    await expect(page.getByTestId('il-maker-name-preview')).toHaveText('서연');

    // Roll birth & verify custom name/gender persistence, uniform baby portrait, family backdrop, zero probability badge, and 5 consecutive fresh openings
    await page.getByTestId('il-birth-btn').click();
    await expect(page.getByTestId('il-birth-card')).toBeVisible();
    await expect(page.getByTestId('il-birth-name')).toHaveText('서연');
    await expect(page.getByTestId('il-birth-portrait')).toHaveAttribute(
      'data-avatar-gender',
      'female',
    );
    await expect(page.getByTestId('il-birth-portrait')).toHaveAttribute('data-age-stage', 'baby');
    await expect(page.getByTestId('il-birth-backdrop')).toBeVisible();
    await expect(page.getByTestId('il-birth-year')).toBeVisible();
    await expect(page.getByTestId('il-birth-region')).toBeVisible();
    await expect(page.getByTestId('il-birth-tier')).toBeVisible();
    await expect(page.getByTestId('il-birth-card')).not.toContainText('이 조합 확률');

    // Clearing custom name via inline editor restores automatic era-appropriate naming
    await page.getByTestId('il-birth-edit-avatar-toggle').click();
    await page.getByTestId('il-name-input').fill('');
    await page.getByTestId('il-birth-edit-avatar-toggle').click();
    await expect(page.getByTestId('il-birth-name')).not.toHaveText('서연');

    const rolledOpeningTitles = new Set<string>();
    for (let r = 0; r < 5; r += 1) {
      if (r > 0) {
        await page.getByTestId('il-reroll-btn').click();
        await expect(page.getByTestId('il-birth-card')).toBeVisible();
      }
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();
      const openingTitle = ((await page.getByTestId('il-event-title').textContent()) ?? '').trim();
      expect(openingTitle).not.toContain('돌잡이');
      rolledOpeningTitles.add(openingTitle);
      await page.getByTestId('il-restart-btn').click();
      await expect(page.getByTestId('il-birth-stage')).toBeVisible();
    }
    expect(rolledOpeningTitles.size).toBe(5);
    const persistedOpenings = await page.evaluate(() => {
      const raw = window.localStorage.getItem('round-il-recent-openings');
      return raw ? (JSON.parse(raw) as string[]) : [];
    });
    expect(persistedOpenings).toHaveLength(5);
    expect(new Set(persistedOpenings).size).toBe(5);

    // Cross-tab persistence: a brand-new tab with empty sessionStorage reads localStorage & avoids all 5 openings
    const freshTab = await context.newPage();
    await freshTab.goto('/investor-life');
    await freshTab.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    const freshTabSessionVal = await freshTab.evaluate(() =>
      window.sessionStorage.getItem('round-il-recent-openings'),
    );
    expect(freshTabSessionVal).toBeNull();
    await freshTab.getByTestId('il-birth-btn').click();
    await expect(freshTab.getByTestId('il-birth-card')).toBeVisible();
    await freshTab.getByTestId('il-start-life-btn').click();
    await expect(freshTab.getByTestId('il-playing-stage')).toBeVisible();
    const sixthOpeningTitle = ((await freshTab.getByTestId('il-event-title').textContent()) ?? '').trim();
    expect(rolledOpeningTitles.has(sixthOpeningTitle)).toBe(false);
    const persistedAfterSixth = await freshTab.evaluate(() => {
      const raw = window.localStorage.getItem('round-il-recent-openings');
      return raw ? (JSON.parse(raw) as string[]) : [];
    });
    expect(persistedAfterSixth).toHaveLength(6);
    expect(new Set(persistedAfterSixth).size).toBe(6);
    await freshTab.close();

    // Start playing deterministic 1983 modern seed from age 0 (opening scene 1/3, zero doljabi)
    await page.goto('/investor-life?seed=20260401');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('il-birth-card')).toBeVisible();
    await expect(page.getByTestId('il-birth-year')).toHaveText('1983');
    await expect(page.getByTestId('il-scene-plate')).toHaveAttribute(
      'data-scene-art-id',
      'era-1975-growth',
    );
    await expect(page.getByTestId('il-birth-portrait')).toBeVisible();
    const heroName = ((await page.getByTestId('il-birth-name').textContent()) ?? '').trim();
    expect(heroName.length).toBeGreaterThanOrEqual(2);
    await page.getByTestId('il-start-life-btn').click();

    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    // Playing stage is 100% modular hand-drawn SVG diorama (zero watercolor plates during play)
    await expect(page.getByTestId('il-scene-plate')).toHaveCount(0);
    await expect(page.getByTestId('il-diorama-stage')).toBeVisible();
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-age-stage', 'baby');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-country-id', 'kr');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute(
      'data-era-window',
      'growth_1975',
    );
    await expect(page.getByTestId('il-age-display')).toContainText('0세');
    await expect(page.getByTestId('il-hud')).toContainText(heroName);
    await expect(page.getByTestId('il-playing-stage')).toHaveAttribute(
      'data-il-mode',
      'childhood_scene',
    );
    await expect(page.getByTestId('il-scene-phase-label')).toHaveCount(0);
    await expect(page.getByTestId('il-event-title')).not.toContainText('돌잡이');
    // Minimal focused play stage: market ticker & era headline live inside the on-demand '자산 시장' drawer (with Tab focus trap & focus restoration)
    await expect(page.getByTestId('il-era-headline')).toHaveCount(0);
    await expect(page.getByTestId('il-market-strip')).toHaveCount(0);
    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-drawer')).toBeVisible();
    await expect(page.getByTestId('il-era-headline')).toBeVisible();
    await expect(page.getByTestId('il-market-strip')).toHaveCount(0);
    for (let t = 0; t < 8; t += 1) {
      await page.keyboard.press('Tab');
      const focusedInsideDrawer = await page.evaluate(() => {
        const drawer = document.querySelector('[data-testid="il-drawer"]');
        return Boolean(drawer && drawer.contains(document.activeElement));
      });
      expect(focusedInsideDrawer).toBe(true);
    }
    await page.getByTestId('il-drawer-close').click();
    await expect(page.getByTestId('il-drawer')).toHaveCount(0);

    // Turn 0 immediate restart skips 2-step confirmation
    await page.getByTestId('il-restart-btn').click();
    await expect(page.getByTestId('il-birth-stage')).toBeVisible();

    // Restart deterministic 1983 modern seed from age 0
    await page.goto('/investor-life?seed=20260401');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();

    // Choice 1 via mouse click -> advances via variable skip, shows Layer 1 feedback & Layer 2 ledger/chronicle
    await page.getByTestId('il-choice-0').click();
    const ageAfterTurn1 = Number.parseInt(
      ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
      10,
    );
    expect(ageAfterTurn1).toBeGreaterThanOrEqual(1);
    await expect(page.getByTestId('il-last-feedback')).toBeVisible();

    // 2-step restart confirmation guard after >= 1 turn: 1st click keeps run alive; Escape & cancel close; confirm resets to birth
    await page.getByTestId('il-restart-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    await expect(page.getByTestId('il-restart-confirm-group')).toContainText('다시 시작할까요?');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('il-restart-btn')).toBeVisible();

    await page.getByTestId('il-restart-btn').click();
    await expect(page.getByTestId('il-restart-confirm-group')).toContainText('다시 시작할까요?');
    await page.getByTestId('il-restart-cancel-btn').click();
    await expect(page.getByTestId('il-restart-btn')).toBeVisible();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();

    await page.getByTestId('il-restart-btn').click();
    await page.getByTestId('il-restart-confirm-btn').click();
    await expect(page.getByTestId('il-birth-stage')).toBeVisible();

    // Restart deterministic 1983 modern seed from age 0 and advance turn 1 cleanly
    await page.goto('/investor-life?seed=20260401');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();
    await page.getByTestId('il-choice-0').click();
    await expect(page.getByTestId('il-last-feedback')).toBeVisible();

    // Unified on-demand Chronicle/Ledger drawer works identically on desktop & mobile
    await page.getByTestId('il-drawer-toggle-chronicle').click();
    await expect(page.getByTestId('il-drawer')).toBeVisible();
    await expect(page.getByTestId('il-chronicle-feed')).toBeVisible();
    await page.getByTestId('il-ledger-tab').click();
    await expect(page.getByTestId('il-cumulative-ledger')).toBeVisible();
    await page.getByTestId('il-drawer-close').click();
    await expect(page.getByTestId('il-drawer')).toHaveCount(0);

    // Choice 2 via keyboard shortcut '1' -> advances to Scene 3 (late teen)
    await page.keyboard.press('1');
    const ageAfterTurn2 = Number.parseInt(
      ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
      10,
    );
    expect(ageAfterTurn2).toBeGreaterThanOrEqual(ageAfterTurn1);

    // Finish Scene 3 (exact 3 childhood scenes total) -> enters 20세 Adult 4-Axis Active Hub!
    for (let guard = 0; guard < 5; guard += 1) {
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await beatBtn.click();
        continue;
      }
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      await page.getByTestId('il-choice-0').click();
    }
    if (await page.getByTestId('il-result-beat-continue').isVisible()) {
      await page.getByTestId('il-result-beat-continue').click();
    }
    const adultAge = Number.parseInt(
      ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
      10,
    );
    expect(adultAge).toBe(20);
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();
    await expect(page.getByTestId('il-playing-stage')).toHaveAttribute('data-il-mode', 'hub');
    await expect(page.getByTestId('il-scene-plate')).toHaveCount(0);
    await expect(page.getByTestId('il-diorama-stage')).toBeVisible();
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute(
      'data-age-stage',
      'young_adult',
    );
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute(
      'data-era-window',
      'crisis_1997',
    );
    // Verify streamlined 2x3 curated Hub: zero legacy 4-tabs, zero 1년/2년 toggle, zero time-advance button, zero multi-line LifeFeed
    await expect(page.getByTestId('il-hub-tab-career')).toHaveCount(0);
    await expect(page.getByTestId('il-hub-tab-assets')).toHaveCount(0);
    await expect(page.getByTestId('il-hub-tab-relations')).toHaveCount(0);
    await expect(page.getByTestId('il-hub-tab-growth')).toHaveCount(0);
    await expect(page.getByTestId('il-step-opt-1')).toHaveCount(0);
    await expect(page.getByTestId('il-step-opt-2')).toHaveCount(0);
    await expect(page.getByTestId('il-advance-time-btn')).toHaveCount(0);
    await expect(page.getByTestId('il-life-feed')).toHaveCount(0);

    await expect(page.getByTestId('il-actions-remaining')).toContainText('2개 선택');
    await expect(page.getByTestId('il-hub-reaction-line')).toContainText('성인기 개막');
    const initialTileGrid = page.locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]');
    await expect(initialTileGrid).toHaveCount(6);

    // Market ticker & named relations open cleanly on-demand via unified 3-tab drawer
    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-market-strip')).toBeVisible();
    await page.getByTestId('il-drawer-tab-relations').click();
    await expect(page.getByTestId('il-relations-sidebar')).toBeVisible();
    await page.getByTestId('il-drawer-close').click();

    // Pick 1: First job tile -> immediate room reaction, period-frozen slot stays in place as '완료', 1-pick skip link appears
    const initialSlotIds = await initialTileGrid.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-testid')),
    );
    await page.getByTestId('il-hub-action-career_first_job').click();
    await expect(page.getByTestId('il-actions-remaining')).toContainText('1개 더 선택');
    await expect(page.getByTestId('il-hub-skip-advance')).toBeVisible();
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-activity', 'celebrate');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-pose', 'celebrate');
    const bubbleAboveHead = await page.evaluate(() => {
      const bubble = document.querySelector('[data-il-bubble-icon]')?.getBoundingClientRect();
      const hero = document.querySelector('[data-il-diorama-bob="true"]')?.getBoundingClientRect();
      if (!bubble || !hero) return false;
      return bubble.bottom < hero.top + hero.height * 0.55;
    });
    expect(bubbleAboveHead).toBe(true);
    const habitAfterPick1 = Number(
      (await page.getByTestId('il-diorama-stage').getAttribute('data-habit-total')) ?? '0',
    );
    expect(habitAfterPick1).toBeGreaterThanOrEqual(2);
    const afterPick1SlotIds = await initialTileGrid.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-testid')),
    );
    expect(afterPick1SlotIds).toEqual(initialSlotIds);
    await expect(page.getByTestId('il-hub-action-career_first_job')).toBeDisabled();
    await expect(page.getByTestId('il-hub-action-career_first_job')).toContainText('완료');

    // Inline '더 보기' sheet: 0-cost portfolio preset closes sheet & reacts immediately in room; relations list stays intact
    await page.getByTestId('il-hub-more-toggle').click();
    await expect(page.getByTestId('il-hub-more-sheet')).toBeVisible();
    await expect(page.getByTestId('il-relations-hub')).toBeVisible();
    await expect(page.getByTestId('il-hub-action-rel_care_mother')).toContainText('-70만');
    await expect(page.getByTestId('il-hub-action-rel_hangout_friend')).toContainText('-60만');
    await page.getByTestId('il-hub-preset-us_focus').click();
    await expect(page.getByTestId('il-hub-more-sheet')).toHaveCount(0);
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-activity', 'finance_chart');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-pose', 'chart_check');
    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-alloc-usStockPct')).toHaveText('65%');
    await expect(page.getByTestId('il-alloc-cashPct')).toHaveText('15%');
    await expect(page.getByTestId('il-alloc-highRiskPct')).toHaveText('5%');
    await page.getByTestId('il-drawer-close').click();

    // Pick 2 via inline '더 보기' sheet (rel_find_partner) -> partner visitor appears + ~0.9s auto-advance advances age automatically!
    await page.getByTestId('il-hub-more-toggle').click();
    await expect(page.getByTestId('il-hub-more-sheet')).toBeVisible();
    await page.getByTestId('il-hub-action-rel_find_partner').click();
    await expect(page.getByTestId('il-hub-more-sheet')).toHaveCount(0);
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-activity', 'social_date');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-visitor', 'partner_date');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-outfit', 'date_smart');
    await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');
    await expect
      .poll(
        async () =>
          Number.parseInt(
            ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
            10,
          ),
        { timeout: 3000 },
      )
      .toBeGreaterThanOrEqual(21);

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

    // Complete remaining life via mixed 2-tile auto-advance (with immediate canvas click / Enter skip), 1-pick skip & pop-in crossroad cards
    let verifiedClickSkipAutoAdvance = false;
    let sawSeniorPaceAdvance = false;
    let verifiedQuickHomeUiSync = false;
    const seenAgeStages = new Set<string>(['baby', 'young_adult']);
    for (let guard = 0; guard < 240; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) {
        break;
      }
      const dioramaStage = page.getByTestId('il-diorama-stage');
      if (await dioramaStage.isVisible()) {
        const stg = await dioramaStage.getAttribute('data-age-stage');
        if (stg) seenAgeStages.add(stg);
      }
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await expect(page.getByTestId('il-result-beat')).toBeVisible();
        await beatBtn.click();
        continue;
      }
      const hubPanel = page.getByTestId('il-hub-panel');
      if (await hubPanel.isVisible()) {
        const isAdv = await hubPanel.getAttribute('data-auto-advancing');
        if (isAdv === 'true') {
          await page.getByTestId('il-living-canvas').click();
          verifiedClickSkipAutoAdvance = true;
          continue;
        }
        const curAge = Number.parseInt(
          ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
          10,
        );
        // Verify on-demand Assets drawer quickBuyHome -> quickSellHome updates reaction line & chronicle immediately
        if (!verifiedQuickHomeUiSync && curAge >= 28 && guard % 3 === 0) {
          await page.getByTestId('il-drawer-toggle-assets').click();
          const quickBuyBtn = page.getByTestId('il-quick-buy-home');
          if ((await quickBuyBtn.isVisible()) && (await quickBuyBtn.isEnabled())) {
            await quickBuyBtn.click();
            await expect(page.getByTestId('il-quick-sell-home')).toBeVisible();
            await page.getByTestId('il-quick-sell-home').click();
            await page.getByTestId('il-drawer-tab-chronicle').click();
            await page.getByTestId('il-chronicle-subtab-log').click();
            await expect(page.getByTestId('il-chronicle-feed')).toContainText('보유 주택 매도');
            await expect(page.getByTestId('il-chronicle-feed')).toContainText('내 집 마련');
            await page.getByTestId('il-drawer-close').click();
            await expect(page.getByTestId('il-hub-reaction-line')).toContainText('주택 매도');
            verifiedQuickHomeUiSync = true;
          } else {
            await page.getByTestId('il-drawer-close').click();
          }
        }

        // Exercise 2-pick + immediate canvas click skip once, then use 1-pick + '바로 다음 시기로' for brisk full-life run
        const skipBtn = page.getByTestId('il-hub-skip-advance');
        if (verifiedClickSkipAutoAdvance && (await skipBtn.isVisible())) {
          if (curAge >= 50 && !sawSeniorPaceAdvance) {
            await skipBtn.click();
            sawSeniorPaceAdvance = true;
            continue;
          }
          await skipBtn.click();
          continue;
        }

        const enabledAction = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await enabledAction.isVisible()) {
          await enabledAction.click();
          continue;
        }
        await page.waitForTimeout(100);
        continue;
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      const count = await choices.count();
      if (count === 0) {
        await page.waitForTimeout(50);
        continue;
      }
      // At age 60 retirement crossroad, prefer continuing past 60 so senior pacing & full telemetry picks are exercised
      const continueBtn = page.locator('[data-choice-id="continue_calm_pension"]');
      if (await continueBtn.isVisible()) {
        await continueBtn.click();
      } else {
        await choices.nth(guard % count).click();
      }
    }
    expect(verifiedClickSkipAutoAdvance).toBe(true);
    expect(sawSeniorPaceAdvance).toBe(true);
    expect(verifiedQuickHomeUiSync).toBe(true);
    expect(seenAgeStages.has('midlife')).toBe(true);
    expect(seenAgeStages.has('older_adult')).toBe(true);

    // Verify Open Ending Epilogue Stage
    const epilogue = page.getByTestId('il-epilogue-stage');
    await expect(epilogue).toBeVisible();
    await expect(page.getByTestId('il-scene-plate')).toHaveAttribute(
      'data-scene-art-id',
      'scene-epilogue-sunset',
    );
    await expect
      .poll(async () =>
        page
          .locator('[data-testid="il-scene-plate"] img:not([aria-hidden="true"])')
          .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 960 && img.naturalHeight === 420),
      )
      .toBe(true);
    await expect(page.getByTestId('il-ending-character-name')).toHaveText(heroName);
    await expect(page.getByTestId('il-ending-title')).toBeVisible();
    await expect(page.getByTestId('il-ending-axis')).toBeVisible();
    await expect(page.getByTestId('il-final-networth')).toBeVisible();
    await expect(page.getByTestId('il-growth-album')).toBeVisible();
    await expect(page.getByTestId('il-album-cut-baby')).toHaveAttribute(
      'data-album-age-stage',
      'baby',
    );
    const albumCuts = page.locator('[data-testid^="il-album-cut-"]');
    const albumCutCount = await albumCuts.count();
    expect(albumCutCount).toBeGreaterThanOrEqual(4);
    expect(albumCutCount).toBeLessThanOrEqual(7);

    // Click-to-enlarge modal + Tab focus trap + ArrowRight/ArrowLeft navigation + Escape close
    await page.getByTestId('il-album-cut-baby').click();
    await expect(page.getByTestId('il-album-modal')).toBeVisible();
    await expect(page.getByTestId('il-album-modal')).toHaveAttribute('data-album-modal-slot', 'baby');
    await expect(page.getByTestId('il-album-modal-diorama')).toBeVisible();
    for (let t = 0; t < 6; t += 1) {
      await page.keyboard.press('Tab');
      const focusedInsideModal = await page.evaluate(() => {
        const modal = document.querySelector('[data-testid="il-album-modal"]');
        return Boolean(modal && modal.contains(document.activeElement));
      });
      expect(focusedInsideModal).toBe(true);
    }
    await page.keyboard.press('ArrowRight');
    const secondSlot = await page.getByTestId('il-album-modal').getAttribute('data-album-modal-slot');
    expect(secondSlot).not.toBe('baby');
    await page.keyboard.press('ArrowLeft');
    await expect(page.getByTestId('il-album-modal')).toHaveAttribute('data-album-modal-slot', 'baby');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('il-album-modal')).toHaveCount(0);
    await expect(page.getByTestId('il-butterfly-report')).toBeVisible();
    await expect(page.getByTestId('il-networth-chart')).toBeVisible();
    await expect(page.getByTestId('il-chart-player-path')).toBeVisible();
    // Single hairline figure without outer rounded border card wrapper, preserving 24px gap below chart
    const chartLayoutCheck = await page.getByTestId('il-networth-chart').evaluate((el) => {
      const nextEl = el.nextElementSibling;
      const chartRect = el.getBoundingClientRect();
      const nextRect = nextEl?.getBoundingClientRect();
      return {
        parentTestId: el.parentElement?.getAttribute('data-testid'),
        gapBelowPx: nextRect ? Math.round(nextRect.top - chartRect.bottom) : 0,
      };
    });
    expect(chartLayoutCheck.parentTestId).toBe('il-epilogue-stage');
    expect(chartLayoutCheck.gapBelowPx).toBeGreaterThanOrEqual(20);

    const chartSvg = page.getByTestId('il-networth-chart-svg');
    const readout = page.getByTestId('il-chart-active-readout');
    const finalReadoutText = (await readout.textContent()) ?? '';
    // Keyboard navigation across ages (ArrowLeft / Home / End) with unclipped inset focus outline
    await chartSvg.focus();
    await page.keyboard.press('ArrowLeft');
    const chartFocusOutline = await chartSvg.evaluate((el) => {
      const cs = getComputedStyle(el);
      return {
        outlineStyle: cs.outlineStyle,
        outlineWidth: cs.outlineWidth,
        outlineOffset: cs.outlineOffset,
      };
    });
    expect(chartFocusOutline).toEqual({
      outlineStyle: 'solid',
      outlineWidth: '2px',
      outlineOffset: '-2px',
    });
    const steppedReadoutText = (await readout.textContent()) ?? '';
    expect(steppedReadoutText).not.toBe(finalReadoutText);
    await page.keyboard.press('Home');
    await expect(readout).toContainText('0세');
    await page.keyboard.press('End');
    expect((await readout.textContent()) ?? '').toBe(finalReadoutText);

    // Pointer tap/scrub interaction on chart SVG updates active age cleanly
    const svgBox = await chartSvg.boundingBox();
    expect(svgBox).not.toBeNull();
    await chartSvg.dispatchEvent('pointerdown', {
      clientX: svgBox!.x + svgBox!.width * 0.25,
      clientY: svgBox!.y + svgBox!.height * 0.5,
      pointerType: 'touch',
      buttons: 1,
    });
    const touchedReadoutText = (await readout.textContent()) ?? '';
    expect(touchedReadoutText).not.toBe(finalReadoutText);

    await expect(page.getByTestId('il-stats-section')).toBeVisible();
    // Player's own life axis is always highlighted & internal live threshold count stays hidden
    await expect(page.getByTestId('il-stats-section')).toContainText('내 궤적');
    await expect(page.getByTestId('il-stats-section')).not.toContainText('실집계 전환');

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

    // Infinite archive updated to 1편
    await expect(page.getByTestId('il-archive-count')).toHaveText('1편');

    // Anonymous stats record button (hits local D1 0014 tables)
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
    expect(download.suggestedFilename()).toMatch(/^round-life-\d{4}-\d+y-.+\.png$/);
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

    // Reload and confirm infinite archive persists 1편 with mini character portrait
    await page.reload();
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('il-archive-count')).toHaveText('1편');
    await page.getByTestId('il-archive-toggle').click();
    await expect(page.locator('[data-testid^="il-archive-portrait-"]').first()).toBeVisible();

    // Direct API security checks (v4.0 open-stats schema)
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const uniqueSess = `e2e-il-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const getApi = await request.get('/api/investor-life/stats?tier=middle');
    expect(getApi.status()).toBe(200);
    const getApiJson = (await getApi.json()) as { avgLifespanAge: number; wealthBands: unknown[]; lifeAxes: unknown[] };
    expect(getApiJson.avgLifespanAge).toBeGreaterThan(70);
    expect(getApiJson.wealthBands).toHaveLength(6);
    expect(getApiJson.lifeAxes.length).toBeGreaterThanOrEqual(6);

    const postBadFields = await request.post('/api/investor-life/stats', {
      headers: { Origin: origin },
      data: {
        birthTier: 'middle',
        finalAge: 84,
        endReason: 'natural_passing',
        wealthBand: '3_to_6eok',
        lifeAxis: 'compound_investor',
        sessionId: `${uniqueSess}-bad`,
        finalNetWorthMan: 80000,
      },
    });
    expect(postBadFields.status()).toBe(400);

    const postBadOrigin = await request.post('/api/investor-life/stats', {
      headers: { Origin: 'https://evil.example.com' },
      data: {
        birthTier: 'middle',
        finalAge: 84,
        endReason: 'natural_passing',
        wealthBand: '3_to_6eok',
        lifeAxis: 'compound_investor',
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
        endingId: 'compound_investor',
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
        endingId: 'compound_investor',
        reactionCode: 'fun',
      },
    });
    expect(badTelemetryOrigin.status()).toBe(403);

    expect(consoleErrors).toEqual([]);
  });

  test('Mobile 390x780 & 390x664 zero-swipe 1-screen play across 1901 historic & 2012 future eras, 2-tab bottom-sheet drawers, 360x640 narrow audit & dark mode', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 780 });
    await page.emulateMedia({ colorScheme: 'light' });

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

    const assertFitsSingleMobileScreen = async (opts?: { expectFullFill?: boolean }) => {
      const metrics = await page.evaluate(() => {
        const masthead = document.querySelector('[data-site-masthead]')!.getBoundingClientRect();
        const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
        const hud = document.querySelector('[data-testid="il-hud"]')!.getBoundingClientRect();
        const canvas = document.querySelector('[data-testid="il-living-canvas"]')!.getBoundingClientRect();
        const sidePanel = document.querySelector('[data-testid="il-side-panel"]')!.getBoundingClientRect();
        const stage = document.querySelector('[data-il-living-stage]')!.getBoundingClientRect();
        const guide = document
          .querySelector('[data-testid="investor-life-guide-section"]')!
          .getBoundingClientRect();
        const choiceRects = Array.from(document.querySelectorAll('[data-testid^="il-choice-"]')).map(
          (el) => el.getBoundingClientRect(),
        );
        return {
          innerHeight: window.innerHeight,
          mastheadBottom: masthead.bottom,
          bottomNavTop: bottomNav.top,
          hudTop: hud.top,
          canvasHeight: canvas.height,
          canvasRatio: stage.height > 0 ? canvas.height / stage.height : 0,
          sidePanelTop: sidePanel.top,
          sidePanelBottom: sidePanel.bottom,
          canvasBottom: canvas.bottom,
          guideTop: guide.top,
          choiceCount: choiceRects.length,
        };
      });
      expect(metrics.choiceCount).toBeGreaterThanOrEqual(3);
      expect(metrics.hudTop).toBeGreaterThanOrEqual(metrics.mastheadBottom - 1);
      // Living room canvas stays cleanly unobscured at ~42-52% of living stage height
      expect(metrics.canvasRatio).toBeGreaterThanOrEqual(0.4);
      expect(metrics.canvasRatio).toBeLessThanOrEqual(0.55);
      expect(metrics.sidePanelTop).toBeGreaterThanOrEqual(metrics.canvasBottom - 1);
      expect(metrics.sidePanelBottom).toBeLessThanOrEqual(metrics.bottomNavTop + 1);
      expect(metrics.guideTop).toBeGreaterThanOrEqual(metrics.bottomNavTop - 1);
      expect(metrics.guideTop).toBeGreaterThanOrEqual(metrics.innerHeight - 1);
      if (opts?.expectFullFill) {
        expect(metrics.bottomNavTop - metrics.sidePanelBottom).toBeLessThanOrEqual(16);
      }
      return metrics;
    };

    // Part 0: Unrolled mobile entry screen fills 100% of first viewport with slim masthead & hidden page intro header
    await page.goto('/investor-life');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.locator('html')).toHaveAttribute('data-il-phase', 'birth');
    await expect(page.locator('[data-il-page-header]')).toHaveCount(0);
    const landingMetrics = await page.evaluate(() => {
      const masthead = document.querySelector('[data-site-masthead]')!.getBoundingClientRect();
      const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
      const birthStage = document.querySelector('[data-testid="il-birth-stage"]')!.getBoundingClientRect();
      const birthBtn = document.querySelector('[data-testid="il-birth-btn"]')!.getBoundingClientRect();
      const guide = document
        .querySelector('[data-testid="investor-life-guide-section"]')!
        .getBoundingClientRect();
      return {
        innerHeight: window.innerHeight,
        mastheadHeight: masthead.height,
        mastheadBottom: masthead.bottom,
        bottomNavTop: bottomNav.top,
        birthStageTop: birthStage.top,
        birthStageBottom: birthStage.bottom,
        birthBtnBottom: birthBtn.bottom,
        guideTop: guide.top,
      };
    });
    expect(landingMetrics.mastheadHeight).toBeLessThanOrEqual(54);
    expect(landingMetrics.birthStageTop).toBeGreaterThanOrEqual(landingMetrics.mastheadBottom - 1);
    expect(landingMetrics.birthBtnBottom).toBeLessThanOrEqual(landingMetrics.bottomNavTop + 1);
    expect(landingMetrics.bottomNavTop - landingMetrics.birthStageBottom).toBeLessThanOrEqual(16);
    expect(landingMetrics.guideTop).toBeGreaterThanOrEqual(landingMetrics.innerHeight - 1);

    // Compact phones (360x640 & 390x664) still fit the 5-second character maker & birth CTA above bottom nav
    for (const compactEntryVp of [
      { width: 360, height: 640 },
      { width: 390, height: 664 },
    ]) {
      await page.setViewportSize(compactEntryVp);
      const compactEntry = await page.evaluate(() => {
        const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
        const birthBtn = document.querySelector('[data-testid="il-birth-btn"]')!.getBoundingClientRect();
        const maker = document.querySelector('[data-testid="il-avatar-maker"]')!.getBoundingClientRect();
        const guide = document
          .querySelector('[data-testid="investor-life-guide-section"]')!
          .getBoundingClientRect();
        return {
          innerHeight: window.innerHeight,
          bottomNavTop: bottomNav.top,
          makerBottom: maker.bottom,
          birthBtnBottom: birthBtn.bottom,
          guideTop: guide.top,
        };
      });
      expect(compactEntry.makerBottom).toBeLessThanOrEqual(compactEntry.bottomNavTop + 1);
      expect(compactEntry.birthBtnBottom).toBeLessThanOrEqual(compactEntry.bottomNavTop + 1);
      expect(compactEntry.guideTop).toBeGreaterThanOrEqual(compactEntry.innerHeight - 1);
      const compactEntryAudit = await runLayoutAudit();
      expect(compactEntryAudit.overflowPx).toBeLessThanOrEqual(1);
      expect(compactEntryAudit.unauthorizedShadows).toEqual([]);
      expect(compactEntryAudit.monoHangul).toEqual([]);
    }
    await page.setViewportSize({ width: 390, height: 780 });

    // Manual scroll on entry screen smoothly reveals Tier 2 guide below the fold
    await page.getByTestId('investor-life-guide-section').scrollIntoViewIfNeeded();
    const guideVisibleAfterScroll = await page
      .getByTestId('investor-life-guide-section')
      .evaluate((el) => el.getBoundingClientRect().top < window.innerHeight);
    expect(guideVisibleAfterScroll).toBe(true);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));

    // Part A: 1901 Historic Era Birth (seed=7) -> era-adaptive city/copy, 0세 single-screen play & 2-tab mobile sheet
    await page.goto('/investor-life?seed=7');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.locator('html')).toHaveAttribute('data-il-phase', 'birth');
    await expect(page.locator('[data-il-page-header]')).toHaveCount(0);
    await expect(page.getByTestId('il-birth-year')).toHaveText('1901');
    await expect(page.getByTestId('il-birth-card')).toContainText('대한제국 말기');
    await expect(page.getByTestId('il-birth-card')).not.toContainText('이 조합 확률');
    await expect(page.getByTestId('il-birth-card')).not.toContainText('신도시 청약');

    const rolledBirthMetrics = await page.evaluate(() => {
      const masthead = document.querySelector('[data-site-masthead]')!.getBoundingClientRect();
      const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
      const birthStage = document.querySelector('[data-testid="il-birth-stage"]')!.getBoundingClientRect();
      const guide = document
        .querySelector('[data-testid="investor-life-guide-section"]')!
        .getBoundingClientRect();
      return {
        innerHeight: window.innerHeight,
        mastheadHeight: masthead.height,
        bottomNavTop: bottomNav.top,
        birthStageBottom: birthStage.bottom,
        guideTop: guide.top,
      };
    });
    expect(rolledBirthMetrics.mastheadHeight).toBeLessThanOrEqual(54);
    expect(rolledBirthMetrics.birthStageBottom).toBeGreaterThanOrEqual(
      rolledBirthMetrics.bottomNavTop - 16,
    );
    expect(rolledBirthMetrics.guideTop).toBeGreaterThanOrEqual(rolledBirthMetrics.innerHeight - 1);

    // Rolled birth card on compact phones (360x640, 390x664) still keeps both CTAs & archive above bottom nav
    for (const compactVp of [
      { width: 360, height: 640 },
      { width: 390, height: 664 },
    ]) {
      await page.setViewportSize(compactVp);
      const compactBirth = await page.evaluate(() => {
        const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
        const birthStage = document.querySelector('[data-testid="il-birth-stage"]')!.getBoundingClientRect();
        const startBtn = document.querySelector('[data-testid="il-start-life-btn"]')!.getBoundingClientRect();
        const rerollBtn = document.querySelector('[data-testid="il-reroll-btn"]')!.getBoundingClientRect();
        const guide = document
          .querySelector('[data-testid="investor-life-guide-section"]')!
          .getBoundingClientRect();
        return {
          innerHeight: window.innerHeight,
          bottomNavTop: bottomNav.top,
          birthStageBottom: birthStage.bottom,
          startBtnBottom: startBtn.bottom,
          rerollBtnBottom: rerollBtn.bottom,
          guideTop: guide.top,
        };
      });
      expect(compactBirth.startBtnBottom).toBeLessThanOrEqual(compactBirth.bottomNavTop + 1);
      expect(compactBirth.rerollBtnBottom).toBeLessThanOrEqual(compactBirth.bottomNavTop + 1);
      expect(compactBirth.birthStageBottom).toBeLessThanOrEqual(compactBirth.bottomNavTop + 1);
      expect(compactBirth.guideTop).toBeGreaterThanOrEqual(compactBirth.innerHeight - 1);
    }
    await page.setViewportSize({ width: 390, height: 780 });

    await page.getByTestId('il-archive-toggle').click();
    const birthLight = await runLayoutAudit();
    expect(birthLight.bodyBg).toBe('rgb(244, 242, 235)');
    expect(birthLight.overflowPx).toBeLessThanOrEqual(1);
    expect(birthLight.unauthorizedShadows).toEqual([]);
    expect(birthLight.monoHangul).toEqual([]);

    const birthMastheadHeight = rolledBirthMetrics.mastheadHeight;

    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    await expect(page.locator('[data-il-page-header]')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-il-phase', 'playing');
    await expect(page.locator('html')).toHaveAttribute('data-il-playing', 'true');
    // Both birth and playing keep top masthead slim (1 row) while preserving bottom nav
    const playingMastheadHeight = await page
      .locator('[data-site-masthead]')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(playingMastheadHeight).toBeLessThanOrEqual(54);
    expect(Math.abs(playingMastheadHeight - birthMastheadHeight)).toBeLessThanOrEqual(1);
    await expect(page.locator('header[data-site-nav]')).toBeVisible();
    await expect(page.getByTestId('il-age-display')).toContainText('0세');
    // Minimal focused stage keeps era headline & ticker inside on-demand Assets drawer
    await expect(page.getByTestId('il-era-headline')).toHaveCount(0);
    await expect(page.getByTestId('il-market-strip')).toHaveCount(0);

    // Turn 1 fills 100% of ONE 390x780 viewport with unobscured living room (~47%) & zero Tier 2 guide peeking
    await assertFitsSingleMobileScreen({ expectFullFill: true });

    // Tall mobile 412x915 (Galaxy/Pixel class): living room occupies upper ~48%, minimal prompt + choices sit in lower dock, guide stays below fold
    await page.setViewportSize({ width: 412, height: 915 });
    const tallMetrics = await assertFitsSingleMobileScreen({ expectFullFill: true });
    const thumbLayout = await page.evaluate(() => {
      const panel = document.querySelector('[data-testid="il-side-panel"]')!.getBoundingClientRect();
      const prompt = document.querySelector('[data-il-prompt-body]')!.getBoundingClientRect();
      const firstChoice = document.querySelector('[data-testid="il-choice-0"]')!.getBoundingClientRect();
      const titleSize = Number.parseFloat(
        getComputedStyle(document.querySelector('[data-testid="il-event-title"]')!).fontSize,
      );
      return {
        panelTop: panel.top,
        panelBottom: panel.bottom,
        promptMidY: (prompt.top + prompt.bottom) / 2,
        firstChoiceTop: firstChoice.top,
        titleSize,
      };
    });
    expect(thumbLayout.titleSize).toBeGreaterThanOrEqual(15);
    expect(thumbLayout.promptMidY).toBeLessThan(thumbLayout.firstChoiceTop);
    expect(tallMetrics.guideTop).toBeGreaterThanOrEqual(914);

    // Scrolling down during play reveals Tier 2 guide cleanly without snapping back
    await page.evaluate(() => window.scrollTo({ top: 520, behavior: 'auto' }));
    await page.waitForTimeout(150);
    const playScrollCheck = await page.evaluate(() => ({
      scrollY: window.scrollY,
      innerHeight: window.innerHeight,
      guideTop: document
        .querySelector('[data-testid="investor-life-guide-section"]')!
        .getBoundingClientRect().top,
    }));
    expect(playScrollCheck.scrollY).toBeGreaterThanOrEqual(400);
    expect(playScrollCheck.guideTop).toBeLessThan(playScrollCheck.innerHeight);
    await page.setViewportSize({ width: 390, height: 780 });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'auto' }));

    // Advance 1 turn -> Turn 2 with Layer-1 직전 결과 delta strip & immediate childhood room micro-reaction STILL fills ONE 390x780 viewport
    await page.getByTestId('il-choice-0').click();
    await expect(page.getByTestId('il-last-feedback')).toBeVisible();
    await expect(page.getByTestId('il-diorama-stage')).not.toHaveAttribute('data-activity', 'idle');
    await assertFitsSingleMobileScreen({ expectFullFill: true });

    // Open 자산 시장 drawer at childhood -> shows era headline + age-20 notice inside viewport & closes via Escape
    await page.getByTestId('il-drawer-toggle-assets').click();
    const drawer = page.getByTestId('il-drawer');
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId('il-era-headline')).toBeVisible();
    await expect(page.getByTestId('il-age20-notice')).toBeVisible();
    const noticeBox = await page.getByTestId('il-age20-notice').boundingBox();
    expect(noticeBox).not.toBeNull();
    expect(noticeBox!.y).toBeGreaterThan(0);
    expect(noticeBox!.y + noticeBox!.height).toBeLessThanOrEqual(780);
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);

    // Open 연대기 drawer -> verify 살아온 연대기 + 선택 누적 영향 tab
    await page.getByTestId('il-drawer-toggle-chronicle').click();
    await expect(drawer).toBeVisible();
    await expect(page.getByTestId('il-chronicle-feed')).toContainText('0세');
    await page.getByTestId('il-ledger-tab').click();
    await expect(page.getByTestId('il-cumulative-ledger')).toBeVisible();
    await page.getByTestId('il-drawer-close').click();
    await expect(drawer).toHaveCount(0);

    // Part B: 2011 Future Era (seed=43) -> 5-choice unlocked turn at age 10, 390x664 fit, 20세 Mobile Adult Hub 1-screen audit, 360x640 narrow audit & dark mode
    await page.goto('/investor-life?seed=43');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('il-birth-year')).toHaveText('2011');
    await page.getByTestId('il-start-life-btn').click();

    // Scene 1 (0세 opening) -> Scene 2 (10세 열 살 설날 세뱃돈 봉투 with unlocked split_us_etf_genz)
    for (let step = 0; step < 6; step += 1) {
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await beatBtn.click();
        continue;
      }
      const curAge = Number.parseInt(
        ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
        10,
      );
      if (curAge >= 10) break;
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-age-display')).toContainText('10세');
    await expect(page.getByTestId('il-event-title')).toContainText('열 살 설날 세뱃돈 봉투');

    // 5-choice unlocked turn: identical styling, zero '해금' badge, zero spoiler text, fits 390x780 & 390x664
    await page.mouse.move(0, 0);
    const choicesCheck = await page.evaluate(() => {
      const buttons = Array.from(
        document.querySelectorAll<HTMLButtonElement>('[data-testid^="il-choice-"]'),
      );
      return buttons.map((btn) => ({
        choiceId: btn.getAttribute('data-choice-id'),
        text: (btn.textContent ?? '').trim(),
        className: btn.className,
      }));
    });
    expect(choicesCheck).toHaveLength(5);
    expect(choicesCheck.some((c) => c.choiceId === 'split_us_etf_genz')).toBe(true);
    for (let idx = 0; idx < choicesCheck.length; idx += 1) {
      const c = choicesCheck[idx]!;
      expect(c.text).not.toContain('해금');
      expect(c.text).not.toContain('전용 선택지');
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
    await assertFitsSingleMobileScreen();

    // Compact 390x664 & boundary heights (360x640, 360x740, 390x844) all fit 5 choices + Layer-1 feedback cleanly
    for (const playVp of [
      { width: 360, height: 640 },
      { width: 390, height: 664 },
      { width: 360, height: 740 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(playVp);
      await assertFitsSingleMobileScreen({ expectFullFill: true });
    }
    await page.setViewportSize({ width: 390, height: 780 });

    // Opening mobile quick-search drawer overlays cleanly without pushing game card behind bottom nav
    await page.locator('#mobile-search-toggle').click();
    await expect(page.locator('#mobile-search-drawer')).toBeVisible();
    const searchOpenState = await page.evaluate(() => {
      const masthead = document.querySelector('[data-site-masthead]')!.getBoundingClientRect();
      const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
      const card = document.querySelector('[data-testid="il-event-card"]')!.getBoundingClientRect();
      return {
        mastheadHeight: masthead.height,
        cardBottom: card.bottom,
        bottomNavTop: bottomNav.top,
      };
    });
    expect(searchOpenState.mastheadHeight).toBeLessThanOrEqual(54);
    expect(searchOpenState.cardBottom).toBeLessThanOrEqual(searchOpenState.bottomNavTop + 1);
    await page.locator('#mobile-search-close').click();
    await expect(page.locator('#mobile-search-drawer')).toBeHidden();

    // Finish Scene 2 & Scene 3 to enter 20세 Mobile Adult Active Hub
    for (let step = 0; step < 8; step += 1) {
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await beatBtn.click();
        continue;
      }
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      await page.getByTestId('il-choice-0').click();
    }
    if (await page.getByTestId('il-result-beat-continue').isVisible()) {
      await page.getByTestId('il-result-beat-continue').click();
    }
    const adultAgeText = (await page.getByTestId('il-age-display').textContent()) ?? '';
    expect(Number.parseInt(adultAgeText.replace(/\D/g, ''), 10)).toBe(20);
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();

    // Audit Mobile Adult Hub 1-screen zero-scroll fit across 390x780, 390x664 & 360x640 in BOTH light and dark mode
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme });
      for (const hubVp of [
        { width: 390, height: 780 },
        { width: 390, height: 664 },
        { width: 360, height: 640 },
      ]) {
        await page.setViewportSize(hubVp);
        const hubMetrics = await page.evaluate(() => {
          const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
          const stage = document.querySelector('[data-il-living-stage]')!.getBoundingClientRect();
          const canvas = document.querySelector('[data-testid="il-living-canvas"]')!.getBoundingClientRect();
          const hubPanel = document.querySelector('[data-testid="il-hub-panel"]')!.getBoundingClientRect();
          const tileGrid = document.querySelector('[data-testid="il-hub-tile-grid"]')!;
          const tiles = Array.from(
            tileGrid.querySelectorAll('[data-testid^="il-hub-action-"]'),
          ).map((el) => el.getBoundingClientRect());
          const moreBtn = document.querySelector('[data-testid="il-hub-more-toggle"]')!.getBoundingClientRect();
          const guide = document
            .querySelector('[data-testid="investor-life-guide-section"]')!
            .getBoundingClientRect();
          return {
            innerHeight: window.innerHeight,
            bottomNavTop: bottomNav.top,
            canvasRatio: stage.height > 0 ? canvas.height / stage.height : 0,
            hubBottom: hubPanel.bottom,
            tileCount: tiles.length,
            tileGridOverflowY: tileGrid.scrollHeight - tileGrid.clientHeight,
            maxTileBottom: Math.max(...tiles.map((r) => r.bottom)),
            moreBtnBottom: moreBtn.bottom,
            guideTop: guide.top,
          };
        });
        expect(hubMetrics.tileCount).toBe(6);
        expect(hubMetrics.canvasRatio).toBeGreaterThanOrEqual(0.4);
        expect(hubMetrics.canvasRatio).toBeLessThanOrEqual(0.55);
        expect(hubMetrics.tileGridOverflowY).toBeLessThanOrEqual(2);
        expect(hubMetrics.maxTileBottom).toBeLessThanOrEqual(hubMetrics.bottomNavTop + 1);
        expect(hubMetrics.moreBtnBottom).toBeLessThanOrEqual(hubMetrics.bottomNavTop + 1);
        expect(hubMetrics.hubBottom).toBeLessThanOrEqual(hubMetrics.bottomNavTop + 1);
        expect(hubMetrics.guideTop).toBeGreaterThanOrEqual(hubMetrics.innerHeight - 1);
        const hubLayoutAudit = await runLayoutAudit();
        expect(hubLayoutAudit.overflowPx).toBeLessThanOrEqual(1);
        expect(hubLayoutAudit.unauthorizedShadows).toEqual([]);
        expect(hubLayoutAudit.monoHangul).toEqual([]);
      }
    }
    await page.emulateMedia({ colorScheme: 'light' });
    await page.setViewportSize({ width: 390, height: 780 });

    // Inline '더 보기' sheet opens strictly inside bottom dock without scrolling page or covering upper room (even on compact 360x640)
    await page.setViewportSize({ width: 360, height: 640 });
    await page.getByTestId('il-hub-more-toggle').click();
    await expect(page.getByTestId('il-hub-more-sheet')).toBeVisible();
    await expect(page.getByTestId('il-relations-hub')).toBeVisible();
    await expect(page.getByTestId('il-hub-action-rel_care_mother')).toContainText('-70만');
    const moreSheetMetrics = await page.evaluate(() => {
      const canvas = document.querySelector('[data-testid="il-living-canvas"]')!.getBoundingClientRect();
      const sheet = document.querySelector('[data-testid="il-hub-more-sheet"]')!.getBoundingClientRect();
      const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
      return {
        scrollY: window.scrollY,
        canvasTop: canvas.top,
        canvasBottom: canvas.bottom,
        sheetTop: sheet.top,
        sheetBottom: sheet.bottom,
        bottomNavTop: bottomNav.top,
      };
    });
    expect(moreSheetMetrics.scrollY).toBe(0);
    expect(moreSheetMetrics.canvasTop).toBeGreaterThanOrEqual(48);
    expect(moreSheetMetrics.sheetTop).toBeGreaterThanOrEqual(moreSheetMetrics.canvasBottom - 1);
    expect(moreSheetMetrics.sheetBottom).toBeLessThanOrEqual(moreSheetMetrics.bottomNavTop + 1);
    const relMobileAudit = await runLayoutAudit();
    expect(relMobileAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(relMobileAudit.unauthorizedShadows).toEqual([]);
    expect(relMobileAudit.monoHangul).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('il-hub-more-sheet')).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 780 });

    // Pick 1 on mobile: first job tile -> room celebrates & '바로 다음 시기로' appears
    await page.getByTestId('il-hub-action-career_first_job').click();
    await expect(page.getByTestId('il-actions-remaining')).toContainText('1개 더 선택');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-activity', 'celebrate');
    await expect(page.getByTestId('il-hub-skip-advance')).toBeVisible();

    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-drawer')).toBeVisible();

    const summaryBefore = (await page.getByTestId('il-alloc-summary').textContent()) ?? '';
    const pctsBefore = [...summaryBefore.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
    expect(pctsBefore).toHaveLength(4);
    expect(pctsBefore.reduce((a, b) => a + b, 0)).toBe(100);

    await page.getByTestId('il-preset-us_focus').click();
    await expect(page.getByTestId('il-alloc-usStockPct')).toHaveText('65%');
    await expect(page.getByTestId('il-alloc-cashPct')).toHaveText('15%');
    await expect(page.getByTestId('il-alloc-highRiskPct')).toHaveText('5%');

    const incBtnBox = await page.getByTestId('il-alloc-inc-cashPct').boundingBox();
    expect(incBtnBox).not.toBeNull();
    expect(incBtnBox!.width).toBeGreaterThanOrEqual(36);
    expect(incBtnBox!.height).toBeGreaterThanOrEqual(36);

    await page.getByTestId('il-alloc-inc-cashPct').click();
    await expect(page.getByTestId('il-alloc-cashPct')).toHaveText('25%');
    const summaryAfter = (await page.getByTestId('il-alloc-summary').textContent()) ?? '';
    const pctsAfter = [...summaryAfter.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
    expect(pctsAfter.reduce((a, b) => a + b, 0)).toBe(100);

    // Light & dark audit while drawer is open
    const sheetLightAudit = await runLayoutAudit();
    expect(sheetLightAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(sheetLightAudit.unauthorizedShadows).toEqual([]);
    expect(sheetLightAudit.monoHangul).toEqual([]);

    // Keyboard shortcut '1' must stay paused while drawer is open
    await page.keyboard.press('1');
    await expect(page.getByTestId('il-age-display')).toHaveText(adultAgeText);
    await expect(page.getByTestId('il-quick-buy-home')).toBeAttached();

    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveClass(/dark/);
    const sheetDarkAudit = await runLayoutAudit();
    expect(sheetDarkAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(sheetDarkAudit.unauthorizedShadows).toEqual([]);
    expect(sheetDarkAudit.monoHangul).toEqual([]);
    await page.emulateMedia({ colorScheme: 'light' });

    // Close via backdrop click above the drawer
    await page.getByTestId('il-drawer-backdrop').click({ position: { x: 195, y: 40 } });
    await expect(page.getByTestId('il-drawer')).toHaveCount(0);

    // Jump via Drawer '관계' -> '만나러 가기' opens inline '더 보기' sheet scrolled to relations; pick rel_find_partner (2nd action -> auto-advances!)
    await page.getByTestId('il-drawer-toggle-relations').click();
    await page.getByRole('button', { name: '만나러 가기' }).click();
    await expect(page.getByTestId('il-drawer')).toHaveCount(0);
    await expect(page.getByTestId('il-hub-more-sheet')).toBeVisible();
    await page.getByTestId('il-hub-action-rel_find_partner').click();
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-visitor', 'partner_date');
    // Immediately skip auto-advance via tapping the upper living room canvas
    await page.getByTestId('il-living-canvas').click();

    // Narrow 360x640 check: advance across Hub & events with zero horizontal overflow, zero net worth clipping, zero market strip overflow
    await page.setViewportSize({ width: 360, height: 640 });
    let auditedMobileTwoButtonPartner = false;
    for (let step = 0; step < 12; step += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await beatBtn.click();
        continue;
      }
      const hubPanel = page.getByTestId('il-hub-panel');
      if (await hubPanel.isVisible()) {
        if ((await hubPanel.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        const curAge = Number.parseInt(
          ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
          10,
        );
        if (!auditedMobileTwoButtonPartner && curAge >= 23) {
          await page.getByTestId('il-hub-more-toggle').click();
          await expect(page.getByTestId('il-hub-more-sheet')).toBeVisible();
          const dateBtn = page.getByTestId('il-hub-action-rel_date_partner');
          const proposeBtn = page.getByTestId('il-hub-action-rel_propose_marriage');
          if ((await dateBtn.isVisible()) && (await proposeBtn.isVisible())) {
            for (const relVp of [
              { width: 360, height: 640 },
              { width: 390, height: 664 },
            ]) {
              await page.setViewportSize(relVp);
              await expect(dateBtn).toContainText('-100만');
              const rowMetrics = await page.evaluate(() => {
                const infoEl = document.querySelector('[data-testid="il-relation-info-partner"]')!;
                const nameEl = document.querySelector('[data-testid="il-relation-name-partner"]')!;
                const infoRect = infoEl.getBoundingClientRect();
                const dRect = document
                  .querySelector('[data-testid="il-hub-action-rel_date_partner"]')!
                  .getBoundingClientRect();
                const pRect = document
                  .querySelector('[data-testid="il-hub-action-rel_propose_marriage"]')!
                  .getBoundingClientRect();
                return {
                  infoWidth: Math.round(infoRect.width),
                  nameTruncated: nameEl.scrollWidth > nameEl.clientWidth + 1,
                  dateRight: Math.round(dRect.right),
                  proposeRight: Math.round(pRect.right),
                  innerWidth: window.innerWidth,
                };
              });
              expect(rowMetrics.infoWidth).toBeGreaterThanOrEqual(152);
              expect(rowMetrics.nameTruncated).toBe(false);
              expect(rowMetrics.dateRight).toBeLessThanOrEqual(rowMetrics.innerWidth);
              expect(rowMetrics.proposeRight).toBeLessThanOrEqual(rowMetrics.innerWidth);
              const twoBtnAudit = await runLayoutAudit();
              expect(twoBtnAudit.overflowPx).toBeLessThanOrEqual(1);
              expect(twoBtnAudit.unauthorizedShadows).toEqual([]);
              expect(twoBtnAudit.monoHangul).toEqual([]);
            }
            await page.setViewportSize({ width: 360, height: 640 });
            await page.getByTestId('il-hub-more-close').click();
            auditedMobileTwoButtonPartner = true;
            break;
          }
          await page.getByTestId('il-hub-more-close').click();
        }
        const skipBtn = page.getByTestId('il-hub-skip-advance');
        if (await skipBtn.isVisible()) {
          await skipBtn.click();
          continue;
        }
        const firstTile = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await firstTile.isVisible()) {
          await firstTile.click();
          continue;
        }
      }
      await page.getByTestId('il-choice-0').click();
    }
    expect(auditedMobileTwoButtonPartner).toBe(true);
    if (await page.getByTestId('il-result-beat-continue').isVisible()) {
      await page.getByTestId('il-result-beat-continue').click();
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

    // Restore 390x780, verify adult breakdown/Result Beat/ledger mobile 1-screen fit, finish life to epilogue and audit dark mode
    await page.setViewportSize({ width: 390, height: 780 });
    let auditedAdultBreakdown = false;
    let auditedMobileResultBeat = false;
    for (let guard = 0; guard < 180; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        if (!auditedMobileResultBeat) {
          auditedMobileResultBeat = true;
          for (const vp of [
            { width: 390, height: 780 },
            { width: 390, height: 664 },
            { width: 360, height: 640 },
          ]) {
            await page.setViewportSize(vp);
            const beatMetrics = await page.evaluate(() => {
              const btn = document.querySelector('[data-testid="il-result-beat-continue"]')!.getBoundingClientRect();
              const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
              return {
                btnBottom: Math.round(btn.bottom),
                bottomNavTop: Math.round(bottomNav.top),
                overflowPx: document.documentElement.scrollWidth - window.innerWidth,
              };
            });
            expect(beatMetrics.overflowPx).toBeLessThanOrEqual(1);
            expect(beatMetrics.btnBottom).toBeLessThanOrEqual(beatMetrics.bottomNavTop + 1);
          }
          await page.setViewportSize({ width: 390, height: 780 });
          const beatAudit = await runLayoutAudit();
          expect(beatAudit.overflowPx).toBeLessThanOrEqual(1);
          expect(beatAudit.unauthorizedShadows).toEqual([]);
          expect(beatAudit.monoHangul).toEqual([]);
        }
        await beatBtn.click();
        continue;
      }
      const mobileHubPanel = page.getByTestId('il-hub-panel');
      if (await mobileHubPanel.isVisible()) {
        if ((await mobileHubPanel.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        const skipBtn = page.getByTestId('il-hub-skip-advance');
        if (await skipBtn.isVisible()) {
          await skipBtn.click();
          continue;
        }
        const firstTile = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await firstTile.isVisible()) {
          await firstTile.click();
          continue;
        }
        await page.waitForTimeout(100);
        continue;
      }
      if (!auditedAdultBreakdown && (await page.getByTestId('il-last-nw-breakdown').isVisible())) {
        auditedAdultBreakdown = true;
        for (const vp of [
          { width: 390, height: 780 },
          { width: 390, height: 664 },
          { width: 360, height: 640 },
        ]) {
          await page.setViewportSize(vp);
          const breakdownMetrics = await page.evaluate(() => {
            const bdEl = document.querySelector('[data-testid="il-last-nw-breakdown"]')!;
            const bd = bdEl.getBoundingClientRect();
            const card = document.querySelector('[data-testid="il-event-card"]')!.getBoundingClientRect();
            const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
            return {
              breakdownHeight: Math.round(bd.height),
              breakdownClipped: bdEl.scrollWidth > bdEl.clientWidth + 1,
              cardBottom: Math.round(card.bottom),
              bottomNavTop: Math.round(bottomNav.top),
              overflowPx: document.documentElement.scrollWidth - window.innerWidth,
            };
          });
          expect(breakdownMetrics.overflowPx).toBeLessThanOrEqual(1);
          expect(breakdownMetrics.breakdownHeight).toBeLessThanOrEqual(24);
          expect(breakdownMetrics.breakdownClipped).toBe(false);
          if (vp.width >= 390) {
            expect(breakdownMetrics.cardBottom).toBeLessThanOrEqual(breakdownMetrics.bottomNavTop + 1);
          }
        }
        await page.setViewportSize({ width: 390, height: 780 });
        await page.getByTestId('il-drawer-toggle-chronicle').click();
        const chronicleAudit = await runLayoutAudit();
        expect(chronicleAudit.overflowPx).toBeLessThanOrEqual(1);
        expect(chronicleAudit.unauthorizedShadows).toEqual([]);
        expect(chronicleAudit.monoHangul).toEqual([]);
        await page.getByTestId('il-ledger-tab').click();
        await expect(page.getByTestId('il-cumulative-ledger')).toBeVisible();
        const ledgerAudit = await runLayoutAudit();
        expect(ledgerAudit.overflowPx).toBeLessThanOrEqual(1);
        expect(ledgerAudit.unauthorizedShadows).toEqual([]);
        expect(ledgerAudit.monoHangul).toEqual([]);
        await page.getByTestId('il-drawer-close').click();
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      const count = await choices.count();
      if (count === 0) {
        await page.waitForTimeout(50);
        continue;
      }
      const continueBtn = page.locator('[data-choice-id="continue_calm_pension"]');
      if (await continueBtn.isVisible()) {
        await continueBtn.click();
      } else {
        await choices.nth(0).click();
      }
    }
    expect(auditedAdultBreakdown).toBe(true);
    expect(auditedMobileResultBeat).toBe(true);
    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-il-phase', 'ended');
    await expect(page.locator('[data-site-masthead] [data-masthead-subtitle]')).toBeVisible();
    const epilogueMastheadHeight = await page
      .locator('[data-site-masthead]')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(epilogueMastheadHeight).toBeGreaterThan(birthMastheadHeight);
    await page.getByTestId('il-archive-toggle').click();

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
    await expect(page.getByTestId('il-age-display')).toContainText('0세');

    // Play the 3 childhood scenes (picks.length === 3 >= 3) + 1 adult Hub action (proves Hub actions don't pollute event telemetry picks)
    for (let step = 0; step < 3; step += 1) {
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();
    await page.getByTestId('il-hub-action-career_first_job').click();
    const ageAtAbandon = Number.parseInt(
      ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
      10,
    );
    expect(ageAtAbandon).toBe(20);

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
    expect(payload.finalAge).toBe(ageAtAbandon);
    expect(Array.isArray(payload.picks)).toBe(true);
    expect((payload.picks as unknown[]).length).toBe(3);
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

  test('Desktop 1280x720, 1024x900, 1440x900 & 1920x1080 + SSR HTML keep PC intro header visible while pushing Tier 2 guide below the first viewport during entry and play', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // SSR HTML ships initial birth phase attributes before React hydration (zero mobile header/masthead FOUC)
    const ssrRes = await request.get('/investor-life');
    expect(ssrRes.status()).toBe(200);
    const ssrHtml = await ssrRes.text();
    expect(ssrHtml).toMatch(/<html[^>]*data-il-phase="birth"/);
    expect(ssrHtml).toMatch(/<html[^>]*data-il-playing="false"/);

    for (const vp of [
      { width: 1280, height: 720 },
      { width: 1024, height: 900 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto('/investor-life');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

      // Entry screen keeps unified masthead title & subtitle visible while quick maker & CTA stay grouped & Tier 2 guide stays below
      await expect(page.locator('html')).toHaveAttribute('data-il-phase', 'birth');
      await expect(page.locator('[data-il-page-header]')).toHaveCount(0);
      await expect(page.getByTestId('il-avatar-maker')).toBeVisible();
      await expect(page.getByTestId('il-maker-preview-svg')).toBeVisible();
      const roundedIslandCards = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-il-page-wrap] *'))
          .filter((el) => {
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) return false;
            return Number.parseFloat(getComputedStyle(el).borderTopLeftRadius || '0') >= 12;
          })
          .map((el) => `${el.tagName}.${el.className}`),
      );
      expect(roundedIslandCards).toEqual([]);
      await expect(page.locator('[data-site-masthead] h1[data-masthead-title]')).toContainText(
        '투자 인생 시뮬레이션',
      );
      await expect(page.locator('[data-site-masthead] [data-masthead-subtitle]')).toBeVisible();
      const entryMetrics = await page.evaluate(() => {
        const stage = document.querySelector('[data-testid="il-birth-stage"]')!.getBoundingClientRect();
        const statsGrid = document
          .querySelector('[data-testid="il-birth-stage"] [data-il-birth-preview]')!
          .getBoundingClientRect();
        const btn = document.querySelector('[data-testid="il-birth-btn"]')!.getBoundingClientRect();
        const guide = document
          .querySelector('[data-testid="investor-life-guide-section"]')!
          .getBoundingClientRect();
        return {
          birthStageBottom: stage.bottom,
          btnGapFromStats: btn.top - statsGrid.bottom,
          guideTop: guide.top,
        };
      });
      if (vp.height >= 900) {
        expect(entryMetrics.birthStageBottom).toBeLessThanOrEqual(vp.height);
      }
      expect(entryMetrics.btnGapFromStats).toBeLessThanOrEqual(64);
      expect(entryMetrics.guideTop).toBeGreaterThanOrEqual(vp.height - 1);

      // Roll & start playing -> commemorative birth watercolor plate + HUD & all choices frame cleanly without Tier 2 guide intrusion
      await page.getByTestId('il-birth-btn').click();
      await expect(page.getByTestId('il-birth-card')).toBeVisible();
      await expect
        .poll(async () =>
          page
            .locator('[data-testid="il-scene-plate"] img:not([aria-hidden="true"])')
            .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 960 && img.naturalHeight === 420),
        )
        .toBe(true);
      const rolledGuideTop = await page
        .getByTestId('investor-life-guide-section')
        .evaluate((el) => el.getBoundingClientRect().top);
      expect(rolledGuideTop).toBeGreaterThanOrEqual(vp.height - 1);

      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();
      await expect(page.getByTestId('il-diorama-stage')).toBeVisible();
      await expect(page.getByTestId('il-scene-plate')).toHaveCount(0);
      await expect(page.locator('html')).toHaveAttribute('data-il-phase', 'playing');
      // Full-screen desktop living stage keeps top site nav only and collapses desktop masthead during play
      await expect(page.locator('header[data-site-nav]')).toBeVisible();
      await expect(page.locator('[data-site-masthead]')).toBeHidden();

      const playInitialMetrics = await page.evaluate(() => {
        const navHeight = document.querySelector('header[data-site-nav]')!.getBoundingClientRect().height;
        const hud = document.querySelector('[data-testid="il-hud"]')!.getBoundingClientRect();
        const canvas = document.querySelector('[data-testid="il-living-canvas"]')!.getBoundingClientRect();
        const sidePanel = document.querySelector('[data-testid="il-side-panel"]')!.getBoundingClientRect();
        const choiceRects = Array.from(document.querySelectorAll('[data-testid^="il-choice-"]')).map(
          (el) => el.getBoundingClientRect(),
        );
        const guideTop = document
          .querySelector('[data-testid="investor-life-guide-section"]')!
          .getBoundingClientRect().top;
        return {
          innerWidth: window.innerWidth,
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          navHeight,
          hudTop: hud.top,
          canvasWidth: canvas.width,
          canvasBottom: canvas.bottom,
          canvasRight: canvas.right,
          sidePanelLeft: sidePanel.left,
          sidePanelBottom: sidePanel.bottom,
          maxChoiceBottom: Math.max(...choiceRects.map((r) => r.bottom)),
          guideTop,
        };
      });
      expect(playInitialMetrics.overflowPx).toBeLessThanOrEqual(1);
      expect(playInitialMetrics.hudTop).toBeGreaterThanOrEqual(playInitialMetrics.navHeight - 1);
      expect(playInitialMetrics.canvasWidth / playInitialMetrics.innerWidth).toBeGreaterThanOrEqual(0.54);
      expect(playInitialMetrics.sidePanelLeft).toBeGreaterThanOrEqual(playInitialMetrics.canvasRight - 1);
      expect(playInitialMetrics.canvasBottom).toBeGreaterThanOrEqual(vp.height - 6);
      expect(playInitialMetrics.canvasBottom).toBeLessThanOrEqual(vp.height + 1);
      expect(playInitialMetrics.sidePanelBottom).toBeGreaterThanOrEqual(vp.height - 6);
      expect(playInitialMetrics.sidePanelBottom).toBeLessThanOrEqual(vp.height + 1);
      expect(playInitialMetrics.maxChoiceBottom).toBeLessThanOrEqual(vp.height + 1);
      expect(playInitialMetrics.guideTop).toBeGreaterThanOrEqual(vp.height - 1);

      // Scrolling down still reveals centered Tier 2 guide cleanly
      await page.getByTestId('investor-life-guide-section').scrollIntoViewIfNeeded();
      await expect(page.getByTestId('investor-life-guide-section')).toBeVisible();

      // Restarting at turn 0 returns to birth, restores desktop masthead & scrollY=0
      await page.getByTestId('il-restart-btn').click();
      await expect(page.getByTestId('il-birth-stage')).toBeVisible();
      await expect(page.locator('[data-site-masthead] h1[data-masthead-title]')).toBeVisible();
      const afterRestartScrollY = await page.evaluate(() => window.scrollY);
      expect(afterRestartScrollY).toBe(0);
    }

    // Desktop Adult Hub (1440x900 & 1280x720): keeps all 6 curated tiles + footer above the fold with zero scroll & unobscured room
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/investor-life?seed=20260401');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    for (let step = 0; step < 6; step += 1) {
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await beatBtn.click();
        continue;
      }
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();
    await page.getByTestId('il-hub-action-career_first_job').click();
    for (const hubVp of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(hubVp);
      const desktopHubMetrics = await page.evaluate(() => {
        const canvas = document.querySelector('[data-testid="il-living-canvas"]')!.getBoundingClientRect();
        const tileGrid = document.querySelector('[data-testid="il-hub-tile-grid"]')!;
        const tiles = Array.from(
          tileGrid.querySelectorAll('[data-testid^="il-hub-action-"]'),
        ).map((el) => el.getBoundingClientRect());
        const moreBtn = document.querySelector('[data-testid="il-hub-more-toggle"]')!.getBoundingClientRect();
        return {
          canvasRight: canvas.right,
          tileCount: tiles.length,
          maxTileBottom: Math.max(...tiles.map((r) => r.bottom)),
          moreBtnBottom: moreBtn.bottom,
          gridOverflowY: tileGrid.scrollHeight - tileGrid.clientHeight,
        };
      });
      expect(desktopHubMetrics.tileCount).toBe(6);
      expect(desktopHubMetrics.gridOverflowY).toBeLessThanOrEqual(2);
      expect(desktopHubMetrics.maxTileBottom).toBeLessThanOrEqual(hubVp.height + 1);
      expect(desktopHubMetrics.moreBtnBottom).toBeLessThanOrEqual(hubVp.height + 1);

      // Opening '더 보기' sheet stays strictly inside the right panel without overlapping the left room
      await page.getByTestId('il-hub-more-toggle').click();
      await expect(page.getByTestId('il-hub-more-sheet')).toBeVisible();
      const sheetLeft = await page
        .getByTestId('il-hub-more-sheet')
        .evaluate((el) => el.getBoundingClientRect().left);
      expect(sheetLeft).toBeGreaterThanOrEqual(desktopHubMetrics.canvasRight - 1);
      await page.getByTestId('il-hub-more-close').click();
    }

    expect(consoleErrors).toEqual([]);
  });

  test('Runtime resilience: retries transient market-timeline fetch, shows retryable error on chunk failure, and ignores stale start after reroll', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4321';

    // 1. Transient failure of market-timeline.json during initial prefetch must retry cleanly when starting play
    {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const page = await context.newPage();
      let timelineAttempts = 0;
      await page.route('**/data/investor-life/market-timeline.json', async (route) => {
        timelineAttempts += 1;
        if (timelineAttempts === 1) {
          await route.abort('failed');
        } else {
          await route.continue();
        }
      });

      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await expect.poll(() => timelineAttempts).toBe(1);

      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();
      expect(timelineAttempts).toBeGreaterThanOrEqual(2);
      await context.close();
    }

    // 2. Dynamic chunk failure shows user-facing error with zero unhandled pageerror, and retry recovers cleanly
    {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on('pageerror', (err) => pageErrors.push(String(err)));

      let shouldFailChunk = true;
      await page.route('**/event-pack-early*', async (route) => {
        if (shouldFailChunk) {
          await route.abort('failed');
        } else {
          await route.continue();
        }
      });

      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.waitForTimeout(300);

      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-start-error')).toBeVisible();
      await expect(page.getByTestId('il-birth-stage')).toBeVisible();
      expect(pageErrors).toEqual([]);

      // Network recovers -> clicking start again succeeds cleanly
      shouldFailChunk = false;
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();
      expect(pageErrors).toEqual([]);
      await context.close();
    }

    // 3. Clicking reroll while start chunks are still in flight cancels stale start so discarded birth never launches
    {
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const page = await context.newPage();
      let releaseChunk!: () => void;
      const chunkGate = new Promise<void>((resolve) => {
        releaseChunk = resolve;
      });
      await page.route('**/event-pack-early*', async (route) => {
        await chunkGate;
        await route.continue();
      });

      await page.goto(`${origin}/investor-life`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-birth-btn').click();
      await expect(page.getByTestId('il-birth-year')).toBeVisible();
      const firstYear = ((await page.getByTestId('il-birth-year').textContent()) ?? '').trim();

      await page.getByTestId('il-start-life-btn').click();
      await page.getByTestId('il-reroll-btn').click();
      const rerolledYear = ((await page.getByTestId('il-birth-year').textContent()) ?? '').trim();

      releaseChunk();
      await page.waitForTimeout(500);

      await expect(page.getByTestId('il-birth-stage')).toBeVisible();
      await expect(page.getByTestId('il-playing-stage')).toHaveCount(0);
      await expect(page.getByTestId('il-birth-year')).toHaveText(rerolledYear);

      // Starting now launches the rerolled profile, not the stale one
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();
      await expect(page.getByTestId('il-year-display')).toHaveText(`${rerolledYear}년`);
      expect(firstYear).toMatch(/^\d{4}$/);
      await context.close();
    }
  });

  test('Adult hub interactions: keyboard shortcuts (1-6, Enter/Space skip, Escape), restart & drawer race safety during auto-advance, repeat relations jump on 360x640, and reduced-motion timing', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';

    const reachAdultHub = async (page: import('@playwright/test').Page) => {
      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-start-life-btn').click();
      for (let i = 0; i < 12; i += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) return;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      throw new Error('Failed to reach adult hub');
    };

    // 1. Keyboard shortcuts (1-6, Escape on More Sheet, Enter & Space auto-advance skip)
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      await reachAdultHub(page);

      await page.keyboard.press('1');
      await expect(page.getByTestId('il-actions-remaining')).toContainText('1개 더 선택');

      await page.getByTestId('il-hub-more-toggle').click();
      await expect(page.getByTestId('il-hub-more-sheet')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('il-hub-more-sheet')).toHaveCount(0);

      // Pick 2 via keyboard '2' -> immediately skip via Enter
      await page.keyboard.press('2');
      await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('il-age-display')).not.toContainText('20세');

      // Advance past any crossroad card to the next adult hub period, then verify Space skip
      for (let guard = 0; guard < 5; guard += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      const ageBeforeSpace = ((await page.getByTestId('il-age-display').textContent()) ?? '').trim();
      await page.keyboard.press('1');
      await page.keyboard.press('2');
      await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');
      await page.keyboard.press('Space');
      await expect(page.getByTestId('il-age-display')).not.toHaveText(ageBeforeSpace);
      await context.close();
    }

    // 2. Race safety during 900ms auto-advance: restart confirmation does NOT bubble/cancel, and HUD drawer flushes cleanly before opening
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      await reachAdultHub(page);

      const enabledTiles = page.locator(
        '[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])',
      );
      await enabledTiles.nth(0).click();
      await enabledTiles.nth(0).click();
      await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');

      // Clicking restart must open confirmation without immediately flushing auto-advance and stay visible even after 1s
      await page.getByTestId('il-restart-btn').click();
      await expect(page.getByTestId('il-restart-confirm-group')).toBeVisible();
      await page.waitForTimeout(1050);
      await expect(page.getByTestId('il-restart-confirm-group')).toBeVisible();
      await page.getByTestId('il-restart-cancel-btn').click();
      await expect(page.getByTestId('il-restart-confirm-group')).toHaveCount(0);

      // Reach next hub period and test opening HUD drawer during auto-advance
      for (let guard = 0; guard < 5; guard += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      const ageBeforeDrawer = ((await page.getByTestId('il-age-display').textContent()) ?? '').trim();
      await enabledTiles.nth(0).click();
      await enabledTiles.nth(0).click();
      await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');

      await page.getByTestId('il-drawer-toggle-assets').click();
      await expect(page.getByTestId('il-drawer')).toBeVisible();
      const ageWhenDrawerOpened = ((await page.getByTestId('il-age-display').textContent()) ?? '').trim();
      expect(ageWhenDrawerOpened).not.toBe(ageBeforeDrawer);
      await page.waitForTimeout(1050);
      await expect(page.getByTestId('il-age-display')).toHaveText(ageWhenDrawerOpened);
      await context.close();
    }

    // 3. Mobile 360x640 HUD '관계' drawer -> '만나러 가기' scrolls inline sheet to relations with window.scrollY === 0 (1st & repeat jump)
    {
      const context = await browser.newContext({ viewport: { width: 360, height: 640 } });
      const page = await context.newPage();
      await reachAdultHub(page);

      await page.getByTestId('il-drawer-toggle-relations').click();
      await page.getByRole('button', { name: '만나러 가기' }).click();
      await expect(page.getByTestId('il-hub-more-sheet')).toBeVisible();
      const firstJump = await page.evaluate(() => {
        const sheet = document.querySelector('[data-testid="il-hub-more-sheet"]');
        const body = sheet?.querySelector('.overflow-y-auto');
        const rel = document.querySelector('[data-testid="il-relations-hub"]');
        return {
          scrollY: window.scrollY,
          bodyScrollTop: body?.scrollTop ?? 0,
          relVisibleInSheet: Boolean(
            sheet &&
              rel &&
              rel.getBoundingClientRect().top < sheet.getBoundingClientRect().bottom &&
              rel.getBoundingClientRect().bottom > sheet.getBoundingClientRect().top,
          ),
        };
      });
      expect(firstJump.scrollY).toBe(0);
      expect(firstJump.bodyScrollTop).toBeGreaterThan(0);
      expect(firstJump.relVisibleInSheet).toBe(true);

      // Scroll back to top inside sheet, open Relations drawer again, click '만나러 가기' a 2nd time
      await page.evaluate(() => {
        const body = document.querySelector('[data-testid="il-hub-more-sheet"] .overflow-y-auto');
        if (body) body.scrollTop = 0;
      });
      await page.getByTestId('il-drawer-toggle-relations').click();
      await page.getByRole('button', { name: '만나러 가기' }).click();
      const secondJump = await page.evaluate(() => {
        const body = document.querySelector('[data-testid="il-hub-more-sheet"] .overflow-y-auto');
        return { scrollY: window.scrollY, bodyScrollTop: body?.scrollTop ?? 0 };
      });
      expect(secondJump.scrollY).toBe(0);
      expect(secondJump.bodyScrollTop).toBeGreaterThan(0);
      await context.close();
    }

    // 4. prefers-reduced-motion: reduce suppresses CSS animations and uses shortened ~450ms auto-advance beat
    {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      await reachAdultHub(page);

      const enabledTiles = page.locator(
        '[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])',
      );
      await enabledTiles.nth(0).click();
      const anims = await page.evaluate(() => {
        const nameOf = (sel: string) => {
          const el = document.querySelector(sel);
          return el ? getComputedStyle(el).animationName : 'missing';
        };
        return {
          reactPop: nameOf('[data-il-reaction-key]'),
          bubble: nameOf('[data-il-bubble-icon]'),
          lighting: nameOf('[data-il-lighting-layer]'),
        };
      });
      expect(anims).toEqual({ reactPop: 'none', bubble: 'none', lighting: 'none' });

      const ageBefore = ((await page.getByTestId('il-age-display').textContent()) ?? '').trim();
      const t0 = Date.now();
      await enabledTiles.nth(0).click();
      await expect(page.getByTestId('il-age-display')).not.toHaveText(ageBefore, { timeout: 1500 });
      const elapsedMs = Date.now() - t0;
      expect(elapsedMs).toBeGreaterThanOrEqual(350);
      expect(elapsedMs).toBeLessThan(820);
      await context.close();
    }

    // 5. Landscape mobile 667x375 playing event & adult hub switch to side-by-side split with unclipped choices & spacious 2x3 tiles
    {
      const context = await browser.newContext({ viewport: { width: 667, height: 375 } });
      const page = await context.newPage();
      await page.goto('/investor-life?seed=20260401');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-choice-0')).toBeVisible();

      const eventMetrics = await page.evaluate(() => {
        const vh = window.innerHeight;
        const vw = window.innerWidth;
        const canvas = document.querySelector('[data-il-living-canvas]')!.getBoundingClientRect();
        const sidePanel = document.querySelector('[data-il-side-panel]')!.getBoundingClientRect();
        const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
        const choices = Array.from(document.querySelectorAll('[data-testid^="il-choice-"]')).map(
          (el) => {
            const r = el.getBoundingClientRect();
            return {
              h: r.height,
              inPlayArea: r.top >= 0 && r.bottom <= bottomNav.top + 2 && r.left >= sidePanel.left - 1,
            };
          },
        );
        return {
          horizOverflow: document.documentElement.scrollWidth - vw,
          sideBySide: canvas.right <= sidePanel.left + 2,
          canvasH: canvas.height,
          choiceCount: choices.length,
          allChoicesVisible: choices.every((c) => c.h >= 24 && c.inPlayArea),
          vh,
        };
      });
      expect(eventMetrics.horizOverflow).toBeLessThanOrEqual(1);
      expect(eventMetrics.sideBySide).toBe(true);
      expect(eventMetrics.canvasH).toBeGreaterThanOrEqual(220);
      expect(eventMetrics.choiceCount).toBeGreaterThanOrEqual(4);
      expect(eventMetrics.allChoicesVisible).toBe(true);

      // Advance cleanly into 20세 Adult Hub and verify all 6 2x3 tiles are spacious, unclipped, non-overlapping & clickable
      for (let guard = 0; guard < 12; guard += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();

      const hubMetrics = await page.evaluate(() => {
        const vw = window.innerWidth;
        const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
        const tiles = Array.from(
          document.querySelectorAll('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]'),
        ).map((el) => {
          const r = el.getBoundingClientRect();
          return {
            top: r.top,
            bottom: r.bottom,
            h: r.height,
            clippedH: el.scrollHeight > el.clientHeight + 2,
            clippedW: el.scrollWidth > el.clientWidth + 2,
            aboveNav: r.bottom <= bottomNav.top + 2,
          };
        });
        const moreRect = document.querySelector('[data-testid="il-hub-more-toggle"]')!.getBoundingClientRect();
        return {
          horizOverflow: document.documentElement.scrollWidth - vw,
          tileCount: tiles.length,
          minTileH: Math.min(...tiles.map((t) => t.h)),
          anyClipped: tiles.some((t) => t.clippedH || t.clippedW),
          allAboveNav: tiles.every((t) => t.aboveNav) && moreRect.bottom <= bottomNav.top + 2,
          rowsSeparated:
            tiles.length === 6 &&
            tiles[2].top >= tiles[0].bottom - 1 &&
            tiles[4].top >= tiles[2].bottom - 1,
        };
      });
      expect(hubMetrics.horizOverflow).toBeLessThanOrEqual(1);
      expect(hubMetrics.tileCount).toBe(6);
      expect(hubMetrics.minTileH).toBeGreaterThanOrEqual(44);
      expect(hubMetrics.anyClipped).toBe(false);
      expect(hubMetrics.allAboveNav).toBe(true);
      expect(hubMetrics.rowsSeparated).toBe(true);

      // Verify first hub tile is genuinely clickable in landscape and transitions to '완료' + skip link
      const firstTile = page
        .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]')
        .first();
      await firstTile.click();
      await expect(firstTile).toBeDisabled();
      await expect(page.getByTestId('il-hub-skip-advance')).toBeVisible();
      await context.close();
    }

    // 6. Ultra-short portrait 360x480 (split-screen mobile) collapses masthead during play so all 4 choices fit above bottom nav
    {
      const context = await browser.newContext({ viewport: { width: 360, height: 480 } });
      const page = await context.newPage();
      await page.goto('/investor-life?seed=20260401');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-choice-0')).toBeVisible();

      const shortPortrait = await page.evaluate(() => {
        const vw = window.innerWidth;
        const masthead = document.querySelector('[data-site-masthead]');
        const mastheadHidden = !masthead || getComputedStyle(masthead).display === 'none';
        const bottomNav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
        const choicesBlock = document.querySelector('[data-il-choices-block]')!.getBoundingClientRect();
        const clipBottom = Math.min(bottomNav.top, choicesBlock.bottom);
        const choices = Array.from(document.querySelectorAll('[data-testid^="il-choice-"]')).map(
          (el) => {
            const r = el.getBoundingClientRect();
            return { h: r.height, bottom: r.bottom, visible: r.top >= choicesBlock.top - 1 && r.bottom <= clipBottom + 2 };
          },
        );
        return {
          horizOverflow: document.documentElement.scrollWidth - vw,
          mastheadHidden,
          choiceCount: choices.length,
          allChoicesVisible: choices.every((c) => c.h >= 24 && c.visible),
        };
      });
      expect(shortPortrait.horizOverflow).toBeLessThanOrEqual(1);
      expect(shortPortrait.mastheadHidden).toBe(true);
      expect(shortPortrait.choiceCount).toBeGreaterThanOrEqual(4);
      expect(shortPortrait.allChoicesVisible).toBe(true);
      await context.close();
    }
  });
});
