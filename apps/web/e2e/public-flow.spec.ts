import { expect, test } from '@playwright/test';

test.describe('Public user flow — Editorial AdSense Pivot (Desktop & Mobile)', () => {
  test('Home 9-sector donut defaults to all-time, reconciles 100% with feed, preserves Option B legend & no public CMS link', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByTestId('signature-donut')).toBeVisible();
    await expect(page.getByTestId('unified-feed-list')).toBeVisible();

    // Public header & footer MUST NOT expose CMS links
    await expect(page.locator('header a[href^="/admin"]')).toHaveCount(0);
    await expect(page.locator('footer a[href^="/admin"]')).toHaveCount(0);
    await expect(page.locator('footer a[href="/about"]')).toBeVisible();
    await expect(page.locator('footer a[href="/privacy"]')).toBeVisible();

    // Default period is 'all' ('전체')
    await expect(page.locator('[data-period-btn="all"]')).toHaveAttribute('aria-pressed', 'true');
    // Option B legend zero-count divider is visible
    await expect(page.getByTestId('legend-zero-sectors')).toBeVisible();

    const centerTotal = Number(await page.getByTestId('donut-center-count').textContent());
    const visibleTotal = Number(await page.getByTestId('feed-visible-count').textContent());
    const renderedCards = await page.locator('[data-feed-card]').count();

    expect(centerTotal).toBe(6);
    expect(centerTotal).toBe(visibleTotal);
    expect(renderedCards).toBe(visibleTotal);

    // Click macro_shift legend item -> center count, visible count, and DOM card count MUST match
    const macroLegend = page.locator('[data-legend-sector="macro_shift"]');
    const expectedMacroCount = Number(await macroLegend.getAttribute('data-legend-count'));
    expect(expectedMacroCount).toBeGreaterThanOrEqual(1);
    await macroLegend.click();
    await expect(page.getByTestId('feed-visible-count')).toHaveText(String(expectedMacroCount));
    expect(await page.locator('[data-feed-card]').count()).toBe(expectedMacroCount);
    expect(page.url()).toContain('sector=macro_shift');
    await macroLegend.click(); // unselect

    // Filter by living thesis status 'wrong' ('빗나감(복기)')
    await page.locator('[data-thesis-filter="wrong"]').click();
    await expect(page.getByTestId('feed-visible-count')).toHaveText('1');
    await expect(page.locator('[data-feed-card]').first()).toContainText('복기');
    await page.locator('[data-thesis-filter="all"]').click();

    // Filter by GLOBAL market scope ('거시·글로벌')
    await page.locator('[data-market-filter="GLOBAL"]').click();
    await expect(page.getByTestId('feed-visible-count')).toHaveText('1');
    await page.locator('[data-market-filter="ALL"]').click();

    // Listed stock chip routes to /?q=... (filters in-page instead of /companies/... 404)
    const firstListedChip = page.locator('a[data-company-chip="listed_stock"]').first();
    await expect(firstListedChip).toHaveAttribute('href', /^\/\?q=/);
    await firstListedChip.click();
    expect(page.url()).toContain('?q=');

    // Contextual entity OpenAI is rendered non-clickable (span, not anchor)
    await page.getByLabel('피드 검색').fill('');
    await expect(page.locator('span[data-company-chip="contextual_entity"]').first()).toBeVisible();

    // Ads are hidden by default (zero empty boxes)
    expect(await page.locator('[data-ad-slot]').count()).toBe(0);

    // Dark mode toggle persists class on <html>
    await page.locator('#theme-toggle-btn').click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.locator('#theme-toggle-btn').click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    expect(consoleErrors).toEqual([]);
  });

  test('Integrated report detail renders table, bar/line charts, interactive ScenarioFlipCard, bias/checkpoints, follow-up timeline & Article JSON-LD (no legacy widgets)', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Stock-linked report with table, bar chart, scenario flip, bias/checkpoints, follow-up logs
    await page.goto('/briefings/dell-ai-server-margin-squeeze-memory-pricing-power');
    await expect(page.getByTestId('detail-thesis-status')).toContainText('적중·진행 중');
    await expect(page.getByTestId('scenario-flip-card')).toBeVisible();
    await expect(page.locator('[data-scenario-panel="base"]')).toBeVisible();
    await expect(page.locator('[data-scenario-panel="counter"]')).toBeHidden();

    // Click counter scenario tab -> flips cleanly
    await page.locator('[data-scenario-tab="counter"]').click();
    await expect(page.locator('[data-scenario-panel="counter"]')).toBeVisible();
    await expect(page.locator('[data-scenario-panel="base"]')).toBeHidden();

    await expect(page.getByTestId('bias-checkpoints-card')).toBeVisible();
    await expect(page.locator('.editorial-table-wrap table')).toBeVisible();
    await expect(page.locator('[data-editorial-chart="bar"]')).toBeVisible();
    await expect(page.getByTestId('followup-timeline')).toBeVisible();

    // Right TOC decodes HTML entities cleanly (no raw &#39; / &quot; / &amp;) and links to real heading IDs
    const tocNav = page.locator('nav[aria-label="본문 목차"]');
    await expect(tocNav).toBeVisible();
    const tocText = (await tocNav.textContent()) ?? '';
    expect(tocText).toContain("1. 왜 '델 마진 하락' 악재에서");
    expect(tocText).toContain("3. 세상의 방향성에 대한 내 관점: 조립보다 '병목'이");
    expect(tocText).not.toContain('&#39;');
    expect(tocText).not.toContain('&quot;');
    const firstTocHref = await tocNav.locator('a').first().getAttribute('href');
    expect(firstTocHref).toBeTruthy();
    expect(firstTocHref).not.toContain('39');
    await expect(page.locator(`.editorial-prose [id="${firstTocHref!.slice(1)}"]`)).toBeVisible();

    // Legacy mini-map & TradingView widgets MUST be hidden when feature toggles are OFF
    await expect(page.getByTestId('briefing-legacy-minimap')).toHaveCount(0);
    await expect(page.getByTestId('briefing-legacy-tradingview')).toHaveCount(0);

    // Stock tags route to /?q=... (no 404 links)
    await expect(page.locator('a[data-detail-company-chip="listed_stock"]').first()).toHaveAttribute(
      'href',
      /^\/\?q=/,
    );

    // Article JSON-LD present and valid
    const jsonLdRaw = await page.locator('script[type="application/ld+json"]').textContent();
    const jsonLd = JSON.parse(jsonLdRaw || '{}');
    expect(jsonLd['@type']).toBe('Article');
    expect(jsonLd.headline).toContain('델(Dell)');

    // 2. Macro essay with line chart, 0 stocks, empty source URL
    await page.goto('/briefings/world-direction-from-software-abundance-to-physical-bottleneck');
    await expect(page.locator('[data-editorial-chart="line"] svg')).toBeVisible();
    await expect(page.locator('[data-detail-company-chip]')).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test('Thin pages return 404 by default while /about, /privacy, /robots.txt, /sitemap.xml, /rss.xml work cleanly', async ({
    page,
    request,
  }) => {
    // Thin/disabled pages return HTTP 404 by default (AdSense thin-content protection)
    expect((await request.get('/map')).status()).toBe(404);
    expect((await request.get('/companies/kr/005930')).status()).toBe(404);
    expect((await request.get('/columns')).status()).toBe(404);
    expect((await request.get('/ads.txt')).status()).toBe(404);

    // Legacy direct column link stays 200 with noindex and clean decoded TOC anchors
    const legacyColRes = await page.goto('/columns/why-margin-pressure-reports-reveal-pricing-power');
    expect(legacyColRes?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    const colToc = page.locator('nav[aria-label="본문 목차"]');
    await expect(colToc).toBeVisible();
    await expect(colToc).toContainText('1. 시장은 1차 헤드라인에 먼저 반응한다');
    const firstColHref = await colToc.locator('a').first().getAttribute('href');
    expect(firstColHref).toBeTruthy();
    await expect(page.locator(`.editorial-prose [id="${firstColHref!.slice(1)}"]`)).toBeVisible();

    // /about and /privacy return 200
    const aboutRes = await page.goto('/about');
    expect(aboutRes?.status()).toBe(200);
    await expect(page.locator('main h1')).toContainText('사이트 안내');

    const privacyRes = await page.goto('/privacy');
    expect(privacyRes?.status()).toBe(200);
    await expect(page.locator('main h1')).toContainText('개인정보처리방침');

    // Removed admin routes return HTTP 404 directly
    expect((await request.get('/admin')).status()).toBe(404);
    expect((await request.get('/admin/drafts')).status()).toBe(404);
    expect((await request.get('/api/admin/texts')).status()).toBe(404);

    // Crawler endpoints
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsText = await robotsRes.text();
    expect(robotsText).toContain('Disallow: /api/');
    expect(robotsText).not.toContain('/admin/');

    const sitemapRes = await request.get('/sitemap.xml');
    expect(sitemapRes.status()).toBe(200);
    const sitemapText = await sitemapRes.text();
    expect(sitemapText).toContain('/about');
    expect(sitemapText).toContain('/briefings/dell-ai-server-margin-squeeze-memory-pricing-power');
    expect(sitemapText).not.toContain('/map</loc>');
    expect(sitemapText).not.toContain('/columns</loc>');

    const rssRes = await request.get('/rss.xml');
    expect(rssRes.status()).toBe(200);
    expect(await rssRes.text()).toContain('<rss version="2.0"');
  });

  test('Preserves Low-Fatigue Editorial tokens, 9-sector hexes, zero box-shadow, zero mono Hangul, and reduced motion', async ({
    page,
  }) => {
    await page.goto('/');

    const lightStyles = await page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const header = getComputedStyle(document.querySelector('header')!);
      const shadowEls: string[] = [];
      const monoKoreanEls: string[] = [];
      for (const el of document.querySelectorAll('*')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.boxShadow && style.boxShadow !== 'none') {
          shadowEls.push(`${el.tagName}:${style.boxShadow}`);
        }
        if (style.fontFamily.includes('JetBrains Mono')) {
          let directText = '';
          for (const node of el.childNodes) {
            if (node.nodeType === 3) directText += node.textContent || '';
          }
          if (/[가-힣]/.test(directText)) {
            monoKoreanEls.push(directText.trim());
          }
        }
      }
      return {
        bodyBg: body.backgroundColor,
        bodyColor: body.color,
        headerBackdrop: header.backdropFilter,
        shadowEls,
        monoKoreanEls,
      };
    });
    expect(lightStyles.bodyBg).toBe('rgb(250, 250, 251)'); // #FAFAFB
    expect(lightStyles.bodyColor).toBe('rgb(28, 33, 40)'); // #1C2128
    expect(lightStyles.headerBackdrop).toBe('none');
    expect(lightStyles.shadowEls).toEqual([]);
    expect(lightStyles.monoKoreanEls).toEqual([]);

    // 9-sector editorial palette reflected on donut slices (including macro_shift #8C5A3C)
    await expect(page.locator('[data-donut-slice="semiconductor_ai"]')).toHaveAttribute(
      'stroke',
      '#2B5CE6',
    );
    await expect(page.locator('[data-donut-slice="macro_shift"]')).toHaveAttribute(
      'stroke',
      '#8C5A3C',
    );

    // Detail page prose & charts also maintain zero mono Hangul and zero box-shadow
    await page.goto('/briefings/dell-ai-server-margin-squeeze-memory-pricing-power');
    const detailChecks = await page.evaluate(() => {
      const monoKorean: string[] = [];
      for (const el of document.querySelectorAll('*')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.fontFamily.includes('JetBrains Mono')) {
          let directText = '';
          for (const node of el.childNodes) {
            if (node.nodeType === 3) directText += node.textContent || '';
          }
          if (/[가-힣]/.test(directText)) {
            monoKorean.push(directText.trim());
          }
        }
      }
      return monoKorean;
    });
    expect(detailChecks).toEqual([]);

    // Reduced motion clamps transition durations to <= 1ms
    await page.goto('/');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const reducedDuration = await page
      .locator('[data-donut-slice="semiconductor_ai"]')
      .evaluate((el) => parseFloat(getComputedStyle(el).transitionDuration || '0'));
    expect(reducedDuration).toBeLessThanOrEqual(0.001);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });

  test('Places navigation tab bar as bottom fixed bar on mobile/narrow viewports and top sticky bar on wide desktop', async ({
    page,
  }) => {
    await page.goto('/');

    const viewport = page.viewportSize()!;
    const navBar = page.locator('header[data-site-nav]');
    await expect(navBar).toBeVisible();

    const inspectPlacement = async () => {
      return page.evaluate(() => {
        const el = document.querySelector('header[data-site-nav]')!;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const activeTab = el.querySelector<HTMLElement>('[data-nav-tab="home"]')!;
        const afterStyle = getComputedStyle(activeTab, '::after');
        return {
          position: style.position,
          top: rect.top,
          bottom: rect.bottom,
          height: rect.height,
          innerHeight: window.innerHeight,
          borderTopWidth: style.borderTopWidth,
          borderBottomWidth: style.borderBottomWidth,
          afterTop: afterStyle.top,
          afterBottom: afterStyle.bottom,
        };
      });
    };

    if (viewport.width < 1024) {
      // Mobile / narrow viewport: pinned at bottom, zero overlap over footer links when scrolled to end
      const mobileState = await inspectPlacement();
      expect(mobileState.position).toBe('fixed');
      expect(Math.abs(mobileState.bottom - mobileState.innerHeight)).toBeLessThanOrEqual(1);
      expect(mobileState.top).toBeGreaterThan(mobileState.innerHeight / 2);
      expect(mobileState.borderTopWidth).toBe('1px');
      expect(mobileState.borderBottomWidth).toBe('0px');
      expect(mobileState.afterTop).toBe('0px');
      await expect(page.locator('#global-header-search')).toBeHidden();

      // Scroll to very bottom -> footer links stay cleanly above the bottom nav bar
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const clearance = await page.evaluate(() => {
        const navRect = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
        const aboutRect = document.querySelector('footer a[href="/about"]')!.getBoundingClientRect();
        const privacyRect = document
          .querySelector('footer a[href="/privacy"]')!
          .getBoundingClientRect();
        return {
          navTop: navRect.top,
          aboutBottom: aboutRect.bottom,
          privacyBottom: privacyRect.bottom,
        };
      });
      expect(clearance.aboutBottom).toBeLessThanOrEqual(clearance.navTop);
      expect(clearance.privacyBottom).toBeLessThanOrEqual(clearance.navTop);

      // Mobile masthead: brand name & subtitle stack in 2 left-aligned rows with top-aligned logo on the left
      const brandGeom = await page.evaluate(() => {
        const brand = document.querySelector('a[data-masthead-brand]')!;
        const logo = brand.querySelector('svg')!.getBoundingClientRect();
        const name = brand.querySelector('span > span:nth-child(1)')!.getBoundingClientRect();
        const sub = brand.querySelector('span > span:nth-child(2)')!.getBoundingClientRect();
        return { logo, name, sub };
      });
      expect(brandGeom.logo.right).toBeLessThanOrEqual(brandGeom.name.left);
      expect(Math.abs(brandGeom.logo.top - brandGeom.name.top)).toBeLessThanOrEqual(2);
      expect(Math.abs(brandGeom.name.left - brandGeom.sub.left)).toBeLessThanOrEqual(1);
      expect(brandGeom.sub.top).toBeGreaterThanOrEqual(brandGeom.name.bottom - 1);
      await expect(page.locator('[data-masthead-description]')).toBeHidden();
    } else {
      // Wide desktop viewport: sticky top header
      const desktopState = await inspectPlacement();
      expect(desktopState.position).toBe('sticky');
      expect(desktopState.top).toBe(0);
      expect(desktopState.borderTopWidth).toBe('0px');
      expect(desktopState.borderBottomWidth).toBe('1px');
      expect(desktopState.afterBottom).toBe('0px');
      await expect(page.locator('#global-header-search')).toBeVisible();
      await expect(page.locator('[data-masthead-description]')).toBeVisible();

      // Resizing desktop window to narrow view (900px) switches nav bar to bottom fixed bar
      await page.setViewportSize({ width: 900, height: 760 });
      const narrowState = await inspectPlacement();
      expect(narrowState.position).toBe('fixed');
      expect(Math.abs(narrowState.bottom - narrowState.innerHeight)).toBeLessThanOrEqual(1);
      expect(narrowState.borderTopWidth).toBe('1px');
      expect(narrowState.borderBottomWidth).toBe('0px');
      expect(narrowState.afterTop).toBe('0px');
      await expect(page.locator('#global-header-search')).toBeHidden();
    }
  });

  test('Renders 4 market pulse indicators in home masthead (never in sticky nav bar, absent on non-home pages)', async ({
    page,
  }) => {
    const mockSnapshot = {
      items: [
        {
          id: 'sp500',
          label: 'S&P 500',
          value: 7404.2,
          change: 59.47,
          changePct: 0.81,
          valueDisplay: '7,404.20',
          changeDisplay: '+0.81%',
          direction: 'up',
          asOf: '2026-12-01T21:50:35.000Z',
          source: 'yahoo',
        },
        {
          id: 'kospi',
          label: 'KOSPI',
          value: 5284.58,
          change: -16.4,
          changePct: -0.31,
          valueDisplay: '5,284.58',
          changeDisplay: '-0.31%',
          direction: 'down',
          asOf: '2026-12-01T06:30:00.000Z',
          source: 'yahoo',
        },
        {
          id: 'usdkrw',
          label: '원/달러',
          value: 1327.3,
          change: 0,
          changePct: 0,
          valueDisplay: '1,327.3',
          changeDisplay: '0.00%',
          direction: 'flat',
          asOf: '2026-12-01T23:57:20.000Z',
          source: 'yahoo',
        },
        {
          id: 'us10y',
          label: '미 10년물',
          value: 5.054,
          change: 0.131,
          changePct: 2.66,
          valueDisplay: '5.05%',
          changeDisplay: '+13bp',
          direction: 'up',
          asOf: '2026-12-01T19:59:55.000Z',
          source: 'yahoo',
        },
      ],
      fetchedAt: new Date().toISOString(),
      stale: false,
    };

    await page.route('**/api/market-pulse', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockSnapshot),
      });
    });

    await page.goto('/');

    const strip = page.getByTestId('market-pulse-strip');
    await expect(strip).toBeVisible();
    await expect(strip.locator('[data-market-item]')).toHaveCount(4);

    // Must NEVER live inside the sticky navigation bar (<header data-site-nav>)
    await expect(page.locator('header[data-site-nav] [data-testid="market-pulse-strip"]')).toHaveCount(0);

    // Verify Korean financial color convention (up = crimson --semantic-pressure, down = cobalt --sector-cobalt)
    // and zero JetBrains Mono on Hangul labels
    const checks = await page.evaluate(() => {
      const upEl = document.querySelector('[data-market-item="sp500"] [data-market-direction="up"]')!;
      const downEl = document.querySelector('[data-market-item="kospi"] [data-market-direction="down"]')!;
      const krLabel = document.querySelector('[data-market-item="usdkrw"] > div:first-child')!;
      const stripEl = document.querySelector('[data-testid="market-pulse-strip"]')!;
      const navRect = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
      const stripRect = stripEl.getBoundingClientRect();
      const spRect = document.querySelector('[data-market-item="sp500"]')!.getBoundingClientRect();
      const fxRect = document.querySelector('[data-market-item="usdkrw"]')!.getBoundingClientRect();
      return {
        upColor: getComputedStyle(upEl).color,
        downColor: getComputedStyle(downEl).color,
        krLabelFont: getComputedStyle(krLabel).fontFamily,
        navRect,
        stripRect,
        spRect,
        fxRect,
      };
    });

    expect(checks.upColor).toBe('rgb(200, 62, 77)'); // #C83E4D
    expect(checks.downColor).toBe('rgb(43, 92, 230)'); // #2B5CE6
    expect(checks.krLabelFont).not.toContain('JetBrains Mono');

    const viewport = page.viewportSize()!;
    if (viewport.width < 640) {
      // Mobile: 2x2 grid (usdkrw starts row 2 below sp500)
      expect(checks.fxRect.top).toBeGreaterThanOrEqual(checks.spRect.bottom);
    } else if (viewport.width >= 1024) {
      // Desktop: all 4 items in a single row on right side of masthead, strictly below sticky top header
      expect(Math.abs(checks.fxRect.top - checks.spRect.top)).toBeLessThanOrEqual(2);
      expect(checks.stripRect.top).toBeGreaterThanOrEqual(checks.navRect.bottom);
    }

    // Non-home pages (e.g. /about) MUST NOT render market pulse strip
    await page.goto('/about');
    await expect(page.getByTestId('market-pulse-strip')).toHaveCount(0);
  });
});
