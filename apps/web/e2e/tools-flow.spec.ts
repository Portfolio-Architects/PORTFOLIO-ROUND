import { expect, test } from '@playwright/test';

test.describe('Phase 6 E2E: Gamified Tax & Account Calculators (/tools)', () => {
  test('Navigation tab, Home Layout A entry, /tools hub, /sitemap.xml & /privacy work cleanly', async ({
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

    // 3-tab navigation includes 계산기 (/tools)
    const toolsTab = page.locator('header[data-site-nav] a[data-nav-tab="tools"]');
    await expect(toolsTab).toBeVisible();
    await expect(toolsTab).toHaveAttribute('href', '/tools');

    // Home Layout A preserves dashboard and adds concise 2-calculator section below
    await expect(page.getByTestId('home-tools-section')).toBeVisible();
    await expect(page.getByTestId('home-tool-card-us-stock-tax')).toHaveAttribute(
      'href',
      '/tools/us-stock-tax',
    );
    await expect(page.getByTestId('home-tool-card-tax-saving-accounts')).toHaveAttribute(
      'href',
      '/tools/tax-saving-accounts',
    );

    // Navigate to /tools hub via nav tab
    await toolsTab.click();
    await expect(page).toHaveURL(/\/tools$/);
    await expect(page.locator('header[data-site-nav] a[data-nav-tab="tools"]')).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(page.getByTestId('hub-tools-progress')).toHaveCount(0);
    await expect(page.getByTestId('hub-open-us-stock-tax')).toBeVisible();
    await expect(page.getByTestId('hub-open-tax-saving-accounts')).toBeVisible();

    // Sitemap includes all 3 /tools URLs
    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain('/tools</loc>');
    expect(sitemapText).toContain('/tools/us-stock-tax</loc>');
    expect(sitemapText).toContain('/tools/tax-saving-accounts</loc>');

    // Privacy page discloses hashed anonymous ranking policy
    await page.goto('/privacy');
    await expect(page.locator('main')).toContainText('단방향 해시(SHA-256)');
    await expect(page.locator('main')).toContainText('원문 IP 주소는 서버에 전송하거나 저장하지 않습니다');

    expect(consoleErrors).toEqual([]);
  });

  test('Calculator 1 (/tools/us-stock-tax): Simple D->S upgrade, Spouse Gift 6억 cap, Precision non-netting, Guide & JSON-LD', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Track ranking GET requests to verify single band switch does not double-fetch
    const rankingGetUrls: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'GET' && req.url().includes('/api/tools/ranking')) {
        rankingGetUrls.push(req.url());
      }
    });

    await page.goto('/tools/us-stock-tax');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    // 3-step reading order: Step 1 (gain) -> Step 2 (base tax receipt) -> Step 3 (defense gauge & switches)
    const stepGainBox = await page.getByTestId('simple-step-gain').boundingBox();
    const stepBaseBox = await page.getByTestId('simple-step-base-tax').boundingBox();
    const stepDefenseBox = await page.getByTestId('simple-step-defense').boundingBox();
    expect(stepGainBox && stepBaseBox && stepDefenseBox).toBeTruthy();
    expect(stepGainBox!.y).toBeLessThan(stepBaseBox!.y);
    expect(stepBaseBox!.y).toBeLessThan(stepDefenseBox!.y);
    await expect(page.getByTestId('tax-defense-gauge')).toBeVisible();
    await expect(page.getByTestId('simple-step-defense')).toContainText(
      '내년 매도 계획 없을 때 2년치 공제 활용',
    );
    // TLH loss slider stays tucked inside the switch until toggled ON
    await expect(page.getByTestId('tlh-loss-editor')).toHaveCount(0);

    // Quick gain preset updates Step 1 input & Step 2 base tax immediately (stays in gain_10m_50m)
    await page.getByTestId('quick-gain-3000').click();
    await expect(page.getByTestId('simple-gain-input')).toHaveValue('3000');
    await expect(page.getByTestId('us-tax-naive')).toHaveText('605만 원');
    await page.getByTestId('quick-gain-1000').click();

    // Default state: 1,000만 gain, 500만 loss, strategies OFF -> 165만 원 payable, D grade
    await expect(page.getByTestId('us-tax-naive')).toHaveText('165만 원');
    await expect(page.getByTestId('us-tax-final')).toHaveText('165만 원');
    await expect(page.getByTestId('tool-headline-value')).toHaveText('165만 원');
    await expect(page.getByTestId('tool-grade-badge')).toHaveAttribute('data-grade', 'D');

    // Toggle 1 (TLH) expands inline loss editor + Toggle 2 (2-year split) -> 0원 payable, 165만 원 saved, S grade
    await page.getByTestId('toggle-tlh').click();
    await expect(page.getByTestId('tlh-loss-editor')).toBeVisible();
    await page.getByTestId('toggle-two-year-split').click();
    await expect(page.getByTestId('us-tax-final')).toHaveText('0원');
    await expect(page.getByTestId('us-tax-saved')).toHaveText('165만 원');
    await expect(page.getByTestId('tool-headline-value')).toHaveText('0원');
    await expect(page.getByTestId('tool-grade-badge')).toHaveAttribute('data-grade', 'S');

    // Large gain + Spouse gift (6억 cap) displays summary & expandable market value editor
    rankingGetUrls.length = 0;
    await page.getByTestId('simple-gain-input').fill('40000');
    await page.getByTestId('toggle-spouse-gift').click();
    await page.getByTestId('toggle-gift-value-editor').click();
    const giftInput = page.getByTestId('gift-market-value-input');
    await expect(giftInput).toBeVisible();
    // Verify real key-by-key typing works without snapping on the first digit (< grossGainMan)
    await giftInput.click();
    await giftInput.fill('');
    await giftInput.pressSequentially('120000');
    await expect(giftInput).toHaveValue('120000');
    await expect(page.getByTestId('spouse-gift-breakdown')).toBeVisible();
    // Band switch from gain_10m_50m -> gain_over_50m must trigger exactly 1 GET (never double-fetch)
    await expect.poll(() => rankingGetUrls.length).toBe(1);
    await page.waitForTimeout(250);
    expect(rankingGetUrls).toHaveLength(1);

    // Switch to Precision mode and confirm isolated account summaries & adding a lot
    await page.getByTestId('mode-precision-btn').click();
    await expect(page.getByTestId('precision-mode-panel')).toBeVisible();
    await expect(page.getByTestId('precision-summary-self_overseas')).toBeVisible();
    await expect(page.getByTestId('precision-summary-spouse_overseas')).toBeVisible();
    await expect(page.getByTestId('precision-summary-domestic_krw')).toContainText('세금 0원');
    // Default spouse lot (AAPL 40 shares * +$55 * FX > 100만) triggers spouse dependent note
    await expect(page.getByTestId('precision-spouse-dependent-note')).toBeVisible();

    const initialLots = await page.getByTestId('precision-lot-row').count();
    await page.getByTestId('add-lot-btn').click();
    await expect(page.getByTestId('precision-lot-row')).toHaveCount(initialLots + 1);

    // Simple mode: 100만 < netGain <= 250만 shows dependent deduction trap warning; <= 100만 hides it
    await page.getByTestId('mode-simple-btn').click();
    await page.getByTestId('simple-gain-input').fill('200');
    await page.getByTestId('toggle-tlh').click(); // turn OFF TLH
    await expect(page.getByTestId('us-tax-final')).toHaveText('0원');
    await expect(page.getByTestId('dependent-deduction-warning')).toBeVisible();
    await page.getByTestId('simple-gain-input').fill('90');
    await expect(page.getByTestId('dependent-deduction-warning')).toHaveCount(0);

    // Year-end settlement cutoff note uses plain Korean wording
    await expect(page.getByTestId('year-end-cutoff-note')).toContainText('새벽 장 마감 전');

    // Switch to Reverse sell-quantity mode (centered single-column, no right ToolResultPanel)
    await page.getByTestId('mode-reverse-btn').click();
    await expect(page.getByTestId('reverse-mode-panel')).toBeVisible();
    await expect(page.getByTestId('tool-result-panel')).toHaveCount(0);
    await expect(page.getByTestId('reverse-hero-verdict')).toContainText('양도세 0원');
    const basicSharesText = await page.getByTestId('reverse-target-shares').textContent();

    // Extra settings (owned shares & FX) stay collapsed by default and expand cleanly on demand
    await expect(page.getByTestId('reverse-extra-panel')).toHaveCount(0);
    await page.getByTestId('reverse-toggle-extra-btn').click();
    await expect(page.getByTestId('reverse-extra-panel')).toBeVisible();

    // Dependent 100만 limit shrinks allowed shares and hides the 250만 dependent warning
    await page.getByTestId('reverse-limit-dependent').click();
    await expect(page.getByTestId('reverse-dependent-warning')).toHaveCount(0);
    const depSharesText = await page.getByTestId('reverse-target-shares').textContent();
    expect(depSharesText).not.toBe(basicSharesText);

    // 2-situation switcher: clicking "손실 난 종목 팔기" immediately switches to loss-harvest shares
    await page.getByTestId('reverse-limit-basic').click();
    await page.getByTestId('reverse-intent-loss').click();
    await expect(page.getByTestId('reverse-hero-verdict')).toContainText('팔면');
    await expect(page.getByTestId('reverse-hero-verdict')).toContainText('절약');

    // Reverse share copy button works cleanly
    await page.getByTestId('reverse-copy-plan-btn').click();
    await expect(page.getByTestId('reverse-copy-plan-btn')).toContainText('복사됨');

    // Tier 2 guide renders table with zero raw ** or ==
    const guideText = (await page.getByTestId('tool-guide-section').textContent()) ?? '';
    expect(guideText.length).toBeGreaterThan(1500);
    expect(guideText).not.toContain('**');
    expect(guideText).not.toContain('==');
    await expect(page.locator('[data-testid="tool-guide-section"] table')).toBeVisible();

    // JSON-LD contains WebApplication + FAQPage
    const jsonLdRaw = await page.locator('script[type="application/ld+json"]').textContent();
    const jsonLd = JSON.parse(jsonLdRaw || '{}') as { '@graph'?: Array<{ '@type': string }> };
    const types = (jsonLd['@graph'] ?? []).map((n) => n['@type']);
    expect(types).toContain('WebApplication');
    expect(types).toContain('FAQPage');

    // Zero horizontal overflow & zero JetBrains Mono on Hangul
    const layoutChecks = await page.evaluate(() => {
      const overflowPx = document.documentElement.scrollWidth - window.innerWidth;
      const monoHangul: string[] = [];
      for (const el of document.querySelectorAll('*')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.fontFamily.includes('JetBrains Mono')) {
          let direct = '';
          for (const node of el.childNodes) {
            if (node.nodeType === 3) direct += node.textContent || '';
          }
          if (/[가-힣]/.test(direct)) monoHangul.push(direct.trim());
        }
      }
      return { overflowPx, monoHangul };
    });
    expect(layoutChecks.overflowPx).toBeLessThanOrEqual(2);
    expect(layoutChecks.monoHangul).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Calculator 2 (/tools/tax-saving-accounts): Presets, 3 salary brackets, early-cancel ISA reversal, Guide & JSON-LD', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const rankingGetUrls: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'GET' && req.url().includes('/api/tools/ranking')) {
        rankingGetUrls.push(req.url());
      }
    });

    await page.goto('/tools/tax-saving-accounts');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    // Result-first VS hero panel & ETF pair render immediately above the fold
    await expect(page.getByTestId('vs-hero-summary')).toBeVisible();
    await expect(page.getByTestId('vs-hero-verdict')).toContainText('더 유리');
    await expect(page.getByTestId('vs-hero-etf-pair')).toContainText('VOO');
    await expect(page.getByTestId('strategy-gap-chart')).toBeVisible();

    // Salary 3-tier tax rules switch cleanly
    await expect(page.getByTestId('active-tax-rule-summary')).toContainText('16.5%');
    await expect(page.getByTestId('active-tax-rule-summary')).toContainText('서민형');

    await page.getByTestId('salary-band_50m_55m').click();
    await expect(page.getByTestId('active-tax-rule-summary')).toContainText('16.5%');
    await expect(page.getByTestId('active-tax-rule-summary')).toContainText('일반형');

    await page.getByTestId('salary-over_55m').click();
    await expect(page.getByTestId('active-tax-rule-summary')).toContainText('13.2%');
    await expect(page.getByTestId('active-tax-rule-summary')).toContainText('일반형');

    // Preset switching updates simulation & representative ETF pair
    await page.getByTestId('preset-nasdaq100').click();
    await expect(page.getByTestId('vs-hero-etf-pair')).toContainText('QQQ');
    const normalComboNet = await page.getByTestId('strategy-net-combo_optimal').textContent();

    // Open collapsible advanced settings: early cancel (16.5%) with reinvest OFF reverses rank so ISA takes #1
    await page.getByTestId('toggle-advanced-settings').click();
    await expect(page.getByTestId('advanced-settings-panel')).toBeVisible();
    await page.getByTestId('toggle-reinvest-credit').uncheck({ force: true });
    await page.getByTestId('withdrawal-early-cancel').click();
    const earlyComboNet = await page.getByTestId('strategy-net-combo_optimal').textContent();
    expect(earlyComboNet).not.toBe(normalComboNet);
    await expect(page.getByTestId('strategy-row-isa_only')).toHaveAttribute('data-rank', '1');
    expect(rankingGetUrls).toHaveLength(0);

    // Tier 2 guide renders table with zero raw ** or ==
    const guideText = (await page.getByTestId('tool-guide-section').textContent()) ?? '';
    expect(guideText.length).toBeGreaterThan(1500);
    expect(guideText).not.toContain('**');
    expect(guideText).not.toContain('==');
    await expect(page.locator('[data-testid="tool-guide-section"] table')).toBeVisible();

    // JSON-LD contains WebApplication + FAQPage
    const jsonLdRaw = await page.locator('script[type="application/ld+json"]').textContent();
    const jsonLd = JSON.parse(jsonLdRaw || '{}') as { '@graph'?: Array<{ '@type': string }> };
    const types = (jsonLd['@graph'] ?? []).map((n) => n['@type']);
    expect(types).toContain('WebApplication');
    expect(types).toContain('FAQPage');

    expect(consoleErrors).toEqual([]);
  });

  test('Explicit 1-click anonymous ranking record, 2/2 badge completion, share text/PNG & API dedup guard', async ({
    page,
    request,
    baseURL,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Record Calculator 1 via UI
    await page.goto('/tools/us-stock-tax');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('toggle-tlh').click();
    await page.getByTestId('toggle-two-year-split').click();

    await page.getByTestId('record-ranking-btn').click();
    await expect(page.getByTestId('record-ranking-feedback')).toContainText('1회 기록');
    await expect(page.getByTestId('record-ranking-btn')).toBeDisabled();

    // Share text copy & PNG card generation
    await page.getByTestId('share-copy-text-btn').click();
    await expect(page.getByTestId('share-copy-text-btn')).toContainText('복사됨');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('share-download-png-btn').click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^round-us-stock-tax-s\.png$/);

    // 2. Calculator 2 (/tools/tax-saving-accounts) interaction updates localStorage progress & exposes clean next-calculator navigation
    await page.goto('/tools/tax-saving-accounts');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('preset-nasdaq100').click();
    const calc2Recorded = await page.evaluate(() => {
      const raw = window.localStorage.getItem('round-tools-progress-v1');
      return raw ? Boolean(JSON.parse(raw)['tax-saving-accounts']) : false;
    });
    expect(calc2Recorded).toBe(true);
    await expect(page.getByTestId('tool-next-challenge')).toBeVisible();

    // Verify /tools hub remains clean without 0/2 completion bar
    await page.goto('/tools');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('hub-tools-progress')).toHaveCount(0);

    // 3. Direct API checks (unique sessionId so repeated runs stay deterministic)
    const origin = baseURL ?? 'http://127.0.0.1:4322';
    const uniqueSession = `e2e-sess-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const firstPost = await request.post('/api/tools/ranking', {
      headers: { Origin: origin },
      data: {
        toolId: 'us-stock-tax',
        profileBand: 'gain_10m_50m',
        strategyCode: 'tlh_split',
        efficiencyBucket: 100,
        sessionId: uniqueSession,
      },
    });
    expect(firstPost.status()).toBe(201);

    // Same session duplicate -> 409
    const dupPost = await request.post('/api/tools/ranking', {
      headers: { Origin: origin },
      data: {
        toolId: 'us-stock-tax',
        profileBand: 'gain_10m_50m',
        strategyCode: 'tlh_split',
        efficiencyBucket: 100,
        sessionId: uniqueSession,
      },
    });
    expect(dupPost.status()).toBe(409);

    // Invalid consistency (none + efficiencyBucket > 0) -> 400
    const badCombo = await request.post('/api/tools/ranking', {
      headers: { Origin: origin },
      data: {
        toolId: 'us-stock-tax',
        profileBand: 'gain_10m_50m',
        strategyCode: 'none',
        efficiencyBucket: 50,
        sessionId: `${uniqueSession}-bad`,
      },
    });
    expect(badCombo.status()).toBe(400);

    // Cross-origin -> 403
    const badOrigin = await request.post('/api/tools/ranking', {
      headers: { Origin: 'https://evil.example.com' },
      data: {
        toolId: 'us-stock-tax',
        profileBand: 'gain_10m_50m',
        strategyCode: 'tlh_split',
        efficiencyBucket: 100,
        sessionId: `${uniqueSession}-cors`,
      },
    });
    expect(badOrigin.status()).toBe(403);

    expect(consoleErrors).toEqual([]);
  });

  test('375px mobile viewport and dark mode render cleanly across /tools routes with zero overflow or unauthorized shadows', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 375, height: 812 });

    for (const routePath of ['/tools', '/tools/us-stock-tax', '/tools/tax-saving-accounts']) {
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(routePath);
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

      const lightCheck = await page.evaluate(() => {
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

      expect(lightCheck.bodyBg).toBe('rgb(244, 242, 235)'); // #F4F2EB
      expect(lightCheck.overflowPx).toBeLessThanOrEqual(1);
      expect(lightCheck.unauthorizedShadows).toEqual([]);
      expect(lightCheck.monoHangul).toEqual([]);
      if (routePath === '/tools/us-stock-tax') {
        await expect(page.getByTestId('tool-strategy-ranking')).not.toContainText('실집계 전환');
        await page.getByTestId('mode-reverse-btn').click();
        await expect(page.getByTestId('reverse-mode-panel')).toBeVisible();
        const reverseOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(reverseOverflow).toBeLessThanOrEqual(1);
      }

      await page.emulateMedia({ colorScheme: 'dark' });
      await expect(page.locator('html')).toHaveClass(/dark/);
      const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(darkBg).toBe('rgb(20, 19, 18)');
    }

    await page.emulateMedia({ colorScheme: 'light' });
    expect(consoleErrors).toEqual([]);
  });

  test('Smooth Backspace, key-by-key decimal typing, slider/preset sync & blur clamping across numeric inputs', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Calculator 1 (/tools/us-stock-tax): Simple gain/loss + Precision lot decimal inputs
    await page.goto('/tools/us-stock-tax');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    const gainInput = page.getByTestId('simple-gain-input');
    const gainSlider = page.getByTestId('simple-gain-slider');
    await expect(gainInput).toHaveValue('1000');
    await gainInput.click();
    await gainInput.press('End');
    for (let i = 0; i < 4; i += 1) {
      await gainInput.press('Backspace');
    }
    // Must remain empty while editing (never snap back to "0")
    await expect(gainInput).toHaveValue('');
    await gainInput.pressSequentially('2500');
    await expect(gainInput).toHaveValue('2500');
    await expect(gainSlider).toHaveValue('2500');

    // Over-max clamps cleanly on blur; empty commits to "0" on blur
    await gainInput.fill('250000');
    await gainInput.blur();
    await expect(gainInput).toHaveValue('200000');

    await gainInput.fill('');
    await expect(gainInput).toHaveValue('');
    await gainInput.blur();
    await expect(gainInput).toHaveValue('0');

    // Slider change resyncs text draft
    await gainSlider.fill('1500');
    await expect(gainInput).toHaveValue('1500');

    // Full-width digits normalize cleanly
    await gainInput.fill('\uFF11\uFF0C\uFF12\uFF15\uFF10');
    await expect(gainInput).toHaveValue('1250');

    // Delayed ranking fetch abort back to current band must never leave "불러오는 중" stuck
    await gainInput.fill('1000');
    await expect.poll(async () => gainInput.inputValue()).toBe('1000');
    await page.waitForTimeout(250);
    await page.route('**/api/tools/ranking?tool=us-stock-tax&band=gain_under_10m*', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 350));
      await route.continue().catch(() => {});
    });
    await gainInput.click();
    await gainInput.press('End');
    await gainInput.press('Backspace'); // "100" -> gain_under_10m
    await expect(page.getByTestId('ranking-loading-indicator')).toBeVisible();
    await gainInput.pressSequentially('0'); // "1000" -> back to already-loaded gain_10m_50m
    await expect(page.getByTestId('ranking-loading-indicator')).toBeHidden();
    await page.unroute('**/api/tools/ranking?tool=us-stock-tax&band=gain_under_10m*');

    // Simple loss Backspace + key-by-key typing + slider sync + empty blur (expanded inside TLH switch)
    await page.getByTestId('toggle-tlh').click();
    await expect(page.getByTestId('tlh-loss-editor')).toBeVisible();
    const lossInput = page.getByTestId('simple-loss-input');
    const lossSlider = page.getByTestId('simple-loss-slider');
    await expect(lossInput).toHaveValue('500');
    await lossInput.click();
    await lossInput.press('End');
    for (let i = 0; i < 3; i += 1) {
      await lossInput.press('Backspace');
    }
    await expect(lossInput).toHaveValue('');
    await lossInput.pressSequentially('350');
    await expect(lossInput).toHaveValue('350');
    await expect(lossSlider).toHaveValue('350');
    await lossInput.fill('');
    await lossInput.blur();
    await expect(lossInput).toHaveValue('0');

    // Precision mode lot decimal inputs: buyPrice, currentPrice, sellShares
    await page.getByTestId('mode-precision-btn').click();
    await expect(page.getByTestId('precision-mode-panel')).toBeVisible();
    const firstLot = page.getByTestId('precision-lot-row').first();
    const buyPriceInput = firstLot.getByTestId('precision-lot-buy-price');
    const currentPriceInput = firstLot.getByTestId('precision-lot-current-price');
    const sellSharesInput = firstLot.getByTestId('precision-lot-sell-shares');

    // Backspace "95" -> "" -> type "102." -> verify dot stays -> "75" -> "102.75"
    await expect(buyPriceInput).toHaveValue('95');
    await buyPriceInput.click();
    await buyPriceInput.press('End');
    await buyPriceInput.press('Backspace');
    await buyPriceInput.press('Backspace');
    await expect(buyPriceInput).toHaveValue('');
    await buyPriceInput.pressSequentially('102.');
    await expect(buyPriceInput).toHaveValue('102.');
    await buyPriceInput.pressSequentially('75');
    await expect(buyPriceInput).toHaveValue('102.75');
    await buyPriceInput.blur();
    await expect(buyPriceInput).toHaveValue('102.75');

    // Backspace "145" -> "" -> type "155.5"
    await expect(currentPriceInput).toHaveValue('145');
    await currentPriceInput.click();
    await currentPriceInput.press('End');
    for (let i = 0; i < 3; i += 1) {
      await currentPriceInput.press('Backspace');
    }
    await expect(currentPriceInput).toHaveValue('');
    await currentPriceInput.pressSequentially('155.5');
    await expect(currentPriceInput).toHaveValue('155.5');
    await currentPriceInput.blur();
    await expect(currentPriceInput).toHaveValue('155.5');

    // Backspace "140" -> "" -> type "0.05" (intermediate "0." and "0.0" preserved) -> empty blur commits "0"
    await expect(sellSharesInput).toHaveValue('140');
    await sellSharesInput.click();
    await sellSharesInput.press('End');
    for (let i = 0; i < 3; i += 1) {
      await sellSharesInput.press('Backspace');
    }
    await expect(sellSharesInput).toHaveValue('');
    await sellSharesInput.pressSequentially('0.0');
    await expect(sellSharesInput).toHaveValue('0.0');
    await sellSharesInput.pressSequentially('5');
    await expect(sellSharesInput).toHaveValue('0.05');
    await sellSharesInput.blur();
    await expect(sellSharesInput).toHaveValue('0.05');

    await sellSharesInput.fill('');
    await expect(sellSharesInput).toHaveValue('');
    await sellSharesInput.blur();
    await expect(sellSharesInput).toHaveValue('0');

    // Precision FX input: Backspace to empty, typing "5000" clamps live preview to 3000 (not stuck at 500), blur commits "3000"
    const fxInput = page.getByTestId('precision-fx-input');
    const initialFx = await fxInput.inputValue();
    await sellSharesInput.fill('100');
    await sellSharesInput.blur();
    await fxInput.fill('500');
    await fxInput.blur();
    const pnlAt500 = await firstLot.textContent();
    await fxInput.click();
    await fxInput.press('End');
    for (let i = 0; i < 3; i += 1) {
      await fxInput.press('Backspace');
    }
    await expect(fxInput).toHaveValue('');
    await fxInput.pressSequentially('5000');
    await expect(fxInput).toHaveValue('5000');
    const pnlAt5000Live = await firstLot.textContent();
    expect(pnlAt5000Live).not.toBe(pnlAt500);
    await fxInput.blur();
    await expect(fxInput).toHaveValue('3000');
    const pnlAt3000 = await firstLot.textContent();
    expect(pnlAt5000Live).toBe(pnlAt3000);
    await fxInput.fill('');
    await fxInput.blur();
    await expect(fxInput).toHaveValue(initialFx);

    // 2. Calculator 2 (/tools/tax-saving-accounts): expand collapsible advanced settings for price-return & dividend-yield
    await page.goto('/tools/tax-saving-accounts');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await page.getByTestId('toggle-advanced-settings').click();
    await expect(page.getByTestId('advanced-settings-panel')).toBeVisible();

    const priceReturnInput = page.getByTestId('price-return-input');
    const dividendYieldInput = page.getByTestId('dividend-yield-input');

    // Backspace "7.5" -> "7." -> "7" -> "" -> type "8.4"
    await expect(priceReturnInput).toHaveValue('7.5');
    await priceReturnInput.click();
    await priceReturnInput.press('End');
    await priceReturnInput.press('Backspace');
    await expect(priceReturnInput).toHaveValue('7.');
    await priceReturnInput.press('Backspace');
    await priceReturnInput.press('Backspace');
    await expect(priceReturnInput).toHaveValue('');
    await priceReturnInput.pressSequentially('8.');
    await expect(priceReturnInput).toHaveValue('8.');
    await priceReturnInput.pressSequentially('4');
    await expect(priceReturnInput).toHaveValue('8.4');
    await priceReturnInput.blur();
    await expect(priceReturnInput).toHaveValue('8.4');

    // Over-max clamps on blur to 20; empty commits to 0
    await priceReturnInput.fill('35');
    await priceReturnInput.blur();
    await expect(priceReturnInput).toHaveValue('20');
    await priceReturnInput.fill('');
    await priceReturnInput.blur();
    await expect(priceReturnInput).toHaveValue('0');

    // Backspace "1.3" -> "" -> type "0.5" -> over-max clamps to 10
    await expect(dividendYieldInput).toHaveValue('1.3');
    await dividendYieldInput.click();
    await dividendYieldInput.press('End');
    for (let i = 0; i < 3; i += 1) {
      await dividendYieldInput.press('Backspace');
    }
    await expect(dividendYieldInput).toHaveValue('');
    await dividendYieldInput.pressSequentially('0.5');
    await expect(dividendYieldInput).toHaveValue('0.5');
    await dividendYieldInput.blur();
    await expect(dividendYieldInput).toHaveValue('0.5');
    await dividendYieldInput.fill('18');
    await dividendYieldInput.blur();
    await expect(dividendYieldInput).toHaveValue('10');

    // Preset click resynchronizes both decimal drafts
    await page.getByTestId('preset-nasdaq100').click();
    await expect(priceReturnInput).toHaveValue('9.8');
    await expect(dividendYieldInput).toHaveValue('0.7');

    expect(consoleErrors).toEqual([]);
  });

  test('Calculator 2 localStorage progress records consistently without bogus transient grade on backspace', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const resetAndVisitAccounts = async () => {
      await page.goto('/tools/tax-saving-accounts');
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await page.evaluate(() => window.localStorage.removeItem('round-tools-progress-v1'));
      await page.reload();
      await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
      await expect(page.getByTestId('tool-next-challenge')).toBeVisible();
    };

    // Clearing price-return-input to "" mid-edit must NOT record a bogus transient 0% "S" grade
    await resetAndVisitAccounts();
    await page.getByTestId('toggle-advanced-settings').click();
    await expect(page.getByTestId('advanced-settings-panel')).toBeVisible();
    await page.getByTestId('toggle-reinvest-credit').uncheck({ force: true });
    await page.getByTestId('withdrawal-early-cancel').click();
    await page.getByTestId('strategy-row-direct_only').click();
    const divInput = page.getByTestId('dividend-yield-input');
    await divInput.fill('0');
    await divInput.blur();
    await page.evaluate(() => window.localStorage.removeItem('round-tools-progress-v1'));
    await page.getByTestId('strategy-row-direct_only').click();
    const gradeBeforeBackspace = await page.evaluate(() => {
      const raw = window.localStorage.getItem('round-tools-progress-v1');
      return raw ? JSON.parse(raw)['tax-saving-accounts']?.bestGrade : null;
    });
    expect(gradeBeforeBackspace).toBe('D');

    const retInput = page.getByTestId('price-return-input');
    await retInput.click();
    await retInput.press('End');
    for (let i = 0; i < 3; i += 1) {
      await retInput.press('Backspace');
    }
    await expect(retInput).toHaveValue('');
    await retInput.pressSequentially('8.4');
    await retInput.blur();
    const gradeAfterBackspace = await page.evaluate(() => {
      const raw = window.localStorage.getItem('round-tools-progress-v1');
      return raw ? JSON.parse(raw)['tax-saving-accounts']?.bestGrade : null;
    });
    expect(gradeAfterBackspace).toBe('D');

    expect(consoleErrors).toEqual([]);
  });

  test('Mobile 360x640 polish: untruncated salary selector, full-fit 3-col tax table, >=24px help buttons & research tab fade', async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 360, height: 640 },
      colorScheme: 'dark',
    });
    const page = await context.newPage();
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. /tools/tax-saving-accounts: 5,000~5,500만 salary button never truncates at 360px
    await page.goto('/tools/tax-saving-accounts');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    const salaryMetrics = await page.evaluate(() => {
      const btn = document.querySelector('[data-testid="salary-band_50m_55m"]') as HTMLElement | null;
      return {
        horizOverflow: document.documentElement.scrollWidth - window.innerWidth,
        isDark: document.documentElement.classList.contains('dark'),
        btnScrollW: btn?.scrollWidth ?? 0,
        btnClientW: btn?.clientWidth ?? 0,
      };
    });
    expect(salaryMetrics.horizOverflow).toBeLessThanOrEqual(1);
    expect(salaryMetrics.isDark).toBe(true);
    expect(salaryMetrics.btnClientW).toBeGreaterThan(0);
    expect(salaryMetrics.btnScrollW).toBeLessThanOrEqual(salaryMetrics.btnClientW + 1);

    // 2. /tools/us-stock-tax: 3-col guide table fits 360px without horizontal clip & help '?' buttons >= 24px
    await page.goto('/tools/us-stock-tax');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    const taxMobileMetrics = await page.evaluate(() => {
      const tableWrap = document.querySelector('.editorial-table-wrap') as HTMLElement | null;
      const table = tableWrap?.querySelector('table') as HTMLElement | null;
      const helpBtns = Array.from(document.querySelectorAll('button')).filter(
        (b) => (b.textContent ?? '').trim() === '?',
      );
      return {
        horizOverflow: document.documentElement.scrollWidth - window.innerWidth,
        tableScrollW: table?.scrollWidth ?? 0,
        wrapClientW: tableWrap?.clientWidth ?? 0,
        helpBtnCount: helpBtns.length,
        minHelpSize: Math.min(
          ...helpBtns.map((b) => {
            const r = b.getBoundingClientRect();
            return Math.min(r.width, r.height);
          }),
        ),
      };
    });
    expect(taxMobileMetrics.horizOverflow).toBeLessThanOrEqual(1);
    expect(taxMobileMetrics.wrapClientW).toBeGreaterThan(0);
    expect(taxMobileMetrics.tableScrollW).toBeLessThanOrEqual(taxMobileMetrics.wrapClientW + 2);
    expect(taxMobileMetrics.helpBtnCount).toBeGreaterThanOrEqual(3);
    expect(taxMobileMetrics.minHelpSize).toBeGreaterThanOrEqual(24);

    // 3. /research: mobile category tab bar keeps 0 page overflow and applies soft right-edge fade mask
    await page.goto('/research');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    const researchMetrics = await page.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="리서치 주제 분류"]') as HTMLElement | null;
      const cs = nav ? getComputedStyle(nav) : null;
      return {
        horizOverflow: document.documentElement.scrollWidth - window.innerWidth,
        mask: cs ? `${cs.maskImage} ${cs.webkitMaskImage}` : '',
      };
    });
    expect(researchMetrics.horizOverflow).toBeLessThanOrEqual(1);
    expect(researchMetrics.mask).toContain('linear-gradient');

    expect(consoleErrors).toEqual([]);
    await context.close();
  });
});
