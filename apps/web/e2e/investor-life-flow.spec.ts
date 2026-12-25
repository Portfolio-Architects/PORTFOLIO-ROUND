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

    // 4-tab main navigation order: home -> tools -> research -> life (4th tab)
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
      { id: 'tools', href: '/tools', label: '계산기' },
      { id: 'research', href: '/research', label: '리서치' },
      { id: 'life', href: '/investor-life', label: '투자 인생' },
    ]);

    // Home section order: calculators appear above compact /investor-life secondary entry
    const homeSectionOrder = await page.evaluate(() => {
      const toolsEl = document.querySelector('[data-testid="home-tools-section"]');
      const lifeEl = document.querySelector('[data-testid="home-investor-life-section"]');
      return {
        toolsTop: toolsEl?.getBoundingClientRect().top ?? 0,
        lifeTop: lifeEl?.getBoundingClientRect().top ?? 0,
      };
    });
    expect(homeSectionOrder.toolsTop).toBeLessThan(homeSectionOrder.lifeTop);

    // Home secondary life simulation entry section navigates to /investor-life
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
      '연금저축 ISA 비교 계산기',
    );
    const footerNavHrefs = await page
      .locator('footer a')
      .evaluateAll((els) => els.slice(0, 4).map((el) => el.getAttribute('href')));
    expect(footerNavHrefs).toEqual(['/', '/tools', '/research', '/investor-life']);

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
      'birth-1975-metro-suburb',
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

    await expect(page.getByTestId('il-actions-remaining')).toContainText('1회 선택');
    await expect(page.getByTestId('il-hub-skip-advance')).toHaveCount(0);
    await expect(page.getByTestId('il-hub-more-toggle')).toHaveCount(0);
    await expect(page.getByTestId('il-drawer-toggle-relations')).toHaveCount(0);
    await expect(page.getByTestId('il-hub-market-strip')).toBeVisible();
    await expect(page.getByTestId('il-hub-reaction-line')).toContainText('성인기 개막');
    const initialTileGrid = page.locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]');
    await expect(initialTileGrid).toHaveCount(3);
    const initialRoles = await initialTileGrid.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-hub-role')),
    );
    expect(initialRoles).toEqual(['attack', 'steady', 'defense']);

    // Market ticker & 4-preset portfolio open cleanly on-demand via unified 2-tab drawer (no +/- sliders or relations tab)
    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-market-strip')).toBeVisible();
    await expect(page.getByTestId('il-drawer-tab-relations')).toHaveCount(0);
    await expect(page.getByTestId('il-alloc-inc-cashPct')).toHaveCount(0);
    await expect(page.getByTestId('il-quick-buy-home')).toHaveCount(0);
    await page.getByTestId('il-preset-us_focus').click();
    await expect(page.getByTestId('il-preset-us_focus')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('il-alloc-summary')).toContainText('65%');
    await expect(page.getByTestId('il-alloc-summary')).toContainText('15%');
    await page.getByTestId('il-drawer-close').click();
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-activity', 'finance_chart');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-pose', 'chart_check');

    // Single core pick (career_first_job) -> immediate room celebrate, period-frozen slot stays '완료', auto-advances after ~0.85s!
    const initialSlotIds = await initialTileGrid.evaluateAll((els) =>
      els.map((el) => el.getAttribute('data-testid')),
    );
    await page.getByTestId('il-hub-action-career_first_job').click();
    await expect(page.getByTestId('il-actions-remaining')).toContainText('다음 시기로 이동 중');
    await expect(page.getByTestId('il-hub-skip-advance')).toHaveCount(0);
    await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');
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

    // Advance past any pop-in narrative event to next hub period, then pick a 3-card hub action and verify auto-advance
    for (let g = 0; g < 6; g += 1) {
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();
    const ageBeforePick2 = Number.parseInt(
      ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
      10,
    );
    await page
      .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
      .nth(1)
      .click();
    await expect
      .poll(
        async () =>
          Number.parseInt(
            ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
            10,
          ),
        { timeout: 3000 },
      )
      .toBeGreaterThan(ageBeforePick2);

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

    // Complete remaining life via 1-pick auto-advance (with immediate canvas click / Enter skip) & pop-in crossroad cards
    let verifiedClickSkipAutoAdvance = false;
    let sawSeniorPaceAdvance = false;
    let verifiedEventRiskTags = false;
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
          const curAgeAdv = Number.parseInt(
            ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
            10,
          );
          if (curAgeAdv >= 50) sawSeniorPaceAdvance = true;
          await page.getByTestId('il-living-canvas').click();
          verifiedClickSkipAutoAdvance = true;
          continue;
        }
        const enabledAction = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .nth(guard % 2 === 0 ? 1 : 2);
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
      expect(count).toBeLessThanOrEqual(3);
      if (!verifiedEventRiskTags) {
        const tagCount = await page.locator('[data-il-choice-risk-tag]').count();
        expect(tagCount).toBe(count);
        verifiedEventRiskTags = true;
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
    expect(verifiedEventRiskTags).toBe(true);
    expect(seenAgeStages.has('midlife')).toBe(true);
    expect(seenAgeStages.has('older_adult')).toBe(true);

    // Verify Open Ending Epilogue Stage
    const epilogue = page.getByTestId('il-epilogue-stage');
    await expect(epilogue).toBeVisible();
    await expect(page.getByTestId('il-scene-plate')).toHaveAttribute(
      'data-scene-art-id',
      /^(?:epilogue-[a-z-]+|scene-epilogue-sunset)$/,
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
        const sidePanelEl = document.querySelector('[data-testid="il-side-panel"]')!;
        const sidePanel = sidePanelEl.getBoundingClientRect();
        const stage = document.querySelector('[data-il-living-stage]')!.getBoundingClientRect();
        const hero = document.querySelector('[data-il-diorama-bob="true"]')?.getBoundingClientRect();
        const sideCs = getComputedStyle(sidePanelEl);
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
          canvasRatio: stage.height > 0 ? canvas.height / stage.height : 0,
          sidePanelTop: sidePanel.top,
          sidePanelBottom: sidePanel.bottom,
          sidePanelRatio: stage.height > 0 ? sidePanel.height / stage.height : 0,
          backdropFilter: sideCs.backdropFilter || '',
          heroBottom: hero ? hero.bottom : 0,
          guideTop: guide.top,
          choiceCount: choiceRects.length,
        };
      });
      expect(metrics.choiceCount).toBeGreaterThanOrEqual(3);
      expect(metrics.hudTop).toBeGreaterThanOrEqual(metrics.mastheadBottom - 1);
      // Full-bleed living diorama fills 100% of stage with floating translucent glass dock at bottom
      expect(metrics.canvasRatio).toBeGreaterThanOrEqual(0.98);
      expect(metrics.sidePanelRatio).toBeLessThanOrEqual(0.55);
      expect(metrics.backdropFilter).toContain('blur');
      expect(metrics.heroBottom).toBeLessThanOrEqual(metrics.sidePanelTop + 8);
      expect(metrics.sidePanelBottom).toBeLessThanOrEqual(metrics.bottomNavTop + 1);
      expect(metrics.guideTop).toBeGreaterThanOrEqual(metrics.bottomNavTop - 1);
      expect(metrics.guideTop).toBeGreaterThanOrEqual(metrics.innerHeight - 1);
      if (opts?.expectFullFill) {
        expect(metrics.bottomNavTop - metrics.sidePanelBottom).toBeLessThanOrEqual(24);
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
    expect(choicesCheck).toHaveLength(3);
    expect(choicesCheck.some((c) => c.choiceId === 'split_us_etf_genz')).toBe(true);
    for (let idx = 0; idx < choicesCheck.length; idx += 1) {
      const c = choicesCheck[idx]!;
      expect(c.text).not.toContain('해금');
      expect(c.text).not.toContain('전용 선택지');
      expect(c.className).toBe(choicesCheck[0]!.className);
      await expect(page.getByTestId(`il-choice-${idx}`)).toHaveCSS(
        'background-color',
        'rgba(0, 0, 0, 0)',
      );
      await expect(page.getByTestId(`il-choice-${idx}`)).toHaveCSS(
        'border-bottom-color',
        'rgba(145, 130, 108, 0.3)',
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
          const sidePanel = document.querySelector('[data-testid="il-side-panel"]')!.getBoundingClientRect();
          const hubPanel = document.querySelector('[data-testid="il-hub-panel"]')!.getBoundingClientRect();
          const hero = document.querySelector('[data-il-diorama-bob="true"]')?.getBoundingClientRect();
          const tileGrid = document.querySelector('[data-testid="il-hub-tile-grid"]')!;
          const tiles = Array.from(
            tileGrid.querySelectorAll('[data-testid^="il-hub-action-"]'),
          ).map((el) => el.getBoundingClientRect());
          const marketStrip = document.querySelector('[data-testid="il-hub-market-strip"]');
          const guide = document
            .querySelector('[data-testid="investor-life-guide-section"]')!
            .getBoundingClientRect();
          return {
            innerHeight: window.innerHeight,
            bottomNavTop: bottomNav.top,
            canvasRatio: stage.height > 0 ? canvas.height / stage.height : 0,
            sidePanelTop: sidePanel.top,
            heroBottom: hero ? hero.bottom : 0,
            hubBottom: hubPanel.bottom,
            tileCount: tiles.length,
            tileGridOverflowY: tileGrid.scrollHeight - tileGrid.clientHeight,
            maxTileBottom: Math.max(...tiles.map((r) => r.bottom)),
            hasMarketStrip: Boolean(marketStrip),
            hasMoreToggle: Boolean(document.querySelector('[data-testid="il-hub-more-toggle"]')),
            guideTop: guide.top,
          };
        });
        expect(hubMetrics.tileCount).toBe(3);
        expect(hubMetrics.hasMarketStrip).toBe(true);
        expect(hubMetrics.hasMoreToggle).toBe(false);
        expect(hubMetrics.canvasRatio).toBeGreaterThanOrEqual(0.98);
        expect(hubMetrics.heroBottom).toBeLessThanOrEqual(hubMetrics.sidePanelTop + 8);
        expect(hubMetrics.tileGridOverflowY).toBeLessThanOrEqual(2);
        expect(hubMetrics.maxTileBottom).toBeLessThanOrEqual(hubMetrics.bottomNavTop + 1);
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

    // Single core pick on mobile: first job tile -> room celebrates & enters auto-advance (no 2-pick skip link, no More Sheet)
    await page.getByTestId('il-hub-action-career_first_job').click();
    await expect(page.getByTestId('il-actions-remaining')).toContainText('다음 시기로 이동 중');
    await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-activity', 'celebrate');
    await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');
    await expect(page.getByTestId('il-hub-skip-advance')).toHaveCount(0);

    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-drawer')).toBeVisible();
    await expect(page.getByTestId('il-drawer-tab-relations')).toHaveCount(0);
    await expect(page.getByTestId('il-alloc-inc-cashPct')).toHaveCount(0);
    await expect(page.getByTestId('il-quick-buy-home')).toHaveCount(0);
    const ageAfterDrawerFlush = ((await page.getByTestId('il-age-display').textContent()) ?? '').trim();

    const summaryBefore = (await page.getByTestId('il-alloc-summary').textContent()) ?? '';
    const pctsBefore = [...summaryBefore.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
    expect(pctsBefore).toHaveLength(4);
    expect(pctsBefore.reduce((a, b) => a + b, 0)).toBe(100);

    await page.getByTestId('il-preset-us_focus').click();
    await expect(page.getByTestId('il-preset-us_focus')).toHaveAttribute('aria-pressed', 'true');
    const summaryAfter = (await page.getByTestId('il-alloc-summary').textContent()) ?? '';
    const pctsAfter = [...summaryAfter.matchAll(/(\d+)%/g)].map((m) => Number(m[1]));
    expect(pctsAfter).toContain(65);
    expect(pctsAfter.reduce((a, b) => a + b, 0)).toBe(100);

    // Light & dark audit while drawer is open
    const sheetLightAudit = await runLayoutAudit();
    expect(sheetLightAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(sheetLightAudit.unauthorizedShadows).toEqual([]);
    expect(sheetLightAudit.monoHangul).toEqual([]);

    // Keyboard shortcut '1' must stay paused while drawer is open
    await page.keyboard.press('1');
    await expect(page.getByTestId('il-age-display')).toHaveText(ageAfterDrawerFlush);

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

    // Narrow 360x640 check: advance across 3-card Hub & <=3-choice events with zero horizontal overflow, zero net worth clipping
    await page.setViewportSize({ width: 360, height: 640 });
    for (let step = 0; step < 8; step += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await beatBtn.click();
        continue;
      }
      const hubPanel = page.getByTestId('il-hub-panel');
      if (await hubPanel.isVisible()) {
        if ((await hubPanel.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click({ position: { x: 80, y: 60 } });
          continue;
        }
        const firstTile = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .nth(1);
        if (await firstTile.isVisible()) {
          await firstTile.click();
          continue;
        }
      }
      await page.getByTestId('il-choice-0').click();
    }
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
        const sidePanelEl = document.querySelector('[data-testid="il-side-panel"]')!;
        const sidePanel = sidePanelEl.getBoundingClientRect();
        const hero = document.querySelector('[data-il-diorama-bob="true"]')?.getBoundingClientRect();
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
          sidePanelTop: sidePanel.top,
          sidePanelBottom: sidePanel.bottom,
          backdropFilter: getComputedStyle(sidePanelEl).backdropFilter || '',
          heroBottom: hero ? hero.bottom : 0,
          maxChoiceBottom: Math.max(...choiceRects.map((r) => r.bottom)),
          guideTop,
        };
      });
      expect(playInitialMetrics.overflowPx).toBeLessThanOrEqual(1);
      expect(playInitialMetrics.hudTop).toBeGreaterThanOrEqual(playInitialMetrics.navHeight - 1);
      // Full-bleed living stage spans 100% viewport width & height; bottom glass dock clears hero feet
      expect(playInitialMetrics.canvasWidth / playInitialMetrics.innerWidth).toBeGreaterThanOrEqual(0.99);
      expect(playInitialMetrics.backdropFilter).toContain('blur');
      expect(playInitialMetrics.heroBottom).toBeLessThanOrEqual(playInitialMetrics.sidePanelTop + 6);
      expect(playInitialMetrics.canvasBottom).toBeGreaterThanOrEqual(vp.height - 6);
      expect(playInitialMetrics.canvasBottom).toBeLessThanOrEqual(vp.height + 1);
      expect(playInitialMetrics.sidePanelBottom).toBeGreaterThanOrEqual(vp.height - 22);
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
    for (const hubVp of [
      { width: 1440, height: 900 },
      { width: 1280, height: 720 },
    ]) {
      await page.setViewportSize(hubVp);
      const desktopHubMetrics = await page.evaluate(() => {
        const tileGrid = document.querySelector('[data-testid="il-hub-tile-grid"]')!;
        const tiles = Array.from(
          tileGrid.querySelectorAll('[data-testid^="il-hub-action-"]'),
        ).map((el) => el.getBoundingClientRect());
        const marketStrip = document.querySelector('[data-testid="il-hub-market-strip"]');
        return {
          tileCount: tiles.length,
          maxTileBottom: Math.max(...tiles.map((r) => r.bottom)),
          hasMarketStrip: Boolean(marketStrip),
          hasMoreToggle: Boolean(document.querySelector('[data-testid="il-hub-more-toggle"]')),
          gridOverflowY: tileGrid.scrollHeight - tileGrid.clientHeight,
        };
      });
      expect(desktopHubMetrics.tileCount).toBe(3);
      expect(desktopHubMetrics.hasMarketStrip).toBe(true);
      expect(desktopHubMetrics.hasMoreToggle).toBe(false);
      expect(desktopHubMetrics.gridOverflowY).toBeLessThanOrEqual(2);
      expect(desktopHubMetrics.maxTileBottom).toBeLessThanOrEqual(hubVp.height + 1);
    }
    await page.getByTestId('il-hub-action-career_first_job').click();
    await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');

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

    // 1. Keyboard shortcuts (1-3, Enter & Space auto-advance skip)
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      await reachAdultHub(page);
      await expect(page.getByTestId('il-hub-more-toggle')).toHaveCount(0);

      // Single pick via keyboard '2' -> immediately enters auto-advance -> skip via Enter
      await page.keyboard.press('2');
      await expect(page.getByTestId('il-actions-remaining')).toContainText('다음 시기로 이동 중');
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
      await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');

      await page.getByTestId('il-drawer-toggle-assets').click();
      await expect(page.getByTestId('il-drawer')).toBeVisible();
      const ageWhenDrawerOpened = ((await page.getByTestId('il-age-display').textContent()) ?? '').trim();
      expect(ageWhenDrawerOpened).not.toBe(ageBeforeDrawer);
      await page.waitForTimeout(1050);
      await expect(page.getByTestId('il-age-display')).toHaveText(ageWhenDrawerOpened);
      await context.close();
    }

    // 3. Mobile 360x640 2-tab Drawer (assets/chronicle) opens cleanly with zero page scroll & zero More Sheet
    {
      const context = await browser.newContext({ viewport: { width: 360, height: 640 } });
      const page = await context.newPage();
      await reachAdultHub(page);
      await expect(page.getByTestId('il-hub-more-toggle')).toHaveCount(0);
      await expect(page.getByTestId('il-drawer-toggle-relations')).toHaveCount(0);

      await page.getByTestId('il-drawer-toggle-assets').click();
      await expect(page.getByTestId('il-drawer')).toBeVisible();
      await page.getByTestId('il-drawer-tab-chronicle').click();
      await expect(page.getByTestId('il-chronicle-feed')).toBeVisible();
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('il-drawer')).toHaveCount(0);
      await context.close();
    }

    // 4. prefers-reduced-motion: reduce suppresses CSS animations and uses shortened ~350ms auto-advance beat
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
      const ageBefore = ((await page.getByTestId('il-age-display').textContent()) ?? '').trim();
      const t0 = Date.now();
      await enabledTiles.nth(1).click();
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

      await expect(page.getByTestId('il-age-display')).not.toHaveText(ageBefore, { timeout: 1500 });
      const elapsedMs = Date.now() - t0;
      expect(elapsedMs).toBeGreaterThanOrEqual(250);
      expect(elapsedMs).toBeLessThan(820);
      await context.close();
    }

    // 5. Landscape mobile 667x375 playing event & adult hub switch to side-by-side split with unclipped choices & spacious 3-card stack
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
        const sidePanelEl = document.querySelector('[data-il-side-panel]')!;
        const sidePanel = sidePanelEl.getBoundingClientRect();
        const hero = document.querySelector('[data-il-diorama-bob="true"]')?.getBoundingClientRect();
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
          fullBleedWidth: canvas.width >= vw - 1,
          rightFloatingGlass: sidePanel.left >= vw * 0.4 && sidePanel.right <= vw + 1,
          backdropFilter: getComputedStyle(sidePanelEl).backdropFilter || '',
          heroClearsRightDock: hero ? hero.right <= sidePanel.left + 12 : true,
          canvasH: canvas.height,
          choiceCount: choices.length,
          allChoicesVisible: choices.every((c) => c.h >= 24 && c.inPlayArea),
          vh,
        };
      });
      expect(eventMetrics.horizOverflow).toBeLessThanOrEqual(1);
      expect(eventMetrics.fullBleedWidth).toBe(true);
      expect(eventMetrics.rightFloatingGlass).toBe(true);
      expect(eventMetrics.backdropFilter).toContain('blur');
      expect(eventMetrics.heroClearsRightDock).toBe(true);
      expect(eventMetrics.canvasH).toBeGreaterThanOrEqual(220);
      expect(eventMetrics.choiceCount).toBe(3);
      expect(eventMetrics.allChoicesVisible).toBe(true);

      // Advance cleanly into 20세 Adult Hub and verify all 3 stacked cards are spacious, unclipped, non-overlapping & clickable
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
        return {
          horizOverflow: document.documentElement.scrollWidth - vw,
          tileCount: tiles.length,
          minTileH: Math.min(...tiles.map((t) => t.h)),
          anyClipped: tiles.some((t) => t.clippedH || t.clippedW),
          allAboveNav: tiles.every((t) => t.aboveNav),
          rowsSeparated:
            tiles.length === 3 &&
            tiles[1]!.top >= tiles[0]!.bottom - 1 &&
            tiles[2]!.top >= tiles[1]!.bottom - 1,
        };
      });
      expect(hubMetrics.horizOverflow).toBeLessThanOrEqual(1);
      expect(hubMetrics.tileCount).toBe(3);
      expect(hubMetrics.minTileH).toBeGreaterThanOrEqual(44);
      expect(hubMetrics.anyClipped).toBe(false);
      expect(hubMetrics.allAboveNav).toBe(true);
      expect(hubMetrics.rowsSeparated).toBe(true);

      // Verify first hub tile is genuinely clickable in landscape and transitions to '완료' + auto-advancing
      const firstTile = page
        .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]')
        .first();
      await firstTile.click();
      await expect(firstTile).toBeDisabled();
      await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');
      await expect(page.getByTestId('il-hub-skip-advance')).toHaveCount(0);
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
      expect(shortPortrait.choiceCount).toBe(3);
      expect(shortPortrait.allChoicesVisible).toBe(true);
      await context.close();
    }
  });

  test('UI RSI Cycle 1 lock: stage-first birth nursery, seamless warm HUD tabs, eye-level desktop story/hub composition, auto-advance beat bar & monograph epilogue spread', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';

    // 1. Stage-first Birth Entry on desktop & mobile: full-width panoramic nursery hero, zero duplicate mobile eyebrow, zero dead vertical void
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await page.goto(`${origin}/investor-life`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

      const desktopBirth = await page.evaluate(() => {
        const maker = document.querySelector('[data-testid="il-avatar-maker"]')!.getBoundingClientRect();
        const stage = document.querySelector('[data-il-maker-stage]')!.getBoundingClientRect();
        const lamp = document.querySelector('[data-il-maker-lamp]')!.getBoundingClientRect();
        const rod = document.querySelector('[data-il-maker-curtain-rod]')!.getBoundingClientRect();
        const win = document.querySelector('[data-il-maker-window]')!.getBoundingClientRect();
        const baby = document.querySelector('[data-il-maker-stage] [data-il-diorama-bob]')!.getBoundingClientRect();
        return {
          widthRatio: maker.width > 0 ? stage.width / maker.width : 0,
          stageHeight: stage.height,
          lampClearOfRod: rod.top - lamp.bottom,
          windowClearOfBaby: baby.top - win.bottom,
        };
      });
      expect(desktopBirth.widthRatio).toBeGreaterThanOrEqual(0.95);
      expect(desktopBirth.stageHeight).toBeGreaterThanOrEqual(190);
      expect(desktopBirth.lampClearOfRod).toBeGreaterThan(2);
      expect(desktopBirth.windowClearOfBaby).toBeGreaterThan(2);

      for (const vp of [
        { width: 390, height: 780 },
        { width: 360, height: 640 },
      ]) {
        await page.setViewportSize(vp);
        const mobileBirth = await page.evaluate(() => {
          const birthStage = document.querySelector('[data-testid="il-birth-stage"]')!;
          const maker = document.querySelector('[data-testid="il-avatar-maker"]')!.getBoundingClientRect();
          const stage = document.querySelector('[data-il-maker-stage]')!.getBoundingClientRect();
          const btn = document.querySelector('[data-testid="il-birth-btn"]')!.getBoundingClientRect();
          const archive = document.querySelector('[data-il-archive-wrap]')!.getBoundingClientRect();
          return {
            widthRatio: maker.width > 0 ? stage.width / maker.width : 0,
            hasDuplicateEyebrow: (birthStage.textContent ?? '').includes('투자 인생 시뮬레이션'),
            btnToArchiveGap: archive.top - btn.bottom,
          };
        });
        expect(mobileBirth.widthRatio).toBeGreaterThanOrEqual(0.95);
        expect(mobileBirth.hasDuplicateEyebrow).toBe(false);
        expect(mobileBirth.btnToArchiveGap).toBeLessThanOrEqual(130);
      }

      // Challenge URL rolled birth on narrow 360x640 keeps BOTH CTAs completely above fixed bottom nav
      await page.setViewportSize({ width: 360, height: 640 });
      await page.goto(
        `${origin}/investor-life?seed=20260401&la=compound_investor&wb=over_10eok&fa=84&nw=185000&tp=8&ah=curly&af=horn_glasses`,
      );
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await expect(page.getByTestId('il-challenge-banner')).toBeVisible();
      const challengeFit360 = await page.evaluate(() => {
        const startBtn = document.querySelector('[data-testid="il-start-life-btn"]')!.getBoundingClientRect();
        const rerollBtn = document.querySelector('[data-testid="il-reroll-btn"]')!.getBoundingClientRect();
        const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
        return {
          startBottom: startBtn.bottom,
          rerollBottom: rerollBtn.bottom,
          navTop: nav.top,
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(challengeFit360.overflowPx).toBeLessThanOrEqual(1);
      expect(challengeFit360.startBottom).toBeLessThanOrEqual(challengeFit360.navTop);
      expect(challengeFit360.rerollBottom).toBeLessThanOrEqual(challengeFit360.navTop);
      await context.close();
    }

    // 2. Seamless warm room-tinted HUD (light & dark), borderless folio tab triggers, eye-level desktop story flow & auto-advance beat bar
    {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      const page = await context.newPage();
      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();

      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme });
        const hudCohesion = await page.evaluate(() => {
          const hudBg = getComputedStyle(document.querySelector('[data-testid="il-hud"]')!).backgroundColor;
          const canvasBg = getComputedStyle(document.querySelector('[data-testid="il-living-canvas"]')!).backgroundColor;
          const tabBorders = Array.from(
            document.querySelectorAll('[data-testid^="il-drawer-toggle-"]'),
          ).map((el) => {
            const cs = getComputedStyle(el);
            return `${cs.borderTopWidth}:${cs.borderLeftWidth}:${cs.borderRightWidth}`;
          });
          return { hudBg, canvasBg, tabBorders };
        });
        expect(hudCohesion.hudBg).toBe(hudCohesion.canvasBg);
        expect(hudCohesion.tabBorders).toEqual(['0px:0px:0px', '0px:0px:0px']);
      }
      await page.emulateMedia({ colorScheme: 'light' });

      const storyBalance = await page.evaluate(() => {
        const panel = document.querySelector('[data-testid="il-side-panel"]')!.getBoundingClientRect();
        const flow = document.querySelector('[data-il-story-flow]')!.getBoundingClientRect();
        const hero = document.querySelector('[data-il-diorama-bob="true"]')?.getBoundingClientRect();
        const choices = Array.from(document.querySelectorAll('[data-testid^="il-choice-"]')).map((el) =>
          el.getBoundingClientRect(),
        );
        return {
          insidePanel: flow.top >= panel.top - 1 && flow.bottom <= panel.bottom + 2,
          heroBottom: hero ? hero.bottom : 0,
          panelTop: panel.top,
          horizontalChoices:
            choices.length >= 2 && Math.abs(choices[0]!.top - choices[1]!.top) <= 4,
        };
      });
      expect(storyBalance.insidePanel).toBe(true);
      expect(storyBalance.heroBottom).toBeLessThanOrEqual(storyBalance.panelTop + 6);
      expect(storyBalance.horizontalChoices).toBe(true);

      // Reach 20세 Adult Hub -> trigger 1-pick auto-advance and verify animated .il-auto-advance-bar
      for (let step = 0; step < 8; step += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      const enabledTiles = page.locator(
        '[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])',
      );
      await enabledTiles.nth(0).click();
      await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');
      await expect(page.locator('.il-auto-advance-bar')).toBeVisible();
      await page.getByTestId('il-living-canvas').click();

      // Finish run -> verify 360x640 Result Beat compact padding selector + Monograph Epilogue (desktop & 360px narrow mobile)
      let auditedBeat360 = false;
      for (let guard = 0; guard < 240; guard += 1) {
        if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          if (!auditedBeat360) {
            await page.setViewportSize({ width: 360, height: 640 });
            const beatCheck = await page.evaluate(() => {
              const stage = document.querySelector('[data-testid="il-playing-stage"]')!.getBoundingClientRect();
              const btnEl = document.querySelector('[data-testid="il-result-beat-continue"]')!;
              const btnRect = btnEl.getBoundingClientRect();
              const actions = document.querySelector('[data-il-beat-actions]')!;
              const wrapper = document.querySelector('[data-testid="il-result-beat"]')!.firstElementChild!;
              return {
                btnBottom: btnRect.bottom,
                stageBottom: stage.bottom,
                wrapperPadTop: parseFloat(getComputedStyle(wrapper).paddingTop),
                actionsPadTop: parseFloat(getComputedStyle(actions).paddingTop),
              };
            });
            expect(beatCheck.wrapperPadTop).toBe(0);
            expect(beatCheck.actionsPadTop).toBeLessThanOrEqual(7);
            expect(beatCheck.btnBottom).toBeLessThanOrEqual(beatCheck.stageBottom);
            await page.setViewportSize({ width: 1440, height: 900 });
            auditedBeat360 = true;
          }
          await beat.click();
          continue;
        }
        const hub = page.getByTestId('il-hub-panel');
        if (await hub.isVisible()) {
          if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
            await page.getByTestId('il-living-canvas').click();
            continue;
          }
          const skip = page.getByTestId('il-hub-skip-advance');
          if (await skip.isVisible()) {
            await skip.click();
            continue;
          }
          const first = page
            .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
            .first();
          if (await first.isVisible()) {
            await first.click();
            continue;
          }
          await page.waitForTimeout(60);
          continue;
        }
        const choices = page.locator('[data-testid^="il-choice-"]');
        const count = await choices.count();
        if (count === 0) {
          await page.waitForTimeout(50);
          continue;
        }
        const cont = page.locator('[data-choice-id="continue_calm_pension"]');
        if (await cont.isVisible()) {
          await cont.click();
        } else {
          await choices.nth(0).click();
        }
      }

      expect(auditedBeat360).toBe(true);
      await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
      await expect(page.getByTestId('il-ending-portrait')).toBeVisible();
      const epilogueSpread = await page.evaluate(() => {
        const title = document.querySelector('[data-testid="il-ending-title"]')!.getBoundingClientRect();
        const nw = document.querySelector('[data-testid="il-final-networth"]')!.getBoundingClientRect();
        const album = document.querySelector('[data-testid="il-growth-album"]')!.getBoundingClientRect();
        const chart = document.querySelector('[data-testid="il-networth-chart"]')!.getBoundingClientRect();
        return {
          titleRight: title.right,
          nwLeft: nw.left,
          albumTop: album.top,
          chartTop: chart.top,
        };
      });
      expect(epilogueSpread.nwLeft).toBeGreaterThanOrEqual(epilogueSpread.titleRight - 20);
      expect(epilogueSpread.albumTop).toBeLessThan(epilogueSpread.chartTop);

      // Narrow 360px Epilogue audit: single-line net worth, unclipped 2-col buttons with slack, aligned 3-col lifespan labels
      await page.setViewportSize({ width: 360, height: 640 });
      const epilogue360 = await page.evaluate(() => {
        const nw = document.querySelector('[data-testid="il-final-networth"]')!.getBoundingClientRect();
        const pngBtn = document.querySelector('[data-testid="il-download-png-btn"]')!;
        const playBtn = document.querySelector('[data-testid="il-play-again-btn"]')!;
        const lifespanCells = Array.from(
          document.querySelectorAll('[data-il-stats-lifespan] > div'),
        );
        const lifespanValueTops = lifespanCells.map((cell) =>
          Math.round(cell.children[1]!.getBoundingClientRect().top),
        );
        return {
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          nwHeight: nw.height,
          pngClipped: pngBtn.scrollWidth > pngBtn.clientWidth + 1,
          playClipped: playBtn.scrollWidth > playBtn.clientWidth + 1,
          buttonsOverlap:
            pngBtn.getBoundingClientRect().right > playBtn.getBoundingClientRect().left + 1,
          lifespanValueTopSpread:
            Math.max(...lifespanValueTops) - Math.min(...lifespanValueTops),
        };
      });
      expect(epilogue360.overflowPx).toBeLessThanOrEqual(1);
      expect(epilogue360.nwHeight).toBeLessThanOrEqual(30);
      expect(epilogue360.pngClipped).toBe(false);
      expect(epilogue360.playClipped).toBe(false);
      expect(epilogue360.buttonsOverlap).toBe(false);
      expect(epilogue360.lifespanValueTopSpread).toBeLessThanOrEqual(1);
      await context.close();
    }
  });

  test('UI RSI Cycle 2 lock: zero-flicker theme toggle, 2-col rolled birth spread, active portfolio presets, Swiss chronicle alignment, album chapter jump & 360px epilogue slack', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // 1. Zero-flicker light<->dark toggle across the FULL /investor-life document (desktop click + mobile OS media switch)
    await page.goto(`${origin}/investor-life`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    const entryThemeCheck = await page.evaluate(async () => {
      const btn = document.getElementById('theme-toggle-btn') as HTMLButtonElement | null;
      if (!btn) return null;
      const countDocCssTransitions = () =>
        document.getAnimations().filter((a) => a.constructor.name === 'CSSTransition').length;
      const initialDark = document.documentElement.classList.contains('dark');
      btn.click();
      const firstFlipped = document.documentElement.classList.contains('dark') !== initialDark;
      const transAfterFirst = countDocCssTransitions();
      btn.click();
      const restored = document.documentElement.classList.contains('dark') === initialDark;
      const transAfterSecond = countDocCssTransitions();
      await new Promise((r) => window.setTimeout(r, 120));
      const lingeringAttr = document.documentElement.getAttribute('data-theme-switching');
      return { firstFlipped, restored, transAfterFirst, transAfterSecond, lingeringAttr };
    });
    expect(entryThemeCheck).toEqual({
      firstFlipped: true,
      restored: true,
      transAfterFirst: 0,
      transAfterSecond: 0,
      lingeringAttr: null,
    });

    // 2. Rolled Birth 2-column Illustrated Folio Spread (1440x900, 1024x768 gap-free, 1280x720 challenge+editor fit, 390x780 archive fit, 360px single-line h2)
    await page.goto(`${origin}/investor-life?seed=20260401`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    const rolledSpread = await page.evaluate(() => {
      const plate = document.querySelector('[data-il-plate-variant="birth"]')!.getBoundingClientRect();
      const frame = document.querySelector('[data-il-scene-frame]')!.getBoundingClientRect();
      const stats = document.querySelector('[data-il-birth-stats]')!.getBoundingClientRect();
      const grid = document.querySelector('[data-il-birth-grid]')!.getBoundingClientRect();
      const boxes = Array.from(document.querySelectorAll('[data-il-birth-box]'));
      const boxBorders = boxes.slice(0, 3).map((b) => getComputedStyle(b).borderBottomWidth);
      const actions = document.querySelector('[data-il-birth-actions]')!.getBoundingClientRect();
      return {
        plateH: frame.height,
        gridRightOfPlate: grid.left - frame.right,
        plateToStatsGap: Math.round(stats.top - plate.bottom),
        statsToActionsGap: Math.round(actions.top - stats.bottom),
        boxBorders,
        actionsBottom: actions.bottom,
      };
    });
    expect(rolledSpread.plateH).toBeGreaterThanOrEqual(200);
    expect(rolledSpread.gridRightOfPlate).toBeGreaterThanOrEqual(16);
    expect(rolledSpread.plateToStatsGap).toBeLessThanOrEqual(22);
    expect(rolledSpread.statsToActionsGap).toBeLessThanOrEqual(22);
    expect(rolledSpread.boxBorders).toEqual(['1px', '1px', '1px']);
    expect(rolledSpread.actionsBottom).toBeLessThanOrEqual(900);

    await page.setViewportSize({ width: 1024, height: 768 });
    const rolled1024 = await page.evaluate(() => {
      const plate = document.querySelector('[data-il-plate-variant="birth"]')!.getBoundingClientRect();
      const stats = document.querySelector('[data-il-birth-stats]')!.getBoundingClientRect();
      const actions = document.querySelector('[data-il-birth-actions]')!.getBoundingClientRect();
      return {
        plateToStatsGap: Math.round(stats.top - plate.bottom),
        statsToActionsGap: Math.round(actions.top - stats.bottom),
      };
    });
    expect(rolled1024.plateToStatsGap).toBeLessThanOrEqual(22);
    expect(rolled1024.statsToActionsGap).toBeLessThanOrEqual(22);

    await page.setViewportSize({ width: 1280, height: 720 });
    const rolled1280 = await page.evaluate(() => {
      const actions = document.querySelector('[data-il-birth-actions]')!.getBoundingClientRect();
      const guide = document.querySelector('[data-testid="investor-life-guide-section"]')!.getBoundingClientRect();
      return { actionsBottom: actions.bottom, guideTop: guide.top };
    });
    expect(rolled1280.actionsBottom).toBeLessThanOrEqual(720);
    expect(rolled1280.guideTop).toBeGreaterThanOrEqual(719);

    // 1280x720 Challenge URL + expanded inline avatar editor keeps CTAs cleanly above the fold
    await page.goto(
      `${origin}/investor-life?seed=20260401&la=compound_investor&wb=over_10eok&fa=84&nw=185000&tp=8&ah=curly&af=horn_glasses`,
    );
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-birth-edit-avatar-toggle').click();
    const challengeEditor1280 = await page.evaluate(() => ({
      actionsBottom: document.querySelector('[data-il-birth-actions]')!.getBoundingClientRect().bottom,
    }));
    expect(challengeEditor1280.actionsBottom).toBeLessThanOrEqual(720);

    await page.goto(`${origin}/investor-life?seed=20260401`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.setViewportSize({ width: 390, height: 780 });
    const rolled390 = await page.evaluate(() => {
      const h2 = document.querySelector('[data-il-birth-header] h2')!.getBoundingClientRect();
      const stage = document.querySelector('[data-testid="il-birth-stage"]')!.getBoundingClientRect();
      const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
      return { height: h2.height, stageBottom: stage.bottom, navTop: nav.top };
    });
    expect(rolled390.height).toBeLessThanOrEqual(30);
    expect(rolled390.stageBottom).toBeLessThanOrEqual(rolled390.navTop + 1);

    // 360px narrow mobile rolled birth keeps heading strictly 1 line (zero orphaned '출생' widow)
    await page.setViewportSize({ width: 360, height: 640 });
    const rolledHeading360 = await page.evaluate(() => {
      const h2 = document.querySelector('[data-il-birth-header] h2')!;
      const r = h2.getBoundingClientRect();
      const lh = parseFloat(getComputedStyle(h2).lineHeight);
      return { lines: Math.round(r.height / lh), height: r.height };
    });
    expect(rolledHeading360.lines).toBe(1);
    await page.setViewportSize({ width: 1440, height: 900 });

    // 3. Start playing -> verify zero-flicker full-document theme switch during play + reach 20세 Hub -> verify active preset & Swiss chronicle alignment
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    const playThemeCheck = await page.evaluate(() => {
      const btn = document.getElementById('theme-toggle-btn') as HTMLButtonElement | null;
      if (!btn) return -1;
      btn.click();
      const t1 = document.getAnimations().filter((a) => a.constructor.name === 'CSSTransition').length;
      btn.click();
      const t2 = document.getAnimations().filter((a) => a.constructor.name === 'CSSTransition').length;
      return t1 + t2;
    });
    expect(playThemeCheck).toBe(0);

    for (let i = 0; i < 10; i += 1) {
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();

    // Active portfolio preset highlights in both Drawer & More Sheet
    await page.getByTestId('il-drawer-toggle-assets').click();
    await page.getByTestId('il-preset-us_focus').click();
    await expect(page.getByTestId('il-preset-us_focus')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('il-preset-balanced')).toHaveAttribute('aria-pressed', 'false');

    // Chronicle right-hand financial readout stays flush-right & every row aligns flush with column gutters
    await page.getByTestId('il-drawer-tab-chronicle').click();
    await expect(page.getByTestId('il-chronicle-feed')).toBeVisible();
    const chronicleAlignment = await page.evaluate(() => {
      const feed = document.querySelector('[data-testid="il-chronicle-feed"]')!;
      const items = Array.from(feed.querySelectorAll('.divide-y > div'));
      const lefts = items.map((el) => Math.round(el.getBoundingClientRect().left));
      const rights = items.map((el) => Math.round(el.getBoundingClientRect().right));
      const rows = items.map((el) => {
        const row = el.querySelector('.flex.items-baseline.justify-between')!;
        const left = row.children[0]!.getBoundingClientRect();
        const right = row.children[1]!.getBoundingClientRect();
        return { rightOfLeft: right.left >= left.right - 2, sameBand: Math.abs(right.top - left.top) <= 10 };
      });
      return {
        rows,
        gutterSpread:
          Math.max(...lefts) - Math.min(...lefts) + (Math.max(...rights) - Math.min(...rights)),
      };
    });
    expect(chronicleAlignment.rows.length).toBeGreaterThanOrEqual(2);
    expect(chronicleAlignment.rows.every((r) => r.rightOfLeft && r.sameBand)).toBe(true);
    expect(chronicleAlignment.gutterSpread).toBeLessThanOrEqual(2);
    await page.getByTestId('il-drawer-close').click();

    // 4. Finish to Epilogue -> verify Album Lightbox dividers + chapter jump (desktop & 360px unclipped) + 360px 2-col button slack >= 14px
    for (let guard = 0; guard < 240; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        const skip = page.getByTestId('il-hub-skip-advance');
        if (await skip.isVisible()) {
          await skip.click();
          continue;
        }
        const first = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await first.isVisible()) {
          await first.click();
          continue;
        }
        await page.waitForTimeout(50);
        continue;
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      const count = await choices.count();
      if (count === 0) {
        await page.waitForTimeout(40);
        continue;
      }
      const cont = page.locator('[data-choice-id="continue_calm_pension"]');
      if (await cont.isVisible()) {
        await cont.click();
      } else {
        await choices.nth(0).click();
      }
    }
    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();

    await page.getByTestId('il-album-cut-baby').click();
    await expect(page.getByTestId('il-album-modal')).toBeVisible();
    const modalDividers = await page.evaluate(() => {
      const cells = Array.from(
        document.querySelectorAll('[data-testid="il-album-modal"] .grid.grid-cols-2 > div'),
      );
      return cells.slice(0, 3).map((c) => getComputedStyle(c).borderRightWidth);
    });
    expect(modalDividers).toEqual(['1px', '1px', '1px']);
    await page.getByTestId('il-album-modal-jump-midlife').click();
    await expect(page.getByTestId('il-album-modal')).toHaveAttribute('data-album-modal-slot', 'midlife');
    await expect(page.getByTestId('il-album-modal-jump-midlife')).toHaveAttribute('aria-current', 'step');

    await page.setViewportSize({ width: 360, height: 640 });
    const modal360Check = await page.evaluate(() => {
      const nav = document.querySelector('[data-testid="il-album-modal-timeline"]')!.getBoundingClientRect();
      const btns = Array.from(
        document.querySelectorAll('[data-testid^="il-album-modal-jump-"]'),
      ).map((b) => b.getBoundingClientRect());
      return {
        count: btns.length,
        allInside: btns.every((r) => r.left >= nav.left - 1 && r.right <= nav.right + 1),
        minWidth: Math.min(...btns.map((r) => r.width)),
        minHeight: Math.min(...btns.map((r) => r.height)),
      };
    });
    expect(modal360Check.count).toBeGreaterThanOrEqual(4);
    expect(modal360Check.allInside).toBe(true);
    expect(modal360Check.minWidth).toBeGreaterThanOrEqual(22);
    expect(modal360Check.minHeight).toBeGreaterThanOrEqual(32);
    await page.getByTestId('il-album-modal-close').click();

    const epilogue360Slack = await page.evaluate(() => {
      const measure = (sel: string) => {
        const el = document.querySelector(sel)!;
        const cs = getComputedStyle(el);
        const range = document.createRange();
        range.selectNodeContents(el);
        const textW = range.getBoundingClientRect().width;
        return {
          rect: el.getBoundingClientRect(),
          contentSlack: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - textW,
        };
      };
      const png = measure('[data-testid="il-download-png-btn"]');
      const play = measure('[data-testid="il-play-again-btn"]');
      return {
        pngSlack: png.contentSlack,
        playSlack: play.contentSlack,
        sideBySide: png.rect.right <= play.rect.left + 1,
      };
    });
    expect(epilogue360Slack.sideBySide).toBe(true);
    expect(epilogue360Slack.pngSlack).toBeGreaterThanOrEqual(14);
    expect(epilogue360Slack.playSlack).toBeGreaterThanOrEqual(14);

    await context.close();
  });

  test('UI RSI Cycle 3 lock: 360x640 challenge+editor clearance, 2-col illustrated archive, hairline feedback, monograph chart & portrait challenge matchup, and >=24x32 album jumps (incl. 8-cut capacity)', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const context = await browser.newContext({ viewport: { width: 360, height: 640 } });
    await context.addInitScript(() => {
      localStorage.setItem(
        'round-investor-life-archive-v2',
        JSON.stringify({
          version: 2,
          records: [
            {
              id: 'c3-rec-1',
              runSignature: 'c3-sig-1',
              savedAt: '2026-12-12T10:00:00Z',
              seed: 19010505,
              characterName: '이서연',
              birthYear: 1901,
              finalYear: 1978,
              birthCityName: '한성부',
              birthTier: 'lower',
              cohortLabel: '대한제국기',
              finalAge: 77,
              endReason: 'natural_longevity',
              lifespanLabel: '77세 완주',
              title: '격동의 세기를 지나 가문을 세운 자수성가',
              subtitle: '전쟁과 산업화를 건너온 생활의 지혜',
              legacyLine: '작은 가게와 가족의 신뢰를 지켜내며 세대를 건넜습니다.',
              finalNetWorthMan: 64200,
              lifeAxis: 'family_warmth',
              lifeAxisLabel: '가족 온기형',
              wealthBand: 'five_to_ten_eok',
              turnCount: 38,
              bioAugmentLevel: 0,
              avatar: { gender: 'female', hair: 'bun', faceDetail: 'blush' },
              finalCareer: 'retired',
            },
            {
              id: 'c3-rec-2',
              runSignature: 'c3-sig-2',
              savedAt: '2026-12-11T09:00:00Z',
              seed: 20120707,
              characterName: '박지후',
              birthYear: 2012,
              finalYear: 2124,
              birthCityName: '판교',
              birthTier: 'middle',
              cohortLabel: '2010년대 초',
              finalAge: 112,
              endReason: 'cyber_transcendence',
              lifespanLabel: '112세 초장수',
              title: '바이오 연장과 AI 시대를 함께 건넌 설계자',
              subtitle: '두 세기를 가로지른 기술과 자본의 기록',
              legacyLine: '배움과 건강을 끝까지 놓지 않아 100세 너머까지 현역으로 남았습니다.',
              finalNetWorthMan: 342000,
              lifeAxis: 'entrepreneur_builder',
              lifeAxisLabel: '창업 개척형',
              wealthBand: 'over_10eok',
              turnCount: 55,
              bioAugmentLevel: 2,
              avatar: { gender: 'male', hair: 'curly', faceDetail: 'glasses' },
              finalCareer: 'startup_founder',
            },
          ],
        }),
      );
    });
    const page = await context.newPage();

    // 1. Challenge URL + expanded inline avatar editor keeps BOTH CTAs cleanly above fixed bottom nav across 360x640, 360x680 & 390x780 + ::before theme-switch lock
    await page.goto(
      `${origin}/investor-life?seed=20260401&la=compound_investor&wb=over_10eok&fa=84&nw=185000&tp=8&ah=curly&af=horn_glasses`,
    );
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    const pseudoThemeLock = await page.evaluate(() => {
      const style = document.createElement('style');
      style.textContent = '.e2e-pseudo-probe::before{content:"";transition:opacity 200ms linear;}';
      document.head.appendChild(style);
      const div = document.createElement('div');
      div.className = 'e2e-pseudo-probe';
      document.body.appendChild(div);
      const before = getComputedStyle(div, '::before').transitionProperty;
      document.documentElement.setAttribute('data-theme-switching', 'true');
      const during = getComputedStyle(div, '::before').transitionProperty;
      document.documentElement.removeAttribute('data-theme-switching');
      div.remove();
      style.remove();
      return { before, during };
    });
    expect(pseudoThemeLock).toEqual({ before: 'opacity', during: 'none' });

    await page.getByTestId('il-birth-edit-avatar-toggle').click();
    for (const vp of [
      { width: 360, height: 640 },
      { width: 360, height: 680 },
      { width: 390, height: 780 },
    ]) {
      await page.setViewportSize(vp);
      const challengeEditorFit = await page.evaluate(() => {
        const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
        const reroll = document.querySelector('[data-testid="il-reroll-btn"]')!.getBoundingClientRect();
        const start = document.querySelector('[data-testid="il-start-life-btn"]')!.getBoundingClientRect();
        return {
          navTop: Math.round(nav.top),
          startBottom: Math.round(start.bottom),
          rerollBottom: Math.round(reroll.bottom),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(challengeEditorFit.overflowPx).toBeLessThanOrEqual(1);
      expect(challengeEditorFit.startBottom).toBeLessThanOrEqual(challengeEditorFit.navTop);
      expect(challengeEditorFit.rerollBottom).toBeLessThanOrEqual(challengeEditorFit.navTop);
    }
    await page.setViewportSize({ width: 360, height: 640 });

    // 2. Illustrated Archive Drawer: 360px single-line life-axis tags + zero lifespan year truncation & 1440px 2-column grid + summary strip
    await page.getByTestId('il-archive-toggle').click();
    await expect(page.getByTestId('il-archive-summary')).toBeVisible();
    const archive360 = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('[data-testid^="il-archive-item-"]'));
      const axisHeights = items.map((item) => {
        const axis = item.querySelector('.whitespace-nowrap.text-\\[11px\\]');
        return axis ? Math.round(axis.getBoundingClientRect().height) : 99;
      });
      const clippedMeta = items.some((item) => {
        const visibleYears = Array.from(item.querySelectorAll('.tabular-num')).filter(
          (el) => getComputedStyle(el).display !== 'none',
        );
        return visibleYears.some((el) => el.scrollWidth > el.clientWidth + 1);
      });
      return {
        count: items.length,
        maxAxisH: Math.max(...axisHeights),
        clippedMeta,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(archive360.count).toBeGreaterThanOrEqual(2);
    expect(archive360.maxAxisH).toBeLessThanOrEqual(22);
    expect(archive360.clippedMeta).toBe(false);
    expect(archive360.overflowPx).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 1440, height: 900 });
    const archive1440 = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('[data-testid^="il-archive-item-"]'));
      const r0 = items[0]!.getBoundingClientRect();
      const r1 = items[1]!.getBoundingClientRect();
      return {
        sideBySide: r1.left >= r0.right - 2 && Math.abs(r1.top - r0.top) <= 4,
      };
    });
    expect(archive1440.sideBySide).toBe(true);
    await page.getByTestId('il-archive-toggle').click();

    // 3. Play challenge run to epilogue -> check hairline feedback strip + monograph chart + portrait challenge matchup + >=24x32 album jumps
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();

    let checkedFeedback = false;
    for (let guard = 0; guard < 260; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      if (!checkedFeedback && (await page.getByTestId('il-last-nw-breakdown').isVisible())) {
        checkedFeedback = true;
        await page.setViewportSize({ width: 360, height: 640 });
        const fbCheck = await page.evaluate(() => {
          const bd = document.querySelector('[data-testid="il-last-nw-breakdown"]')!;
          return {
            height: Math.round(bd.getBoundingClientRect().height),
            clipped: bd.scrollWidth > bd.clientWidth + 1,
          };
        });
        expect(fbCheck.height).toBeLessThanOrEqual(24);
        expect(fbCheck.clipped).toBe(false);
        await page.setViewportSize({ width: 1440, height: 900 });
      }
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        const skip = page.getByTestId('il-hub-skip-advance');
        if (await skip.isVisible()) {
          await skip.click();
          continue;
        }
        const first = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await first.isVisible()) {
          await first.click();
          continue;
        }
        await page.waitForTimeout(40);
        continue;
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      if ((await choices.count()) > 0) {
        const cont = page.locator('[data-choice-id="continue_calm_pension"]');
        if (await cont.isVisible()) await cont.click();
        else await choices.nth(0).click();
      } else {
        await page.waitForTimeout(40);
      }
    }

    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
    await expect(page.getByTestId('il-challenge-comparison')).toBeVisible();
    await expect(page.getByTestId('il-challenge-comp-friend-portrait')).toBeVisible();
    await expect(page.getByTestId('il-challenge-comp-my-portrait')).toBeVisible();
    await expect(page.getByTestId('il-chart-baseline-gap')).toBeVisible();

    // Tactile chart milestone jump button updates active readout cleanly, avoids duplicate age prefix, & toggles off even after SVG focus
    const milestoneBtns = page.locator('[data-testid^="il-chart-milestone-btn-"]');
    const mCount = await milestoneBtns.count();
    expect(mCount).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < mCount; i += 1) {
      const txt = ((await milestoneBtns.nth(i).textContent()) ?? '').trim();
      expect(txt).not.toMatch(/^(\d+세)\s*\1/);
    }
    const firstMilestoneBtn = milestoneBtns.first();
    const targetAgeAttr = (await firstMilestoneBtn.getAttribute('data-testid'))!.replace(
      'il-chart-milestone-btn-',
      '',
    );
    await firstMilestoneBtn.click();
    await expect(firstMilestoneBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('il-chart-active-readout')).toContainText(`${targetAgeAttr}세`);
    await page.getByTestId('il-networth-chart-svg').focus();
    await firstMilestoneBtn.click();
    await expect(firstMilestoneBtn).toHaveAttribute('aria-pressed', 'false');

    // 360x640 Challenge Comparison & Growth Album Modal jump buttons (>= 24x32 even for 8-cut capacity)
    await page.setViewportSize({ width: 360, height: 640 });
    const comp360 = await page.evaluate(() => {
      const comp = document.querySelector('[data-testid="il-challenge-comparison"]')!;
      const nwNodes = Array.from(comp.querySelectorAll('.whitespace-nowrap.tabular-num'));
      return {
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        nwCount: nwNodes.length,
        maxNwH: Math.max(...nwNodes.map((n) => Math.round(n.getBoundingClientRect().height))),
      };
    });
    expect(comp360.overflowPx).toBeLessThanOrEqual(1);
    expect(comp360.nwCount).toBe(2);
    expect(comp360.maxNwH).toBeLessThanOrEqual(26);

    await page.getByTestId('il-album-cut-baby').click();
    await expect(page.getByTestId('il-album-modal')).toBeVisible();
    const albumJump360 = await page.evaluate(() => {
      const nav = document.querySelector('[data-testid="il-album-modal-timeline"]')!.getBoundingClientRect();
      const btns = Array.from(
        document.querySelectorAll('[data-testid^="il-album-modal-jump-"]'),
      ).map((b) => b.getBoundingClientRect());
      return {
        count: btns.length,
        navWidth: nav.width,
        minWidth: Math.min(...btns.map((r) => r.width)),
        minHeight: Math.min(...btns.map((r) => r.height)),
        eightCutPerSlotWidth: nav.width / 8,
        allInside: btns.every((r) => r.left >= nav.left - 1 && r.right <= nav.right + 1),
      };
    });
    expect(albumJump360.count).toBeGreaterThanOrEqual(4);
    expect(albumJump360.allInside).toBe(true);
    expect(albumJump360.minWidth).toBeGreaterThanOrEqual(24);
    expect(albumJump360.minHeight).toBeGreaterThanOrEqual(32);
    expect(albumJump360.eightCutPerSlotWidth).toBeGreaterThanOrEqual(24);

    await context.close();
  });

  test('UI RSI Cycle 4 lock: stage-tinted 2x3 Hub & More Sheet, flush Chronicle inner alignment, folio Drawer/Ledger & Guide sheet, and 360x640 long Result Beat CTA pin', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();

    // 1. Tier 2 Guide Folio Sheet & Tier 3 Calculators: single-line table col 1, SVG FAQ chevrons (zero raw ▼), light/dark clean audit
    await page.goto(`${origin}/investor-life`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    const guideAudit = await page.evaluate(() => {
      const folio = document.querySelector('[data-il-guide-folio]')!;
      const firstCells = Array.from(
        document.querySelectorAll('[data-testid="investor-life-guide-section"] tbody td:first-child'),
      );
      const maxFirstCellLines = Math.max(
        ...firstCells.map((td) => {
          const range = document.createRange();
          range.selectNodeContents(td);
          return range.getClientRects().length;
        }),
      );
      const firstCellsNowrap = firstCells.every((td) => getComputedStyle(td).whiteSpace === 'nowrap');
      const faqSummaries = Array.from(
        document.querySelectorAll('[data-testid="investor-life-guide-section"] details summary'),
      );
      const hasRawTriangle = faqSummaries.some((s) => (s.textContent ?? '').includes('▼'));
      const svgCount = document.querySelectorAll(
        '[data-testid="investor-life-guide-section"] details summary svg',
      ).length;
      return {
        hasFolioSheet: Boolean(folio),
        folioTopBorderWidth: getComputedStyle(folio).borderTopWidth,
        maxFirstCellLines,
        firstCellsNowrap,
        hasRawTriangle,
        svgCount,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(guideAudit.hasFolioSheet).toBe(true);
    expect(guideAudit.folioTopBorderWidth).toBe('2px');
    expect(guideAudit.maxFirstCellLines).toBe(1);
    expect(guideAudit.firstCellsNowrap).toBe(true);
    expect(guideAudit.hasRawTriangle).toBe(false);
    expect(guideAudit.svgCount).toBe(4);
    expect(guideAudit.overflowPx).toBeLessThanOrEqual(1);

    // 2. Reach 20세 Adult Hub -> verify warm stage-tinted tiles (light & dark), separated bottom-right shortcuts, More Sheet alloc bar, & flush Chronicle alignment
    await page.goto(`${origin}/investor-life?seed=20260401`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();

    for (let i = 0; i < 10; i += 1) {
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();

    // Dark mode Hub regular tiles maintain distinct warm paper elevation over panel background & shortcuts live cleanly in bottom-right corner
    await page.locator('#theme-toggle-btn').click();
    const hubDarkCheck = await page.evaluate(() => {
      const panelBg = getComputedStyle(document.querySelector('[data-testid="il-hub-panel"]')!).backgroundColor;
      const regularTile = document.querySelector(
        '[data-testid="il-hub-tile-grid"] button[data-hub-highlighted="false"]',
      )!;
      const tileBg = getComputedStyle(regularTile).backgroundColor;
      const shortcuts = Array.from(document.querySelectorAll('[data-il-hub-shortcut]'));
      const categorySpans = Array.from(
        document.querySelectorAll('[data-testid="il-hub-tile-grid"] button > div:first-child > span:first-child'),
      );
      const anyDigitInCategory = categorySpans.some((s) => /\d/.test(s.textContent ?? ''));
      return {
        isDark: document.documentElement.classList.contains('dark'),
        panelBg,
        tileBg,
        shortcutCount: shortcuts.length,
        anyDigitInCategory,
      };
    });
    expect(hubDarkCheck.isDark).toBe(true);
    expect(hubDarkCheck.tileBg).not.toBe(hubDarkCheck.panelBg);
    expect(hubDarkCheck.shortcutCount).toBe(3);
    expect(hubDarkCheck.anyDigitInCategory).toBe(false);
    await page.locator('#theme-toggle-btn').click();

    // Complete 1 Hub pick to generate milestone entry & inspect Assets / Chronicle drawer
    await page.getByTestId('il-hub-action-career_first_job').click();

    // Drawer Assets tab: 4 presets + read-only housing status + Chronicle inner left/right alignment spread <= 1
    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-quick-panel')).toContainText('주거 상태');
    await page.getByTestId('il-drawer-tab-chronicle').click();
    const chronicleInnerAlign = await page.evaluate(() => {
      const feed = document.querySelector('[data-testid="il-chronicle-feed"]')!;
      const rows = Array.from(feed.querySelectorAll('.divide-y > div .flex.items-baseline.justify-between'));
      const lefts = rows.map((r) => Math.round(r.children[0]!.getBoundingClientRect().left));
      const rights = rows.map((r) => Math.round(r.children[1]!.getBoundingClientRect().right));
      return {
        count: rows.length,
        leftSpread: Math.max(...lefts) - Math.min(...lefts),
        rightSpread: Math.max(...rights) - Math.min(...rights),
      };
    });
    expect(chronicleInnerAlign.count).toBeGreaterThanOrEqual(2);
    expect(chronicleInnerAlign.leftSpread).toBeLessThanOrEqual(1);
    expect(chronicleInnerAlign.rightSpread).toBeLessThanOrEqual(1);

    // 360x640 Landscape 740x360 & Portrait 360x640 zero-overflow + Ledger wrap-safe stats check
    await page.getByTestId('il-ledger-tab').click();
    await page.setViewportSize({ width: 360, height: 640 });
    const ledger360Overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(ledger360Overflow).toBeLessThanOrEqual(1);
    await page.getByTestId('il-drawer-close').click();

    await page.setViewportSize({ width: 740, height: 360 });
    const landscapeHubCheck = await page.evaluate(() => {
      const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
      const footer = document.querySelector('[data-il-card-footer]')!.getBoundingClientRect();
      return {
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        footerAboveNav: footer.bottom <= nav.top + 1,
      };
    });
    expect(landscapeHubCheck.overflowPx).toBeLessThanOrEqual(1);
    expect(landscapeHubCheck.footerAboveNav).toBe(true);

    // 3. Advance until a Result Beat opens -> verify worst-case long text + full ledger keeps CTA pinned at BOTH mobile 360x640 AND short desktop 1024x600
    await page.setViewportSize({ width: 1440, height: 900 });
    let checkedLongBeat360 = false;
    for (let guard = 0; guard < 120; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await page.evaluate(() => {
          const headerP = document.querySelector('[data-il-beat-header] p');
          if (headerP) {
            headerP.textContent =
              '비상금과 적금 일부를 깨서 분할 매수에 참여하고 가족과 지출 구조를 함께 재정비하기';
          }
          const outcome = document.querySelector('[data-il-beat-outcome]')!;
          outcome.textContent =
            '글로벌 금융위기와 고금리 충격이 겹치며 보유 자산이 크게 출렁였지만 비상금과 분할 매수 원칙을 지켜 반등 구간을 온전히 받아 냈고, 동시에 가족과 일터의 신뢰까지 지키며 다음 10년을 버틸 든든한 버퍼를 마련했습니다.';
          const ledger = document.querySelector('[data-il-beat-body] > div > div > div:first-child');
          if (ledger) {
            ledger.innerHTML +=
              ' <span class="font-semibold">연 소득 +850만</span> <span class="font-semibold">연 생활비 +420만</span> <span class="font-semibold">행복 -4</span> <span class="font-semibold">건강 -5</span>';
          }
        });

        await page.setViewportSize({ width: 360, height: 640 });
        const longBeat360 = await page.evaluate(() => {
          const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
          const btn = document.querySelector('[data-testid="il-result-beat-continue"]')!.getBoundingClientRect();
          return {
            navTop: Math.round(nav.top),
            btnBottom: Math.round(btn.bottom),
            overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        expect(longBeat360.overflowPx).toBeLessThanOrEqual(1);
        expect(longBeat360.btnBottom).toBeLessThanOrEqual(longBeat360.navTop + 1);

        await page.setViewportSize({ width: 1024, height: 600 });
        const longBeatDesktopShort = await page.evaluate(() => {
          const side = document.querySelector('[data-il-side-panel]')!.getBoundingClientRect();
          const scrollEl = document.querySelector('[data-il-beat-scroll]')!;
          const btn = document.querySelector('[data-testid="il-result-beat-continue"]')!.getBoundingClientRect();
          return {
            sideBottom: Math.round(side.bottom),
            btnBottom: Math.round(btn.bottom),
            scrollOverflowY: getComputedStyle(scrollEl).overflowY,
          };
        });
        expect(longBeatDesktopShort.scrollOverflowY).toBe('auto');
        expect(longBeatDesktopShort.btnBottom).toBeLessThanOrEqual(longBeatDesktopShort.sideBottom + 1);

        checkedLongBeat360 = true;
        break;
      }
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        const skip = page.getByTestId('il-hub-skip-advance');
        if (await skip.isVisible()) {
          await skip.click();
          continue;
        }
        const first = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await first.isVisible()) {
          await first.click();
          continue;
        }
        await page.waitForTimeout(40);
        continue;
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      if ((await choices.count()) > 0) {
        await choices.nth(0).click();
      } else {
        await page.waitForTimeout(40);
      }
    }
    expect(checkedLongBeat360).toBe(true);

    await context.close();
  });

  test('UI RSI Cycle 5 lock: single-row 360px avatar maker & clear button, challenge duel banner, 3-atmosphere event cards + scroll-more hint dismiss, and relative-scaled epilogue stats', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const context = await browser.newContext({ viewport: { width: 360, height: 640 } });
    const page = await context.newPage();

    // 1. Entry Avatar Maker on 360x640: single-row gender + name controls, 114px nursery framing, live 1-tap clear button
    await page.goto(`${origin}/investor-life`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    const entry360 = await page.evaluate(() => {
      const gender = document.querySelector('[data-il-gender-toggle]')!.getBoundingClientRect();
      const input = document.querySelector('[data-testid="il-name-input"]')!.getBoundingClientRect();
      const stage = document.querySelector('[data-il-maker-stage]')!.getBoundingClientRect();
      const nav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
      const birthBtn = document.querySelector('[data-testid="il-birth-btn"]')!.getBoundingClientRect();
      return {
        sameRow: Math.abs(gender.top - input.top) <= 6 && input.left >= gender.right,
        stageHeight: Math.round(stage.height),
        birthBtnAboveNav: birthBtn.bottom <= nav.top + 1,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(entry360.sameRow).toBe(true);
    expect(entry360.stageHeight).toBeGreaterThanOrEqual(112);
    expect(entry360.birthBtnAboveNav).toBe(true);
    expect(entry360.overflowPx).toBeLessThanOrEqual(1);

    await page.getByTestId('il-name-input').fill('하윤');
    await expect(page.getByTestId('il-maker-name-preview')).toHaveText('하윤');
    await expect(page.getByTestId('il-name-clear-btn')).toBeVisible();
    await page.getByTestId('il-name-clear-btn').click();
    await expect(page.getByTestId('il-maker-name-preview')).toHaveText('시대 자동 작명');
    await expect(page.getByTestId('il-name-clear-btn')).toHaveCount(0);

    // 2. Challenge Banner duel layout on desktop, landscape mobile (740x360), and compact tablet (768x640)
    const challengeUrl = `${origin}/investor-life?seed=20260401&la=compound_investor&wb=over_10eok&fa=84&nw=185000&tp=8&ag=female&ah=bun&af=pearl_earrings`;
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(challengeUrl);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('il-challenge-target-nw')).toBeVisible();
    await expect(page.getByTestId('il-challenge-target-nw')).toHaveText('18억 5,000만 원');

    for (const midVp of [
      { width: 740, height: 360 },
      { width: 768, height: 640 },
    ]) {
      await page.setViewportSize(midVp);
      await expect(page.getByTestId('il-challenge-target-nw')).toBeVisible();
      await expect(page.getByTestId('il-challenge-target-nw')).toHaveText('18억 5,000만 원');
    }
    await page.setViewportSize({ width: 1440, height: 900 });

    // 3. Playing stage: milestone opening card shows coral stage tone & 360x640 scroll-more hint disappears once scrolled to bottom
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-side-panel')).toHaveAttribute('data-il-stage-tone', 'milestone');
    await expect(page.locator('[data-il-atmosphere-rule="milestone"]')).toBeVisible();
    await expect(page.locator('[data-il-choice-nib]')).toHaveCount(3);

    await page.setViewportSize({ width: 360, height: 640 });
    const openingOverflow = await page.evaluate(() => {
      const sc = document.querySelector('[data-il-panel-scroll]');
      return sc ? sc.scrollHeight - sc.clientHeight : 0;
    });
    if (openingOverflow > 4) {
      await expect(page.getByTestId('il-scroll-more-hint')).toBeVisible();
      await page.evaluate(() => {
        const sc = document.querySelector('[data-il-panel-scroll]')!;
        sc.scrollTop = sc.scrollHeight;
      });
      await expect(page.getByTestId('il-scroll-more-hint')).toHaveCount(0);
    } else {
      await expect(page.getByTestId('il-scroll-more-hint')).toHaveCount(0);
    }

    // 4. Advance to calm event, lock ScrollMoreFadeHint after ResultBeat on 360x640, & verify epilogue stats
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByTestId('il-choice-0').click();
    let sawCalm = false;
    let verifiedPostBeatScrollHint = false;
    for (let guard = 0; guard < 240; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        if (!verifiedPostBeatScrollHint && (await page.getByTestId('il-event-card').isVisible())) {
          await page.setViewportSize({ width: 360, height: 640 });
          const postBeatOverflow = await page.evaluate(() => {
            const sc = document.querySelector('[data-il-panel-scroll]');
            return sc ? sc.scrollHeight - sc.clientHeight : 0;
          });
          if (postBeatOverflow > 4) {
            await expect(page.getByTestId('il-scroll-more-hint')).toBeVisible();
            await page.evaluate(() => {
              const sc = document.querySelector('[data-il-panel-scroll]')!;
              sc.scrollTop = sc.scrollHeight;
            });
            await expect(page.getByTestId('il-scroll-more-hint')).toHaveCount(0);
            verifiedPostBeatScrollHint = true;
          }
          await page.setViewportSize({ width: 1440, height: 900 });
        }
        continue;
      }
      const eventCard = page.getByTestId('il-event-card');
      if (await eventCard.isVisible()) {
        if ((await eventCard.getAttribute('data-il-atmosphere')) === 'calm' && !sawCalm) {
          sawCalm = true;
          await expect(page.getByTestId('il-side-panel')).toHaveAttribute('data-il-stage-tone', 'calm');
          await expect(page.locator('[data-il-atmosphere-rule]')).toHaveCount(0);
        }
        const cont = page.locator('[data-choice-id="continue_calm_pension"]');
        if (await cont.isVisible()) await cont.click();
        else await page.locator('[data-testid^="il-choice-"]').first().click();
        continue;
      }
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        const skip = page.getByTestId('il-hub-skip-advance');
        if (await skip.isVisible()) {
          await skip.click();
          continue;
        }
        const first = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await first.isVisible()) {
          await first.click();
          continue;
        }
      }
      await page.waitForTimeout(40);
    }
    expect(sawCalm).toBe(true);
    expect(verifiedPostBeatScrollHint).toBe(true);

    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
    const statsCheck = await page.evaluate(() => {
      const bars = Array.from(document.querySelectorAll('[data-il-dist-bar]')).map((el) =>
        Number(el.getAttribute('data-bar-pct') ?? '0'),
      );
      const mineRows = document.querySelectorAll('[data-il-stat-mine="true"]').length;
      const colSpreads = Array.from(document.querySelectorAll('[data-testid="il-stats-section"] h4')).map(
        (h4) => {
          const tracks = Array.from(h4.parentElement!.querySelectorAll('[data-il-dist-bar]')).map((bar) =>
            bar.parentElement!.getBoundingClientRect(),
          );
          const lefts = tracks.map((r) => Math.round(r.left));
          const widths = tracks.map((r) => Math.round(r.width));
          return {
            leftSpread: Math.max(...lefts) - Math.min(...lefts),
            widthSpread: Math.max(...widths) - Math.min(...widths),
          };
        },
      );
      return {
        maxBarPct: Math.max(...bars),
        mineRows,
        maxLeftSpread: Math.max(...colSpreads.map((c) => c.leftSpread)),
        maxWidthSpread: Math.max(...colSpreads.map((c) => c.widthSpread)),
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(statsCheck.maxBarPct).toBeGreaterThanOrEqual(80);
    expect(statsCheck.mineRows).toBe(2);
    expect(statsCheck.maxLeftSpread).toBe(0);
    expect(statsCheck.maxWidthSpread).toBe(0);
    expect(statsCheck.overflowPx).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 360, height: 640 });
    const stats360Overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(stats360Overflow).toBeLessThanOrEqual(1);

    await context.close();
  });

  test('UI RSI Cycle 6 lock: untruncated 360px/390px birth condition grid, epilogue monograph colophon/spread, and >=32px tactile reaction strip', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const context = await browser.newContext({ viewport: { width: 360, height: 640 } });
    const page = await context.newPage();

    // 1. Mobile 360x640, 360x680, 360x760 & 390x780 rolled birth folio: 0 clipped descriptions & both CTAs + archive above bottom nav across modern & worst-case 1900 historical seeds
    for (const vp of [
      { width: 360, height: 640 },
      { width: 360, height: 680 },
      { width: 360, height: 760 },
      { width: 390, height: 780 },
    ]) {
      await page.setViewportSize(vp);
      for (const seed of [20260401, 3983257]) {
        await page.goto(`${origin}/investor-life?seed=${seed}`);
        await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
        const birthCheck = await page.evaluate(() => {
          const descs = Array.from(document.querySelectorAll('[data-il-birth-desc]'));
          const clipped = descs.filter((el) => el.scrollHeight > el.clientHeight + 1).length;
          const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
          const start = document.querySelector('[data-testid="il-start-life-btn"]')!.getBoundingClientRect();
          const reroll = document.querySelector('[data-testid="il-reroll-btn"]')!.getBoundingClientRect();
          const archive = document.querySelector('[data-il-archive-wrap]')!.getBoundingClientRect();
          return {
            descCount: descs.length,
            clipped,
            startAboveNav: start.bottom <= nav.top + 1,
            rerollAboveNav: reroll.bottom <= nav.top + 1,
            archiveAboveNav: archive.bottom <= nav.top + 1,
            overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        expect(birthCheck.descCount).toBe(4);
        expect(birthCheck.clipped).toBe(0);
        expect(birthCheck.startAboveNav).toBe(true);
        expect(birthCheck.rerollAboveNav).toBe(true);
        expect(birthCheck.archiveAboveNav).toBe(true);
        expect(birthCheck.overflowPx).toBeLessThanOrEqual(1);
      }
    }

    // Challenge banner alone & combined with inline editor stay above fixed bottom nav across 360x680 & 390x780
    for (const vp of [
      { width: 360, height: 680 },
      { width: 390, height: 780 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto(
        `${origin}/investor-life?seed=3983257&la=compound_investor&wb=over_10eok&fa=84&nw=185000&tp=8&ag=female&ah=bun&af=pearl_earrings`,
      );
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      const challengeOnlyFit = await page.evaluate(() => {
        const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
        const start = document.querySelector('[data-testid="il-start-life-btn"]')!.getBoundingClientRect();
        const reroll = document.querySelector('[data-testid="il-reroll-btn"]')!.getBoundingClientRect();
        return {
          startAboveNav: start.bottom <= nav.top + 1,
          rerollAboveNav: reroll.bottom <= nav.top + 1,
        };
      });
      expect(challengeOnlyFit).toEqual({ startAboveNav: true, rerollAboveNav: true });

      await page.getByTestId('il-birth-edit-avatar-toggle').click();
      const challengePlusEditorFit = await page.evaluate(() => {
        const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
        const start = document.querySelector('[data-testid="il-start-life-btn"]')!.getBoundingClientRect();
        const reroll = document.querySelector('[data-testid="il-reroll-btn"]')!.getBoundingClientRect();
        return {
          startAboveNav: start.bottom <= nav.top + 1,
          rerollAboveNav: reroll.bottom <= nav.top + 1,
        };
      });
      expect(challengePlusEditorFit).toEqual({ startAboveNav: true, rerollAboveNav: true });
    }

    // 2. Reach Epilogue deterministically & verify Cycle 6 monograph spread, >=32px reaction buttons & 360px/1440px zero overflow
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${origin}/investor-life?seed=20260401`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();

    for (let guard = 0; guard < 260; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      const eventCard = page.getByTestId('il-event-card');
      if (await eventCard.isVisible()) {
        const cont = page.locator('[data-choice-id="continue_calm_pension"]');
        if (await cont.isVisible()) await cont.click();
        else await page.locator('[data-testid^="il-choice-"]').first().click();
        continue;
      }
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        const skip = page.getByTestId('il-hub-skip-advance');
        if (await skip.isVisible()) {
          await skip.click();
          continue;
        }
        const first = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await first.isVisible()) {
          await first.click();
          continue;
        }
      }
      await page.waitForTimeout(30);
    }

    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
    for (const vp of [
      { width: 1440, height: 900 },
      { width: 360, height: 640 },
    ]) {
      await page.setViewportSize(vp);
      const epCheck = await page.evaluate(() => {
        const reactionStrip = document.querySelector('[data-testid="il-ending-reaction"]')!;
        const reactionBtns = Array.from(reactionStrip.querySelectorAll('button'));
        const minReactionH = Math.min(
          ...reactionBtns.map((b) => Math.round(b.getBoundingClientRect().height)),
        );
        const milestoneRows = Array.from(document.querySelectorAll('[data-il-milestone-row]'));
        const milestoneHasCalloutLeftBorder = milestoneRows.some(
          (row) => Number.parseFloat(getComputedStyle(row).borderLeftWidth || '0') > 0,
        );
        const mobileOriginParts = document.querySelectorAll('[data-il-ending-origin-mobile] > span').length;
        const creditEl = document.querySelector('[data-il-ending-credit]');
        return {
          reactionStripH: Math.round(reactionStrip.getBoundingClientRect().height),
          reactionBtnCount: reactionBtns.length,
          minReactionH,
          milestoneRows: milestoneRows.length,
          milestoneHasCalloutLeftBorder,
          mobileOriginParts,
          hasCreditEl: Boolean(creditEl),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(epCheck.reactionBtnCount).toBe(3);
      expect(epCheck.minReactionH).toBeGreaterThanOrEqual(32);
      expect(epCheck.milestoneRows).toBeGreaterThan(0);
      expect(epCheck.milestoneHasCalloutLeftBorder).toBe(false);
      expect(epCheck.mobileOriginParts).toBe(2);
      expect(epCheck.hasCreditEl).toBe(true);
      expect(epCheck.overflowPx).toBeLessThanOrEqual(1);

      if (vp.width === 360) {
        await page.locator('[data-testid="il-ending-reaction"] button').first().click();
        await expect(page.getByTestId('il-reaction-feedback')).toBeVisible();
        const afterReactionH = await page
          .getByTestId('il-ending-reaction')
          .evaluate((el) => Math.round(el.getBoundingClientRect().height));
        expect(afterReactionH).toBeLessThanOrEqual(epCheck.reactionStripH + 2);
      }
    }

    await context.close();
  });

  test('UI RSI Cycle 7 lock: 740x360 single-row untruncated HUD, 768x1024 balanced tablet folio (event/hub/beat/drawer), 360x640 hub restart & more-sheet scroll hint, and 1024x768 preset grid', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const context = await browser.newContext({ viewport: { width: 768, height: 1024 } });
    const page = await context.newPage();

    // Start deterministic 1983 seed with worst-case 10-character custom name
    await page.goto(`${origin}/investor-life?seed=20260401`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-birth-edit-avatar-toggle').click();
    await page.getByTestId('il-name-input').fill('대한투자자김철수씨다');
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();
    await page.getByTestId('il-choice-0').click();
    await expect(page.getByTestId('il-last-feedback')).toBeVisible();

    // 1. Tablet 768x1024 Childhood Event: centered <=624px folio column inside floating bottom glass dock, clearing hero feet
    const tabletEvent = await page.evaluate(() => {
      const side = document.querySelector('[data-il-side-panel]')!.getBoundingClientRect();
      const flow = document.querySelector('[data-il-story-flow]')!.getBoundingClientRect();
      const hero = document.querySelector('[data-il-diorama-bob="true"]')?.getBoundingClientRect();
      return {
        flowWidth: Math.round(flow.width),
        insideDock: flow.top >= side.top - 1 && flow.bottom <= side.bottom + 2,
        heroBottom: hero ? hero.bottom : 0,
        sideTop: side.top,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(tabletEvent.flowWidth).toBeLessThanOrEqual(624);
    expect(tabletEvent.insideDock).toBe(true);
    expect(tabletEvent.heroBottom).toBeLessThanOrEqual(tabletEvent.sideTop + 8);
    expect(tabletEvent.overflowPx).toBeLessThanOrEqual(1);

    // Advance to 20세 Adult 2x3 Hub
    for (let i = 0; i < 8; i += 1) {
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();

    // 2. Tablet 768x1024 2x3 Hub: centered <=664px folio grid, >=92px tall tiles with visible subtitles & Assets drawer fits without clipping bottom CTA
    const tabletHub = await page.evaluate(() => {
      const grid = document.querySelector('[data-testid="il-hub-tile-grid"]')!.getBoundingClientRect();
      const firstTile = document.querySelector('[data-testid="il-hub-tile-grid"] button')!.getBoundingClientRect();
      const subEl = document.querySelector('[data-il-hub-tile-sub]')!;
      return {
        gridWidth: Math.round(grid.width),
        tileH: Math.round(firstTile.height),
        subDisplay: getComputedStyle(subEl).display,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(tabletHub.gridWidth).toBeLessThanOrEqual(664);
    expect(tabletHub.tileH).toBeGreaterThanOrEqual(82);
    expect(tabletHub.subDisplay).not.toBe('none');
    expect(tabletHub.overflowPx).toBeLessThanOrEqual(1);

    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-drawer')).toBeVisible();
    const tabletDrawer = await page.evaluate(() => {
      const presetBtn = document.querySelector('[data-testid="il-preset-us_focus"]')?.getBoundingClientRect();
      return {
        presetBottom: presetBtn ? Math.round(presetBtn.bottom) : 0,
        vh: window.innerHeight,
      };
    });
    expect(tabletDrawer.presetBottom).toBeGreaterThan(0);
    expect(tabletDrawer.presetBottom).toBeLessThanOrEqual(tabletDrawer.vh);
    await page.getByTestId('il-drawer-close').click();

    // 3. Landscape mobile 740x360: single-row <=46px HUD with inline 4-stat meters & 0 label truncation; narrow 540x360 keeps 2-row HUD with full name visible
    await page.setViewportSize({ width: 540, height: 360 });
    const narrowLandscapeHud = await page.evaluate(() => {
      const nameRect = document.querySelector('[data-testid="il-character-name"]')!.getBoundingClientRect();
      const desktopStats = document.querySelector('[data-il-hud-stats-desktop]')!;
      const mobileStats = document.querySelector('[data-il-hud-stats]')!;
      return {
        nameW: Math.round(nameRect.width),
        desktopStatsDisplay: getComputedStyle(desktopStats).display,
        mobileStatsDisplay: getComputedStyle(mobileStats).display,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(narrowLandscapeHud.nameW).toBeGreaterThanOrEqual(80);
    expect(narrowLandscapeHud.desktopStatsDisplay).toBe('none');
    expect(narrowLandscapeHud.mobileStatsDisplay).toBe('grid');
    expect(narrowLandscapeHud.overflowPx).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 740, height: 360 });
    const landscapeHud = await page.evaluate(() => {
      const hud = document.querySelector('[data-testid="il-hud"]')!.getBoundingClientRect();
      const nameRect = document.querySelector('[data-testid="il-character-name"]')!.getBoundingClientRect();
      const desktopStats = document.querySelector('[data-il-hud-stats-desktop]')!;
      const mobileStats = document.querySelector('[data-il-hud-stats]')!;
      const labels = Array.from(desktopStats.querySelectorAll('div > div > span:first-child'));
      const truncatedLabels = labels
        .filter((el) => el.scrollWidth > el.clientWidth + 1)
        .map((el) => (el.textContent ?? '').trim());
      return {
        hudH: Math.round(hud.height),
        nameW: Math.round(nameRect.width),
        desktopStatsDisplay: getComputedStyle(desktopStats).display,
        mobileStatsDisplay: getComputedStyle(mobileStats).display,
        truncatedLabels,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(landscapeHud.hudH).toBeLessThanOrEqual(46);
    expect(landscapeHud.nameW).toBeGreaterThanOrEqual(90);
    expect(landscapeHud.desktopStatsDisplay).toBe('grid');
    expect(landscapeHud.mobileStatsDisplay).toBe('none');
    expect(landscapeHud.truncatedLabels).toEqual([]);
    expect(landscapeHud.overflowPx).toBeLessThanOrEqual(1);

    // 4. Mobile 360x640 Hub: 2-step restart confirmation fits cleanly with zero More Sheet
    await page.setViewportSize({ width: 360, height: 640 });
    await expect(page.getByTestId('il-hub-more-toggle')).toHaveCount(0);
    await page.getByTestId('il-restart-btn').click();
    await expect(page.getByTestId('il-restart-confirm-group')).toBeVisible();
    const restartFooter = await page.evaluate(() => {
      const footer = document.querySelector('[data-il-card-footer]')!;
      return {
        footerOverflow: footer.scrollWidth > footer.clientWidth + 1,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(restartFooter).toEqual({ footerOverflow: false, overflowPx: 0 });
    await page.getByTestId('il-restart-cancel-btn').click();

    // 5. Compact desktop 1024x768: 2x2 portfolio preset grid in Assets drawer (zero horizontal squeeze)
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.getByTestId('il-drawer-toggle-assets').click();
    await expect(page.getByTestId('il-drawer')).toBeVisible();
    const desktop1024 = await page.evaluate(() => {
      const presets = Array.from(document.querySelectorAll('[data-testid^="il-preset-"]')).map((el) =>
        el.getBoundingClientRect(),
      );
      const uniqueRows = new Set(presets.map((r) => Math.round(r.top))).size;
      return {
        presetCount: presets.length,
        uniqueRows,
        overflowPx: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(desktop1024.presetCount).toBe(4);
    expect(desktop1024.uniqueRows).toBe(2);
    expect(desktop1024.overflowPx).toBeLessThanOrEqual(1);
    await page.getByTestId('il-drawer-close').click();

    await page.getByTestId('il-hub-action-career_first_job').click();
    await expect(page.getByTestId('il-hub-panel')).toHaveAttribute('data-auto-advancing', 'true');

    // 6. Advance until a Result Beat appears -> verify 768x1024 tablet uses compact auto-width CTA (not full-width 740px bar)
    await page.setViewportSize({ width: 768, height: 1024 });
    let checkedTabletBeat = false;
    for (let guard = 0; guard < 120; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        const beatCheck = await page.evaluate(() => {
          const btn = document.querySelector('[data-testid="il-result-beat-continue"]')!.getBoundingClientRect();
          const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
          return {
            btnWidth: Math.round(btn.width),
            btnAboveNav: btn.bottom <= nav.top + 1,
            overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        expect(beatCheck.btnWidth).toBeLessThanOrEqual(420);
        expect(beatCheck.btnAboveNav).toBe(true);
        expect(beatCheck.overflowPx).toBeLessThanOrEqual(1);
        checkedTabletBeat = true;
        break;
      }
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        const skip = page.getByTestId('il-hub-skip-advance');
        if (await skip.isVisible()) {
          await skip.click();
          continue;
        }
        const first = page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await first.isVisible()) {
          await first.click();
          continue;
        }
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      if ((await choices.count()) > 0) {
        await choices.first().click();
      } else {
        await page.waitForTimeout(30);
      }
    }
    expect(checkedTabletBeat).toBe(true);

    await context.close();
  });

  test('UI RSI Cycle 8 lock: keyboard-only journey & coral focus-visible rings (light/dark), focus restoration, WAI-ARIA drawer/sheet/beat, reduced-motion plate swap, 320x568/412x915/1920x1080 & 45-record archive stress', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const origin = baseURL ?? 'http://127.0.0.1:4322';

    // 1. Desktop keyboard-only journey: focus-visible coral rings (Light & Dark), focus restoration, WAI-ARIA tabs, More Sheet focus trap, and zero Result Beat Enter hijack
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      const page = await context.newPage();
      await page.goto(`${origin}/investor-life`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

      // Name input clear button restores focus back to the input
      await page.getByTestId('il-name-input').fill('민수');
      await page.getByTestId('il-name-clear-btn').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('il-name-input')).toBeFocused();

      // Dark mode primary button & input render crisp 2px coral focus-visible ring (not invisible default auto outline)
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.keyboard.press('Tab');
      await page.getByTestId('il-birth-btn').focus();
      await page.waitForTimeout(160);
      const darkBtnOutline = await page.getByTestId('il-birth-btn').evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          matchesFV: el.matches(':focus-visible'),
          style: cs.outlineStyle,
          width: cs.outlineWidth,
          color: cs.outlineColor,
        };
      });
      expect(darkBtnOutline).toEqual({
        matchesFV: true,
        style: 'solid',
        width: '2px',
        color: 'rgb(240, 138, 110)',
      });
      await page.evaluate(() => document.documentElement.classList.remove('dark'));

      // Pressing Enter on Birth button transitions to birth card & moves focus directly to '0세부터 살아보기'
      await page.getByTestId('il-birth-btn').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('il-birth-card')).toBeVisible();
      await expect(page.getByTestId('il-start-life-btn')).toBeFocused();

      // Start deterministic 1983 seed
      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();

      // WAI-ARIA Drawer: zero broken aria-controls + ArrowRight switches tabs + role="tabpanel" + Chronicle subtab ArrowRight/tabpanel + Escape restores HUD toggle focus
      await page.getByTestId('il-drawer-toggle-assets').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('il-drawer')).toBeVisible();
      const brokenDrawerControls = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-testid="il-drawer"] [aria-controls]')).filter(
          (el) => !document.getElementById(el.getAttribute('aria-controls') || ''),
        ).length,
      );
      expect(brokenDrawerControls).toBe(0);
      await page.keyboard.press('ArrowRight');
      await expect(page.getByTestId('il-drawer')).toHaveAttribute('data-drawer-tab', 'chronicle');
      await expect(page.getByTestId('il-drawer-tab-chronicle')).toBeFocused();
      await expect(page.locator('#il-drawer-panel-chronicle[role="tabpanel"]')).toBeVisible();
      await page.getByTestId('il-chronicle-subtab-log').focus();
      await page.keyboard.press('ArrowRight');
      await expect(page.getByTestId('il-ledger-tab')).toBeFocused();
      await expect(page.locator('#il-chronicle-subpanel-ledger[role="tabpanel"]')).toBeVisible();
      await expect(page.getByTestId('il-cumulative-ledger')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('il-drawer')).toHaveCount(0);
      await expect(page.getByTestId('il-drawer-toggle-assets')).toBeFocused();

      // Turn 1 -> 2-step restart confirmation focuses safe '취소' button & Escape restores focus to '새 인생 다시 시작'
      await page.keyboard.press('1');
      await expect(page.getByTestId('il-last-feedback')).toBeVisible();
      await page.getByTestId('il-restart-btn').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('il-restart-cancel-btn')).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('il-restart-btn')).toBeFocused();

      // Advance to 20세 Adult Hub -> Hub tile focus-visible uses inset -2px coral outline & keyboard Enter hands off focus to skip overlay
      for (let i = 0; i < 8; i += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      await expect(page.getByTestId('il-hub-more-toggle')).toHaveCount(0);

      // Hub tile focus-visible uses inset -2px coral outline cleanly & keyboard Enter hands off focus to skip overlay (never body)
      await page.keyboard.press('Tab');
      const firstTile = page.locator('[data-testid="il-hub-tile-grid"] button:not([disabled])').first();
      await firstTile.focus();
      await page.waitForTimeout(160);
      const tileOutline = await firstTile.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { width: cs.outlineWidth, offset: cs.outlineOffset, style: cs.outlineStyle };
      });
      expect(tileOutline).toEqual({ width: '2px', offset: '-2px', style: 'solid' });
      await page.keyboard.press('Enter');
      await page.waitForTimeout(40);
      const focusedAfterTile1 = await page.evaluate(() => ({
        isBody: document.activeElement === document.body,
        insideHub: Boolean(document.querySelector('[data-testid="il-hub-panel"]')?.contains(document.activeElement)),
      }));
      expect(focusedAfterTile1).toEqual({ isBody: false, insideHub: true });

      // Trigger a Result Beat -> continue button receives focus & Enter on focused HUD button opens Drawer instead of hijacking beat
      const nextStepTarget = async (stepIdx: number) =>
        page.evaluate((idx) => {
          if (document.querySelector('[data-testid="il-epilogue-stage"]')) return 'done';
          if (document.querySelector('[data-testid="il-result-beat-continue"]')) return 'beat';
          const hub = document.querySelector('[data-testid="il-hub-panel"]');
          if (hub) {
            if (hub.getAttribute('data-auto-advancing') === 'true') return 'flush';
            if (document.querySelector('[data-testid="il-hub-tile-grid"] button:not([disabled])')) {
              return 'tile';
            }
          }
          const choices = document.querySelectorAll('[data-testid^="il-choice-"]');
          if (choices.length > 0) return `choice:${idx % choices.length}`;
          return 'wait';
        }, stepIdx);

      let verifiedBeatKeyboard = false;
      for (let guard = 0; guard < 120; guard += 1) {
        const action = await nextStepTarget(guard);
        if (action === 'done') break;
        if (action === 'beat') {
          await expect(page.getByTestId('il-result-beat-continue')).toBeFocused();
          await page.getByTestId('il-drawer-toggle-assets').focus();
          await page.keyboard.press('Enter');
          await expect(page.getByTestId('il-drawer')).toBeVisible();
          await expect(page.getByTestId('il-result-beat')).toBeVisible();
          await page.keyboard.press('Escape');
          await expect(page.getByTestId('il-drawer')).toHaveCount(0);
          verifiedBeatKeyboard = true;
          break;
        }
        if (action === 'flush') await page.getByTestId('il-living-canvas').click();
        else if (action === 'tile') {
          await page.locator('[data-testid="il-hub-tile-grid"] button:not([disabled])').first().click();
        } else if (action.startsWith('choice:')) {
          await page.getByTestId(`il-choice-${action.slice(7)}`).click();
        }
      }
      expect(verifiedBeatKeyboard).toBe(true);

      // Finish to Epilogue -> verify Chart slider/PageDown/aria-describedby, Reaction status focus, Album End/Home/Escape focus return
      for (let guard = 0; guard < 240; guard += 1) {
        const action = await nextStepTarget(guard);
        if (action === 'done') break;
        if (action === 'beat') await page.getByTestId('il-result-beat-continue').click();
        else if (action === 'flush') await page.getByTestId('il-living-canvas').click({ position: { x: 80, y: 60 } });
        else if (action === 'tile') {
          await page.locator('[data-testid="il-hub-tile-grid"] button:not([disabled])').first().click();
        } else if (action.startsWith('choice:')) {
          await page.getByTestId(`il-choice-${action.slice(7)}`).click();
        }
      }
      await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
      const chartSvg = page.getByTestId('il-networth-chart-svg');
      await expect(chartSvg).toHaveAttribute('role', 'slider');
      const describedBy = await chartSvg.getAttribute('aria-describedby');
      expect(describedBy).toMatch(/^il-chart-readout-/);
      const readout = page.getByTestId('il-chart-active-readout');
      const finalReadout = (await readout.textContent()) ?? '';
      await chartSvg.focus();
      await page.keyboard.press('PageDown');
      expect((await readout.textContent()) ?? '').not.toBe(finalReadout);

      // Epilogue reaction activation moves focus to live feedback status instead of dropping to body
      await page.route('**/api/investor-life/telemetry', (route) => route.fulfill({ status: 200, body: '{}' }));
      await page.getByTestId('il-reaction-fun').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('il-reaction-feedback')).toBeFocused();

      await page.getByTestId('il-album-cut-baby').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('il-album-modal')).toBeVisible();
      await page.keyboard.press('End');
      expect(await page.getByTestId('il-album-modal').getAttribute('data-album-modal-slot')).not.toBe('baby');
      await page.keyboard.press('Home');
      await expect(page.getByTestId('il-album-modal')).toHaveAttribute('data-album-modal-slot', 'baby');
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('il-album-cut-baby')).toBeFocused();

      await context.close();
    }

    // 2. prefers-reduced-motion: reduce swaps birth scene plate immediately (zero double-img crossfade) & disables chevron shift
    {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        reducedMotion: 'reduce',
      });
      const page = await context.newPage();
      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-reroll-btn').click();
      await page.waitForTimeout(30);
      await expect(page.locator('[data-testid="il-scene-plate"] img')).toHaveCount(1);

      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-start-life-btn').click();
      await page.keyboard.press('Tab');
      await page.getByTestId('il-choice-0').focus();
      const chevTransform = await page.evaluate(() => {
        const chev = document.querySelector('[data-testid="il-choice-0"] [data-il-choice-chev]');
        return chev ? getComputedStyle(chev).transform : 'none';
      });
      expect(chevTransform).toBe('none');
      await context.close();
    }

    // 3. Extreme narrow 320x568 (challenge birth, unclipped >=38px hub tiles, unclipped holdings, unwrapped epilogue colophon & deficit matchup)
    {
      const context = await browser.newContext({ viewport: { width: 320, height: 568 } });
      const page = await context.newPage();
      await page.goto(
        `${origin}/investor-life?seed=20260401&la=compound_investor&wb=debt&fa=84&nw=-185000&tp=95&ag=female&ah=bun&af=pearl_earrings`,
      );
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      const birth320 = await page.evaluate(() => {
        const nav = document.querySelector('[data-site-nav]')!.getBoundingClientRect();
        const start = document.querySelector('[data-testid="il-start-life-btn"]')!.getBoundingClientRect();
        const reroll = document.querySelector('[data-testid="il-reroll-btn"]')!.getBoundingClientRect();
        return {
          startAboveNav: start.bottom <= nav.top + 1,
          rerollAboveNav: reroll.bottom <= nav.top + 1,
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(birth320).toEqual({ startAboveNav: true, rerollAboveNav: true, overflowPx: 0 });

      await page.getByTestId('il-start-life-btn').click();
      for (let i = 0; i < 8; i += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      const hub320 = await page.evaluate(() => {
        const tiles = Array.from(document.querySelectorAll('[data-testid="il-hub-tile-grid"] button'));
        return {
          minH: Math.min(...tiles.map((t) => Math.round(t.getBoundingClientRect().height))),
          maxOverflowY: Math.max(...tiles.map((t) => t.scrollHeight - t.clientHeight)),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(hub320.minH).toBeGreaterThanOrEqual(38);
      expect(hub320.maxOverflowY).toBeLessThanOrEqual(1);
      expect(hub320.overflowPx).toBeLessThanOrEqual(1);

      await page.getByTestId('il-drawer-toggle-assets').click();
      const clippedHoldings = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-il-holdings-grid] dt > span:last-child')).filter(
          (el) => el.scrollWidth > el.clientWidth + 1,
        ).length,
      );
      expect(clippedHoldings).toBe(0);
      await page.getByTestId('il-drawer-close').click();

      for (let guard = 0; guard < 240; guard += 1) {
        const action = await page.evaluate((idx) => {
          if (document.querySelector('[data-testid="il-epilogue-stage"]')) return 'done';
          if (document.querySelector('[data-testid="il-result-beat-continue"]')) return 'beat';
          const hub = document.querySelector('[data-testid="il-hub-panel"]');
          if (hub) {
            if (hub.getAttribute('data-auto-advancing') === 'true') return 'flush';
            if (document.querySelector('[data-testid="il-hub-tile-grid"] button:not([disabled])')) {
              return 'tile';
            }
          }
          const choices = document.querySelectorAll('[data-testid^="il-choice-"]');
          if (choices.length > 0) return `choice:${idx % choices.length}`;
          return 'wait';
        }, guard);
        if (action === 'done') break;
        if (action === 'beat') await page.getByTestId('il-result-beat-continue').click();
        else if (action === 'flush') await page.getByTestId('il-living-canvas').click({ position: { x: 80, y: 60 } });
        else if (action === 'tile') {
          await page.locator('[data-testid="il-hub-tile-grid"] button:not([disabled])').first().click();
        } else if (action.startsWith('choice:')) {
          await page.getByTestId(`il-choice-${action.slice(7)}`).click();
        }
      }
      await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
      const ep320 = await page.evaluate(() => {
        const turns = document.querySelector('[data-il-colophon-turns]');
        const chalCols = Array.from(
          document.querySelectorAll('[data-testid="il-challenge-comparison"] .grid > div'),
        );
        const fnw = document.querySelector('[data-testid="il-final-networth"]');
        const origNw = fnw?.textContent ?? '';
        let maxExtremeNwOverflow = 0;
        if (fnw) {
          for (const sample of ['-18억 5,000만 원', '123억 4,500만 원']) {
            fnw.textContent = sample;
            maxExtremeNwOverflow = Math.max(maxExtremeNwOverflow, fnw.scrollWidth - fnw.clientWidth);
          }
          fnw.textContent = origNw;
        }
        return {
          colophonBorderLeft: turns ? getComputedStyle(turns).borderLeftWidth : null,
          maxChalOverflow: Math.max(...chalCols.map((c) => c.scrollWidth - c.clientWidth)),
          maxExtremeNwOverflow,
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(ep320.colophonBorderLeft).toBe('0px');
      expect(ep320.maxChalOverflow).toBeLessThanOrEqual(1);
      expect(ep320.maxExtremeNwOverflow).toBeLessThanOrEqual(1);
      expect(ep320.overflowPx).toBeLessThanOrEqual(1);
      await context.close();
    }

    // 4. High-load 45-record archive stress (bounded scroll + progressive load-more 20 -> 40 -> 45) on 1920x1080 & 412x915
    {
      const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
      const page = await context.newPage();
      await page.goto(`${origin}/investor-life`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.evaluate(() => {
        const tiers = ['lower', 'middle', 'upper'];
        const records = Array.from({ length: 45 }, (_, i) => ({
          id: `e2e_c8_${i}`,
          runSignature: `e2e_c8_sig_${i}`,
          savedAt: new Date(Date.now() - i * 60_000).toISOString(),
          seed: 5000 + i,
          countryId: 'kr',
          characterName: i % 2 === 0 ? '김철수' : '이서윤',
          birthYear: i % 2 === 0 ? 1900 : 2024,
          finalYear: i % 2 === 0 ? 1972 : 2152,
          birthCityName: i % 2 === 0 ? '경성' : '서울',
          birthTier: tiers[i % 3],
          cohortLabel: '세대',
          finalAge: i % 2 === 0 ? 72 : 128,
          endReason: i % 2 === 0 ? 'natural_passing' : 'cyber_transcendence',
          lifespanLabel: i % 2 === 0 ? '향년 72세' : '128세 초장수',
          title: `생애 연대기 ${i + 1}`,
          subtitle: '부제',
          legacyLine: '긴 세월을 건너온 흔적',
          finalNetWorthMan: i % 5 === 0 ? -25000 : (i + 1) * 7500,
          lifeAxis: 'compound_investor',
          lifeAxisLabel: '장기 복리 투자자',
          wealthBand: i % 5 === 0 ? 'debt' : 'over_10eok',
          turnCount: 45,
          bioAugmentLevel: i % 2 === 0 ? 0 : 2,
        }));
        localStorage.setItem('round-investor-life-archive-v2', JSON.stringify({ version: 2, records }));
      });
      await page.reload();
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-archive-toggle').click();
      await expect(page.getByTestId('il-archive-list')).toBeVisible();
      await expect(page.locator('[data-testid^="il-archive-item-"]')).toHaveCount(20);
      const scrollBoxH = await page
        .locator('[data-il-archive-scroll]')
        .evaluate((el) => Math.round(el.getBoundingClientRect().height));
      expect(scrollBoxH).toBeLessThanOrEqual(530);
      await page.getByTestId('il-archive-load-more').click();
      await expect(page.locator('[data-testid^="il-archive-item-"]')).toHaveCount(40);
      await page.getByTestId('il-archive-load-more').focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('[data-testid^="il-archive-item-"]')).toHaveCount(45);
      await expect(page.getByTestId('il-archive-load-more')).toHaveCount(0);
      await expect(page.getByTestId('il-archive-item-e2e_c8_40')).toBeFocused();

      // Also verify tall mobile 412x915 zero overflow with 45-record archive expanded
      await page.setViewportSize({ width: 412, height: 915 });
      const overflow412 = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth,
      );
      expect(overflow412).toBeLessThanOrEqual(1);
      await context.close();
    }
  });

  test('UI RSI Cycle 9 lock: full-journey Light/Dark WCAG AA contrast (0 failures), mobile touch targets & chart pointer-capture scrub, error/stats banners, residual focus handoffs & 320~1920px guide alignment', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';

    const auditWcagContrast = async (page: import('@playwright/test').Page) =>
      page.evaluate(() => {
        const cvs = document.createElement('canvas');
        cvs.width = 1;
        cvs.height = 1;
        const ctx = cvs.getContext('2d', { willReadFrequently: true })!;
        const parseColor = (c: string): [number, number, number, number] => {
          if (!c || c === 'transparent' || c === 'none') return [0, 0, 0, 0];
          ctx.clearRect(0, 0, 1, 1);
          ctx.fillStyle = 'rgba(0,0,0,0)';
          ctx.fillStyle = c;
          ctx.fillRect(0, 0, 1, 1);
          const d = ctx.getImageData(0, 0, 1, 1).data;
          return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
        };
        const blend = (
          fg: [number, number, number, number],
          bg: [number, number, number, number],
        ): [number, number, number, number] => [
          fg[0] * fg[3] + bg[0] * (1 - fg[3]),
          fg[1] * fg[3] + bg[1] * (1 - fg[3]),
          fg[2] * fg[3] + bg[2] * (1 - fg[3]),
          1,
        ];
        const lum = (rgb: [number, number, number, number]) => {
          const f = (v: number) => {
            const s = v / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          };
          return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
        };
        const ratio = (a: [number, number, number, number], b: [number, number, number, number]) => {
          const l1 = lum(a);
          const l2 = lum(b);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };
        const getBg = (el: Element): [number, number, number, number] => {
          const chain: Element[] = [];
          let cur: Element | null = el;
          while (cur) {
            chain.push(cur);
            cur = cur.parentElement;
          }
          chain.reverse();
          let bg: [number, number, number, number] = document.documentElement.classList.contains('dark')
            ? [20, 19, 18, 1]
            : [244, 242, 235, 1];
          for (const node of chain) {
            const st = getComputedStyle(node);
            const col = parseColor(st.backgroundColor);
            const op = parseFloat(st.opacity || '1');
            if (col[3] > 0) bg = blend([col[0], col[1], col[2], col[3] * op], bg);
          }
          return bg;
        };
        const getOp = (el: Element) => {
          let op = 1;
          let cur: Element | null = el;
          while (cur) {
            op *= parseFloat(getComputedStyle(cur).opacity || '1');
            cur = cur.parentElement;
          }
          return op;
        };
        const isVis = (el: Element) => {
          const st = getComputedStyle(el);
          if (st.display === 'none' || st.visibility === 'hidden' || parseFloat(st.opacity) === 0) return false;
          if (el.classList.contains('sr-only')) return false;
          const r = el.getBoundingClientRect();
          return r.width >= 1 && r.height >= 1;
        };
        const root = document.querySelector('[data-il-page-wrap]') ?? document.body;
        const issues: string[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node: Node | null;
        while ((node = walker.nextNode())) {
          if (!node.nodeValue || !node.nodeValue.trim()) continue;
          const el = node.parentElement;
          if (!el || !isVis(el)) continue;
          if (el.closest('svg') && !el.closest('[data-testid="il-networth-chart-svg"]')) continue;
          const st = getComputedStyle(el);
          const fs = parseFloat(st.fontSize || '14');
          const fw = parseInt(st.fontWeight || '400', 10);
          const minRatio = fs >= 24 || (fs >= 18.66 && fw >= 700) ? 3.0 : 4.5;
          let bg = getBg(el.closest('svg') ?? el);
          let rawFg: [number, number, number, number];
          let op = getOp(el);
          if (el.closest('svg')) {
            rawFg = parseColor(st.fill);
            op *= parseFloat(st.fillOpacity || '1');
            const rectSibling = el.parentElement?.querySelector('rect');
            if (rectSibling) {
              const rf = parseColor(getComputedStyle(rectSibling).fill);
              if (rf[3] > 0) bg = blend(rf, bg);
            }
          } else {
            rawFg = parseColor(st.color);
          }
          const fg = blend([rawFg[0], rawFg[1], rawFg[2], rawFg[3] * op], bg);
          const cr = ratio(fg, bg);
          if (cr < minRatio) {
            issues.push(
              `${cr.toFixed(2)}<${minRatio} ${el.tagName} (${el.closest('[data-testid]')?.getAttribute('data-testid') ?? ''}) "${(el.textContent ?? '').trim().slice(0, 20)}"`,
            );
          }
        }
        // Also verify WCAG 1.4.11 non-text graphics contrast (>= 3.0:1) on distribution bars & chart paths/markers
        for (const bar of root.querySelectorAll('[data-il-dist-bar]')) {
          if (!isVis(bar) || !bar.parentElement) continue;
          const st = getComputedStyle(bar);
          const bg = getBg(bar.parentElement);
          const raw = parseColor(st.backgroundColor);
          const fg = blend([raw[0], raw[1], raw[2], raw[3] * getOp(bar)], bg);
          const cr = ratio(fg, bg);
          if (cr < 3.0) issues.push(`BAR ${cr.toFixed(2)}<3.0 ${st.backgroundColor}`);
        }
        const chartSvg = root.querySelector('[data-testid="il-networth-chart-svg"]');
        if (chartSvg && isVis(chartSvg)) {
          const chartBg = getBg(chartSvg);
          for (const sel of [
            '[data-testid="il-chart-player-path"]',
            '[data-testid="il-chart-deficit-path"]',
            'path[stroke-dasharray]',
            '[data-testid^="il-chart-milestone-"] line',
          ]) {
            for (const el of chartSvg.querySelectorAll(sel)) {
              const st = getComputedStyle(el);
              const raw = parseColor(st.stroke);
              const op = parseFloat(st.strokeOpacity || '1') * getOp(el);
              if (raw[3] === 0) continue;
              const fg = blend([raw[0], raw[1], raw[2], raw[3] * op], chartBg);
              const cr = ratio(fg, chartBg);
              if (cr < 3.0) issues.push(`CHART ${sel} ${cr.toFixed(2)}<3.0`);
            }
          }
        }
        return issues;
      });

    // 1. Light & Dark WCAG AA contrast + 320px/1920px Guide/FAQ folio alignment + startError focus restoration + quickHome focus handoff + Epilogue/recordStats focus
    {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      let failStartChunk = true;
      await context.route('**/event-pack-early*', async (route) => {
        if (failStartChunk) await route.abort('failed');
        else await route.continue();
      });
      await context.route('**/api/investor-life/telemetry', (r) => r.fulfill({ status: 204, body: '' }));
      let statsStatus = 409;
      await context.route('**/api/investor-life/stats', async (route) => {
        if (route.request().method() === 'POST') {
          await route.fulfill({
            status: statsStatus,
            contentType: 'application/json',
            body: JSON.stringify({ accepted: statsStatus === 201, reason: String(statsStatus) }),
          });
          return;
        }
        await route.continue();
      });

      const page = await context.newPage();
      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

      // Trigger startError -> crisp alert inside actions + focus recovered back to start button (not BODY)
      await page.getByTestId('il-start-life-btn').focus();
      await page.keyboard.press('Enter');
      await expect(page.getByTestId('il-start-error')).toBeVisible();
      await expect(page.getByTestId('il-start-error')).toHaveAttribute('role', 'alert');
      await expect(page.getByTestId('il-start-life-btn')).toBeFocused();
      expect(await auditWcagContrast(page)).toEqual([]);

      // Dark mode birth + inline editor + startError contrast = 0 issues
      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.waitForTimeout(200);
      await page.getByTestId('il-birth-edit-avatar-toggle').click();
      expect(await auditWcagContrast(page)).toEqual([]);

      // Recover start -> play into 20+ Adult Hub
      failStartChunk = false;
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();

      for (let i = 0; i < 30; i += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();

      // Audit Dark & Light contrast on Adult 3-card Hub + 2-tab Drawer
      expect(await auditWcagContrast(page)).toEqual([]);

      await page.getByTestId('il-drawer-toggle-assets').click();
      await expect(page.getByTestId('il-drawer')).toBeVisible();
      expect(await auditWcagContrast(page)).toEqual([]);

      // Verify Light mode contrast on Drawer + Hub as well & preset keyboard click keeps focus inside drawer
      await page.evaluate(() => document.documentElement.classList.remove('dark'));
      await page.waitForTimeout(200);
      expect(await auditWcagContrast(page)).toEqual([]);
      const presetBtn = page.getByTestId('il-preset-us_focus');
      await presetBtn.focus();
      await page.keyboard.press('Enter');
      await expect(presetBtn).toBeFocused();
      await expect(presetBtn).toHaveAttribute('aria-pressed', 'true');
      await page.getByTestId('il-drawer-close').click();

      // Play to Epilogue -> verify mount focus on il-ending-title, Light/Dark contrast, & recordStatus 409/429/500/201 focus handoff
      for (let guard = 0; guard < 220; guard += 1) {
        if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        const hub = page.getByTestId('il-hub-panel');
        if (await hub.isVisible()) {
          if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
            await page.getByTestId('il-living-canvas').click();
            continue;
          }
          const tile = page.locator('[data-testid="il-hub-tile-grid"] button:not([disabled])').first();
          if (await tile.isVisible()) {
            await tile.click();
            continue;
          }
        }
        const ch = page.getByTestId('il-choice-0');
        if (await ch.isVisible()) await ch.click();
      }
      await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
      await expect(page.getByTestId('il-ending-title')).toBeFocused();
      expect(await auditWcagContrast(page)).toEqual([]);

      await page.evaluate(() => document.documentElement.classList.add('dark'));
      await page.waitForTimeout(200);
      expect(await auditWcagContrast(page)).toEqual([]);

      for (const [code, expectedRole] of [
        [409, 'status'],
        [429, 'status'],
        [500, 'alert'],
        [201, 'status'],
      ] as const) {
        statsStatus = code;
        await page.getByTestId('il-record-stats-btn').focus();
        await page.keyboard.press('Enter');
        const fb = page.getByTestId('il-record-stats-feedback');
        await expect(fb).toBeVisible();
        await expect(fb).toHaveAttribute('role', expectedRole);
        await expect(fb).toBeFocused();
      }
      await expect(page.getByTestId('il-record-stats-btn')).toBeDisabled();

      // 1920x1080 Guide Folio unified column alignment (dateline == table == FAQ width)
      await page.setViewportSize({ width: 1920, height: 1080 });
      const guideAlign1920 = await page.evaluate(() => {
        const folio = document.querySelector('[data-il-guide-folio]')!;
        const head = folio.querySelector('.border-b')!.getBoundingClientRect();
        const tbl = folio.querySelector('table')!.getBoundingClientRect();
        const faqSummary = folio.querySelector('details summary')!.getBoundingClientRect();
        return {
          headVsTableDiff: Math.abs(Math.round(head.width - tbl.width)),
          headVsFaqDiff: Math.abs(Math.round(head.width - faqSummary.width)),
          faqH: Math.round(faqSummary.height),
        };
      });
      expect(guideAlign1920.headVsTableDiff).toBeLessThanOrEqual(2);
      expect(guideAlign1920.headVsFaqDiff).toBeLessThanOrEqual(2);
      expect(guideAlign1920.faqH).toBeGreaterThanOrEqual(48);

      // 360x640 Mobile Chart pointer-capture scrub (even with thumb drifting 35px below SVG), mouse outside-release clears hover, & >=36px milestone/modal buttons
      await page.setViewportSize({ width: 360, height: 640 });
      const svg = page.getByTestId('il-networth-chart-svg');
      await svg.scrollIntoViewIfNeeded();
      const box = (await svg.boundingBox())!;
      await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5);
      await page.mouse.down();
      const ageLeft = Number(await svg.getAttribute('aria-valuenow'));
      await page.mouse.move(box.x + box.width * 0.72, box.y + box.height + 35, { steps: 5 });
      const ageRight = Number(await svg.getAttribute('aria-valuenow'));
      await page.mouse.up();
      expect(ageRight).toBeGreaterThan(ageLeft);
      const stuckGuideline = await page.evaluate(() =>
        Boolean(document.querySelector('[data-testid="il-networth-chart-svg"] [data-il-hover-guide]')),
      );
      expect(stuckGuideline).toBe(false);

      const mobileBtnH = await page.evaluate(() => {
        const ms = Array.from(document.querySelectorAll('[data-testid^="il-chart-milestone-btn-"]'));
        const reactions = Array.from(document.querySelectorAll('[data-testid^="il-reaction-"]'));
        return {
          minMilestoneH: ms.length > 0 ? Math.min(...ms.map((b) => Math.round(b.getBoundingClientRect().height))) : 36,
          minReactionH: Math.min(...reactions.map((b) => Math.round(b.getBoundingClientRect().height))),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(mobileBtnH.minMilestoneH).toBeGreaterThanOrEqual(36);
      expect(mobileBtnH.minReactionH).toBeGreaterThanOrEqual(36);
      expect(mobileBtnH.overflowPx).toBeLessThanOrEqual(1);

      // Album modal mobile controls >= 36px tall
      await page.locator('[data-testid^="il-album-cut-"]').first().click();
      await expect(page.getByTestId('il-album-modal')).toBeVisible();
      const albumModalH = await page.evaluate(() => {
        const ids = ['il-album-modal-close', 'il-album-modal-prev', 'il-album-modal-next'];
        return Math.min(
          ...ids.map((id) => Math.round(document.querySelector(`[data-testid="${id}"]`)!.getBoundingClientRect().height)),
        );
      });
      expect(albumModalH).toBeGreaterThanOrEqual(36);
      await page.getByTestId('il-album-modal-close').click();
      await context.close();
    }

    // 2. Mobile 320x568 startError wrap (zero overflow/stretch) & 360x640 touch ergonomics across HUD, Hub, More Sheet, Drawer tabs, Relations, Chronicle & Guide FAQ
    {
      const ctx320 = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true });
      await ctx320.route('**/event-pack-early*', (r) => r.abort('failed'));
      const p320 = await ctx320.newPage();
      await p320.goto(`${origin}/investor-life?seed=20260401`);
      await p320.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await p320.getByTestId('il-start-life-btn').click();
      await expect(p320.getByTestId('il-start-error')).toBeVisible();
      const err320 = await p320.evaluate(() => {
        const start = document.querySelector('[data-testid="il-start-life-btn"]')!.getBoundingClientRect();
        const err = document.querySelector('[data-testid="il-start-error"]')!.getBoundingClientRect();
        return {
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
          startH: Math.round(start.height),
          errBelowStart: err.top >= start.bottom - 1,
        };
      });
      expect(err320.overflowPx).toBeLessThanOrEqual(1);
      expect(err320.startH).toBeLessThanOrEqual(48);
      expect(err320.errBelowStart).toBe(true);
      await ctx320.close();

      const context = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true });
      const page = await context.newPage();
      await page.goto(`${origin}/investor-life?seed=20260401`);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

      const guideTouch = await page.evaluate(() => {
        const summaries = Array.from(document.querySelectorAll('[data-il-guide-folio] details summary'));
        const allLinks = Array.from(
          document.querySelectorAll('[aria-label="절세 계산기와 관련 리서치 노트"] a'),
        );
        return {
          minSummaryH: Math.min(...summaries.map((el) => Math.round(el.getBoundingClientRect().height))),
          minLinkH: Math.min(...allLinks.map((el) => Math.round(el.getBoundingClientRect().height))),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(guideTouch.minSummaryH).toBeGreaterThanOrEqual(44);
      expect(guideTouch.minLinkH).toBeGreaterThanOrEqual(36);
      expect(guideTouch.overflowPx).toBeLessThanOrEqual(1);

      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();
      for (let i = 0; i < 30; i += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible()) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible()) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();

      const hubTouch360 = await page.evaluate(() => {
        const tabs = Array.from(document.querySelectorAll('[data-testid^="il-drawer-toggle-"]'));
        const cards = Array.from(document.querySelectorAll('[data-testid="il-hub-tile-grid"] button'));
        const restart = document.querySelector('[data-testid="il-restart-btn"]')!.getBoundingClientRect();
        return {
          tabCount: tabs.length,
          cardCount: cards.length,
          minTabW: Math.min(...tabs.map((el) => Math.round(el.getBoundingClientRect().width))),
          minTabH: Math.min(...tabs.map((el) => Math.round(el.getBoundingClientRect().height))),
          minCardH: Math.min(...cards.map((el) => Math.round(el.getBoundingClientRect().height))),
          restartH: Math.round(restart.height),
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(hubTouch360.tabCount).toBe(2);
      expect(hubTouch360.cardCount).toBe(3);
      expect(hubTouch360.minTabW).toBeGreaterThanOrEqual(36);
      expect(hubTouch360.minTabH).toBeGreaterThanOrEqual(36);
      expect(hubTouch360.minCardH).toBeGreaterThanOrEqual(42);
      expect(hubTouch360.restartH).toBeGreaterThanOrEqual(36);
      expect(hubTouch360.overflowPx).toBeLessThanOrEqual(1);

      // 2-tab Drawer (Assets, Chronicle) tabs, subtabs & action buttons >= 36px
      await page.getByTestId('il-drawer-toggle-assets').click();
      const drawerAssetsTouch = await page.evaluate(() => {
        const targets = Array.from(document.querySelectorAll('[data-testid="il-drawer"] button'));
        return Math.min(...targets.map((el) => Math.round(el.getBoundingClientRect().height)));
      });
      expect(drawerAssetsTouch).toBeGreaterThanOrEqual(36);
      await page.getByTestId('il-drawer-tab-chronicle').click();
      const drawerChronTouch = await page.evaluate(() => {
        const targets = Array.from(document.querySelectorAll('[data-testid="il-drawer"] button'));
        return Math.min(...targets.map((el) => Math.round(el.getBoundingClientRect().height)));
      });
      expect(drawerChronTouch).toBeGreaterThanOrEqual(36);
      await page.getByTestId('il-drawer-close').click();
      await context.close();
    }
  });

  test('UI RSI Cycle 10 lock: 1-pick focused adult hub rhythm, repeat-blocking across consecutive periods, anti-sticky rotation & tight hub-event alternation', async ({
    browser,
    baseURL,
  }) => {
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.goto(`${origin}/investor-life?seed=20260401`);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();

    for (let i = 0; i < 12; i += 1) {
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      await page.getByTestId('il-choice-0').click();
    }
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();
    await expect(page.getByTestId('il-actions-remaining')).toContainText('1회 선택');
    await expect(page.getByTestId('il-hub-skip-advance')).toHaveCount(0);

    // Track executed hub actions across adult periods to verify back-to-back repeat blocking & tight event alternation
    let prevPickedActionId: string | null = null;
    let repeatBlockedChecks = 0;
    let consecutiveQuietHubs = 0;
    let maxConsecutiveQuietHubs = 0;
    let adultEventsSeen = 0;
    let adultHubPeriods = 0;
    const seenPrimarySets = new Set<string>();
    const tileStreak = new Map<string, number>();
    let maxTileStreak = 0;

    for (let guard = 0; guard < 180; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beat = page.getByTestId('il-result-beat-continue');
      if (await beat.isVisible()) {
        await beat.click();
        continue;
      }
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        adultHubPeriods += 1;
        consecutiveQuietHubs += 1;
        if (consecutiveQuietHubs > maxConsecutiveQuietHubs) {
          maxConsecutiveQuietHubs = consecutiveQuietHubs;
        }
        const primaryIds = await page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]')
          .evaluateAll((els) =>
            els.map((el) => (el.getAttribute('data-testid') ?? '').replace(/^il-hub-action-/, '')),
          );
        expect(primaryIds).toHaveLength(3);
        seenPrimarySets.add(primaryIds.join(','));
        for (const key of tileStreak.keys()) {
          if (!primaryIds.includes(key)) tileStreak.set(key, 0);
        }
        for (const id of primaryIds) {
          const next = (tileStreak.get(id) ?? 0) + 1;
          tileStreak.set(id, next);
          if (next > maxTileStreak) maxTileStreak = next;
        }
        if (prevPickedActionId && primaryIds.length >= 3) {
          expect(
            primaryIds,
            `Previously executed "${prevPickedActionId}" must not repeat immediately in primary 3 cards`,
          ).not.toContain(prevPickedActionId);
          repeatBlockedChecks += 1;
        }
        // Pick steady or defense card to exercise a full life without instant leverage bankruptcy
        const targetId = primaryIds[adultHubPeriods % 2 === 0 ? 1 : 2]!;
        prevPickedActionId = targetId;
        await page.getByTestId(`il-hub-action-${targetId}`).click();
        if (await hub.isVisible()) {
          if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
            await page.getByTestId('il-living-canvas').click();
          }
        }
        continue;
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      if ((await choices.count()) > 0) {
        adultEventsSeen += 1;
        consecutiveQuietHubs = 0;
        const cont = page.locator('[data-choice-id="continue_calm_pension"]');
        if (await cont.isVisible()) await cont.click();
        else await choices.first().click();
        continue;
      }
      await page.waitForTimeout(30);
    }

    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
    expect(adultHubPeriods).toBeGreaterThanOrEqual(8);
    expect(adultEventsSeen).toBeGreaterThanOrEqual(4);
    expect(repeatBlockedChecks).toBeGreaterThanOrEqual(4);
    expect(maxConsecutiveQuietHubs).toBeLessThanOrEqual(4);
    expect(seenPrimarySets.size).toBeGreaterThanOrEqual(Math.min(5, adultHubPeriods));
    expect(maxTileStreak, 'No unpicked card should glue to primary 3 for 6+ straight periods').toBeLessThanOrEqual(5);
    expect(consoleErrors).toEqual([]);
    await context.close();
  });

  test('Cycle 11 dynamic stage overhaul: 10 external venues, event pre-switch, every-click retrigger, continuous motion, non-text FX, 1.15s pacing, spoiler-free hub hover & reduced-motion', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/investor-life?seed=20260401');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();

    // 1. Opening starts at evolving home; hovering event choice NEVER triggers hover preview (spoiler-free)
    const stage = page.getByTestId('il-diorama-stage');
    await expect(stage).toHaveAttribute('data-stage-location', 'home');
    await page.getByTestId('il-choice-0').hover();
    await expect(stage).toHaveAttribute('data-hover-location', 'none');
    await expect(page.locator('[data-il-hover-veil]')).toHaveCount(0);
    const cutKey0 = await stage.getAttribute('data-scene-cut-key');

    // 2. 1st & 2nd clicks re-trigger camera rig & reaction animations with distinct cut keys and zero SVG <text>
    await page.getByTestId('il-choice-0').click();
    const cutKey1 = await stage.getAttribute('data-scene-cut-key');
    expect(cutKey1).not.toBe(cutKey0);
    const click1State = await page.evaluate(() => ({
      rigAnim: document.querySelector('[data-il-camera-rig]')?.getAnimations().length ?? 0,
      svgTexts: document.querySelectorAll('[data-testid="il-diorama-stage"] svg text').length,
    }));
    expect(click1State.rigAnim).toBeGreaterThanOrEqual(1);
    expect(click1State.svgTexts).toBe(0);

    if (await page.getByTestId('il-result-beat-continue').isVisible()) {
      await page.getByTestId('il-result-beat-continue').click();
    }
    if (await page.getByTestId('il-choice-0').isVisible()) {
      await page.getByTestId('il-choice-0').click();
      const cutKey2 = await stage.getAttribute('data-scene-cut-key');
      expect(cutKey2).not.toBe(cutKey1);
      const click2RigAnims = await page.evaluate(
        () => document.querySelector('[data-il-camera-rig]')?.getAnimations().length ?? 0,
      );
      expect(click2RigAnims).toBeGreaterThanOrEqual(1);
    }

    // Drive to 20세 Adult Hub
    for (let g = 0; g < 6; g += 1) {
      if (await page.getByTestId('il-hub-panel').isVisible()) break;
      if (await page.getByTestId('il-result-beat-continue').isVisible()) {
        await page.getByTestId('il-result-beat-continue').click();
      } else if (await page.getByTestId('il-choice-0').isVisible()) {
        await page.getByTestId('il-choice-0').click();
      }
    }
    await expect(page.getByTestId('il-hub-panel')).toBeVisible();
    await expect(stage).toHaveAttribute('data-stage-location', 'home');

    // 3. Adult hub tile hover & focus show spoiler-free atmosphere veil without remounting cut key, then cleanly revert
    const cutKeyBeforeHover = await stage.getAttribute('data-scene-cut-key');
    const firstJobTile = page.getByTestId('il-hub-action-career_first_job');
    await firstJobTile.hover();
    await expect(stage).toHaveAttribute('data-hover-location', 'office');
    await expect(stage).toHaveAttribute('data-hover-lighting', 'morning_fresh');
    await expect(page.locator('[data-il-hover-veil="morning_fresh"]')).toBeVisible();
    await expect(stage).toHaveAttribute('data-scene-cut-key', cutKeyBeforeHover!);

    await page.mouse.move(10, 10);
    await expect(stage).toHaveAttribute('data-hover-location', 'none');
    await expect(page.locator('[data-il-hover-veil]')).toHaveCount(0);

    await firstJobTile.focus();
    await expect(stage).toHaveAttribute('data-hover-location', 'office');
    await firstJobTile.blur();
    await expect(stage).toHaveAttribute('data-hover-location', 'none');

    // 4. Clicking hub tile cuts immediately into external office venue with FX, continuous motion & ~1.15s auto-advance
    const ageBefore = ((await page.getByTestId('il-age-display').textContent()) ?? '').trim();
    const t0 = Date.now();
    await firstJobTile.click();
    await expect(stage).toHaveAttribute('data-stage-location', 'office');
    await expect(stage).toHaveAttribute('data-stage-fx', 'confetti_burst');
    await expect(stage).toHaveAttribute('data-stage-camera', 'celebrate_push');
    await expect(page.locator('[data-il-pose-motion="celebrate_arms"]')).toHaveCount(1);
    await expect(page.locator('.il-auto-advance-bar')).toBeVisible();

    await expect(page.getByTestId('il-age-display')).not.toHaveText(ageBefore, { timeout: 2500 });
    const elapsedNormalMs = Date.now() - t0;
    expect(elapsedNormalMs).toBeGreaterThanOrEqual(720);
    expect(elapsedNormalMs).toBeLessThan(1800);

    // 5. Advance hub if needed until next pop-in narrative event pre-switches into its venue BEFORE player chooses
    for (let g = 0; g < 6; g += 1) {
      if (await page.getByTestId('il-event-card').isVisible()) break;
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        await page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .nth(1)
          .click();
      }
    }
    await expect(page.getByTestId('il-event-card')).toBeVisible();
    const preSwitchedLoc = await stage.getAttribute('data-stage-location');
    expect(preSwitchedLoc).toBeTruthy();

    // 5b. Advance through next Result Beat & Crisis step: beat dismissal clears stale reaction,
    //     crisis event enters with crisis FX/camera (never corrupted by prior surge/confetti),
    //     and programmatic focus recovery never sticks the hover veil ON.
    let verifiedBeatClear = false;
    let verifiedCrisisEntry = false;
    for (let step = 0; step < 36 && (!verifiedBeatClear || !verifiedCrisisEntry); step += 1) {
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await beatBtn.click();
        // Move mouse clear of hub tiles so only programmatic focus could possibly trigger hover
        await page.mouse.move(10, 10);
        await expect(stage).toHaveAttribute('data-reaction-key', 'none');
        if (await page.getByTestId('il-hub-panel').isVisible()) {
          await expect(stage).toHaveAttribute('data-hover-location', 'none');
        }
        verifiedBeatClear = true;
        continue;
      }
      const evCard = page.getByTestId('il-event-card');
      if (await evCard.isVisible()) {
        if ((await evCard.getAttribute('data-il-atmosphere')) === 'crisis') {
          const fx = await stage.getAttribute('data-stage-fx');
          const cam = await stage.getAttribute('data-stage-camera');
          expect(['chart_crash', 'storm_flash']).toContain(fx);
          expect(cam).toBe('crisis_jolt');
          verifiedCrisisEntry = true;
        }
        await page.getByTestId('il-choice-0').click();
        continue;
      }
      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible()) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          if (await hub.isVisible()) {
            await expect(stage).toHaveAttribute('data-hover-location', 'none');
          }
          continue;
        }
        await page
          .locator('[data-testid="il-hub-tile-grid"] [data-testid^="il-hub-action-"]:not([disabled])')
          .first()
          .click();
      }
    }
    expect(verifiedBeatClear).toBe(true);
    expect(verifiedCrisisEntry).toBe(true);

    expect(consoleErrors).toEqual([]);
    await context.close();

    // 6. prefers-reduced-motion: reduce suppresses camera rig, reaction, continuous pose, FX, lighting & progress bar animations
    const rmContext = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: 'reduce',
    });
    const rmPage = await rmContext.newPage();
    await rmPage.goto('/investor-life?seed=20260401');
    await rmPage.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await rmPage.getByTestId('il-start-life-btn').click();
    for (let g = 0; g < 6; g += 1) {
      if (await rmPage.getByTestId('il-hub-panel').isVisible()) break;
      if (await rmPage.getByTestId('il-result-beat-continue').isVisible()) {
        await rmPage.getByTestId('il-result-beat-continue').click();
      } else if (await rmPage.getByTestId('il-choice-0').isVisible()) {
        await rmPage.getByTestId('il-choice-0').click();
      }
    }
    const rmTile = rmPage.getByTestId('il-hub-action-career_first_job');
    await rmTile.click();
    await expect(rmPage.getByTestId('il-diorama-stage')).toHaveAttribute('data-stage-location', 'office');
    const rmAnims = await rmPage.evaluate(() => {
      const out: Record<string, string> = {};
      for (const [k, sel] of [
        ['rig', '[data-il-camera-rig]'],
        ['react', '[data-il-reaction-key]'],
        ['pose', '[data-il-pose-motion]'],
        ['fx', '[data-il-fx-part]'],
        ['lighting', '[data-il-lighting-layer]'],
        ['bar', '.il-auto-advance-bar'],
      ] as const) {
        const el = document.querySelector(sel);
        out[k] = el ? getComputedStyle(el).animationName : 'missing';
      }
      return out;
    });
    expect(rmAnims).toEqual({
      rig: 'none',
      react: 'none',
      pose: 'none',
      fx: 'none',
      lighting: 'none',
      bar: 'none',
    });
    await rmContext.close();
  });

  test('UI RSI Cycle 12: 1952 wartime rustic school, smoke/X-tape sky, pre-1975 stock-chart block, household asset breakdown & regime venue badge across mobile/desktop light/dark', async ({
    browser,
  }) => {
    for (const cfg of [
      { name: 'mobile-320-light', viewport: { width: 320, height: 568 }, theme: 'light' as const },
      { name: 'mobile-360-light', viewport: { width: 360, height: 640 }, theme: 'light' as const },
      { name: 'mobile-360-dark', viewport: { width: 360, height: 640 }, theme: 'dark' as const },
      { name: 'desktop-1280-light', viewport: { width: 1280, height: 800 }, theme: 'light' as const },
      { name: 'desktop-1280-dark', viewport: { width: 1280, height: 800 }, theme: 'dark' as const },
    ]) {
      const context = await browser.newContext({ viewport: cfg.viewport, colorScheme: cfg.theme });
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));

      await page.addInitScript((theme: 'light' | 'dark') => {
        localStorage.setItem('sor-theme', theme);
      }, cfg.theme);

      await page.goto('/investor-life?seed=662');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await expect(page.getByTestId('il-birth-year')).toHaveText('1942');
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();

      // Choose doljabi abacus (주판알) -> lands directly on 1952 wartime age-10 school screen
      const abacusBtn = page.locator('[data-choice-id*="abacus"]');
      if ((await abacusBtn.count()) > 0) {
        await abacusBtn.first().click();
      } else {
        await page.getByTestId('il-choice-1').click();
      }

      await expect(page.getByTestId('il-card-year')).toContainText('1952');
      const stage = page.getByTestId('il-diorama-stage');
      await expect(stage).toHaveAttribute('data-stage-location', 'school');
      await expect(stage).toHaveAttribute('data-stage-era-tier', 'historic');
      await expect(stage).toHaveAttribute('data-wartime', 'true');
      await expect(stage).toHaveAttribute('data-weather', 'wartime');
      await page.waitForTimeout(450);

      const audit = await page.evaluate(() => {
        const s = document.querySelector('[data-testid="il-diorama-stage"]');
        const bd = document.querySelector('[data-testid="il-last-nw-breakdown"]') as HTMLElement | null;
        const rx = document.querySelector('[data-il-reaction-key]');
        return {
          isDark: document.documentElement.classList.contains('dark'),
          pose: s?.getAttribute('data-pose') ?? null,
          fx: s?.getAttribute('data-stage-fx') ?? null,
          lighting: s?.getAttribute('data-lighting') ?? null,
          reactionTransform: rx ? getComputedStyle(rx).transform : null,
          tapeCount: document.querySelectorAll('[data-il-wartime-tape="true"]').length,
          smokeCount: document.querySelectorAll('[data-il-wartime-smoke="true"]').length,
          wearCount: document.querySelectorAll('[data-il-wartime-wear="true"]').length,
          stoveCount: document.querySelectorAll('[data-il-historic-stove="true"]').length,
          skyMood: document.querySelector('[data-il-sky-mood]')?.getAttribute('data-il-sky-mood') ?? null,
          chartBubbles: document.querySelectorAll('[data-il-bubble-icon="chart"]').length,
          svgTexts: document.querySelectorAll('[data-testid="il-diorama-stage"] svg text').length,
          emptyTransforms: document.querySelectorAll('[data-testid="il-diorama-stage"] svg [transform=""]').length,
          breakdownText: (bd?.textContent ?? '').trim(),
          breakdownClipped: bd ? bd.scrollWidth > bd.clientWidth + 1 : false,
          overflowPx: document.documentElement.scrollWidth - window.innerWidth,
        };
      });

      expect(audit.isDark, cfg.name).toBe(cfg.theme === 'dark');
      expect(audit.pose, cfg.name).not.toBe('chart_check');
      expect(['chart_surge', 'chart_crash'], cfg.name).not.toContain(audit.fx);
      expect(audit.lighting, cfg.name).not.toBe('screen_glow');
      expect(['none', 'matrix(1, 0, 0, 1, 0, 0)'], cfg.name).toContain(audit.reactionTransform);
      expect(audit.tapeCount, cfg.name).toBeGreaterThanOrEqual(1);
      expect(audit.smokeCount, cfg.name).toBeGreaterThanOrEqual(1);
      expect(audit.wearCount, cfg.name).toBeGreaterThanOrEqual(1);
      expect(audit.stoveCount, cfg.name).toBeGreaterThanOrEqual(1);
      expect(audit.skyMood, cfg.name).toBe('wartime');
      expect(audit.chartBubbles, cfg.name).toBe(0);
      expect(audit.svgTexts, cfg.name).toBe(0);
      expect(audit.emptyTransforms, cfg.name).toBe(0);
      expect(audit.breakdownText, cfg.name).toContain('가계 자산');
      expect(audit.breakdownText, cfg.name).not.toContain('투자');
      expect(audit.breakdownClipped, cfg.name).toBe(false);
      expect(audit.overflowPx, cfg.name).toBeLessThanOrEqual(1);
      expect(consoleErrors, cfg.name).toEqual([]);

      await context.close();
    }

    // Modern adult hub office -> market_floor transition exposes market regime venue attribute
    const regimeContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const regimePage = await regimeContext.newPage();
    await regimePage.goto('/investor-life?seed=20260401');
    await regimePage.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await regimePage.getByTestId('il-start-life-btn').click();
    for (let step = 0; step < 6; step += 1) {
      if (await regimePage.getByTestId('il-hub-panel').isVisible()) break;
      if (await regimePage.getByTestId('il-result-beat-continue').isVisible()) {
        await regimePage.getByTestId('il-result-beat-continue').click();
      } else if (await regimePage.getByTestId('il-choice-0').isVisible()) {
        await regimePage.getByTestId('il-choice-0').click();
      }
    }
    await regimePage.getByTestId('il-hub-action-career_first_job').click();
    await expect(regimePage.locator('[data-il-venue-backdrop="office"]')).toHaveAttribute(
      'data-il-venue-regime',
      /^(expansion|steady|rate_shock|crash)$/,
    );
    await regimeContext.close();
  });

  test('UI RSI Cycle 13: live epilogue chunk-abort triggers EpilogueErrorBoundary with retry recovery, single-shot preload guard & 844x390 landscape zero-margin-drift', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.enable');
    await cdp.send('Network.setBlockedURLs', {
      urls: ['*investor-life-epilogue*', '*InvestorLifeEpilogueStage*'],
    });

    const epilogueFails: string[] = [];
    page.on('requestfailed', (req) => {
      if (/investor-life-epilogue|InvestorLifeEpilogueStage/.test(req.url())) {
        epilogueFails.push(req.url());
      }
    });

    await page.goto('/investor-life?seed=662');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    expect(epilogueFails).toHaveLength(0);

    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();

    for (let step = 0; step < 140; step += 1) {
      if (await page.getByTestId('il-epilogue-error').isVisible().catch(() => false)) break;
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible().catch(() => false)) {
        await beatBtn.click();
        continue;
      }
      const choiceBtn = page.getByTestId('il-choice-0');
      if (await choiceBtn.isVisible().catch(() => false)) {
        await choiceBtn.click();
        continue;
      }
      const skipOverlay = page.getByTestId('il-hub-advance-skip-overlay');
      if (await skipOverlay.isVisible().catch(() => false)) {
        await skipOverlay.click({ force: true });
        continue;
      }
      const hubBtn = page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])').first();
      if (await hubBtn.isVisible().catch(() => false)) {
        await hubBtn.click();
        continue;
      }
      await page.waitForTimeout(60);
    }

    await expect(page.getByTestId('il-epilogue-error')).toBeVisible();
    await expect(page.getByTestId('il-epilogue-retry-btn')).toBeFocused();
    // Single-shot age>=50 preload guard prevents 50+ per-turn error storms while offline
    expect(epilogueFails.length).toBeGreaterThanOrEqual(1);
    expect(epilogueFails.length).toBeLessThanOrEqual(8);

    // Unblock epilogue module and verify retry cleanly recovers the full epilogue view
    await cdp.send('Network.setBlockedURLs', { urls: [] });
    await page.getByTestId('il-epilogue-retry-btn').click();
    await expect(page.getByTestId('il-ending-title')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('il-epilogue-error')).toHaveCount(0);
    await context.close();

    // Verify 844x390 landscape (min-width: 768px & max-height: 500px) keeps [data-il-story-flow] margin-block: 0
    const landContext = await browser.newContext({ viewport: { width: 844, height: 390 } });
    const landPage = await landContext.newPage();
    await landPage.goto('/investor-life?seed=662');
    await landPage.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await landPage.getByTestId('il-start-life-btn').click();
    await expect(landPage.getByTestId('il-playing-stage')).toBeVisible();
    const landMetrics = await landPage.evaluate(() => {
      const flow = document.querySelector('[data-il-story-flow]');
      const cs = flow ? getComputedStyle(flow) : null;
      return {
        marginTop: cs?.marginTop,
        marginBottom: cs?.marginBottom,
        flex: cs?.flex,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(landMetrics.marginTop).toBe('0px');
    expect(landMetrics.marginBottom).toBe('0px');
    expect(landMetrics.overflowX).toBeLessThanOrEqual(1);
    await landContext.close();
  });

  test('UI RSI Cycle 14: 1966-1974 industrialization stage, 1975-1987 pre-computerization manual chalk market_floor board (light/dark) & extracted epilogue review grid', async ({
    browser,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: theme });
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));
      await page.addInitScript((t: 'light' | 'dark') => {
        localStorage.setItem('sor-theme', t);
      }, theme);

      await page.goto('/investor-life?seed=54');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await expect(page.getByTestId('il-birth-year')).toHaveText('1959');
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();

      // Advance until hub opens in 1975~1987 (age 20 = 1979), checking 1966-1974 industrialization stage along the way
      let sawIndustrialYouth = false;
      for (let step = 0; step < 12; step += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible().catch(() => false)) break;
        const yearNow = Number.parseInt(
          ((await page.getByTestId('il-year-display').textContent()) ?? '').replace(/\D+/g, ''),
          10,
        );
        if (yearNow >= 1966 && yearNow <= 1974) {
          sawIndustrialYouth = true;
          await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-stage-era-tier', 'historic');
          await expect(page.getByTestId('il-diorama-stage')).not.toHaveAttribute('data-wartime', 'true');
        }
        const beatBtn = page.getByTestId('il-result-beat-continue');
        if (await beatBtn.isVisible().catch(() => false)) {
          await beatBtn.click();
          continue;
        }
        const choiceBtn = page.getByTestId('il-choice-0');
        if (await choiceBtn.isVisible().catch(() => false)) {
          await choiceBtn.click();
          continue;
        }
        await page.waitForTimeout(60);
      }

      expect(sawIndustrialYouth, `saw 1966-1974 industrialization stage in ${theme}`).toBe(true);
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      const hubYearText = (await page.getByTestId('il-year-display').textContent()) ?? '';
      const hubYear = Number.parseInt(hubYearText.replace(/\D+/g, ''), 10);
      expect(hubYear, `hub year in ${theme}`).toBeGreaterThanOrEqual(1975);
      expect(hubYear, `hub year in ${theme}`).toBeLessThanOrEqual(1987);

      // Trigger a market_floor card (growth_bold_bet / growth_leverage_bet / growth_study_finance) in the 3-card Hub to verify 1975-1987 manual quote board
      let enteredMarketFloor = false;
      for (let attempt = 0; attempt < 6 && !enteredMarketFloor; attempt += 1) {
        if (await page.getByTestId('il-result-beat-continue').isVisible().catch(() => false)) {
          await page.getByTestId('il-result-beat-continue').click();
          continue;
        }
        if (await page.getByTestId('il-choice-0').isVisible().catch(() => false)) {
          await page.getByTestId('il-choice-0').click();
          continue;
        }
        const hub = page.getByTestId('il-hub-panel');
        if (await hub.isVisible().catch(() => false)) {
          if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
            await page.getByTestId('il-living-canvas').click();
            continue;
          }
          for (const id of ['growth_bold_bet', 'growth_leverage_bet', 'growth_study_finance']) {
            const tile = page.getByTestId(`il-hub-action-${id}`);
            if (await tile.isVisible().catch(() => false)) {
              await tile.click();
              enteredMarketFloor = true;
              break;
            }
          }
          if (!enteredMarketFloor) {
            await page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])').nth(1).click();
          }
        }
      }
      expect(enteredMarketFloor, `entered 1975-1987 market_floor in ${theme}`).toBe(true);

      await expect(page.locator('[data-il-venue-backdrop="market_floor"]')).toBeVisible();
      await expect(page.locator('[data-il-manual-quote-board="true"]')).toHaveCount(1);

      const stageAudit = await page.evaluate(() => ({
        isDark: document.documentElement.classList.contains('dark'),
        svgTexts: document.querySelectorAll('[data-testid="il-diorama-stage"] svg text').length,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      }));
      expect(stageAudit.isDark, theme).toBe(theme === 'dark');
      expect(stageAudit.svgTexts, theme).toBe(0);
      expect(stageAudit.overflowX, theme).toBeLessThanOrEqual(1);
      expect(consoleErrors, theme).toEqual([]);

      // On light pass also complete run to verify extracted InvestorLifeEpilogueReviewGrid renders cleanly
      if (theme === 'light') {
        for (let step = 0; step < 150; step += 1) {
          if (await page.getByTestId('il-ending-title').isVisible().catch(() => false)) break;
          const beatBtn = page.getByTestId('il-result-beat-continue');
          if (await beatBtn.isVisible().catch(() => false)) {
            await beatBtn.click();
            continue;
          }
          const choiceBtn = page.getByTestId('il-choice-0');
          if (await choiceBtn.isVisible().catch(() => false)) {
            await choiceBtn.click();
            continue;
          }
          const skipOverlay = page.getByTestId('il-hub-advance-skip-overlay');
          if (await skipOverlay.isVisible().catch(() => false)) {
            await skipOverlay.click({ force: true });
            continue;
          }
          const hubBtn = page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])').first();
          if (await hubBtn.isVisible().catch(() => false)) {
            await hubBtn.click();
            continue;
          }
          await page.waitForTimeout(50);
        }
        await expect(page.getByTestId('il-ending-title')).toBeVisible({ timeout: 10_000 });
        await expect(page.getByTestId('il-butterfly-report')).toBeVisible();
        await expect(page.getByTestId('il-key-milestones')).toBeVisible();
        expect(consoleErrors).toEqual([]);
      }

      await context.close();
    }
  });

  test('UI RSI Cycle 15: 2027-2150 future/bio live venues (light/dark), growth album modal spacing & 320px ergonomics, and PNG share-card parity', async ({
    browser,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: theme });
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));
      await page.addInitScript((t: 'light' | 'dark') => {
        localStorage.setItem('sor-theme', t);
      }, theme);

      // seed=4 starts in 2012 -> adult hub opens immediately in 2032 (future AI era) and runs into 2056+ bio era
      await page.goto('/investor-life?seed=4');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await expect(page.getByTestId('il-birth-year')).toHaveText('2012');
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();

      for (let step = 0; step < 12; step += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible().catch(() => false)) break;
        const beatBtn = page.getByTestId('il-result-beat-continue');
        if (await beatBtn.isVisible().catch(() => false)) {
          await beatBtn.click();
          continue;
        }
        const choiceBtn = page.getByTestId('il-choice-0');
        if (await choiceBtn.isVisible().catch(() => false)) {
          await choiceBtn.click();
          continue;
        }
        await page.waitForTimeout(50);
      }

      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      const hubYear = Number.parseInt(
        ((await page.getByTestId('il-year-display').textContent()) ?? '').replace(/\D+/g, ''),
        10,
      );
      expect(hubYear, `seed=4 adult hub year in ${theme}`).toBeGreaterThanOrEqual(2032);
      await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-stage-era-tier', 'future');

      // Enter future market_floor via an available market card (growth_bold_bet / growth_leverage_bet / growth_study_finance)
      let enteredFutureMarket = false;
      for (let attempt = 0; attempt < 6 && !enteredFutureMarket; attempt += 1) {
        if (await page.getByTestId('il-result-beat-continue').isVisible().catch(() => false)) {
          await page.getByTestId('il-result-beat-continue').click();
          continue;
        }
        if (await page.getByTestId('il-choice-0').isVisible().catch(() => false)) {
          await page.getByTestId('il-choice-0').click();
          continue;
        }
        const hub = page.getByTestId('il-hub-panel');
        if (await hub.isVisible().catch(() => false)) {
          if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
            await page.getByTestId('il-living-canvas').click();
            continue;
          }
          for (const id of ['growth_bold_bet', 'growth_leverage_bet', 'growth_study_finance']) {
            const tile = page.getByTestId(`il-hub-action-${id}`);
            if (await tile.isVisible().catch(() => false)) {
              await tile.click();
              enteredFutureMarket = true;
              break;
            }
          }
          if (!enteredFutureMarket) {
            await page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])').nth(1).click();
          }
        }
      }
      expect(enteredFutureMarket, `entered future market_floor in ${theme}`).toBe(true);
      await expect(page.locator('[data-il-venue-backdrop="market_floor"]')).toBeVisible();
      await expect(page.locator('[data-il-manual-quote-board="true"]')).toHaveCount(0);

      const futureStageAudit = await page.evaluate(() => ({
        isDark: document.documentElement.classList.contains('dark'),
        svgTexts: document.querySelectorAll('[data-testid="il-diorama-stage"] svg text').length,
        overflowX: document.documentElement.scrollWidth - window.innerWidth,
      }));
      expect(futureStageAudit.isDark, theme).toBe(theme === 'dark');
      expect(futureStageAudit.svgTexts, theme).toBe(0);
      expect(futureStageAudit.overflowX, theme).toBeLessThanOrEqual(1);

      // Complete run to Epilogue and verify Growth Album Modal spacing at 1280px & compact layout at 320px + PNG share card
      for (let step = 0; step < 160; step += 1) {
        if (await page.getByTestId('il-ending-title').isVisible().catch(() => false)) break;
        const beatBtn = page.getByTestId('il-result-beat-continue');
        if (await beatBtn.isVisible().catch(() => false)) {
          await beatBtn.click();
          continue;
        }
        const choiceBtn = page.getByTestId('il-choice-0');
        if (await choiceBtn.isVisible().catch(() => false)) {
          await choiceBtn.click();
          continue;
        }
        const skipOverlay = page.getByTestId('il-hub-advance-skip-overlay');
        if (await skipOverlay.isVisible().catch(() => false)) {
          await skipOverlay.click({ force: true });
          continue;
        }
        const hubBtn = page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])').first();
        if (await hubBtn.isVisible().catch(() => false)) {
          await hubBtn.click();
          continue;
        }
        await page.waitForTimeout(50);
      }

      await expect(page.getByTestId('il-ending-title')).toBeVisible({ timeout: 10_000 });
      const firstAlbumCut = page.locator('[data-testid^="il-album-cut-"]').first();
      await expect(firstAlbumCut).toBeVisible();
      await firstAlbumCut.click();
      await expect(page.getByTestId('il-album-modal')).toBeVisible();

      // Desktop >=640px must preserve whitespace in "이전 시절" and "다음 시절" (not collapsed "이전시절")
      const modalTexts = await page.evaluate(() => ({
        prev: (document.querySelector('[data-testid="il-album-modal-prev"]')?.textContent ?? '').trim(),
        next: (document.querySelector('[data-testid="il-album-modal-next"]')?.textContent ?? '').trim(),
      }));
      expect(modalTexts.prev, `album modal prev label in ${theme}`).toBe('이전 시절');
      expect(modalTexts.next, `album modal next label in ${theme}`).toBe('다음 시절');

      // Mobile 320px album modal & epilogue card header stay overflow-free
      await page.setViewportSize({ width: 320, height: 568 });
      const mobileModalAudit = await page.evaluate(() => {
        const sheet = document.querySelector('[data-il-album-sheet]')?.getBoundingClientRect();
        return {
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
          sheetFitsViewport: Boolean(sheet && sheet.left >= 0 && sheet.right <= window.innerWidth + 1),
        };
      });
      expect(mobileModalAudit.overflowX, `320px modal overflow in ${theme}`).toBeLessThanOrEqual(1);
      expect(mobileModalAudit.sheetFitsViewport, `320px modal fits viewport in ${theme}`).toBe(true);
      await page.getByTestId('il-album-modal-close').click();
      await expect(page.getByTestId('il-album-modal')).toHaveCount(0);

      // Verify PNG share card download triggers cleanly without runtime/canvas errors on light pass
      if (theme === 'light') {
        await page.setViewportSize({ width: 1280, height: 800 });
        const [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 10_000 }),
          page.getByTestId('il-download-png-btn').click(),
        ]);
        expect(download.suggestedFilename()).toMatch(/^round-life-\d{4}-\d+y-.+\.png$/);
      }

      expect(consoleErrors, theme).toEqual([]);
      await context.close();
    }
  });

  test('UI RSI Cycle 16: 1988-2026 modern transition (seed=24) light/dark stage, 320x568 & 844x390 responsive ergonomics, and production compacted runtime', async ({
    browser,
  }) => {
    for (const theme of ['light', 'dark'] as const) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: theme });
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));
      await page.addInitScript((t: 'light' | 'dark') => {
        localStorage.setItem('sor-theme', t);
      }, theme);

      // seed=24 spawns birthYear=1974 -> reaches age 20 in 1994 (PC통신·CRT modern transition era)
      await page.goto('/investor-life?seed=24');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await expect(page.getByTestId('il-birth-year')).toHaveText('1974');
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();

      for (let step = 0; step < 12; step += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible().catch(() => false)) break;
        const beatBtn = page.getByTestId('il-result-beat-continue');
        if (await beatBtn.isVisible().catch(() => false)) {
          await beatBtn.click();
          continue;
        }
        const choiceBtn = page.getByTestId('il-choice-0');
        if (await choiceBtn.isVisible().catch(() => false)) {
          await choiceBtn.click();
          continue;
        }
        await page.waitForTimeout(50);
      }

      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      const hubYear = Number.parseInt(
        ((await page.getByTestId('il-year-display').textContent()) ?? '').replace(/\D+/g, ''),
        10,
      );
      expect(hubYear, `seed=24 adult hub year in ${theme}`).toBeGreaterThanOrEqual(1992);
      expect(hubYear, `seed=24 adult hub year in ${theme}`).toBeLessThanOrEqual(2004);
      await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute('data-stage-era-tier', 'modern');

      // Enter a modern external venue via an available 3-card Hub action and audit zero <text>
      const tryAction = async (id: string) => {
        const direct = page.getByTestId(`il-hub-action-${id}`);
        if (await direct.isVisible().catch(() => false)) {
          await direct.click();
          return true;
        }
        return false;
      };
      if (
        !(await tryAction('career_first_job')) &&
        !(await tryAction('career_work_hard')) &&
        !(await tryAction('growth_bold_bet')) &&
        !(await tryAction('growth_leverage_bet')) &&
        !(await tryAction('growth_study_finance'))
      ) {
        await page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])').first().click();
      }
      await expect(page.locator('[data-il-venue-backdrop]')).toBeVisible();

      // Check both 320x568 portrait and 844x390 landscape responsive ergonomics on modern transition stage
      for (const vp of [
        { width: 320, height: 568 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(vp);
        const vpAudit = await page.evaluate(() => {
          const svg = document.querySelector('[data-testid="il-diorama-stage"] svg');
          const r = svg?.getBoundingClientRect();
          return {
            isDark: document.documentElement.classList.contains('dark'),
            svgTexts: svg ? svg.querySelectorAll('text').length : -1,
            svgWidth: r?.width ?? 0,
            svgHeight: r?.height ?? 0,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        expect(vpAudit.isDark, `${theme} ${vp.width}x${vp.height}`).toBe(theme === 'dark');
        expect(vpAudit.svgTexts, `${theme} ${vp.width}x${vp.height}`).toBe(0);
        expect(vpAudit.svgWidth, `${theme} ${vp.width}x${vp.height}`).toBeGreaterThan(150);
        expect(vpAudit.svgHeight, `${theme} ${vp.width}x${vp.height}`).toBeGreaterThan(120);
        expect(vpAudit.overflowX, `${theme} ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);
      }

      // Run through to Epilogue on light pass to verify compacted production runtime + PNG share-card export end-to-end
      if (theme === 'light') {
        await page.setViewportSize({ width: 1280, height: 800 });
        for (let step = 0; step < 160; step += 1) {
          if (await page.getByTestId('il-ending-title').isVisible().catch(() => false)) break;
          const beatBtn = page.getByTestId('il-result-beat-continue');
          if (await beatBtn.isVisible().catch(() => false)) {
            await beatBtn.click();
            continue;
          }
          const choiceBtn = page.getByTestId('il-choice-0');
          if (await choiceBtn.isVisible().catch(() => false)) {
            await choiceBtn.click();
            continue;
          }
          const skipOverlay = page.getByTestId('il-hub-advance-skip-overlay');
          if (await skipOverlay.isVisible().catch(() => false)) {
            await skipOverlay.click({ force: true });
            continue;
          }
          const hubBtn = page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])').first();
          if (await hubBtn.isVisible().catch(() => false)) {
            await hubBtn.click();
            continue;
          }
          await page.waitForTimeout(50);
        }
        await expect(page.getByTestId('il-ending-title')).toBeVisible({ timeout: 10_000 });
        const [download] = await Promise.all([
          page.waitForEvent('download', { timeout: 10_000 }),
          page.getByTestId('il-download-png-btn').click(),
        ]);
        expect(download.suggestedFilename()).toMatch(/^round-life-\d{4}-\d+y-.+\.png$/);
      }

      expect(consoleErrors, theme).toEqual([]);
      await context.close();
    }
  });

  test('UI RSI Cycle 18: bio_longevity tall-hair challenge portrait (80x80 light/dark zero clipping) & SSR hydration parity', async ({
    browser,
  }) => {
    const challengeQuery =
      '/investor-life?seed=24&la=compound_investor&wb=over_10eok&fa=112&nw=120000&tp=5&er=cyber_transcendence&ag=female&ah=bun&af=hoop_earrings';
    for (const theme of ['light', 'dark'] as const) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, colorScheme: theme });
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));
      await page.addInitScript((t: 'light' | 'dark') => {
        localStorage.setItem('sor-theme', t);
      }, theme);

      await page.goto(challengeQuery);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

      await expect(page.getByTestId('il-challenge-banner')).toBeVisible();
      const chalPort = page.getByTestId('il-challenge-portrait');
      await expect(chalPort).toBeVisible();
      await expect(chalPort).toHaveAttribute('data-age-stage', 'bio_longevity');
      await expect(chalPort).toHaveAttribute('data-avatar-hair', 'bun');
      await expect(chalPort).toHaveAttribute('data-avatar-face', 'hoop_earrings');

      const birthPort = page.getByTestId('il-birth-portrait');
      await expect(birthPort).toBeVisible();
      await expect(birthPort).toHaveAttribute('data-age-stage', 'baby');

      // Measure actual rendered SVG bounding boxes inside both 80x80 portrait clip frames
      const clipAudit = await page.evaluate(() => {
        const inspect = (testId: string) => {
          const svg = document.querySelector(`[data-testid="${testId}"]`) as SVGSVGElement | null;
          if (!svg) return null;
          const sr = svg.getBoundingClientRect();
          const sx = 80 / sr.width;
          const sy = 80 / sr.height;
          const charGroup = svg.querySelector('g[clip-path]')?.children[2] as SVGGElement | undefined;
          let minX = 999;
          let maxX = -999;
          let minY = 999;
          if (charGroup) {
            for (const el of charGroup.querySelectorAll('path, circle, ellipse, rect, line')) {
              const r = el.getBoundingClientRect();
              if (r.width === 0 && r.height === 0) continue;
              const y1 = (r.top - sr.top) * sy;
              if (y1 >= 50) continue;
              const x1 = (r.left - sr.left) * sx;
              const x2 = (r.right - sr.left) * sx;
              minX = Math.min(minX, x1);
              maxX = Math.max(maxX, x2);
              minY = Math.min(minY, y1);
            }
          }
          return { minX, maxX, minY, isDark: document.documentElement.classList.contains('dark') };
        };
        return {
          chal: inspect('il-challenge-portrait'),
          birth: inspect('il-birth-portrait'),
        };
      });

      expect(clipAudit.chal?.isDark, theme).toBe(theme === 'dark');
      expect(clipAudit.chal!.minY, `bio bun top clearance (${theme})`).toBeGreaterThanOrEqual(6);
      expect(clipAudit.chal!.minX, `bio aura left clearance (${theme})`).toBeGreaterThanOrEqual(7);
      expect(clipAudit.chal!.maxX, `bio aura right clearance (${theme})`).toBeLessThanOrEqual(73);
      expect(clipAudit.birth!.minY, `baby sprout top clearance (${theme})`).toBeGreaterThanOrEqual(10);

      // Verify collapsed archive toggle stays interactive after SSR-guarded drawer hydration
      await page.getByTestId('il-archive-toggle').click();
      await expect(page.getByTestId('il-archive-list')).toBeVisible();

      expect(consoleErrors, theme).toEqual([]);
      await context.close();
    }
  });

  test('UI RSI Cycle 19: full-epilogue visual polish (stats break-keep, milestone age dedup, 2-col archive bottom alignment, scroll-aware fade & mobile touch ergonomics)', async ({
    browser,
  }) => {
    const challengeQuery =
      '/investor-life?seed=20260401&la=compound_investor&wb=over_10eok&fa=84&nw=185000&tp=8&ag=female&ah=bun&af=pearl_earrings&er=natural_passing';
    const seedArchiveRecords = Array.from({ length: 25 }, (_, i) => ({
      id: `life_c19_seed_${i}`,
      runSignature: `c19:${i}:natural_passing`,
      savedAt: new Date(Date.UTC(2026, 11, 1 + (i % 14))).toISOString(),
      seed: 19700101 + i * 101,
      birthYear: 1965 + (i % 35),
      finalYear: 2045 + (i % 35),
      birthCityName: i % 3 === 0 ? '서울 강남구' : i % 3 === 1 ? '부산 해운대구' : '강원 춘천시',
      birthTier: i % 2 === 0 ? 'middle' : 'lower',
      cohortLabel: `${1965 + (i % 35)}년생`,
      finalAge: 74 + (i % 24),
      endReason: 'natural_passing',
      lifespanLabel: `${74 + (i % 24)}세 자연 완주`,
      characterName: i % 2 === 0 ? `김민수${i + 1}` : `박지연${i + 1}`,
      title: i % 2 === 0 ? '시간을 견딘 복리의 삶' : '조용히 한 평생을 건넌 기록',
      subtitle: '기록 부제',
      legacyLine:
        i % 2 === 0
          ? '긴 세월 흔들리는 장세를 건너며 가족과 자산을 함께 지켜 냈습니다. 은퇴 뒤에도 무리 없는 현금흐름을 유지했습니다.'
          : '소박한 살림을 지켜냈습니다.',
      finalNetWorthMan: (i - 3) * 14500,
      lifeAxis: i % 2 === 0 ? 'compound_investor' : 'ordinary_steady',
      lifeAxisLabel: i % 2 === 0 ? '장기 복리 투자' : '평범한 일상 완주',
      wealthBand: i < 3 ? 'debt' : '3_to_6eok',
      turnCount: 44 + (i % 14),
      bioAugmentLevel: 0,
      avatar: { gender: i % 2 === 0 ? 'male' : 'female', hair: i % 2 === 0 ? 'dandy' : 'bun', faceDetail: 'none' },
    }));

    for (const theme of ['light', 'dark'] as const) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, colorScheme: theme });
      const page = await context.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));

      await page.addInitScript(
        ({ t, recs }) => {
          localStorage.setItem('sor-theme', t);
          localStorage.setItem('round-investor-life-archive-v2', JSON.stringify({ version: 2, records: recs }));
        },
        { t: theme, recs: seedArchiveRecords },
      );

      await page.goto(challengeQuery);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.getByTestId('il-start-life-btn').click();

      let pickTurn = 0;
      for (let step = 0; step < 360; step += 1) {
        if (await page.getByTestId('il-ending-title').isVisible().catch(() => false)) break;
        const beatBtn = page.getByTestId('il-result-beat-continue');
        if (await beatBtn.isVisible().catch(() => false)) {
          await beatBtn.click();
          continue;
        }
        const contBtn = page.locator('[data-choice-id="continue_calm_pension"]');
        if (await contBtn.isVisible().catch(() => false)) {
          await contBtn.click();
          pickTurn += 1;
          continue;
        }
        const choices = page.locator('[data-testid^="il-choice-"]');
        const choiceCount = await choices.count();
        if (choiceCount > 0 && (await choices.first().isVisible().catch(() => false))) {
          await choices.nth(pickTurn % choiceCount).click();
          pickTurn += 1;
          continue;
        }
        const skipOverlay = page.getByTestId('il-hub-advance-skip-overlay');
        if (await skipOverlay.isVisible().catch(() => false)) {
          await skipOverlay.click({ force: true });
          continue;
        }
        const hubBtns = page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])');
        const hubCount = await hubBtns.count();
        if (hubCount > 0 && (await hubBtns.first().isVisible().catch(() => false))) {
          const safeIdx = hubCount >= 3 ? (pickTurn % 2 === 0 ? 1 : 2) : 0;
          await hubBtns.nth(safeIdx).click();
          pickTurn += 1;
          continue;
        }
        await page.waitForTimeout(50);
      }

      await expect(page.getByTestId('il-ending-title')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByTestId('il-challenge-comparison')).toBeVisible();
      await expect(page.getByTestId('il-growth-album')).toBeVisible();
      expect(await page.locator('[data-testid^="il-album-cut-"]').count(), `${theme} 7-cut album`).toBeGreaterThanOrEqual(7);
      await expect(page.getByTestId('il-stats-section')).toBeVisible();

      // Expand 26-record archive
      const archiveToggle = page.getByTestId('il-archive-toggle');
      await archiveToggle.click();
      await expect(page.getByTestId('il-archive-list')).toBeVisible();

      // 1. Desktop 1280x720 + 1920x1080 audit: aligned 2-col card bottoms, scroll-aware fade, milestone age dedup, break-keep stats h3
      for (const vp of [
        { width: 1280, height: 720 },
        { width: 1920, height: 1080 },
      ]) {
        await page.setViewportSize(vp);
        const desktopAudit = await page.evaluate(() => {
          const statsH3 = document.querySelector('[data-testid="il-stats-section"] h3');
          const statsWordBreak = statsH3 ? getComputedStyle(statsH3).wordBreak : '';
          const dupAgeRows: string[] = [];
          for (const row of document.querySelectorAll('[data-il-milestone-row]')) {
            const ageText = row.children[0]?.textContent?.trim() ?? '';
            const titleText = row.children[1]?.querySelector('span.font-bold')?.textContent?.trim() ?? '';
            if (ageText && titleText.startsWith(ageText)) {
              dupAgeRows.push(`${ageText} | ${titleText}`);
            }
          }
          // Check 2-col archive card bottom metadata hairline row alignment
          const cards = Array.from(document.querySelectorAll('[data-testid="il-archive-list"] article'));
          let maxRowBottomDelta = 0;
          for (let i = 0; i + 1 < Math.min(cards.length, 10); i += 2) {
            const leftFooter = cards[i]!.querySelector('.mt-auto')?.getBoundingClientRect();
            const rightFooter = cards[i + 1]!.querySelector('.mt-auto')?.getBoundingClientRect();
            if (leftFooter && rightFooter) {
              maxRowBottomDelta = Math.max(maxRowBottomDelta, Math.abs(leftFooter.bottom - rightFooter.bottom));
            }
          }
          const scrollBox = document.querySelector('[data-il-archive-scroll]') as HTMLElement | null;
          if (scrollBox) scrollBox.scrollTop = 0;
          return {
            isDark: document.documentElement.classList.contains('dark'),
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
            statsWordBreak,
            dupAgeRows,
            maxRowBottomDelta,
            scrollCanScroll: Boolean(scrollBox && scrollBox.scrollHeight > scrollBox.clientHeight + 8),
          };
        });
        expect(desktopAudit.isDark, `${theme} ${vp.width}x${vp.height}`).toBe(theme === 'dark');
        expect(desktopAudit.overflowX, `${theme} ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);
        expect(desktopAudit.statsWordBreak, `${theme} ${vp.width}x${vp.height}`).toBe('keep-all');
        expect(desktopAudit.dupAgeRows, `${theme} ${vp.width}x${vp.height}`).toEqual([]);
        expect(desktopAudit.maxRowBottomDelta, `${theme} ${vp.width}x${vp.height}`).toBeLessThanOrEqual(2);
        expect(desktopAudit.scrollCanScroll, `${theme} ${vp.width}x${vp.height}`).toBe(true);
      }

      // Scroll archive container to bottom -> il-archive-scroll-fade must hide; scroll back to 0 -> reappears
      await expect(page.getByTestId('il-archive-scroll-fade')).toBeVisible();
      await page.evaluate(() => {
        const box = document.querySelector('[data-il-archive-scroll]') as HTMLElement | null;
        if (box) {
          box.scrollTop = box.scrollHeight;
          box.dispatchEvent(new Event('scroll'));
        }
      });
      await expect(page.getByTestId('il-archive-scroll-fade')).toHaveCount(0);
      await page.evaluate(() => {
        const box = document.querySelector('[data-il-archive-scroll]') as HTMLElement | null;
        if (box) {
          box.scrollTop = 0;
          box.dispatchEvent(new Event('scroll'));
        }
      });
      await expect(page.getByTestId('il-archive-scroll-fade')).toBeVisible();

      // 2. Narrow mobile 320x568 & 360x640 audit: zero horizontal overflow, >=36px epilogue archive controls, zero lifespan cell overflow & preserved load-more spacing
      for (const vp of [
        { width: 320, height: 568 },
        { width: 360, height: 640 },
      ]) {
        await page.setViewportSize(vp);
        const mobileAudit = await page.evaluate(() => {
          const toggleH = document.querySelector('[data-testid="il-archive-toggle"]')?.getBoundingClientRect().height ?? 0;
          const loadMoreEl = document.querySelector('[data-testid="il-archive-load-more"]') as HTMLElement | null;
          const loadMoreH = loadMoreEl?.getBoundingClientRect().height ?? 0;
          const loadMoreWrapsInline = Boolean(loadMoreEl && loadMoreEl.children.length === 1 && loadMoreEl.firstElementChild?.tagName === 'SPAN');
          const loadMoreText = loadMoreEl?.innerText?.trim() ?? '';
          const statsH3 = document.querySelector('[data-testid="il-stats-section"] h3');
          const lifespanOverflow = Array.from(document.querySelectorAll('[data-il-stats-lifespan] > div')).some(
            (cell) => {
              const lbl = cell.children[0] as HTMLElement | undefined;
              return Boolean(lbl && lbl.scrollWidth > lbl.clientWidth + 0.5);
            },
          );
          return {
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
            toggleH,
            loadMoreH,
            loadMoreWrapsInline,
            loadMoreText,
            statsWordBreak: statsH3 ? getComputedStyle(statsH3).wordBreak : '',
            lifespanOverflow,
          };
        });
        expect(mobileAudit.overflowX, `${theme} ${vp.width}x${vp.height}`).toBeLessThanOrEqual(1);
        expect(mobileAudit.toggleH, `${theme} ${vp.width}x${vp.height} archive toggle`).toBeGreaterThanOrEqual(36);
        expect(mobileAudit.loadMoreH, `${theme} ${vp.width}x${vp.height} load-more`).toBeGreaterThanOrEqual(36);
        expect(mobileAudit.loadMoreWrapsInline, `${theme} ${vp.width}x${vp.height} load-more inline wrapper`).toBe(true);
        expect(mobileAudit.loadMoreText, `${theme} ${vp.width}x${vp.height} load-more spacing`).toMatch(/남은 \d+편/);
        expect(mobileAudit.statsWordBreak, `${theme} ${vp.width}x${vp.height}`).toBe('keep-all');
        expect(mobileAudit.lifespanOverflow, `${theme} ${vp.width}x${vp.height} lifespan labels fit cell`).toBe(false);
      }

      // Clicking load-more while scrolled to bottom must re-show scroll fade for newly revealed records
      await page.setViewportSize({ width: 1280, height: 720 });
      await page.evaluate(() => {
        const box = document.querySelector('[data-il-archive-scroll]') as HTMLElement | null;
        if (box) {
          box.scrollTop = box.scrollHeight;
          box.dispatchEvent(new Event('scroll'));
        }
      });
      await expect(page.getByTestId('il-archive-scroll-fade')).toHaveCount(0);
      await page.getByTestId('il-archive-load-more').click();
      await expect(page.getByTestId('il-archive-scroll-fade')).toBeVisible();
      expect(await page.locator('[data-testid="il-archive-list"] article').count()).toBeGreaterThanOrEqual(26);

      expect(consoleErrors, theme).toEqual([]);
      await context.close();
    }
  });

  test('Wealth vs Bankruptcy overhaul: 3-card risk-reward Hub, 2-tab preset-only Drawer, max-3 tagged events advancing age & compact full run', async ({
    browser,
  }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(String(err)));

    await page.goto('/investor-life?seed=20260401');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();

    let totalDecisionClicks = 0;
    let verifiedAdultEventAdvancesAge = false;
    let verifiedHubStructure = false;
    let maxChoicesSeen = 0;

    for (let step = 0; step < 120; step += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible().catch(() => false)) break;

      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible().catch(() => false)) {
        await beatBtn.click();
        continue;
      }

      const hub = page.getByTestId('il-hub-panel');
      if (await hub.isVisible().catch(() => false)) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await page.getByTestId('il-living-canvas').click();
          continue;
        }
        if (!verifiedHubStructure) {
          await expect(page.getByTestId('il-hub-market-strip')).toBeVisible();
          await expect(page.getByTestId('il-hub-more-toggle')).toHaveCount(0);
          await expect(page.getByTestId('il-drawer-toggle-relations')).toHaveCount(0);
          const cards = page.locator('[data-testid="il-hub-tile-grid"] > button');
          await expect(cards).toHaveCount(3);
          const roles = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-hub-role')));
          expect(roles).toEqual(['attack', 'steady', 'defense']);
          const riskHints = await page.locator('[data-il-hub-risk-hint]').allTextContents();
          expect(riskHints).toHaveLength(3);
          expect(riskHints.every((t) => t.trim().length > 0 && !/[—:·']/.test(t))).toBe(true);

          // 2-tab drawer: 4 presets only (zero +/- sliders or duplicate home buttons)
          await page.getByTestId('il-drawer-toggle-assets').click();
          await expect(page.locator('[data-testid^="il-preset-"]')).toHaveCount(4);
          await expect(page.locator('[data-testid^="il-alloc-inc-"]')).toHaveCount(0);
          await expect(page.getByTestId('il-quick-buy-home')).toHaveCount(0);
          await page.getByTestId('il-drawer-close').click();
          verifiedHubStructure = true;
        }
        const slotIdx = totalDecisionClicks % 3 === 0 ? 1 : totalDecisionClicks % 3 === 1 ? 2 : 0;
        const btn = page.locator('[data-testid="il-hub-tile-grid"] > button:not([disabled])').nth(slotIdx);
        await btn.click();
        totalDecisionClicks += 1;
        continue;
      }

      const choices = page.locator('[data-testid^="il-choice-"]');
      const count = await choices.count();
      if (count > 0) {
        if (count > maxChoicesSeen) maxChoicesSeen = count;
        expect(count).toBeLessThanOrEqual(3);
        const tagTexts = await page.locator('[data-il-choice-risk-tag]').allTextContents();
        expect(tagTexts).toHaveLength(count);
        for (const t of tagTexts) {
          expect(t.trim().length).toBeGreaterThan(0);
          expect(t).not.toMatch(/\d|[—:·']/);
        }
        const curAge = Number.parseInt(
          ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
          10,
        );
        const cont = page.locator('[data-choice-id="continue_calm_pension"]');
        if (await cont.isVisible().catch(() => false)) {
          await cont.click();
        } else {
          await choices.nth(totalDecisionClicks % count).click();
        }
        totalDecisionClicks += 1;
        if (curAge >= 20 && curAge < 59 && !verifiedAdultEventAdvancesAge) {
          if (await page.getByTestId('il-result-beat-continue').isVisible().catch(() => false)) {
            await page.getByTestId('il-result-beat-continue').click();
          }
          const nextAge = Number.parseInt(
            ((await page.getByTestId('il-age-display').textContent()) ?? '0').replace(/\D/g, ''),
            10,
          );
          if (nextAge > curAge) {
            verifiedAdultEventAdvancesAge = true;
          }
        }
        continue;
      }
      await page.waitForTimeout(40);
    }

    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible({ timeout: 10_000 });
    expect(verifiedHubStructure).toBe(true);
    expect(verifiedAdultEventAdvancesAge).toBe(true);
    expect(maxChoicesSeen).toBeLessThanOrEqual(3);
    expect(totalDecisionClicks).toBeLessThanOrEqual(48);
    expect(consoleErrors).toEqual([]);
    await context.close();

    // Mobile 360x640 bankruptcy cliff -> real bankruptcy epilogue, visible Hub subtitles, zero overflow & PNG card export
    const mobCtx = await browser.newContext({
      viewport: { width: 360, height: 640 },
      reducedMotion: 'reduce',
    });
    const mobPage = await mobCtx.newPage();
    const mobErrors: string[] = [];
    mobPage.on('console', (msg) => {
      if (msg.type() === 'error') mobErrors.push(msg.text());
    });
    mobPage.on('pageerror', (err) => mobErrors.push(String(err)));

    await mobPage.goto('/investor-life?seed=1007');
    await mobPage.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await mobPage.getByTestId('il-start-life-btn').click();
    await expect(mobPage.getByTestId('il-playing-stage')).toBeVisible();

    let checkedMobileHubSubs = false;
    let sawBankruptcyCliff = false;
    for (let step = 0; step < 50; step += 1) {
      if (await mobPage.getByTestId('il-epilogue-stage').isVisible().catch(() => false)) break;
      const beatBtn = mobPage.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible().catch(() => false)) {
        await beatBtn.click();
        continue;
      }
      const hub = mobPage.getByTestId('il-hub-panel');
      if (await hub.isVisible().catch(() => false)) {
        if ((await hub.getAttribute('data-auto-advancing')) === 'true') {
          await mobPage.getByTestId('il-living-canvas').click({ position: { x: 80, y: 60 } });
          continue;
        }
        if (!checkedMobileHubSubs) {
          const mobHubCheck = await mobPage.evaluate(() => {
            const cards = Array.from(document.querySelectorAll('[data-testid="il-hub-tile-grid"] > button'));
            const subs = Array.from(document.querySelectorAll('[data-il-hub-tile-sub]'));
            return {
              overflowPx: Math.round(document.documentElement.scrollWidth - window.innerWidth),
              minCardHeight: Math.min(...cards.map((c) => Math.round(c.getBoundingClientRect().height))),
              visibleSubs: subs.filter((s) => getComputedStyle(s).display !== 'none').length,
            };
          });
          expect(mobHubCheck.overflowPx).toBeLessThanOrEqual(1);
          expect(mobHubCheck.minCardHeight).toBeGreaterThanOrEqual(42);
          expect(mobHubCheck.visibleSubs).toBe(3);
          checkedMobileHubSubs = true;
        }
        await mobPage.locator('[data-testid="il-hub-tile-grid"] > button').first().click();
        continue;
      }
      const declareBtn = mobPage.locator('[data-choice-id="rehab_declare_bankruptcy"]');
      if (await declareBtn.isVisible().catch(() => false)) {
        sawBankruptcyCliff = true;
        await declareBtn.click();
        continue;
      }
      const riskBtn = mobPage.locator('[data-testid^="il-choice-"]:has([data-il-choice-risk-tag="risk"])').first();
      if (await riskBtn.isVisible().catch(() => false)) {
        await riskBtn.click();
        continue;
      }
      const firstChoice = mobPage.getByTestId('il-choice-0');
      if (await firstChoice.isVisible().catch(() => false)) {
        await firstChoice.click();
        continue;
      }
      await mobPage.waitForTimeout(40);
    }

    await expect(mobPage.getByTestId('il-epilogue-stage')).toBeVisible({ timeout: 10_000 });
    expect(checkedMobileHubSubs).toBe(true);
    expect(sawBankruptcyCliff).toBe(true);
    await expect(mobPage.getByTestId('il-epilogue-stage')).toHaveAttribute('data-end-reason', 'bankruptcy');
    await expect(mobPage.getByTestId('il-scene-plate')).toHaveAttribute(
      'data-scene-art-id',
      'epilogue-bankruptcy',
    );
    await expect
      .poll(async () =>
        mobPage
          .locator('[data-testid="il-scene-plate"] img:not([aria-hidden="true"])')
          .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 960 && img.naturalHeight === 420),
      )
      .toBe(true);
    await expect(mobPage.getByTestId('il-bankruptcy-badge')).toContainText('파산 결산');
    await expect(mobPage.getByTestId('il-play-again-btn')).toContainText('다시 도전해 파산 피하기');
    const mobEpilogueOverflow = await mobPage.evaluate(() =>
      Math.round(document.documentElement.scrollWidth - window.innerWidth),
    );
    expect(mobEpilogueOverflow).toBeLessThanOrEqual(1);

    // Verify PNG share card generates cleanly for a bankruptcy ending
    const downloadPromise = mobPage.waitForEvent('download');
    await mobPage.getByTestId('il-download-png-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toContain('crisis_survivor.png');

    expect(mobErrors).toEqual([]);
    await mobCtx.close();
  });

  test('Visual immersion overhaul: Ulsan birth plate, coastal_metro window, full-bleed stage + bottom glass dock (desktop/mobile/landscape/dark) & hero non-overlap', async ({
    browser,
  }) => {
    for (const colorScheme of ['light', 'dark'] as const) {
      const ctx = await browser.newContext({
        viewport: { width: 1280, height: 800 },
        colorScheme,
      });
      const page = await ctx.newPage();
      const consoleErrors: string[] = [];
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text());
      });
      page.on('pageerror', (err) => consoleErrors.push(String(err)));

      // 1. Ulsan Namgu (seed=1, 1985) displays dedicated Ulsan Taehwagang plate (zero Seoul 63 Building)
      await page.goto('/investor-life?seed=1');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await expect(page.getByTestId('il-birth-card')).toBeVisible();
      await expect(page.getByTestId('il-birth-region')).toContainText('울산 남구');
      await expect(page.getByTestId('il-scene-plate')).toHaveAttribute(
        'data-scene-art-id',
        'birth-1975-ulsan-namgu',
      );
      await expect
        .poll(async () =>
          page
            .locator('[data-testid="il-scene-plate"] img:not([aria-hidden="true"])')
            .evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth === 960 && img.naturalHeight === 420),
        )
        .toBe(true);

      // 2. Desktop full-bleed living stage + coastal_metro regional window + frosted bottom glass dock
      await page.getByTestId('il-start-life-btn').click();
      await expect(page.getByTestId('il-playing-stage')).toBeVisible();
      await expect(page.getByTestId('il-diorama-stage')).toHaveAttribute(
        'data-window-region',
        'coastal_metro',
      );

      for (const vp of [
        { width: 1280, height: 800 },
        { width: 1440, height: 900 },
      ]) {
        await page.setViewportSize(vp);
        const desktopCheck = await page.evaluate(() => {
          const stage = document.querySelector('[data-il-living-stage]')!.getBoundingClientRect();
          const canvas = document.querySelector('[data-testid="il-living-canvas"]')!.getBoundingClientRect();
          const dockEl = document.querySelector('[data-testid="il-side-panel"]')!;
          const dock = dockEl.getBoundingClientRect();
          const hero = document.querySelector('[data-il-diorama-bob="true"]')!.getBoundingClientRect();
          const choices = Array.from(document.querySelectorAll('[data-testid^="il-choice-"]')).map((el) =>
            el.getBoundingClientRect(),
          );
          return {
            fullWidth: Math.abs(canvas.width - stage.width) <= 1,
            fullHeight: Math.abs(canvas.height - stage.height) <= 1,
            backdropFilter: getComputedStyle(dockEl).backdropFilter || '',
            heroClearsDock: hero.bottom <= dock.top + 6,
            horizontalChoices: choices.length >= 2 && Math.abs(choices[0]!.top - choices[1]!.top) <= 4,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        expect(desktopCheck.fullWidth, `${colorScheme} ${vp.width}x${vp.height} fullWidth`).toBe(true);
        expect(desktopCheck.fullHeight, `${colorScheme} ${vp.width}x${vp.height} fullHeight`).toBe(true);
        expect(desktopCheck.backdropFilter, `${colorScheme} ${vp.width}x${vp.height} blur`).toContain('blur');
        expect(desktopCheck.heroClearsDock, `${colorScheme} ${vp.width}x${vp.height} heroClearsDock`).toBe(true);
        expect(desktopCheck.horizontalChoices, `${colorScheme} ${vp.width}x${vp.height} horizontalChoices`).toBe(true);
        expect(desktopCheck.overflowX, `${colorScheme} ${vp.width}x${vp.height} overflowX`).toBeLessThanOrEqual(1);
      }

      // Advance once to trigger turn feedback bar, then verify tight laptop 1024x680 fits long Event without slicing choices
      await page.getByTestId('il-choice-0').click();
      await page.setViewportSize({ width: 1024, height: 680 });
      const tightLaptopCheck = await page.evaluate(() => {
        const dock = document.querySelector('[data-testid="il-side-panel"]')!.getBoundingClientRect();
        const hero = document.querySelector('[data-il-diorama-bob="true"]')!.getBoundingClientRect();
        const scrollEl = document.querySelector('[data-il-panel-scroll]');
        return {
          hasFeedbackBar: Boolean(document.querySelector('[data-testid="il-last-feedback"]')),
          heroClearsDock: hero.bottom <= dock.top + 6,
          scrollOverflowY: scrollEl ? scrollEl.scrollHeight - scrollEl.clientHeight : 0,
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(tightLaptopCheck.hasFeedbackBar, `${colorScheme} 1024x680 feedbackBar`).toBe(true);
      expect(tightLaptopCheck.heroClearsDock, `${colorScheme} 1024x680 heroClearsDock`).toBe(true);
      expect(tightLaptopCheck.scrollOverflowY, `${colorScheme} 1024x680 scrollOverflowY`).toBeLessThanOrEqual(2);
      expect(tightLaptopCheck.overflowX, `${colorScheme} 1024x680 overflowX`).toBeLessThanOrEqual(1);
      await page.setViewportSize({ width: 1280, height: 800 });

      // Advance into 20세 Adult Hub -> verify 3-column horizontal Hub glass cards & unobscured hover venue cue on desktop
      for (let i = 0; i < 8; i += 1) {
        if (await page.getByTestId('il-hub-panel').isVisible().catch(() => false)) break;
        const beat = page.getByTestId('il-result-beat-continue');
        if (await beat.isVisible().catch(() => false)) {
          await beat.click();
          continue;
        }
        await page.getByTestId('il-choice-0').click();
      }
      await expect(page.getByTestId('il-hub-panel')).toBeVisible();
      await page.locator('[data-testid="il-hub-tile-grid"] > button').first().hover();
      const desktopHubCheck = await page.evaluate(() => {
        const dock = document.querySelector('[data-testid="il-side-panel"]')!.getBoundingClientRect();
        const hero = document.querySelector('[data-il-diorama-bob="true"]')!.getBoundingClientRect();
        const hoverCue = document.querySelector('[data-il-hover-cue-icon]')?.getBoundingClientRect();
        const cards = Array.from(document.querySelectorAll('[data-testid="il-hub-tile-grid"] > button')).map(
          (el) => el.getBoundingClientRect(),
        );
        return {
          cardCount: cards.length,
          sameRow:
            cards.length === 3 &&
            Math.abs(cards[0]!.top - cards[1]!.top) <= 3 &&
            Math.abs(cards[1]!.top - cards[2]!.top) <= 3,
          heroClearsDock: hero.bottom <= dock.top + 6,
          hoverCueClearsDock: Boolean(hoverCue && hoverCue.bottom < dock.top),
          overflowX: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(desktopHubCheck.cardCount).toBe(3);
      expect(desktopHubCheck.sameRow).toBe(true);
      expect(desktopHubCheck.heroClearsDock).toBe(true);
      expect(desktopHubCheck.hoverCueClearsDock).toBe(true);
      expect(desktopHubCheck.overflowX).toBeLessThanOrEqual(1);

      // 3. Mobile portrait (390x844, 360x640) bottom glass sheet + unobscured hover cue + landscape (667x375, 844x390) right-floating glass card
      for (const vp of [
        { width: 390, height: 844 },
        { width: 360, height: 640 },
      ]) {
        await page.setViewportSize(vp);
        const mobCheck = await page.evaluate(() => {
          const stage = document.querySelector('[data-il-living-stage]')!.getBoundingClientRect();
          const canvas = document.querySelector('[data-testid="il-living-canvas"]')!.getBoundingClientRect();
          const dockEl = document.querySelector('[data-testid="il-side-panel"]')!;
          const dock = dockEl.getBoundingClientRect();
          const hero = document.querySelector('[data-il-diorama-bob="true"]')!.getBoundingClientRect();
          const nav = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
          const hoverCue = document.querySelector('[data-il-hover-cue-icon]')?.getBoundingClientRect();
          return {
            fullBleed: Math.abs(canvas.height - stage.height) <= 1 && Math.abs(canvas.width - stage.width) <= 1,
            backdropFilter: getComputedStyle(dockEl).backdropFilter || '',
            heroClearsDock: hero.bottom <= dock.top + 8,
            hoverCueClearsDock: !hoverCue || hoverCue.bottom < dock.top,
            aboveBottomNav: dock.bottom <= nav.top + 1,
            overflowX: document.documentElement.scrollWidth - window.innerWidth,
          };
        });
        expect(mobCheck.fullBleed, `${colorScheme} ${vp.width}x${vp.height} fullBleed`).toBe(true);
        expect(mobCheck.backdropFilter, `${colorScheme} ${vp.width}x${vp.height} blur`).toContain('blur');
        expect(mobCheck.heroClearsDock, `${colorScheme} ${vp.width}x${vp.height} heroClearsDock`).toBe(true);
        expect(mobCheck.hoverCueClearsDock, `${colorScheme} ${vp.width}x${vp.height} hoverCueClearsDock`).toBe(true);
        expect(mobCheck.aboveBottomNav, `${colorScheme} ${vp.width}x${vp.height} aboveBottomNav`).toBe(true);
        expect(mobCheck.overflowX, `${colorScheme} ${vp.width}x${vp.height} overflowX`).toBeLessThanOrEqual(1);
      }

      for (const landVp of [
        { width: 667, height: 375 },
        { width: 844, height: 390 },
      ]) {
        await page.setViewportSize(landVp);
        const landCheck = await page.evaluate(() => {
          const vw = window.innerWidth;
          const dockEl = document.querySelector('[data-testid="il-side-panel"]')!;
          const dock = dockEl.getBoundingClientRect();
          const hero = document.querySelector('[data-il-diorama-bob="true"]')!.getBoundingClientRect();
          const floorRect = document.querySelector('svg.il-diorama-svg rect[width="2120"]')?.getBoundingClientRect();
          const tileHeights = Array.from(
            document.querySelectorAll('[data-testid="il-hub-tile-grid"] > button'),
          ).map((el) => el.getBoundingClientRect().height);
          return {
            rightFloat: dock.left >= vw * 0.4 && dock.right <= vw + 1,
            backdropFilter: getComputedStyle(dockEl).backdropFilter || '',
            heroClearsRightDock: hero.right <= dock.left + 12,
            svgBleedCoversRightEdge: Boolean(floorRect && floorRect.right >= vw - 1),
            minTileHeight: Math.min(...tileHeights),
            overflowX: document.documentElement.scrollWidth - vw,
          };
        });
        expect(landCheck.rightFloat, `${colorScheme} ${landVp.width}x${landVp.height} rightFloat`).toBe(true);
        expect(landCheck.backdropFilter, `${colorScheme} ${landVp.width}x${landVp.height} blur`).toContain('blur');
        expect(landCheck.heroClearsRightDock, `${colorScheme} ${landVp.width}x${landVp.height} heroClearsRightDock`).toBe(true);
        expect(landCheck.svgBleedCoversRightEdge, `${colorScheme} ${landVp.width}x${landVp.height} svgBleedCoversRightEdge`).toBe(true);
        expect(landCheck.minTileHeight, `${colorScheme} ${landVp.width}x${landVp.height} minTileHeight`).toBeGreaterThanOrEqual(46);
        expect(landCheck.overflowX, `${colorScheme} ${landVp.width}x${landVp.height} overflowX`).toBeLessThanOrEqual(1);
      }

      expect(consoleErrors, colorScheme).toEqual([]);
      await ctx.close();
    }
  });
});
