import { expect, test } from '@playwright/test';

test.describe('Public user flow — Editorial AdSense Pivot (Desktop & Mobile)', () => {
  test('Home 9-sector donut defaults to all-time, reconciles 100% with feed, preserves Option B legend & no public CMS link', async ({
    page,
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
    await page.route('**/api/sector-trend', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ dates: [], series: [], benchmark: null, fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );
    const mockXlfHoldings = [
      ['BRK-B', '버크셔', 'Berkshire Hathaway', 1_050_000_000_000, 1.1],
      ['JPM', 'JP모건', 'JPMorgan Chase', 690_000_000_000, 0.9],
      ['V', '비자', 'Visa', 610_000_000_000, 0.5],
      ['MA', '마스터카드', 'Mastercard', 480_000_000_000, 0.4],
      ['BAC', 'BOA', 'Bank of America', 350_000_000_000, -0.3],
      ['WFC', '웰스파고', 'Wells Fargo', 240_000_000_000, 0.2],
      ['GS', '골드만삭스', 'Goldman Sachs', 190_000_000_000, 1.4],
      ['MS', '모건스탠리', 'Morgan Stanley', 180_000_000_000, 0.6],
      ['C', '씨티그룹', 'Citigroup', 140_000_000_000, -0.5],
    ].map(([ticker, label, nameEn, marketCap, ret]) => {
      const pct = Number(ret);
      const dir = pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat';
      const display = `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`;
      const metric = { returnPct: pct, returnDisplay: display, direction: dir };
      return {
        ticker,
        label,
        shortLabel: label,
        legendLabel: label,
        nameEn,
        tvSymbol: `NYSE:${ticker}`,
        marketCap,
        marketCapDisplay: `$${Math.round(Number(marketCap) / 1e9)}B`,
        marketCapSharePct: 11.1,
        periods: { '1d': metric, '1w': metric, '1m': metric },
        valuation: { trailingPe: 15, forwardPe: 14, trailingPeDisplay: '15.0배', forwardPeDisplay: '14.0배' },
      };
    });
    await page.route('**/api/sector-holdings**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sectorTicker: 'XLF',
          sectorLabel: '금융',
          sectorCode: 'macro_shift',
          items: mockXlfHoldings,
          summary: {
            '1d': { avgReturnPct: 0.48, avgReturnDisplay: '+0.48%', direction: 'up', upCount: 7, downCount: 2, flatCount: 0, topGainerTicker: 'GS', topLoserTicker: 'C' },
            '1w': { avgReturnPct: 0.48, avgReturnDisplay: '+0.48%', direction: 'up', upCount: 7, downCount: 2, flatCount: 0, topGainerTicker: 'GS', topLoserTicker: 'C' },
            '1m': { avgReturnPct: 0.48, avgReturnDisplay: '+0.48%', direction: 'up', upCount: 7, downCount: 2, flatCount: 0, topGainerTicker: 'GS', topLoserTicker: 'C' },
          },
          valuationSummary: { avgTrailingPe: 15, avgTrailingPeDisplay: '15.0배', avgForwardPe: 14, avgForwardPeDisplay: '14.0배', lowestPeTicker: 'C', highestPeTicker: 'V', belowAvgCount: 4, aboveAvgCount: 5 },
          totalMarketCap: 3_930_000_000_000,
          totalMarketCapDisplay: '$3.93T',
          fetchedAt: new Date().toISOString(),
          stale: false,
        }),
      }),
    );
    await page.goto('/');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('signature-donut')).toBeVisible();
    await expect(page.getByTestId('unified-feed-list')).toBeVisible();

    // Public header & footer MUST NOT expose CMS links; skip link & preconnects exist
    await expect(page.locator('header a[href^="/admin"]')).toHaveCount(0);
    await expect(page.locator('footer a[href^="/admin"]')).toHaveCount(0);
    await expect(page.locator('footer a[href="/about"]')).toBeVisible();
    await expect(page.locator('footer a[href="/privacy"]')).toBeVisible();
    await expect(page.locator('a[href="#main-content"]')).toHaveText('본문 바로가기');
    await expect(page.locator('main#main-content')).toHaveAttribute('tabindex', '-1');
    await expect(page.locator('link[rel="preconnect"][href="https://cdn.jsdelivr.net"]')).toHaveCount(1);
    await expect(page.locator('link[rel="preconnect"][href="https://fonts.googleapis.com"]')).toHaveCount(1);
    await expect(page.locator('link[rel="preconnect"][href="https://fonts.gstatic.com"]')).toHaveCount(1);

    // Search input keyboard focus outline renders visibly (solid 2px, not cancelled by focus:outline-none)
    const isDesktop = (page.viewportSize()?.width ?? 1280) >= 1024;
    if (isDesktop) {
      await page.locator('header[data-site-nav] a[data-nav-tab="life"]').focus();
      await page.keyboard.press('Tab');
      const searchOutline = await page.locator('#global-header-search').evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          isActive: document.activeElement === el,
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
        };
      });
      expect(searchOutline).toEqual({
        isActive: true,
        outlineStyle: 'solid',
        outlineWidth: '2px',
      });
    } else {
      await page.locator('#mobile-search-toggle').click();
      await expect(page.locator('#mobile-header-search')).toBeVisible();
      await page.locator('#mobile-search-drawer button[type="submit"]').focus();
      await page.keyboard.press('Shift+Tab');
      const mobileSearchOutline = await page.locator('#mobile-header-search').evaluate((el) => {
        const cs = getComputedStyle(el);
        return {
          isActive: document.activeElement === el,
          outlineStyle: cs.outlineStyle,
          outlineWidth: cs.outlineWidth,
        };
      });
      expect(mobileSearchOutline).toEqual({
        isActive: true,
        outlineStyle: 'solid',
        outlineWidth: '2px',
      });
      await page.locator('#mobile-search-close').click();
    }

    // Keyboard Tab onto a sector bubble reveals its dedicated SVG focus ring
    await page.locator('[data-period-btn="1m"]').focus();
    let focusedBubbleRingOpacity = '0';
    for (let step = 0; step < 12; step += 1) {
      await page.keyboard.press('Tab');
      const isBubble = await page.evaluate(() =>
        Boolean(document.activeElement?.classList.contains('sector-bubble-group')),
      );
      if (isBubble) {
        await expect
          .poll(() =>
            page.evaluate(() => {
              const ring = document.activeElement?.querySelector('.sector-bubble-focus-ring');
              return ring ? Number.parseFloat(getComputedStyle(ring).opacity) : 0;
            }),
          )
          .toBeGreaterThan(0.95);
        focusedBubbleRingOpacity = '1';
        break;
      }
    }
    expect(focusedBubbleRingOpacity).toBe('1');

    // Default market period is '1d' ('1일')
    await expect(page.locator('[data-period-btn="1d"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-donut-ticker]')).toHaveCount(9);

    // Unfiltered home caps initial feed to 3 items and offers load-more + /research archive link
    const initialVisible = Number(await page.getByTestId('feed-visible-count').textContent());
    expect(initialVisible).toBe(3);
    expect(await page.locator('[data-feed-card]').count()).toBe(3);
    const initialCountSummary =
      (await page.getByTestId('feed-visible-count').locator('..').textContent()) ?? '';
    const totalFeedMatch = initialCountSummary.match(/\/\s*(\d+)건/);
    expect(totalFeedMatch).not.toBeNull();
    const totalFeedCount = Number(totalFeedMatch![1]);
    expect(totalFeedCount).toBeGreaterThanOrEqual(6);
    await expect(page.getByTestId('home-feed-archive-link')).toHaveAttribute('href', '/research');

    const loadMoreBtn = page.getByTestId('home-feed-load-more');
    await expect(loadMoreBtn).toBeVisible();
    await loadMoreBtn.click();

    const expandedVisible = Number(await page.getByTestId('feed-visible-count').textContent());
    expect(expandedVisible).toBe(6);
    expect(await page.locator('[data-feed-card]').count()).toBe(6);

    let expectedVisible = 6;
    while (expectedVisible < totalFeedCount) {
      await expect(loadMoreBtn).toBeVisible();
      await loadMoreBtn.click();
      expectedVisible = Math.min(totalFeedCount, expectedVisible + 3);
      await expect(page.getByTestId('feed-visible-count')).toHaveText(String(expectedVisible));
      expect(await page.locator('[data-feed-card]').count()).toBe(expectedVisible);
    }
    await expect(loadMoreBtn).toHaveCount(0);

    // Click macro_shift bubble -> drills into XLF constituent heatmap AND filters feed to macro_shift
    const macroBubble = page.locator('[data-donut-slice="macro_shift"]').first();
    const expectedMacroCount = Number(await macroBubble.getAttribute('data-sector-count'));
    expect(expectedMacroCount).toBeGreaterThanOrEqual(1);
    await macroBubble.click();
    await expect(page.getByTestId('sector-drilldown-back')).toBeVisible();
    await expect(page.locator('[data-holding-ticker]')).toHaveCount(9);
    await expect(page.getByTestId('feed-visible-count')).toHaveText(String(expectedMacroCount));
    expect(await page.locator('[data-feed-card]').count()).toBe(expectedMacroCount);
    expect(page.url()).toContain('sector=macro_shift');
    await page.getByTestId('sector-drilldown-back').click(); // return to 9-sector map
    await expect(page.locator('[data-donut-ticker]')).toHaveCount(9);

    // Default unfiltered home highlights the first/pinned report as a featured lead card
    await expect(page.locator('[data-feed-card][data-featured-card="true"]')).toHaveCount(1);
    await expect(page.locator('[data-market-filter]')).toHaveCount(0);
    await expect(page.locator('[data-thesis-filter]')).toHaveCount(0);

    // Listed stock chip routes to /companies/<market>/<ticker> (TradingView chart detail with noindex, follow)
    const firstListedChip = page.locator('a[data-company-chip="listed_stock"]').first();
    await expect(firstListedChip).toHaveAttribute('href', /^\/companies\/(kr|us|global)\//);

    // Unified search: desktop uses synced #global-header-search in top bar, mobile uses masthead top-right quick search toggle + drawer
    await expect(page.getByLabel('피드 검색')).toHaveCount(0);
    const viewport = page.viewportSize()!;
    if (viewport.width >= 1024) {
      await expect(page.locator('#global-header-search')).toBeVisible();
      await expect(page.locator('#mobile-search-toggle')).toBeHidden();
      await page.locator('#global-header-search').fill('메모리');
      await expect(page.locator('[data-feed-card]').first()).toBeVisible();
      await page.locator('#global-header-search').fill('');
    } else {
      await expect(page.locator('section[data-site-masthead] #mobile-search-toggle')).toBeVisible();
      await expect(page.locator('header[data-site-nav] #mobile-search-toggle')).toHaveCount(0);
      await page.locator('#mobile-search-toggle').click();
      await expect(page.locator('#mobile-search-drawer')).toBeVisible();
      await page.locator('#mobile-header-search').fill('');
      await page.locator('#mobile-search-close').click();
      await expect(page.locator('#mobile-search-drawer')).toBeHidden();
    }

    // Contextual entity OpenAI is rendered non-clickable (span, not anchor)
    await expect(page.locator('span[data-company-chip="contextual_entity"]').first()).toBeVisible();

    // Ads are hidden by default (zero empty boxes)
    expect(await page.locator('[data-ad-slot]').count()).toBe(0);

    // Theme behavior: desktop toggles via button; mobile hides toggle button and auto-follows OS preference
    if ((page.viewportSize()?.width ?? 1280) >= 1024) {
      await expect(page.locator('#theme-toggle-btn')).toBeVisible();
      await page.locator('#theme-toggle-btn').click();
      await expect(page.locator('html')).toHaveClass(/dark/);
      await page.locator('#theme-toggle-btn').click();
      await expect(page.locator('html')).not.toHaveClass(/dark/);
    } else {
      await expect(page.locator('#theme-toggle-btn')).toBeHidden();
      await page.emulateMedia({ colorScheme: 'dark' });
      await expect(page.locator('html')).toHaveClass(/dark/);
      await page.emulateMedia({ colorScheme: 'light' });
      await expect(page.locator('html')).not.toHaveClass(/dark/);
    }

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
    await expect(page.getByTestId('scenario-comparison-visual')).toBeVisible();
    await expect(page.locator('[data-scenario-panel="base"]')).toBeVisible();
    await expect(page.locator('[data-scenario-panel="counter"]')).toBeVisible();

    await expect(page.getByTestId('bias-checkpoints-card')).toBeVisible();
    await expect(page.locator('.editorial-table-wrap table')).toBeVisible();
    await expect(page.locator('[data-editorial-chart="bar"]')).toBeVisible();
    await expect(page.getByTestId('followup-timeline')).toBeVisible();
    await expect(page.getByTestId('reading-progress-fill')).toBeAttached();
    await expect(page.getByTestId('copy-link-btn')).toBeVisible();

    // Hybrid reading order (document-relative coordinates):
    // 3-step summary (+ mobile TOC on < lg) sit ABOVE prose body; verification deck sits BELOW prose body
    const hybridOrder = await page.evaluate(() => {
      const y = window.scrollY;
      const threeStep = document.querySelector('[data-testid="three-step-summary"]')!;
      const mobileToc = document.querySelector('[data-testid="mobile-toc"]');
      const prose = document.querySelector('[data-testid="briefing-prose-body"]')!;
      const deck = document.querySelector('[data-testid="verification-deck"]')!;
      return {
        threeStepTop: threeStep.getBoundingClientRect().top + y,
        mobileTocTop: mobileToc ? mobileToc.getBoundingClientRect().top + y : null,
        proseTop: prose.getBoundingClientRect().top + y,
        proseBottom: prose.getBoundingClientRect().bottom + y,
        deckTop: deck.getBoundingClientRect().top + y,
      };
    });
    expect(hybridOrder.threeStepTop).toBeLessThan(hybridOrder.proseTop);
    expect(hybridOrder.deckTop).toBeGreaterThanOrEqual(hybridOrder.proseBottom - 2);

    // Copy link button switches to '복사됨' feedback
    await page.getByTestId('copy-link-btn').click();
    await expect(page.getByTestId('copy-link-btn')).toContainText('복사됨');

    // TOC decodes HTML entities cleanly (desktop sticky right card vs mobile collapsible top TOC above prose)
    const viewport = page.viewportSize()!;
    let tocNav = page.locator('nav[aria-label="본문 목차"]');
    if (viewport.width < 1024) {
      const mobileToc = page.getByTestId('mobile-toc');
      await expect(mobileToc).toBeVisible();
      await expect(mobileToc).not.toHaveAttribute('open', '');
      expect(hybridOrder.mobileTocTop).not.toBeNull();
      expect(hybridOrder.mobileTocTop!).toBeLessThan(hybridOrder.proseTop);
      await mobileToc.locator('summary').click();
      await expect(mobileToc).toHaveAttribute('open', '');
      tocNav = page.locator('nav[aria-label="모바일 본문 목차"]');
    }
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
    if (viewport.width < 1024) {
      await tocNav.locator('a').first().click();
      await expect(page.getByTestId('mobile-toc')).not.toHaveAttribute('open', '');
    }

    // Legacy mini-map stays hidden when enable_map is OFF; TradingView company charts & links are enabled
    await expect(page.getByTestId('briefing-legacy-minimap')).toHaveCount(0);
    await expect(page.getByTestId('briefing-legacy-tradingview')).toBeVisible();

    // Stock tags route to /companies/<market>/<ticker>
    await expect(page.locator('a[data-detail-company-chip="listed_stock"]').first()).toHaveAttribute(
      'href',
      /^\/companies\/(kr|us|global)\//,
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
    // Disabled thin pages return HTTP 404 by default; company detail pages stay 200 with noindex, follow
    expect((await request.get('/map')).status()).toBe(404);
    expect((await request.get('/columns')).status()).toBe(404);
    expect((await request.get('/ads.txt')).status()).toBe(404);

    const companyRes = await page.goto('/companies/kr/005930');
    expect(companyRes?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
    await expect(page.getByTestId('stock-rsi-chart')).toBeVisible();

    // Legacy direct column link stays 200 with noindex and clean decoded TOC anchors
    const legacyColRes = await page.goto('/columns/why-margin-pressure-reports-reveal-pricing-power');
    expect(legacyColRes?.status()).toBe(200);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
    const colViewport = page.viewportSize()!;
    let colToc = page.locator('nav[aria-label="본문 목차"]');
    if (colViewport.width < 1024) {
      const mobileColToc = page.getByTestId('mobile-toc');
      await expect(mobileColToc).not.toHaveAttribute('open', '');
      await mobileColToc.locator('summary').click();
      await expect(mobileColToc).toHaveAttribute('open', '');
      colToc = page.locator('nav[aria-label="모바일 본문 목차"]');
    }
    await expect(colToc).toBeVisible();
    await expect(colToc).toContainText('1. 시장은 1차 헤드라인에 먼저 반응한다');
    const firstColHref = await colToc.locator('a').first().getAttribute('href');
    expect(firstColHref).toBeTruthy();
    await expect(page.locator(`.editorial-prose [id="${firstColHref!.slice(1)}"]`)).toBeVisible();

    // /about and /privacy return 200 with global security headers from SSR middleware
    const aboutRes = await page.goto('/about');
    expect(aboutRes?.status()).toBe(200);
    const aboutHeaders = aboutRes!.headers();
    expect(aboutHeaders['x-content-type-options']).toBe('nosniff');
    expect(aboutHeaders['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(aboutHeaders['permissions-policy']).toContain('camera=()');
    expect(aboutHeaders['x-frame-options']).toBe('SAMEORIGIN');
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

  test('Preserves Warm Editorial tokens (Light & Dark), 3-tier elevation, 9-sector hexes, zero mono Hangul, and reduced motion', async ({
    page,
  }) => {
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
    await page.route('**/api/sector-trend', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ dates: [], series: [], benchmark: null, fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );
    await page.goto('/');

    const lightStyles = await page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const header = getComputedStyle(document.querySelector('header')!);
      const unauthorizedShadowEls: string[] = [];
      const monoKoreanEls: string[] = [];
      for (const el of document.querySelectorAll('*')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.boxShadow && style.boxShadow !== 'none') {
          const isAllowedAnchor =
            el.classList.contains('round-anchor-card') || el.classList.contains('editorial-chart');
          if (!isAllowedAnchor) {
            unauthorizedShadowEls.push(`${el.tagName}.${el.className}:${style.boxShadow}`);
          }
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
        unauthorizedShadowEls,
        monoKoreanEls,
      };
    });
    expect(lightStyles.bodyBg).toBe('rgb(244, 242, 235)'); // #F4F2EB
    expect(lightStyles.bodyColor).toBe('rgb(20, 20, 19)'); // #141413
    expect(lightStyles.headerBackdrop).toBe('none');
    expect(lightStyles.unauthorizedShadowEls).toEqual([]);
    expect(lightStyles.monoKoreanEls).toEqual([]);

    // Dark mode switches cleanly to warm charcoal (#141312) and warm off-white ink (#EDEBE6)
    const isDesktopViewport = (page.viewportSize()?.width ?? 1280) >= 1024;
    if (isDesktopViewport) {
      await page.locator('#theme-toggle-btn').click();
    } else {
      await expect(page.locator('#theme-toggle-btn')).toBeHidden();
      await page.emulateMedia({ colorScheme: 'dark' });
    }
    await expect(page.locator('html')).toHaveClass(/dark/);
    const darkStyles = await page.evaluate(() => {
      const body = getComputedStyle(document.body);
      const html = getComputedStyle(document.documentElement);
      return {
        bodyBg: body.backgroundColor,
        bodyColor: body.color,
        colorScheme: html.colorScheme,
      };
    });
    expect(darkStyles.bodyBg).toBe('rgb(20, 19, 18)'); // #141312
    expect(darkStyles.bodyColor).toBe('rgb(237, 235, 230)'); // #EDEBE6
    expect(darkStyles.colorScheme).toBe('dark');
    if (isDesktopViewport) {
      await page.locator('#theme-toggle-btn').click();
    } else {
      await page.emulateMedia({ colorScheme: 'light' });
    }
    await expect(page.locator('html')).not.toHaveClass(/dark/);

    // Editorial palette CSS tokens + bubble map slices
    const sectorTokens = await page.evaluate(() => {
      const rootStyle = getComputedStyle(document.documentElement);
      return {
        cobalt: rootStyle.getPropertyValue('--sector-cobalt').trim().toUpperCase(),
        coral: rootStyle.getPropertyValue('--brand-coral').trim().toUpperCase(),
        hmUp3: rootStyle.getPropertyValue('--hm-up3-bg').trim().toUpperCase(),
        hmDn3: rootStyle.getPropertyValue('--hm-dn3-bg').trim().toUpperCase(),
      };
    });
    expect(sectorTokens.cobalt).toBe('#2B5CE6');
    expect(sectorTokens.coral).toBe('#D96B4F');
    expect(sectorTokens.hmUp3).toBe('#C83E4D');
    expect(sectorTokens.hmDn3).toBe('#2B5CE6');
    await expect(page.locator('[data-donut-slice="semiconductor_ai"]')).toHaveAttribute(
      'data-donut-ticker',
      'XLK',
    );
    await expect(page.locator('[data-donut-slice="macro_shift"]')).toHaveAttribute(
      'data-donut-ticker',
      'XLF',
    );
    await expect(page.locator('[data-donut-slice="semiconductor_ai"] circle').first()).toBeVisible();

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
    await page.route('**/api/sector-trend', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ dates: [], series: [], benchmark: null, fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );
    await page.goto('/');

    const viewport = page.viewportSize()!;
    const navBar = page.locator('header[data-site-nav]');
    await expect(navBar).toBeVisible();

    const inspectPlacement = async () => {
      return page.evaluate(() => {
        const el = document.querySelector('header[data-site-nav]')!;
        const dock = el.querySelector<HTMLElement>('[data-site-nav-dock]')!;
        const rect = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const dockStyle = getComputedStyle(dock);
        const activeTab = el.querySelector<HTMLElement>('[data-nav-tab="home"]')!;
        const activeStyle = getComputedStyle(activeTab);
        const afterStyle = getComputedStyle(activeTab, '::after');
        const tabRects = Array.from(el.querySelectorAll<HTMLElement>('[data-nav-tab]')).map((tab) =>
          tab.getBoundingClientRect(),
        );
        const tabWidths = tabRects.map((r) => r.width);
        const tabGaps = tabRects.slice(1).map((r, i) => r.left - tabRects[i]!.right);
        return {
          position: style.position,
          top: rect.top,
          bottom: rect.bottom,
          height: rect.height,
          innerHeight: window.innerHeight,
          borderTopWidth: style.borderTopWidth,
          borderBottomWidth: style.borderBottomWidth,
          dockBorderRadius: Number.parseFloat(dockStyle.borderTopLeftRadius),
          dockBorderTopWidth: dockStyle.borderTopWidth,
          dockBorderBottomWidth: dockStyle.borderBottomWidth,
          activeBg: activeStyle.backgroundColor,
          afterWidth: afterStyle.width,
          afterHeight: afterStyle.height,
          afterBottom: afterStyle.bottom,
          tabWidthSpread: Math.max(...tabWidths) - Math.min(...tabWidths),
          tabGapSpread: tabGaps.length > 1 ? Math.max(...tabGaps) - Math.min(...tabGaps) : 0,
        };
      });
    };

    if (viewport.width < 1024) {
      // Mobile / narrow viewport: 1px hairline top-bordered equal-width bottom bar with hairline icons & 2px coral active top bar
      const mobileState = await inspectPlacement();
      expect(mobileState.position).toBe('fixed');
      expect(Math.abs(mobileState.bottom - mobileState.innerHeight)).toBeLessThanOrEqual(1);
      expect(mobileState.top).toBeGreaterThan(mobileState.innerHeight / 2);
      expect(mobileState.borderTopWidth).toBe('1px');
      expect(mobileState.borderBottomWidth).toBe('0px');
      expect(mobileState.dockBorderRadius).toBe(0);
      expect(mobileState.dockBorderTopWidth).toBe('0px');
      expect(mobileState.dockBorderBottomWidth).toBe('0px');
      expect(mobileState.activeBg).toBe('rgba(0, 0, 0, 0)');
      expect(mobileState.afterHeight).toBe('2px');
      expect(mobileState.tabWidthSpread).toBeLessThanOrEqual(1);
      expect(mobileState.tabGapSpread).toBeLessThanOrEqual(1);
      await expect(page.locator('#global-header-search')).toBeHidden();
      await expect(page.locator('#mobile-theme-toggle-btn')).toBeVisible();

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

      // Mobile masthead: brand name & subtitle stack cleanly beside logo on the left
      const brandGeom = await page.evaluate(() => {
        const brand = document.querySelector('[data-masthead-brand]')!;
        const logo = brand.querySelector('svg')!.getBoundingClientRect();
        const name = brand.querySelector('[data-masthead-title]')!.getBoundingClientRect();
        const sub = brand.querySelector('[data-masthead-subtitle]')!.getBoundingClientRect();
        return { logo, name, sub };
      });
      expect(brandGeom.logo.right).toBeLessThanOrEqual(brandGeom.name.left + 1);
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

      // Desktop masthead height parity: section pages stay compact & consistent across lg & xl viewports
      const measureMastheadHeight = () =>
        page
          .locator('section[data-site-masthead]')
          .evaluate((el) => el.getBoundingClientRect().height);
      const originalDesktopVp = page.viewportSize()!;
      for (const width of [originalDesktopVp.width, 1024]) {
        await page.setViewportSize({ width, height: originalDesktopVp.height });
        await page.goto('/');
        const homeMastheadHeight = await measureMastheadHeight();
        for (const sectionPath of ['/investor-life', '/tools', '/tools/us-stock-tax', '/research']) {
          await page.goto(sectionPath);
          const sectionMastheadHeight = await measureMastheadHeight();
          expect(
            Math.abs(sectionMastheadHeight - homeMastheadHeight),
            `Masthead height mismatch at width=${width}px (${sectionPath}: ${sectionMastheadHeight}px vs /: ${homeMastheadHeight}px)`,
          ).toBeLessThanOrEqual(30);
        }
      }
      await page.setViewportSize(originalDesktopVp);
      await page.goto('/');

      // Resizing desktop window to narrow view (900px) switches nav bar to 1px top-bordered bottom bar
      await page.setViewportSize({ width: 900, height: 760 });
      const narrowState = await inspectPlacement();
      expect(narrowState.position).toBe('fixed');
      expect(Math.abs(narrowState.bottom - narrowState.innerHeight)).toBeLessThanOrEqual(1);
      expect(narrowState.borderTopWidth).toBe('1px');
      expect(narrowState.borderBottomWidth).toBe('0px');
      expect(narrowState.dockBorderRadius).toBe(0);
      expect(narrowState.dockBorderTopWidth).toBe('0px');
      expect(narrowState.dockBorderBottomWidth).toBe('0px');
      expect(narrowState.activeBg).toBe('rgba(0, 0, 0, 0)');
      expect(narrowState.afterHeight).toBe('2px');
      expect(narrowState.tabWidthSpread).toBeLessThanOrEqual(1);
      expect(narrowState.tabGapSpread).toBeLessThanOrEqual(1);
      await expect(page.locator('#global-header-search')).toBeHidden();
    }
  });

  test('Renders 4 market pulse indicators consistently inside site masthead across all pages (never in sticky nav bar)', async ({
    page,
    context,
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

    // Force SSR market-pulse-strip to refresh from mocked 4-item /api/market-pulse deterministically regardless of local D1 cache or PWA SW
    const targetPaths = new Set(['/', '/about', '/tools']);
    await context.route(
      (url) => targetPaths.has(url.pathname),
      async (route) => {
        const req = route.request();
        const accept = req.headers()['accept'] ?? '';
        if (req.resourceType() !== 'document' && !accept.includes('text/html')) {
          await route.fallback();
          return;
        }
        const response = await route.fetch();
        const html = (await response.text()).replace(
          'data-pulse-stale="false"',
          'data-pulse-stale="true"',
        );
        await route.fulfill({ response, body: html });
      },
    );

    await page.route('**/api/sector-flow', (route) => route.abort());
    await page.route('**/api/sector-trend', (route) => route.abort());
    await page.route('**/api/market-pulse', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockSnapshot),
      });
    });

    await page.goto('/');

    const strip = page.locator('section[data-site-masthead] [data-testid="market-pulse-strip"]');
    await expect(strip).toBeVisible();
    await expect(strip.locator('[data-market-item]')).toHaveCount(4);
    await expect(strip.locator('[data-market-item="sp500"] [data-market-direction="up"]')).toBeVisible();
    await expect(strip.locator('[data-market-item="kospi"] [data-market-direction="down"]')).toBeVisible();

    // Must NEVER live inside the sticky navigation bar (<header data-site-nav>)
    await expect(page.locator('header[data-site-nav] [data-testid="market-pulse-strip"]')).toHaveCount(0);

    // Verify Korean financial color convention (up = crimson --semantic-pressure, down = cobalt --sector-cobalt)
    // and zero JetBrains Mono on Hangul labels, plus sticky masthead on mobile/narrow and static on desktop
    const checks = await page.evaluate(() => {
      const upEl = document.querySelector('[data-market-item="sp500"] [data-market-direction="up"]')!;
      const downEl = document.querySelector('[data-market-item="kospi"] [data-market-direction="down"]')!;
      const krLabel = document.querySelector('[data-market-item="usdkrw"] [data-market-label]')!;
      const stripEl = document.querySelector('[data-testid="market-pulse-strip"]')!;
      const mastheadEl = document.querySelector('section[data-site-masthead]')!;
      const mastheadStyle = getComputedStyle(mastheadEl);
      const mastheadRect = mastheadEl.getBoundingClientRect();
      const brandRect = document.querySelector('[data-masthead-brand]')!.getBoundingClientRect();
      const navRect = document.querySelector('header[data-site-nav]')!.getBoundingClientRect();
      const stripRect = stripEl.getBoundingClientRect();
      const spRect = document.querySelector('[data-market-item="sp500"]')!.getBoundingClientRect();
      const fxRect = document.querySelector('[data-market-item="usdkrw"]')!.getBoundingClientRect();
      return {
        upColor: getComputedStyle(upEl).color,
        downColor: getComputedStyle(downEl).color,
        krLabelFont: getComputedStyle(krLabel).fontFamily,
        mastheadPosition: mastheadStyle.position,
        mastheadTop: mastheadRect.top,
        mastheadHeight: mastheadRect.height,
        mastheadRect,
        brandRect,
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
      // Mobile: compact sticky masthead (brand row + 1-row market pulse strip <= 96px)
      expect(checks.mastheadPosition).toBe('sticky');
      expect(checks.mastheadTop).toBe(0);
      expect(checks.mastheadHeight).toBeLessThanOrEqual(96);
      expect(checks.stripRect.top).toBeGreaterThanOrEqual(checks.mastheadRect.top);
      expect(checks.stripRect.bottom).toBeLessThanOrEqual(checks.mastheadRect.bottom + 2);
      expect(Math.abs(checks.fxRect.top - checks.spRect.top)).toBeLessThanOrEqual(4);

      // 360px narrow mobile audit: brand, search & theme toggle never overlap and nav fits 4 tabs cleanly
      await page.setViewportSize({ width: 360, height: 640 });
      const narrowMasthead = await page.evaluate(() => {
        const brand = document.querySelector('[data-masthead-brand]')!.getBoundingClientRect();
        const searchBtn = document.getElementById('mobile-search-toggle')!.getBoundingClientRect();
        const themeBtn = document.getElementById('mobile-theme-toggle-btn')!.getBoundingClientRect();
        const nav = document.querySelector('header[data-site-nav] nav')!;
        return {
          brandRight: brand.right,
          searchLeft: searchBtn.left,
          searchRight: searchBtn.right,
          searchWidth: searchBtn.width,
          searchHeight: searchBtn.height,
          themeLeft: themeBtn.left,
          themeWidth: themeBtn.width,
          themeHeight: themeBtn.height,
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          navOverflow: nav.scrollWidth - nav.clientWidth,
        };
      });
      expect(narrowMasthead.brandRight).toBeLessThanOrEqual(narrowMasthead.searchLeft + 1);
      expect(narrowMasthead.searchRight).toBeLessThanOrEqual(narrowMasthead.themeLeft + 1);
      expect(narrowMasthead.searchWidth).toBeGreaterThanOrEqual(40);
      expect(narrowMasthead.searchHeight).toBeGreaterThanOrEqual(40);
      expect(narrowMasthead.themeWidth).toBeGreaterThanOrEqual(40);
      expect(narrowMasthead.themeHeight).toBeGreaterThanOrEqual(40);
      expect(narrowMasthead.docOverflow).toBeLessThanOrEqual(1);
      expect(narrowMasthead.navOverflow).toBeLessThanOrEqual(1);

      // Mobile manual dark mode toggle works and persists across reloads
      const wasDark = await page.evaluate(() => document.documentElement.classList.contains('dark'));
      await page.locator('#mobile-theme-toggle-btn').click();
      const afterToggle = await page.evaluate(() => document.documentElement.classList.contains('dark'));
      expect(afterToggle).toBe(!wasDark);
      await page.locator('#mobile-theme-toggle-btn').click();
      await page.evaluate(() => window.localStorage.removeItem('sor-theme'));
      await page.setViewportSize(viewport);
    } else if (viewport.width >= 1024) {
      // Desktop: non-sticky masthead below sticky top nav bar, right-aligned MarketPulseStrip inside masthead
      expect(checks.mastheadPosition).toBe('static');
      expect(Math.abs(checks.fxRect.top - checks.spRect.top)).toBeLessThanOrEqual(4);
      expect(checks.stripRect.top).toBeGreaterThanOrEqual(checks.navRect.bottom);
      expect(checks.stripRect.top).toBeGreaterThanOrEqual(checks.mastheadRect.top);
      expect(checks.stripRect.bottom).toBeLessThanOrEqual(checks.mastheadRect.bottom + 2);
      expect(checks.stripRect.left).toBeGreaterThanOrEqual(checks.brandRect.right - 2);
    }

    // Marquee keyboard pause/resume via Enter & Space genuinely toggles animation-play-state and paused indicator
    const marquee = page.getByTestId('market-pulse-marquee');
    const track = marquee.locator('.market-marquee-track');
    await expect(marquee).toHaveAttribute('aria-pressed', 'false');
    await marquee.focus();
    const marqueeFocused = await marquee.evaluate((el) => ({
      isActive: document.activeElement === el,
      maskImage: getComputedStyle(el).maskImage,
    }));
    expect(marqueeFocused.isActive).toBe(true);
    expect(marqueeFocused.maskImage).toBe('none');
    await expect(track).toHaveCSS('animation-play-state', 'running');
    await expect(page.getByTestId('market-pulse-paused-indicator')).toHaveCount(0);
    await page.keyboard.press('Enter');
    await expect(marquee).toHaveAttribute('aria-pressed', 'true');
    await expect(track).toHaveAttribute('data-paused', 'true');
    await expect(track).toHaveCSS('animation-play-state', 'paused');
    await expect(page.getByTestId('market-pulse-paused-indicator')).toBeVisible();
    await page.keyboard.press('Space');
    await expect(marquee).toHaveAttribute('aria-pressed', 'false');
    await expect(track).toHaveAttribute('data-paused', 'false');
    await expect(track).toHaveCSS('animation-play-state', 'running');
    await expect(page.getByTestId('market-pulse-paused-indicator')).toHaveCount(0);

    // Non-home pages (/about, /tools) consistently render market pulse strip inside site masthead
    for (const pagePath of ['/about', '/tools']) {
      await page.goto(pagePath);
      const pageStrip = page.locator('section[data-site-masthead] [data-testid="market-pulse-strip"]');
      await expect(pageStrip).toBeVisible();
      await expect(pageStrip.locator('[data-market-item]')).toHaveCount(4);
      await expect(page.locator('header[data-site-nav] [data-testid="market-pulse-strip"]')).toHaveCount(0);
    }
  });

  test('Renders live 9-sector SPDR dollar-volume donut ranked descending with 1d/1w/1m tabs, total dollar volume center, and zero 2x2 mini-rings', async ({
    page,
  }) => {
    const mockSectorFlow = {
      items: [
        {
          ticker: 'XLK',
          label: '기술·반도체',
          colorHex: '#2B5CE6',
          sectorCode: 'semiconductor_ai',
          price: 165.54,
          priceDisplay: '165.54',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: 2.08, returnDisplay: '+2.08%', direction: 'up', dollarVolume: 2_760_000_000, dollarVolumeDisplay: '$2.76B', sharePct: 18.2, shareDeltaPp: 2.8 },
            '1w': { returnPct: 5.4, returnDisplay: '+5.40%', direction: 'up', dollarVolume: 14_200_000_000, dollarVolumeDisplay: '$14.2B', sharePct: 19.1, shareDeltaPp: 1.9 },
            '1m': { returnPct: 3.1, returnDisplay: '+3.10%', direction: 'up', dollarVolume: 56_000_000_000, dollarVolumeDisplay: '$56.0B', sharePct: 18.5, shareDeltaPp: 1.8 },
          },
          valuation: { forwardPe: 18.18, forwardPeDisplay: '18.2배', trailingPe: 25.46, trailingPeDisplay: '25.5배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
        {
          ticker: 'XLV',
          label: '바이오·헬스',
          colorHex: '#1E8A7A',
          sectorCode: 'bio_health',
          price: 180.79,
          priceDisplay: '180.79',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: -0.49, returnDisplay: '-0.49%', direction: 'down', dollarVolume: 2_370_000_000, dollarVolumeDisplay: '$2.37B', sharePct: 15.6, shareDeltaPp: -2.1 },
            '1w': { returnPct: 1.8, returnDisplay: '+1.80%', direction: 'up', dollarVolume: 15_100_000_000, dollarVolumeDisplay: '$15.1B', sharePct: 20.3, shareDeltaPp: 3.4 },
            '1m': { returnPct: -0.85, returnDisplay: '-0.85%', direction: 'down', dollarVolume: 48_000_000_000, dollarVolumeDisplay: '$48.0B', sharePct: 15.9, shareDeltaPp: -0.3 },
          },
          valuation: { forwardPe: 20.96, forwardPeDisplay: '21.0배', trailingPe: 30.41, trailingPeDisplay: '30.4배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
        {
          ticker: 'XLF',
          label: '금융',
          colorHex: '#8C5A3C',
          sectorCode: 'macro_shift',
          price: 56.84,
          priceDisplay: '56.84',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: 0.54, returnDisplay: '+0.54%', direction: 'up', dollarVolume: 2_360_000_000, dollarVolumeDisplay: '$2.36B', sharePct: 15.5 },
            '1w': { returnPct: 2.1, returnDisplay: '+2.10%', direction: 'up', dollarVolume: 11_000_000_000, dollarVolumeDisplay: '$11.0B', sharePct: 14.8 },
            '1m': { returnPct: 1.5, returnDisplay: '+1.50%', direction: 'up', dollarVolume: 45_000_000_000, dollarVolumeDisplay: '$45.0B', sharePct: 14.9 },
          },
          valuation: { forwardPe: 14.65, forwardPeDisplay: '14.7배', trailingPe: 15.41, trailingPeDisplay: '15.4배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
        {
          ticker: 'XLE',
          label: '에너지',
          colorHex: '#C87D18',
          sectorCode: 'power_energy',
          price: 63.09,
          priceDisplay: '63.09',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: -0.31, returnDisplay: '-0.31%', direction: 'down', dollarVolume: 2_280_000_000, dollarVolumeDisplay: '$2.28B', sharePct: 15.0, shareDeltaPp: 3.2 },
            '1w': { returnPct: 1.2, returnDisplay: '+1.20%', direction: 'up', dollarVolume: 10_500_000_000, dollarVolumeDisplay: '$10.5B', sharePct: 14.1, shareDeltaPp: -2.4 },
            '1m': { returnPct: 0.9, returnDisplay: '+0.90%', direction: 'up', dollarVolume: 42_000_000_000, dollarVolumeDisplay: '$42.0B', sharePct: 13.9, shareDeltaPp: 0.5 },
          },
          valuation: { forwardPe: 9.99, forwardPeDisplay: '10.0배', trailingPe: 12.94, trailingPeDisplay: '12.9배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
        {
          ticker: 'XLI',
          label: '산업·방산',
          colorHex: '#475569',
          sectorCode: 'defense_shipbuilding',
          price: 170.02,
          priceDisplay: '170.02',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: 0.84, returnDisplay: '+0.84%', direction: 'up', dollarVolume: 1_620_000_000, dollarVolumeDisplay: '$1.62B', sharePct: 10.7 },
            '1w': { returnPct: 3.1, returnDisplay: '+3.10%', direction: 'up', dollarVolume: 7_900_000_000, dollarVolumeDisplay: '$7.90B', sharePct: 10.6 },
            '1m': { returnPct: 2.2, returnDisplay: '+2.20%', direction: 'up', dollarVolume: 33_000_000_000, dollarVolumeDisplay: '$33.0B', sharePct: 10.9 },
          },
          valuation: { forwardPe: 22.91, forwardPeDisplay: '22.9배', trailingPe: 25.81, trailingPeDisplay: '25.8배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
        {
          ticker: 'XLY',
          label: '경기소비',
          colorHex: '#C95248',
          sectorCode: 'consumer_platform',
          price: 121.41,
          priceDisplay: '121.41',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: 0.27, returnDisplay: '+0.27%', direction: 'up', dollarVolume: 1_230_000_000, dollarVolumeDisplay: '$1.23B', sharePct: 8.1 },
            '1w': { returnPct: 4.0, returnDisplay: '+4.00%', direction: 'up', dollarVolume: 5_800_000_000, dollarVolumeDisplay: '$5.80B', sharePct: 7.8 },
            '1m': { returnPct: 4.26, returnDisplay: '+4.26%', direction: 'up', dollarVolume: 26_000_000_000, dollarVolumeDisplay: '$26.0B', sharePct: 8.6 },
          },
          valuation: { forwardPe: 22.5, forwardPeDisplay: '22.5배', trailingPe: 24.12, trailingPeDisplay: '24.1배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
        {
          ticker: 'XLU',
          label: '전력·유틸',
          colorHex: '#2A8C58',
          sectorCode: 'power_energy',
          price: 43.89,
          priceDisplay: '43.89',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: -0.39, returnDisplay: '-0.39%', direction: 'down', dollarVolume: 1_080_000_000, dollarVolumeDisplay: '$1.08B', sharePct: 7.1 },
            '1w': { returnPct: 1.5, returnDisplay: '+1.50%', direction: 'up', dollarVolume: 4_600_000_000, dollarVolumeDisplay: '$4.60B', sharePct: 6.2 },
            '1m': { returnPct: 0.3, returnDisplay: '+0.30%', direction: 'up', dollarVolume: 21_000_000_000, dollarVolumeDisplay: '$21.0B', sharePct: 6.9 },
          },
          valuation: { forwardPe: 17.49, forwardPeDisplay: '17.5배', trailingPe: 17.77, trailingPeDisplay: '17.8배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
        {
          ticker: 'XLC',
          label: '플랫폼·통신',
          colorHex: '#6B58B8',
          sectorCode: 'consumer_platform',
          price: 110.89,
          priceDisplay: '110.89',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: 1.12, returnDisplay: '+1.12%', direction: 'up', dollarVolume: 849_000_000, dollarVolumeDisplay: '$849M', sharePct: 5.6 },
            '1w': { returnPct: 2.9, returnDisplay: '+2.90%', direction: 'up', dollarVolume: 3_200_000_000, dollarVolumeDisplay: '$3.20B', sharePct: 4.3 },
            '1m': { returnPct: 2.4, returnDisplay: '+2.40%', direction: 'up', dollarVolume: 18_000_000_000, dollarVolumeDisplay: '$18.0B', sharePct: 6.0 },
          },
          valuation: { forwardPe: 14.0, forwardPeDisplay: '14.0배', trailingPe: 16.06, trailingPeDisplay: '16.1배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
        {
          ticker: 'XLB',
          label: '소재',
          colorHex: '#8A94A6',
          sectorCode: 'materials_industrial',
          price: 51.7,
          priceDisplay: '51.70',
          asOf: '2026-12-01T21:00:00.000Z',
          periods: {
            '1d': { returnPct: 0.64, returnDisplay: '+0.64%', direction: 'up', dollarVolume: 671_000_000, dollarVolumeDisplay: '$671M', sharePct: 4.4 },
            '1w': { returnPct: 1.9, returnDisplay: '+1.90%', direction: 'up', dollarVolume: 2_100_000_000, dollarVolumeDisplay: '$2.10B', sharePct: 2.8 },
            '1m': { returnPct: -0.27, returnDisplay: '-0.27%', direction: 'down', dollarVolume: 13_000_000_000, dollarVolumeDisplay: '$13.0B', sharePct: 4.3 },
          },
          valuation: { forwardPe: 16.3, forwardPeDisplay: '16.3배', trailingPe: 21.96, trailingPeDisplay: '22.0배', asOfDate: '2026-12-16', asOfDisplay: '12.16' },
        },
      ],
      summary: {
        '1d': {
          totalDollarVolume: 15_220_000_000,
          totalDollarVolumeDisplay: '$15.2B',
          volumeVsBaselinePct: -39.1,
          volumeVsBaselineDisplay: '-39.1%',
          topShareGain: {
            ticker: 'XLE',
            label: '에너지',
            colorHex: '#C87D18',
            sectorCode: 'power_energy',
            deltaPp: 3.2,
            deltaDisplay: '+3.2%p',
          },
          topShareLoss: {
            ticker: 'XLV',
            label: '바이오·헬스',
            colorHex: '#1E8A7A',
            sectorCode: 'bio_health',
            deltaPp: -2.1,
            deltaDisplay: '-2.1%p',
          },
          avgReturnPct: 0.48,
          avgReturnDisplay: '+0.48%',
          direction: 'up',
          upCount: 6,
          downCount: 3,
          flatCount: 0,
          leaderTicker: 'XLK',
        },
        '1w': {
          totalDollarVolume: 74_400_000_000,
          totalDollarVolumeDisplay: '$74.4B',
          volumeVsBaselinePct: 14.5,
          volumeVsBaselineDisplay: '+14.5%',
          topShareGain: {
            ticker: 'XLV',
            label: '바이오·헬스',
            colorHex: '#1E8A7A',
            sectorCode: 'bio_health',
            deltaPp: 3.4,
            deltaDisplay: '+3.4%p',
          },
          topShareLoss: {
            ticker: 'XLE',
            label: '에너지',
            colorHex: '#C87D18',
            sectorCode: 'power_energy',
            deltaPp: -2.4,
            deltaDisplay: '-2.4%p',
          },
          avgReturnPct: 2.66,
          avgReturnDisplay: '+2.66%',
          direction: 'up',
          upCount: 9,
          downCount: 0,
          flatCount: 0,
          leaderTicker: 'XLV',
        },
        '1m': {
          totalDollarVolume: 302_000_000_000,
          totalDollarVolumeDisplay: '$302B',
          volumeVsBaselinePct: 2.3,
          volumeVsBaselineDisplay: '+2.3%',
          topShareGain: {
            ticker: 'XLK',
            label: '기술·반도체',
            colorHex: '#2B5CE6',
            sectorCode: 'semiconductor_ai',
            deltaPp: 1.8,
            deltaDisplay: '+1.8%p',
          },
          topShareLoss: {
            ticker: 'XLF',
            label: '금융',
            colorHex: '#8C5A3C',
            sectorCode: 'macro_shift',
            deltaPp: -1.5,
            deltaDisplay: '-1.5%p',
          },
          avgReturnPct: 1.5,
          avgReturnDisplay: '+1.50%',
          direction: 'up',
          upCount: 7,
          downCount: 2,
          flatCount: 0,
          leaderTicker: 'XLK',
        },
      },
      valuationSummary: {
        avgForwardPe: 17.44,
        avgForwardPeDisplay: '17.4배',
        avgTrailingPe: 21.1,
        avgTrailingPeDisplay: '21.1배',
        lowestForwardTicker: 'XLE',
        highestForwardTicker: 'XLI',
        belowAvgCount: 4,
        aboveAvgCount: 5,
        asOfDate: '2026-12-16',
        asOfDisplay: '12.16',
      },
      fetchedAt: new Date().toISOString(),
      stale: false,
    };

    // Force SSR page props to hydrate with null flow + deterministic 1,400 KRW/USD FX so client fetch path against mocked APIs is deterministic
    await page.route('**/', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname !== '/' || route.request().resourceType() !== 'document') {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      let html = await response.text();
      html = html.replace(
        /&quot;initialSectorFlow&quot;:\[0,(?:null|\{[\s\S]*?\})\],&quot;initialUsdKrwRate&quot;:\[0,[^\]]*\]/,
        '&quot;initialSectorFlow&quot;:[0,null],&quot;initialUsdKrwRate&quot;:[0,1400]',
      );
      await route.fulfill({ response, body: html });
    });

    await page.route('**/api/market-pulse', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'usdkrw',
              label: '원/달러',
              shortLabel: '원/달러',
              value: 1400,
              priceDisplay: '1,400.0',
              changePct: 0.1,
              changeDisplay: '+0.10%',
              direction: 'up',
            },
          ],
          fetchedAt: new Date().toISOString(),
          stale: false,
        }),
      });
    });
    const mockXlkHoldings = {
      sectorTicker: 'XLK',
      sectorLabel: '기술·반도체',
      sectorCode: 'semiconductor_ai',
      items: [
        {
          ticker: 'NVDA',
          label: '엔비디아',
          shortLabel: '엔비디아',
          nameEn: 'NVIDIA',
          tvSymbol: 'NASDAQ:NVDA',
          price: 138.4,
          priceDisplay: '$138.40',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 3_400_000_000_000,
          marketCapDisplay: '$3.40T',
          marketCapSharePct: 28.1,
          periods: {
            '1d': { returnPct: 3.42, returnDisplay: '+3.42%', direction: 'up', dollarVolume: 28_000_000_000, dollarVolumeDisplay: '$28.0B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 7.85, returnDisplay: '+7.85%', direction: 'up', dollarVolume: 140_000_000_000, dollarVolumeDisplay: '$140.0B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 12.4, returnDisplay: '+12.40%', direction: 'up', dollarVolume: 540_000_000_000, dollarVolumeDisplay: '$540.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 48.2, trailingPeDisplay: '48.2배', forwardPe: 31.5, forwardPeDisplay: '31.5배' },
        },
        {
          ticker: 'AAPL',
          label: '애플',
          shortLabel: '애플',
          nameEn: 'Apple',
          tvSymbol: 'NASDAQ:AAPL',
          price: 234.5,
          priceDisplay: '$234.50',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 3_500_000_000_000,
          marketCapDisplay: '$3.50T',
          marketCapSharePct: 28.9,
          periods: {
            '1d': { returnPct: 1.15, returnDisplay: '+1.15%', direction: 'up', dollarVolume: 12_000_000_000, dollarVolumeDisplay: '$12.0B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 3.2, returnDisplay: '+3.20%', direction: 'up', dollarVolume: 55_000_000_000, dollarVolumeDisplay: '$55.0B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 4.5, returnDisplay: '+4.50%', direction: 'up', dollarVolume: 210_000_000_000, dollarVolumeDisplay: '$210.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 34.8, trailingPeDisplay: '34.8배', forwardPe: 29.2, forwardPeDisplay: '29.2배' },
        },
        {
          ticker: 'MSFT',
          label: '마이크로소프트',
          shortLabel: 'MS',
          nameEn: 'Microsoft',
          tvSymbol: 'NASDAQ:MSFT',
          price: 428.1,
          priceDisplay: '$428.10',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 3_180_000_000_000,
          marketCapDisplay: '$3.18T',
          marketCapSharePct: 26.3,
          periods: {
            '1d': { returnPct: 0.65, returnDisplay: '+0.65%', direction: 'up', dollarVolume: 9_000_000_000, dollarVolumeDisplay: '$9.00B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 2.1, returnDisplay: '+2.10%', direction: 'up', dollarVolume: 42_000_000_000, dollarVolumeDisplay: '$42.0B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 1.8, returnDisplay: '+1.80%', direction: 'up', dollarVolume: 170_000_000_000, dollarVolumeDisplay: '$170.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 35.4, trailingPeDisplay: '35.4배', forwardPe: 30.1, forwardPeDisplay: '30.1배' },
        },
        {
          ticker: 'AVGO',
          label: '브로드컴',
          shortLabel: '브로드컴',
          nameEn: 'Broadcom',
          tvSymbol: 'NASDAQ:AVGO',
          price: 176.2,
          priceDisplay: '$176.20',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 820_000_000_000,
          marketCapDisplay: '$820B',
          marketCapSharePct: 6.8,
          periods: {
            '1d': { returnPct: 2.1, returnDisplay: '+2.10%', direction: 'up', dollarVolume: 5_000_000_000, dollarVolumeDisplay: '$5.00B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 4.5, returnDisplay: '+4.50%', direction: 'up', dollarVolume: 22_000_000_000, dollarVolumeDisplay: '$22.0B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 6.2, returnDisplay: '+6.20%', direction: 'up', dollarVolume: 90_000_000_000, dollarVolumeDisplay: '$90.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 42.0, trailingPeDisplay: '42.0배', forwardPe: 27.4, forwardPeDisplay: '27.4배' },
        },
        {
          ticker: 'ORCL',
          label: '오라클',
          shortLabel: '오라클',
          nameEn: 'Oracle',
          tvSymbol: 'NYSE:ORCL',
          price: 185.0,
          priceDisplay: '$185.00',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 460_000_000_000,
          marketCapDisplay: '$460B',
          marketCapSharePct: 3.8,
          periods: {
            '1d': { returnPct: -0.4, returnDisplay: '-0.40%', direction: 'down', dollarVolume: 2_000_000_000, dollarVolumeDisplay: '$2.00B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 1.2, returnDisplay: '+1.20%', direction: 'up', dollarVolume: 9_000_000_000, dollarVolumeDisplay: '$9.00B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 3.1, returnDisplay: '+3.10%', direction: 'up', dollarVolume: 36_000_000_000, dollarVolumeDisplay: '$36.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 39.0, trailingPeDisplay: '39.0배', forwardPe: 26.8, forwardPeDisplay: '26.8배' },
        },
        {
          ticker: 'PLTR',
          label: '팔란티어',
          shortLabel: '팔란티어',
          nameEn: 'Palantir Technologies',
          tvSymbol: 'NASDAQ:PLTR',
          price: 68.5,
          priceDisplay: '$68.50',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 155_000_000_000,
          marketCapDisplay: '$155B',
          marketCapSharePct: 1.3,
          periods: {
            '1d': { returnPct: 4.8, returnDisplay: '+4.80%', direction: 'up', dollarVolume: 4_500_000_000, dollarVolumeDisplay: '$4.50B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 9.4, returnDisplay: '+9.40%', direction: 'up', dollarVolume: 18_000_000_000, dollarVolumeDisplay: '$18.0B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 18.2, returnDisplay: '+18.20%', direction: 'up', dollarVolume: 72_000_000_000, dollarVolumeDisplay: '$72.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 210.0, trailingPeDisplay: '210.0배', forwardPe: 120.5, forwardPeDisplay: '120.5배' },
        },
        {
          ticker: 'CRM',
          label: '세일즈포스',
          shortLabel: '세일즈포스',
          nameEn: 'Salesforce',
          tvSymbol: 'NYSE:CRM',
          price: 332.0,
          priceDisplay: '$332.00',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 315_000_000_000,
          marketCapDisplay: '$315B',
          marketCapSharePct: 2.6,
          periods: {
            '1d': { returnPct: -1.1, returnDisplay: '-1.10%', direction: 'down', dollarVolume: 1_800_000_000, dollarVolumeDisplay: '$1.80B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: -2.4, returnDisplay: '-2.40%', direction: 'down', dollarVolume: 8_500_000_000, dollarVolumeDisplay: '$8.50B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 0.9, returnDisplay: '+0.90%', direction: 'up', dollarVolume: 33_000_000_000, dollarVolumeDisplay: '$33.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 52.0, trailingPeDisplay: '52.0배', forwardPe: 29.8, forwardPeDisplay: '29.8배' },
        },
        {
          ticker: 'AMD',
          label: 'AMD',
          shortLabel: 'AMD',
          nameEn: 'Advanced Micro Devices',
          tvSymbol: 'NASDAQ:AMD',
          price: 141.0,
          priceDisplay: '$141.00',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 228_000_000_000,
          marketCapDisplay: '$228B',
          marketCapSharePct: 1.9,
          periods: {
            '1d': { returnPct: -2.85, returnDisplay: '-2.85%', direction: 'down', dollarVolume: 6_200_000_000, dollarVolumeDisplay: '$6.20B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: -5.6, returnDisplay: '-5.60%', direction: 'down', dollarVolume: 28_000_000_000, dollarVolumeDisplay: '$28.0B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: -8.1, returnDisplay: '-8.10%', direction: 'down', dollarVolume: 110_000_000_000, dollarVolumeDisplay: '$110.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 98.5, trailingPeDisplay: '98.5배', forwardPe: 26.1, forwardPeDisplay: '26.1배' },
        },
        {
          ticker: 'MU',
          label: '마이크론',
          shortLabel: '마이크론',
          nameEn: 'Micron Technology',
          tvSymbol: 'NASDAQ:MU',
          price: 102.4,
          priceDisplay: '$102.40',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 114_000_000_000,
          marketCapDisplay: '$114B',
          marketCapSharePct: 0.9,
          periods: {
            '1d': { returnPct: 1.95, returnDisplay: '+1.95%', direction: 'up', dollarVolume: 2_600_000_000, dollarVolumeDisplay: '$2.60B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 4.1, returnDisplay: '+4.10%', direction: 'up', dollarVolume: 11_000_000_000, dollarVolumeDisplay: '$11.0B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: -3.2, returnDisplay: '-3.20%', direction: 'down', dollarVolume: 44_000_000_000, dollarVolumeDisplay: '$44.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 18.4, trailingPeDisplay: '18.4배', forwardPe: 11.2, forwardPeDisplay: '11.2배' },
        },
      ],
      summary: {
        '1d': { avgReturnPct: 1.08, avgReturnDisplay: '+1.08%', direction: 'up', upCount: 6, downCount: 3, flatCount: 0, topGainerTicker: 'PLTR', topLoserTicker: 'AMD', dateRangeDisplay: '12.01' },
        '1w': { avgReturnPct: 2.59, avgReturnDisplay: '+2.59%', direction: 'up', upCount: 7, downCount: 2, flatCount: 0, topGainerTicker: 'PLTR', topLoserTicker: 'AMD', dateRangeDisplay: '11.25~12.01' },
        '1m': { avgReturnPct: 3.98, avgReturnDisplay: '+3.98%', direction: 'up', upCount: 7, downCount: 2, flatCount: 0, topGainerTicker: 'PLTR', topLoserTicker: 'AMD', dateRangeDisplay: '11.03~12.01' },
      },
      valuationSummary: {
        avgTrailingPe: 64.26,
        avgTrailingPeDisplay: '64.3배',
        avgForwardPe: 36.84,
        avgForwardPeDisplay: '36.8배',
        lowestPeTicker: 'MU',
        highestPeTicker: 'PLTR',
        belowAvgCount: 7,
        aboveAvgCount: 2,
      },
      totalMarketCap: 12_172_000_000_000,
      totalMarketCapDisplay: '$12.2T',
      fetchedAt: new Date().toISOString(),
      stale: false,
    };

    const mockXleHoldings = {
      sectorTicker: 'XLE',
      sectorLabel: '에너지',
      sectorCode: 'power_energy',
      items: [
        {
          ticker: 'XOM',
          label: '엑슨모빌',
          shortLabel: '엑슨모빌',
          nameEn: 'Exxon Mobil',
          tvSymbol: 'NYSE:XOM',
          price: 118.4,
          priceDisplay: '$118.40',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 510_000_000_000,
          marketCapDisplay: '$510B',
          marketCapSharePct: 45.0,
          periods: {
            '1d': { returnPct: -0.45, returnDisplay: '-0.45%', direction: 'down', dollarVolume: 1_900_000_000, dollarVolumeDisplay: '$1.90B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 1.1, returnDisplay: '+1.10%', direction: 'up', dollarVolume: 9_200_000_000, dollarVolumeDisplay: '$9.20B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 0.8, returnDisplay: '+0.80%', direction: 'up', dollarVolume: 36_000_000_000, dollarVolumeDisplay: '$36.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 13.4, trailingPeDisplay: '13.4배', forwardPe: 12.1, forwardPeDisplay: '12.1배' },
        },
        {
          ticker: 'CVX',
          label: '셰브론',
          shortLabel: '셰브론',
          nameEn: 'Chevron',
          tvSymbol: 'NYSE:CVX',
          price: 156.2,
          priceDisplay: '$156.20',
          asOf: '2026-12-01T21:00:00.000Z',
          marketCap: 280_000_000_000,
          marketCapDisplay: '$280B',
          marketCapSharePct: 24.7,
          periods: {
            '1d': { returnPct: 0.32, returnDisplay: '+0.32%', direction: 'up', dollarVolume: 1_100_000_000, dollarVolumeDisplay: '$1.10B', dateRangeDisplay: '12.01' },
            '1w': { returnPct: 1.5, returnDisplay: '+1.50%', direction: 'up', dollarVolume: 5_200_000_000, dollarVolumeDisplay: '$5.20B', dateRangeDisplay: '11.25~12.01' },
            '1m': { returnPct: 1.2, returnDisplay: '+1.20%', direction: 'up', dollarVolume: 21_000_000_000, dollarVolumeDisplay: '$21.0B', dateRangeDisplay: '11.03~12.01' },
          },
          valuation: { trailingPe: 14.8, trailingPeDisplay: '14.8배', forwardPe: 13.2, forwardPeDisplay: '13.2배' },
        },
      ],
      summary: {
        '1d': { avgReturnPct: -0.07, avgReturnDisplay: '-0.07%', direction: 'down', upCount: 1, downCount: 1, flatCount: 0, topGainerTicker: 'CVX', topLoserTicker: 'XOM', dateRangeDisplay: '12.01' },
        '1w': { avgReturnPct: 1.3, avgReturnDisplay: '+1.30%', direction: 'up', upCount: 2, downCount: 0, flatCount: 0, topGainerTicker: 'CVX', topLoserTicker: null, dateRangeDisplay: '11.25~12.01' },
        '1m': { avgReturnPct: 1.0, avgReturnDisplay: '+1.00%', direction: 'up', upCount: 2, downCount: 0, flatCount: 0, topGainerTicker: 'CVX', topLoserTicker: null, dateRangeDisplay: '11.03~12.01' },
      },
      valuationSummary: {
        avgTrailingPe: 14.1,
        avgTrailingPeDisplay: '14.1배',
        avgForwardPe: 12.65,
        avgForwardPeDisplay: '12.7배',
        lowestPeTicker: 'XOM',
        highestPeTicker: 'CVX',
        belowAvgCount: 1,
        aboveAvgCount: 1,
      },
      totalMarketCap: 790_000_000_000,
      totalMarketCapDisplay: '$790B',
      fetchedAt: new Date().toISOString(),
      stale: false,
    };

    await page.route('**/api/sector-flow', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockSectorFlow),
      });
    });
    await page.route('**/api/sector-trend', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ dates: [], series: [], benchmark: null, fetchedAt: new Date().toISOString(), stale: true }),
      });
    });
    await page.route('**/api/sector-holdings**', async (route) => {
      const reqUrl = new URL(route.request().url());
      const sec = reqUrl.searchParams.get('sector')?.toUpperCase();
      const body = sec === 'XLE' ? mockXleHoldings : mockXlkHoldings;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(body),
      });
    });

    await page.goto('/');

    // Circular Frame Bubble Map renders 9 SPDR sectors in dollar-volume descending order
    await expect(page.getByTestId('donut-summary-grid')).toHaveCount(0);
    await expect(page.locator('[data-donut-ticker]')).toHaveCount(9);
    await expect(page.getByTestId('sector-focus-ring')).toBeAttached();

    // Side legend activates on laptop/desktop viewports (>= 1280px) without label truncation and stays hidden on narrow mobile
    const vpWidth = page.viewportSize()?.width ?? 1280;
    const legend = page.getByTestId('sector-flow-legend');
    if (vpWidth >= 1280) {
      await expect(legend).toBeVisible();
      await expect(legend.locator('[data-legend-ticker]')).toHaveCount(9);
      const legendCheck = await page.evaluate(() => {
        const truncated = Array.from(
          document.querySelectorAll('[data-legend-ticker] span.truncate'),
        ).filter((el) => el.scrollWidth > el.clientWidth + 0.5);
        return {
          truncatedCount: truncated.length,
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(legendCheck).toEqual({ truncatedCount: 0, docOverflow: 0 });
    } else if (vpWidth < 640) {
      await expect(legend).toBeHidden();
    }

    // 1D default: KPI combines total volume (21.3조원), volume temperature (한산 · 20일 평균 -39.1%), avg return (+0.48%), and 3px breadth bar — without mixing PER into Flow mode
    await expect(page.getByTestId('donut-center-value')).toHaveText('21.3조원');
    await expect(page.getByTestId('sector-volume-activity')).toContainText('한산');
    await expect(page.getByTestId('sector-volume-activity')).toContainText('20일 평균 -39.1%');
    await expect(page.getByTestId('sector-avg-return')).toHaveText('+0.48%');
    await expect(page.getByTestId('sector-breadth-bar')).toBeVisible();
    await expect(page.getByTestId('sector-breadth-bar')).toHaveAttribute('data-up-count', '6');
    await expect(page.getByTestId('sector-breadth-bar')).toHaveAttribute('data-down-count', '3');
    await expect(page.getByTestId('sector-valuation-avg')).toHaveCount(0);

    // Bottom 3-column Flow stats: share-gain (거래 쏠림), share-loss (거래 감소), return-leader (수익률 1위)
    await expect(page.locator('[data-flow-stat="share-gain"]')).toContainText('거래 쏠림');
    await expect(page.locator('[data-flow-stat="share-gain"]')).toContainText('에너지');
    await expect(page.locator('[data-flow-stat="share-gain"]')).toContainText('+3.2%p');
    await expect(page.locator('[data-flow-stat="share-gain"]')).toContainText('-0.31%');
    await expect(page.locator('[data-flow-stat="share-loss"]')).toContainText('거래 감소');
    await expect(page.locator('[data-flow-stat="share-loss"]')).toContainText('바이오·헬스');
    await expect(page.locator('[data-flow-stat="share-loss"]')).toContainText('-2.1%p');
    await expect(page.locator('[data-flow-stat="share-loss"]')).toContainText('-0.49%');
    await expect(page.locator('[data-flow-stat="return-leader"]')).toContainText('수익률 1위');
    await expect(page.locator('[data-flow-stat="return-leader"]')).toContainText('기술·반도체');
    await expect(page.locator('[data-flow-stat="return-leader"]')).toContainText('+2.08%');
    await expect(page.locator('[data-flow-stat="return-leader"]')).toHaveAttribute(
      'data-return-leader-mode',
      'gain',
    );

    await expect(page.locator('[data-donut-ticker]').first()).toHaveAttribute(
      'data-donut-ticker',
      'XLK',
    );
    const kpiHeightFlowDefault = await page
      .getByTestId('sector-flow-kpi')
      .evaluate((el) => el.getBoundingClientRect().height);

    // Hovering a sector bubble shows its shareDeltaPp inline in the top detail bar with zero layout shift
    await page.locator('[data-donut-ticker="XLK"]').hover();
    await expect(page.getByTestId('sector-hover-share-delta')).toHaveText('(+2.8%p)');
    const kpiHeightFlowHover = await page
      .getByTestId('sector-flow-kpi')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(Math.abs(kpiHeightFlowHover - kpiHeightFlowDefault)).toBeLessThanOrEqual(1);
    await page.mouse.move(0, 0);

    // Switch to 1W (all-9-up day) -> KPI updates to 104.2조원 + 활발 (+14.5%), #1 ranked bubble shifts to XLV, and all 3 bottom cells stay populated without '--'
    await page.locator('[data-period-btn="1w"]').click();
    await expect(page.getByTestId('donut-center-value')).toHaveText('104.2조원');
    await expect(page.getByTestId('sector-volume-activity')).toContainText('활발');
    await expect(page.getByTestId('sector-volume-activity')).toContainText('5일 평균 +14.5%');
    await expect(page.getByTestId('sector-breadth-bar')).toHaveAttribute('data-up-count', '9');
    await expect(page.getByTestId('sector-breadth-bar')).toHaveAttribute('data-down-count', '0');
    await expect(page.locator('[data-flow-stat="share-gain"]')).toContainText('바이오·헬스');
    await expect(page.locator('[data-flow-stat="share-gain"]')).toContainText('+3.4%p');
    await expect(page.locator('[data-flow-stat="share-loss"]')).toContainText('에너지');
    await expect(page.locator('[data-flow-stat="share-loss"]')).toContainText('-2.4%p');
    await expect(page.locator('[data-flow-stat="return-leader"]')).toContainText('기술·반도체');
    await expect(page.locator('[data-flow-stat="return-leader"]')).toContainText('+5.40%');
    await expect(page.locator('[data-donut-ticker]').first()).toHaveAttribute(
      'data-donut-ticker',
      'XLV',
    );

    // Switch to PER view tab on 9-sector map -> shows 9 sectors sorted by Trailing (TTM) PER with TTM primary & FWD sub inside bubbles + min/max/avg stats
    await page.locator('[data-view-btn="per"]').click();
    await expect(page.locator('[data-view-btn="per"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('[data-period-btn="1w"]')).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('[data-donut-ticker]').first()).toHaveAttribute(
      'data-donut-ticker',
      'XLV',
    );
    await expect(page.locator('[data-donut-ticker="XLK"]')).toContainText('25.5배');
    await expect(page.locator('[data-donut-ticker="XLK"]')).toContainText('FWD 18.2');
    await expect(page.locator('[data-donut-ticker="XLE"]')).toHaveAttribute('data-bubble-tone', 'dn3');
    await expect(page.locator('[data-donut-ticker="XLV"]')).toHaveAttribute('data-bubble-tone', 'up3');
    await expect(page.locator('[data-flow-stat="low-pe"]')).toContainText('에너지');
    await expect(page.locator('[data-flow-stat="low-pe"]')).toContainText('TTM 12.9 · FWD 10.0');
    await expect(page.locator('[data-flow-stat="high-pe"]')).toContainText('바이오·헬스');
    await expect(page.locator('[data-flow-stat="avg-pe"]')).toContainText('TTM 21.1배');
    await expect(page.locator('[data-flow-stat="avg-pe"]')).toContainText('FWD 17.4배');
    await expect(page.getByTestId('donut-center-value')).toHaveText('21.1배');
    await expect(page.getByTestId('sector-valuation-avg')).toContainText('FWD 평균 17.4배');
    const kpiHeightPerDefault = await page
      .getByTestId('sector-flow-kpi')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(Math.abs(kpiHeightPerDefault - kpiHeightFlowDefault)).toBeLessThanOrEqual(1);

    // Dotted-underline TTM trigger in PER mode opens the PER glossary popover cleanly and closes on Escape
    const perTtmTrigger = page.getByTestId('sector-flow-kpi').locator('[data-per-term="ttm"]');
    await perTtmTrigger.click();
    const perPopover = page.getByTestId('per-term-popover');
    await expect(perPopover).toBeVisible();
    await expect(perPopover).toHaveAttribute('data-highlighted-term', 'ttm');
    await expect(perPopover).toContainText('최근 12개월 실제 실적 기준 PER');
    await expect(perPopover).toContainText('향후 1년 예상 실적 기준 PER');
    await page.keyboard.press('Escape');
    await expect(perPopover).toHaveCount(0);

    // Clicking FWD trigger in PER mode opens popover highlighting FWD and toggles closed on second click
    const perFwdTrigger = page.getByTestId('sector-valuation-avg').locator('[data-per-term="fwd"]');
    await perFwdTrigger.click();
    await expect(perPopover).toBeVisible();
    await expect(perPopover).toHaveAttribute('data-highlighted-term', 'fwd');
    await perFwdTrigger.click();
    await expect(perPopover).toHaveCount(0);

    // Clicking Lowest PER stat cell (XLE) drills into XLE holdings AND filters feed to power_energy
    await page.locator('[data-flow-stat="low-pe"]').click();
    expect(page.url()).toContain('sector=power_energy');
    await expect(page.getByTestId('sector-drilldown-back')).toBeVisible();
    await expect(page.locator('[data-holding-ticker="XOM"]')).toBeVisible();
    // Escape returns cleanly to 9-sector view
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-donut-ticker]')).toHaveCount(9);
    expect(page.url()).not.toContain('sector=');

    // Switch back to 1W and click XLK -> drills down into 9 XLK representative stock bubbles inside the same circular lens
    await page.locator('[data-period-btn="1w"]').click();
    await page.locator('[data-donut-ticker="XLK"]').click();
    await expect(page.getByTestId('sector-drilldown-back')).toBeVisible();
    await expect(page.locator('[data-holding-ticker]')).toHaveCount(9);
    await expect(page.getByTestId('donut-center-value')).toHaveText('19.9조');
    await expect(page.getByTestId('sector-valuation-detail')).toContainText('TTM PER 25.5배');
    await expect(page.getByTestId('sector-valuation-detail')).toContainText('FWD 18.2배');
    await expect(page.getByTestId('sector-focus-ring')).toHaveAttribute('data-focus-share', '19.1');
    expect(page.url()).toContain('sector=semiconductor_ai');
    const kpiHeightFlowActive = await page
      .getByTestId('sector-flow-kpi')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(Math.abs(kpiHeightFlowActive - kpiHeightFlowDefault)).toBeLessThanOrEqual(1);

    // Bottom 3-column stats and desktop right legend sync to XLK constituent stocks
    await expect(page.locator('[data-flow-stat="gain"]')).toContainText('팔란티어');
    await expect(page.locator('[data-flow-stat="loss"]')).toContainText('AMD');
    await expect(page.locator('[data-flow-stat="breadth"]')).toContainText('상승 7');
    if (vpWidth >= 1280) {
      const holdingLegend = page.getByTestId('sector-holdings-legend');
      await expect(holdingLegend).toBeVisible();
      await expect(holdingLegend.locator('[data-holding-legend-ticker]')).toHaveCount(9);
      const holdingLegendCheck = await page.evaluate(() => {
        const truncated = Array.from(
          document.querySelectorAll('[data-holding-legend-ticker] span.truncate'),
        ).filter((el) => el.scrollWidth > el.clientWidth + 0.5);
        return {
          truncatedCount: truncated.length,
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      expect(holdingLegendCheck).toEqual({ truncatedCount: 0, docOverflow: 0 });
    }

    // 1st click on AAPL stock bubble -> bottom summary shows price, return, market cap, TTM/FWD PER & '기업 차트' link
    await page.locator('[data-holding-ticker="AAPL"]').click();
    await expect(page.getByTestId('donut-center-value')).toHaveText('$234.50');
    await expect(page.getByTestId('holding-detail-metrics')).toContainText('시총 4,900조');
    await expect(page.getByTestId('holding-detail-metrics')).toContainText('34.8배');
    await expect(page.getByTestId('holding-detail-metrics')).toContainText('29.2배');
    await expect(page.getByTestId('holding-chart-link')).toHaveAttribute('href', '/companies/us/AAPL');

    // Escape closes open PER popover first without exiting drilldown
    await page.getByTestId('holding-detail-metrics').locator('[data-per-term="ttm"]').click();
    await expect(perPopover).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(perPopover).toHaveCount(0);
    await expect(page.getByTestId('sector-drilldown-back')).toBeVisible();

    // Switching to PER tab inside drilldown updates stock bubbles & 3-column stats to stock TTM/FWD PER
    await page.locator('[data-view-btn="per"]').click();
    await expect(page.locator('[data-holding-ticker="MU"]')).toContainText('18.4배');
    await expect(page.locator('[data-holding-ticker="MU"]')).toContainText('FWD 11.2');
    await expect(page.locator('[data-flow-stat="low-pe"]')).toContainText('마이크론');
    await expect(page.locator('[data-flow-stat="high-pe"]')).toContainText('팔란티어');
    await expect(page.locator('[data-flow-stat="avg-pe"]')).toContainText('TTM 64.3배');

    // Verify ZERO PER legend span overflow / right-clip (including 3-digit FWD PER like PLTR FWD 120.5) and ZERO bubble text circle overflow
    const perLayoutAudit = await page.evaluate(() => {
      const badLegend: string[] = [];
      const leg = document.querySelector('[data-testid="sector-holdings-legend"]');
      if (leg && leg.getBoundingClientRect().width > 0) {
        for (const row of leg.querySelectorAll('[data-holding-legend-ticker]')) {
          const rowRect = row.getBoundingClientRect();
          for (const sp of row.querySelectorAll('span')) {
            const sr = sp.getBoundingClientRect();
            if (sp.scrollWidth > sp.clientWidth + 0.5) {
              badLegend.push(`overflow:${sp.textContent}`);
            }
            if (sr.right > rowRect.right + 1) {
              badLegend.push(`clip:${sp.textContent}`);
            }
          }
        }
      }
      const badSvg: string[] = [];
      for (const g of document.querySelectorAll('[data-holding-ticker]')) {
        let r = 0;
        for (const c of g.querySelectorAll('circle')) {
          if (c.getAttribute('fill') !== 'none') r = Number(c.getAttribute('r'));
        }
        for (const t of g.querySelectorAll('text')) {
          const box = (t as SVGTextElement).getBBox();
          const maxD = Math.max(Math.hypot(box.width / 2, box.y), Math.hypot(box.width / 2, box.y + box.height));
          if (maxD > r - 0.5) badSvg.push(`${g.getAttribute('data-holding-ticker')}:${t.textContent}`);
        }
      }
      return { badLegend, badSvg };
    });
    expect(perLayoutAudit).toEqual({ badLegend: [], badSvg: [] });

    // Verify zero JetBrains Mono on Hangul inside SignatureDonut during drilldown
    const drilldownMonoHangul = await page.evaluate(() => {
      const bad: string[] = [];
      for (const el of document.querySelectorAll('[data-testid="signature-donut"] *')) {
        const style = getComputedStyle(el);
        if (style.fontFamily.includes('JetBrains Mono')) {
          let text = '';
          for (const node of el.childNodes) {
            if (node.nodeType === 3) text += node.textContent || '';
          }
          if (/[가-힣]/.test(text)) bad.push(text.trim());
        }
      }
      return bad;
    });
    expect(drilldownMonoHangul).toEqual([]);

    // Bottom '전체 보기' exits drilldown back to 9-sector PER view
    await page.getByRole('button', { name: '전체 보기' }).click();
    await expect(page.locator('[data-donut-ticker]')).toHaveCount(9);
    await expect(page.getByTestId('donut-center-value')).toHaveText('21.1배');

    // Shared SectorCode disambiguation: clicking XLU preserves ?sector=power_energy&etf=XLU across reload (never regresses to XLE)
    await page.locator('[data-donut-ticker="XLU"]').click();
    await expect(page.getByTestId('signature-donut')).toHaveAttribute('data-drilldown-sector', 'XLU');
    expect(page.url()).toContain('sector=power_energy');
    expect(page.url()).toContain('etf=XLU');
    await page.reload();
    await page.waitForFunction(
      () => !document.querySelector('astro-island[component-url*="HomeDashboard"][ssr]'),
    );
    await expect(page.getByTestId('signature-donut')).toHaveAttribute('data-drilldown-sector', 'XLU');
    await page.getByTestId('sector-drilldown-back').click();
    await expect(page.locator('[data-donut-ticker]')).toHaveCount(9);
    expect(page.url()).not.toContain('etf=');

    // Verify curated stock detail page (/companies/us/AAPL) resolves cleanly (200) even when absent from minimal local seed DB
    await page.route('**/api/stock-chart**', (route) =>
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ points: [] }) }),
    );
    const aaplRes = await page.goto('/companies/us/AAPL');
    expect(aaplRes?.status()).toBe(200);
    await expect(page.locator('h1')).toContainText('애플');
    await expect(page.getByTestId('stock-rsi-chart')).toBeVisible();
  });

  test('Inline briefing editor hydrates cleanly, opens modal, renders preview, and closes without console errors', async ({
    page,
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
    await page.route('**/api/sector-trend', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ dates: [], series: [], benchmark: null, fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );

    await page.goto('/');
    const firstBriefingHref = await page
      .locator('a[href^="/briefings/"]')
      .first()
      .getAttribute('href');
    expect(firstBriefingHref).toBeTruthy();

    await page.goto(firstBriefingHref!);
    await page.waitForFunction(
      () =>
        !document.querySelector(
          'astro-island[component-url*="BriefingInlineEditor"][ssr]',
        ),
    );

    const editBtn = page.getByTestId('inline-edit-trigger');
    await expect(editBtn).toBeVisible();
    await editBtn.click();

    const dialog = page.getByTestId('briefing-inline-editor');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#edit-briefing-title')).not.toHaveValue('');
    await expect(dialog.locator('#edit-briefing-body')).not.toHaveValue('');
    await expect(dialog.getByTestId('inline-edit-logs')).toBeVisible();
    await expect(dialog.getByTestId('inline-edit-logs').locator('summary')).toContainText(
      '학습 기록',
    );
    await expect(dialog.getByTestId('inline-edit-learn-style')).toBeChecked();
    await expect(dialog.getByTestId('inline-edit-reason')).toBeVisible();
    await dialog.getByTestId('inline-edit-reason').fill('테스트 메모');
    await expect(dialog.getByTestId('inline-edit-reason')).toHaveValue('테스트 메모');

    // Switch to preview tab and confirm server-rendered preview succeeds
    const previewResPromise = page.waitForResponse(
      (res) => res.url().includes('/api/editor/briefing') && res.request().method() === 'POST',
    );
    await dialog.getByRole('tab', { name: '미리보기' }).click();
    const previewRes = await previewResPromise;
    expect(previewRes.status()).toBe(200);
    await expect(dialog.locator('.editorial-prose')).toBeVisible();

    // Close modal cleanly via Cancel button
    await dialog.getByRole('button', { name: '취소' }).click();
    await expect(dialog).toHaveCount(0);

    // Mobile/PWA secret 5-tap trigger on published date: 4 taps stay closed, 5th tap opens editor
    const unlockTrigger = page.locator('[data-editor-unlock-trigger]').first();
    await expect(unlockTrigger).toBeVisible();
    for (let i = 0; i < 4; i += 1) {
      await unlockTrigger.click();
    }
    await expect(dialog).toHaveCount(0);
    await unlockTrigger.click();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: '취소' }).click();
    await expect(dialog).toHaveCount(0);

    expect(consoleErrors).toEqual([]);
  });

  test('Drag-to-edit inline commenting updates prose, table, chart, and bottom scenario without reload on desktop & mobile', async ({
    page,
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
    await page.route('**/api/stock-chart**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ points: [] }),
      }),
    );
    await page.route('**/api/sector-trend', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ dates: [], series: [], benchmark: null, fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );

    const capturedPatches: Array<Record<string, unknown>> = [];
    await page.route('**/api/editor/briefing', async (route) => {
      const req = route.request();
      if (req.method() !== 'PATCH') {
        await route.continue();
        return;
      }
      const payload = req.postDataJSON() as Record<string, unknown>;
      capturedPatches.push(payload);

      // Render real server HTML via POST preview so seed D1 stays pristine while testing true server markup
      const previewRes = await page.request.post('/api/editor/briefing', {
        headers: {
          'Content-Type': 'application/json',
          Origin: new URL(page.url()).origin,
        },
        data: { bodyMarkdown: String(payload.bodyMarkdown ?? '') },
      });
      const previewJson = previewRes.ok()
        ? ((await previewRes.json()) as { html?: string })
        : { html: '' };

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          id: 'e2e-mock',
          updatedAt: new Date().toISOString(),
          loggedDiffCount: 1,
          learnStyle: Boolean(payload.learnStyle),
          bodyHtml: previewJson.html ?? '',
          toc: [],
        }),
      });
    });

    await page.goto('/');
    const briefingLinks = await page
      .locator('a[href^="/briefings/"]')
      .evaluateAll((els) =>
        Array.from(new Set(els.map((el) => el.getAttribute('href')).filter(Boolean) as string[])),
      );
    expect(briefingLinks.length).toBeGreaterThan(0);

    let chosenHref = briefingLinks[0]!;
    for (const href of briefingLinks) {
      await page.goto(href);
      const hasTable = (await page.locator('[data-md-table-index="0"]').count()) > 0;
      const hasChart = (await page.locator('[data-md-chart-index="0"]').count()) > 0;
      const hasScenario = (await page.locator('[data-editable-field="baseScenario"]').count()) > 0;
      if (hasTable && hasChart && hasScenario) {
        chosenHref = href;
        break;
      }
    }
    if (new URL(page.url()).pathname !== chosenHref) {
      await page.goto(chosenHref);
    }

    await page.waitForFunction(
      () =>
        !document.querySelector(
          'astro-island[component-url*="BriefingInlineEditor"][ssr]',
        ),
    );

    const quickToggle = page.getByTestId('quick-edit-toggle');
    await expect(quickToggle).toBeVisible();
    await expect(quickToggle).toHaveAttribute('aria-pressed', 'true');

    // 1. Select text inside a lower prose paragraph -> floating chip -> popover -> apply -> scroll stays & DOM updates -> Undo restores
    const lastParagraph = page.locator('[data-article-body] > p').last();
    await lastParagraph.scrollIntoViewIfNeeded();
    const originalParaText = (await lastParagraph.textContent()) ?? '';
    expect(originalParaText.trim().length).toBeGreaterThan(8);

    const scrollBefore = await page.evaluate(() => window.scrollY);
    await lastParagraph.evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let textNode: Text | null = null;
      let node = walker.nextNode();
      while (node) {
        if ((node.nodeValue ?? '').trim().length >= 6) {
          textNode = node as Text;
          break;
        }
        node = walker.nextNode();
      }
      if (!textNode) throw new Error('No selectable text node in paragraph');
      const raw = textNode.nodeValue ?? '';
      const start = raw.search(/\S/);
      const end = Math.min(raw.length, start + 6);
      const range = document.createRange();
      range.setStart(textNode, start);
      range.setEnd(textNode, end);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });

    const triggerBtn = page.getByTestId('inline-comment-trigger');
    await expect(triggerBtn).toBeVisible();
    await triggerBtn.click();

    const popover = page.getByTestId('inline-comment-popover');
    await expect(popover).toBeVisible();
    const commentInput = page.getByTestId('inline-comment-input');
    await expect(commentInput).not.toHaveValue('');
    await commentInput.fill('인라인수정검증');
    await page.getByTestId('inline-comment-apply').click();

    await expect(popover).toHaveCount(0);
    await expect(page.locator('[data-article-body]')).toContainText('인라인수정검증');
    const scrollAfter = await page.evaluate(() => window.scrollY);
    expect(Math.abs(scrollAfter - scrollBefore)).toBeLessThan(80);

    // Undo toast restores previous body text cleanly
    const undoBtn = page.getByTestId('inline-comment-undo');
    await expect(undoBtn).toBeVisible();
    await undoBtn.click();
    await expect(page.locator('[data-article-body]')).not.toContainText('인라인수정검증');

    // 2. Table block inline editor
    const tableEditBtn = page.getByTestId('inline-table-edit-btn-0');
    await expect(tableEditBtn).toBeVisible();
    await tableEditBtn.click();
    await expect(popover).toBeVisible();
    const firstHeaderInput = popover.locator('thead input').first();
    await firstHeaderInput.fill('기업구분');
    await page.getByTestId('inline-comment-apply').click();
    await expect(popover).toHaveCount(0);
    await expect(page.locator('[data-md-table-index="0"] thead')).toContainText('기업구분');

    // 3. Chart block inline editor
    const chartEditBtn = page.getByTestId('inline-chart-edit-btn-0');
    await expect(chartEditBtn).toBeVisible();
    await chartEditBtn.click();
    await expect(popover).toBeVisible();
    const chartTitleInput = popover.locator('input[type="text"]').first();
    await chartTitleInput.fill('수정된 인라인 차트 제목');
    await page.getByTestId('inline-comment-apply').click();
    await expect(popover).toHaveCount(0);
    await expect(page.locator('[data-md-chart-index="0"]')).toContainText('수정된 인라인 차트 제목');

    // 4. Bottom ScenarioFlipCard drag-to-edit updates React island live without reload
    const baseScenarioEl = page.locator('[data-editable-field="baseScenario"]');
    await baseScenarioEl.scrollIntoViewIfNeeded();
    await baseScenarioEl.evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const textNode = walker.nextNode() as Text | null;
      if (!textNode) throw new Error('No text node in baseScenario');
      const raw = textNode.nodeValue ?? '';
      const start = raw.search(/\S/);
      const end = Math.min(raw.length, start + 5);
      const range = document.createRange();
      range.setStart(textNode, start);
      range.setEnd(textNode, end);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });

    await expect(triggerBtn).toBeVisible();
    await triggerBtn.click();
    await expect(popover).toBeVisible();
    await page.getByTestId('inline-comment-input').fill('시나리오즉시반영');
    await page.getByTestId('inline-comment-apply').click();
    await expect(popover).toHaveCount(0);
    await expect(baseScenarioEl).toContainText('시나리오즉시반영');

    // 5. Toggling quick-edit OFF hides chart/table triggers cleanly
    await quickToggle.click();
    await expect(quickToggle).toHaveAttribute('aria-pressed', 'false');
    await expect(page.getByTestId('inline-chart-edit-btn-0')).toHaveCount(0);
    await expect(page.getByTestId('inline-table-edit-btn-0')).toHaveCount(0);
    // Restore default ON preference
    await quickToggle.click();
    await expect(quickToggle).toHaveAttribute('aria-pressed', 'true');

    expect(capturedPatches.length).toBeGreaterThanOrEqual(5);
    expect(consoleErrors).toEqual([]);
  });

  test('Renders 9-sector trend line chart beside Round map on desktop (stacked on mobile), full-width 2-col research grid below, range/metric/toggle/map-sync & auto-unlocked PER tab', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const specs = [
      { ticker: 'XLK', label: '기술·반도체', colorHex: '#2B5CE6', sectorCode: 'semiconductor_ai', growth: 0.0012, vol: 2_600_000_000 },
      { ticker: 'XLV', label: '바이오·헬스', colorHex: '#1E8A7A', sectorCode: 'bio_health', growth: 0.0004, vol: 1_900_000_000 },
      { ticker: 'XLF', label: '금융', colorHex: '#8C5A3C', sectorCode: 'macro_shift', growth: 0.0008, vol: 2_200_000_000 },
      { ticker: 'XLE', label: '에너지', colorHex: '#C87D18', sectorCode: 'power_energy', growth: -0.0007, vol: 1_700_000_000 },
      { ticker: 'XLI', label: '산업·방산', colorHex: '#475569', sectorCode: 'defense_shipbuilding', growth: 0.0006, vol: 1_400_000_000 },
      { ticker: 'XLY', label: '경기소비', colorHex: '#C95248', sectorCode: 'consumer_platform', growth: 0.0005, vol: 1_200_000_000 },
      { ticker: 'XLU', label: '전력·유틸', colorHex: '#2A8C58', sectorCode: 'power_energy', growth: 0.0002, vol: 1_000_000_000 },
      { ticker: 'XLC', label: '플랫폼·통신', colorHex: '#6B58B8', sectorCode: 'consumer_platform', growth: 0.0009, vol: 900_000_000 },
      { ticker: 'XLB', label: '소재', colorHex: '#8A94A6', sectorCode: 'materials_industrial', growth: -0.0002, vol: 700_000_000 },
    ] as const;

    const dates: string[] = [];
    let cursor = Date.parse('2025-12-22T21:00:00Z');
    while (dates.length < 260) {
      const d = new Date(cursor);
      if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) {
        dates.push(d.toISOString().slice(0, 10));
      }
      cursor += 86_400_000;
    }

    const totalDailyVol = specs.reduce((s, sp) => s + sp.vol, 0);
    const buildTrendPayload = (perReady: boolean) => ({
      dates,
      series: specs.map((sp, idx) => ({
        ticker: sp.ticker,
        label: sp.label,
        colorHex: sp.colorHex,
        sectorCode: sp.sectorCode,
        closes: dates.map((_, i) => Number(((80 + idx * 15) * Math.pow(1 + sp.growth, i)).toFixed(2))),
        dollarVolumes: dates.map((_, i) => Math.round(sp.vol * (1 + ((i % 4) - 1.5) * 0.03))),
        sharePct5d: dates.map(() => Number(((sp.vol / totalDailyVol) * 100).toFixed(2))),
      })),
      benchmark: {
        ticker: 'SPY',
        label: 'S&P 500',
        closes: dates.map((_, i) => Number((520 * Math.pow(1.0005, i)).toFixed(2))),
      },
      perHistory: perReady
        ? {
            dates: dates.slice(-6),
            minDatesForTab: 5,
            ready: true,
            byTicker: Object.fromEntries(
              specs.map((sp, idx) => [
                sp.ticker,
                {
                  trailingPe: dates.slice(-6).map((_, i) => Number((14 + idx * 1.8 + i * 0.1).toFixed(1))),
                  forwardPe: dates.slice(-6).map((_, i) => Number((12 + idx * 1.4 + i * 0.08).toFixed(1))),
                },
              ]),
            ),
          }
        : {
            dates: dates.slice(-3),
            minDatesForTab: 5,
            ready: false,
            byTicker: {},
          },
      fetchedAt: new Date().toISOString(),
      stale: false,
    });

    const weeklyDates: string[] = [];
    let wkCursor = Date.parse('2021-12-20T05:00:00Z');
    while (weeklyDates.length < 262) {
      weeklyDates.push(new Date(wkCursor).toISOString().slice(0, 10));
      wkCursor += 7 * 86_400_000;
    }

    const buildWeeklyTrendPayload = () => ({
      dates: weeklyDates,
      interval: '1wk',
      series: specs.map((sp, idx) => ({
        ticker: sp.ticker,
        label: sp.label,
        colorHex: sp.colorHex,
        sectorCode: sp.sectorCode,
        closes: weeklyDates.map((_, i) => Number(((60 + idx * 12) * Math.pow(1 + sp.growth * 3, i)).toFixed(2))),
        dollarVolumes: weeklyDates.map((_, i) => Math.round(sp.vol * 5 * (1 + ((i % 4) - 1.5) * 0.03))),
        sharePct5d: weeklyDates.map(() => Number(((sp.vol / totalDailyVol) * 100).toFixed(2))),
      })),
      benchmark: {
        ticker: 'SPY',
        label: 'S&P 500',
        closes: weeklyDates.map((_, i) => Number((470 * Math.pow(1.002, i)).toFixed(2))),
      },
      fetchedAt: new Date().toISOString(),
      stale: false,
    });

    let perReadyFlag = false;
    let longSpanFetchCount = 0;

    // Only intercept SSR HTML if local D1 already holds a cached initialSectorTrend,
    // avoiding synthetic-response loopback HMR warnings when local D1 is clean.
    const ssrProbeHtml = await (await page.request.get('/')).text();
    if (/&quot;initialSectorTrend&quot;:\[0,\{/.test(ssrProbeHtml)) {
      await page.addInitScript(() => {
        if (navigator.serviceWorker) {
          navigator.serviceWorker.register = () => Promise.resolve({} as ServiceWorkerRegistration);
        }
      });
      await page.route('**/@vite/client*', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/javascript',
          body: 'export const createHotContext=()=>({accept(){},dispose(){},prune(){},invalidate(){},on(){},off(){},send(){}});export const updateStyle=()=>{};export const removeStyle=()=>{};export const injectQuery=(id)=>id;',
        }),
      );
      await page.route('**/', async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname !== '/' || route.request().resourceType() !== 'document') {
          await route.continue();
          return;
        }
        const response = await route.fetch();
        const html = (await response.text())
          .replace(/props="([^"]*&quot;initialSectorTrend&quot;[^"]*)"/, (_m, raw: string) => {
            const decoded = raw
              .replace(/&quot;/g, '"')
              .replace(/&#39;/g, "'")
              .replace(/&lt;/g, '<')
              .replace(/&gt;/g, '>')
              .replace(/&amp;/g, '&');
            const parsed = JSON.parse(decoded) as Record<string, unknown>;
            parsed.initialSectorTrend = [0, null];
            const encoded = JSON.stringify(parsed).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
            return `props="${encoded}"`;
          })
          .replace(/<script type="module" src="\/@vite\/client"><\/script>/, '');
        await route.fulfill({ response, body: html });
      });
    }

    await page.route('**/api/market-pulse', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          items: [
            {
              id: 'usdkrw',
              label: '원/달러',
              value: 1400,
              valueDisplay: '1,400.0',
              change: 0,
              changePct: 0,
              changeDisplay: '0.00%',
              direction: 'flat',
            },
          ],
          fetchedAt: new Date().toISOString(),
          stale: false,
        }),
      }),
    );
    await page.route('**/api/sector-flow', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ items: [], fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );
    await page.route('**/api/sector-holdings**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          sectorTicker: 'XLE',
          sectorLabel: '에너지',
          sectorCode: 'power_energy',
          items: [],
          summary: {
            '1d': { avgReturnPct: 0, avgReturnDisplay: '0.00%', direction: 'flat', upCount: 0, downCount: 0, flatCount: 0, topGainerTicker: null, topLoserTicker: null },
            '1w': { avgReturnPct: 0, avgReturnDisplay: '0.00%', direction: 'flat', upCount: 0, downCount: 0, flatCount: 0, topGainerTicker: null, topLoserTicker: null },
            '1m': { avgReturnPct: 0, avgReturnDisplay: '0.00%', direction: 'flat', upCount: 0, downCount: 0, flatCount: 0, topGainerTicker: null, topLoserTicker: null },
          },
          valuationSummary: { avgTrailingPe: null, avgTrailingPeDisplay: null, avgForwardPe: null, avgForwardPeDisplay: null, lowestPeTicker: null, highestPeTicker: null, belowAvgCount: 0, aboveAvgCount: 0 },
          totalMarketCap: 0,
          totalMarketCapDisplay: '$0',
          fetchedAt: new Date().toISOString(),
          stale: true,
        }),
      }),
    );
    await page.route('**/api/sector-trend*', (route) => {
      const reqUrl = new URL(route.request().url());
      if (reqUrl.searchParams.get('span') === '5y') {
        longSpanFetchCount += 1;
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(buildWeeklyTrendPayload()),
        });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(buildTrendPayload(perReadyFlag)),
      });
    });

    await page.goto('/');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    const viewport = page.viewportSize()!;
    const donutSection = page.getByTestId('signature-donut');
    const trendSection = page.getByTestId('sector-trend-chart');
    await expect(page.getByTestId('market-board-mobile-tabs')).toHaveCount(0);
    await expect(donutSection).toBeVisible();
    await expect(trendSection).toBeVisible();
    if (viewport.width < 1024) {
      // Mobile: no segmented 2-tab switcher; Bubble Map (with 2-col sector chips) and 9-Sector Trend Line stack vertically
      await expect(page.getByTestId('sector-flow-mobile-chips')).toBeVisible();
    }
    await expect(trendSection.locator('[data-trend-benchmark="SPY"]')).toBeVisible();
    await expect(trendSection.locator('[data-trend-metric="return"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(trendSection.locator('[data-trend-range="3m"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(trendSection.locator('[data-trend-metric="per"]')).toHaveCount(0);

    // Layered 9-sector view: 3~4 foreground highlighted lines + remaining thin background lines = 9 total, and 9 toggle cells exist
    const initialLineCount = await trendSection.locator('[data-trend-line]').count();
    const initialBgLineCount = await trendSection.locator('[data-trend-bg-line]').count();
    expect(initialLineCount).toBeGreaterThanOrEqual(3);
    expect(initialLineCount).toBeLessThanOrEqual(4);
    expect(initialLineCount + initialBgLineCount).toBe(9);
    await expect(trendSection.locator('[data-trend-toggle]')).toHaveCount(9);
    await expect(trendSection.locator('[data-trend-yaxis="left"]').first()).toBeVisible();
    await expect(trendSection.locator('[data-trend-yaxis="right"]').first()).toBeVisible();

    // Verify responsive geometry across Desktop (>= 1024px) & Mobile (< 1024px)
    const layoutMetrics = await page.evaluate(() => {
      const donut = document.querySelector('[data-testid="signature-donut"]')!.getBoundingClientRect();
      const trend = document.querySelector('[data-testid="sector-trend-chart"]')!.getBoundingClientRect();
      const trendSvg = document.querySelector('[data-testid="sector-trend-chart"] svg')!.getBoundingClientRect();
      const feed = document.querySelector('[data-feed-section]')!.getBoundingClientRect();
      const cards = Array.from(document.querySelectorAll('[data-feed-card]')).map((el) =>
        el.getBoundingClientRect(),
      );
      return {
        donut,
        trend,
        trendSvg,
        feed,
        cards,
        docOverflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    expect(layoutMetrics.docOverflow).toBeLessThanOrEqual(1);

    if (viewport.width >= 1024) {
      // Desktop: [Round Map | Sector Trend] side-by-side on top row, full-width research feed strictly below both
      expect(Math.abs(layoutMetrics.donut.top - layoutMetrics.trend.top)).toBeLessThanOrEqual(20);
      expect(layoutMetrics.donut.right).toBeLessThanOrEqual(layoutMetrics.trend.left + 2);
      expect(layoutMetrics.feed.top).toBeGreaterThanOrEqual(
        Math.max(layoutMetrics.donut.bottom, layoutMetrics.trend.bottom) - 2,
      );
      // Unfiltered 3-card feed: card 0 full-width lead, cards 1 & 2 side-by-side 2-column grid with proper excerpt-to-chips gap
      expect(layoutMetrics.cards.length).toBeGreaterThanOrEqual(3);
      expect(layoutMetrics.cards[0]!.width).toBeGreaterThan(layoutMetrics.cards[1]!.width * 1.4);
      expect(Math.abs(layoutMetrics.cards[1]!.top - layoutMetrics.cards[2]!.top)).toBeLessThanOrEqual(8);
      expect(layoutMetrics.cards[1]!.right).toBeLessThanOrEqual(layoutMetrics.cards[2]!.left + 2);
      const compactCardGaps = await page.evaluate(() =>
        Array.from(document.querySelectorAll('[data-feed-card][data-grid-col]'))
          .map((card) => {
            const p = card.querySelector('p');
            const chipWrap = card.querySelector('[data-company-chip]')?.closest('div')?.parentElement;
            if (!p || !chipWrap) return null;
            return Math.round(chipWrap.getBoundingClientRect().top - p.getBoundingClientRect().bottom);
          })
          .filter((g): g is number => g !== null),
      );
      for (const gap of compactCardGaps) {
        expect(gap).toBeGreaterThanOrEqual(10);
      }

      // Verify 1440px & 1920px wide desktop preserve zero overflow, flush bottom lines, and zero SVG height inflation gap
      for (const wideW of [1440, 1920]) {
        await page.setViewportSize({ width: wideW, height: 1080 });
        const wideAudit = await page.evaluate(() => {
          const left = document.querySelector('[data-testid="signature-donut"]')!;
          const right = document.querySelector('[data-testid="sector-trend-chart"]')!;
          const lk = Array.from(left.children).map((c) => c.getBoundingClientRect());
          return {
            overflow: document.documentElement.scrollWidth - window.innerWidth,
            bottomDelta: Math.abs(Math.round(left.getBoundingClientRect().bottom - right.getBoundingClientRect().bottom)),
            leftGap: lk.length >= 3 ? Math.round(lk[2]!.top - lk[1]!.bottom) : 0,
          };
        });
        expect(wideAudit.overflow).toBeLessThanOrEqual(1);
        expect(wideAudit.bottomDelta).toBeLessThanOrEqual(2);
        expect(wideAudit.leftGap).toBeLessThanOrEqual(4);
      }
      await page.setViewportSize(viewport);
    } else {
      // Mobile: Bubble Map sits strictly above 9-Sector Trend Line, which sits strictly above Research Feed
      expect(layoutMetrics.donut.height).toBeGreaterThan(200);
      expect(layoutMetrics.trend.height).toBeGreaterThan(200);
      expect(layoutMetrics.donut.top).toBeLessThan(layoutMetrics.trend.top);
      expect(layoutMetrics.donut.bottom).toBeLessThanOrEqual(layoutMetrics.trend.top + 2);
      expect(layoutMetrics.trend.bottom).toBeLessThanOrEqual(layoutMetrics.feed.top + 2);
      expect(layoutMetrics.trendSvg.width).toBeGreaterThan(200);
      expect(layoutMetrics.trendSvg.right).toBeLessThanOrEqual(viewport.width + 1);

      // Verify 390px standard mobile & 360px narrow mobile preserve zero overflow and vertical stack order
      for (const mobileW of [390, 360]) {
        await page.setViewportSize({ width: mobileW, height: 844 });
        const mobileAudit = await page.evaluate(() => {
          const bubbleBox = document.querySelector('[data-testid="signature-donut"]')!.getBoundingClientRect();
          const trendBox = document.querySelector('[data-testid="sector-trend-chart"]')!.getBoundingClientRect();
          const trendSvgBox = document.querySelector('[data-testid="sector-trend-chart"] svg')!.getBoundingClientRect();
          return {
            scrollOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            bubbleY: bubbleBox.y,
            bubbleBottom: bubbleBox.bottom,
            trendY: trendBox.y,
            trendSvgWidth: trendSvgBox.width,
            trendSvgRight: trendSvgBox.right,
          };
        });
        expect(mobileAudit.scrollOverflow).toBeLessThanOrEqual(0);
        expect(mobileAudit.bubbleY).toBeLessThan(mobileAudit.trendY);
        expect(mobileAudit.bubbleBottom).toBeLessThanOrEqual(mobileAudit.trendY + 2);
        expect(mobileAudit.trendSvgWidth).toBeGreaterThan(200);
        expect(mobileAudit.trendSvgRight).toBeLessThanOrEqual(mobileW + 1);
      }
      await page.setViewportSize(viewport);
    }

    const measureTrendStability = () =>
      page.evaluate(() => {
        const section = document.querySelector('[data-testid="sector-trend-chart"]')?.getBoundingClientRect();
        const header = document.querySelector('[data-testid="trend-header"]')?.getBoundingClientRect();
        const readout = document.querySelector('[data-testid="trend-readout"]')?.getBoundingClientRect();
        const svg = document.querySelector('[data-testid="sector-trend-chart"] svg')?.getBoundingClientRect();
        return {
          headerH: header ? Math.round(header.height) : 0,
          readoutH: readout ? Math.round(readout.height) : 0,
          svgOffsetTop: section && svg ? Math.round(svg.top - section.top) : 0,
        };
      });

    const baselineLayout = await measureTrendStability();

    // Switch metric to '거래대금 비중': S&P 500 benchmark hides, readout includes KRW daily volume in parentheses
    await trendSection.locator('[data-trend-metric="flow_share"]').click();
    await expect(trendSection.locator('[data-trend-metric="flow_share"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(trendSection.locator('[data-trend-benchmark="SPY"]')).toHaveCount(0);
    await expect(page.getByTestId('trend-readout')).toContainText('%');
    await expect(page.getByTestId('trend-readout')).toContainText('조)');
    const flowShareLayout = await measureTrendStability();
    expect(Math.abs(flowShareLayout.headerH - baselineLayout.headerH)).toBeLessThanOrEqual(1);
    expect(Math.abs(flowShareLayout.readoutH - baselineLayout.readoutH)).toBeLessThanOrEqual(1);
    expect(Math.abs(flowShareLayout.svgOffsetTop - baselineLayout.svgOffsetTop)).toBeLessThanOrEqual(1);

    // Pointer hover/tap on SVG updates crosshair vertical line and readout date (and resets on desktop mouseleave)
    const trendSvg = trendSection.locator('svg');
    await trendSvg.scrollIntoViewIfNeeded();
    const preHoverLayout = await measureTrendStability();
    const latestReadoutText = (await page.getByTestId('trend-readout').textContent()) ?? '';
    expect(latestReadoutText).toContain('기준');
    const svgBox = await trendSvg.boundingBox();
    expect(svgBox).toBeTruthy();
    if (viewport.width >= 1024) {
      await page.mouse.move(svgBox!.x + svgBox!.width * 0.35, svgBox!.y + svgBox!.height * 0.5);
      await expect(trendSection.getByTestId('trend-crosshair-line')).toHaveCount(1);
      const midReadoutText = (await page.getByTestId('trend-readout').textContent()) ?? '';
      expect(midReadoutText).not.toContain('기준');
      expect(midReadoutText).toContain('조)');
      const hoverLayout = await measureTrendStability();
      expect(Math.abs(hoverLayout.readoutH - preHoverLayout.readoutH)).toBeLessThanOrEqual(1);
      expect(Math.abs(hoverLayout.svgOffsetTop - preHoverLayout.svgOffsetTop)).toBeLessThanOrEqual(1);
      await page.mouse.move(svgBox!.x - 20, svgBox!.y - 20);
      await expect(trendSection.getByTestId('trend-crosshair-line')).toHaveCount(0);
      await expect(page.getByTestId('trend-readout')).toContainText('기준');
    } else {
      await trendSvg.click({ position: { x: Math.round(svgBox!.width * 0.35), y: Math.round(svgBox!.height * 0.5) } });
      await expect(trendSection.getByTestId('trend-crosshair-line')).toHaveCount(1);
      const tappedReadoutText = (await page.getByTestId('trend-readout').textContent()) ?? '';
      expect(tappedReadoutText).not.toContain('기준');
      expect(tappedReadoutText).toContain('조)');
      await trendSection.getByTestId('trend-crosshair-reset').click();
      await expect(trendSection.getByTestId('trend-crosshair-line')).toHaveCount(0);
      await expect(page.getByTestId('trend-readout')).toContainText('기준');
    }

    // Switch back to '수익률' and test period tabs (1개월, 1년, 5년, 3년)
    await trendSection.locator('[data-trend-metric="return"]').click();
    const range3mText = (await page.getByTestId('trend-date-range').textContent()) ?? '';
    await trendSection.locator('[data-trend-range="1y"]').click();
    await expect(trendSection.locator('[data-trend-range="1y"]')).toHaveAttribute('aria-pressed', 'true');
    const range1yText = (await page.getByTestId('trend-date-range').textContent()) ?? '';
    expect(range1yText).not.toBe(range3mText);
    await trendSection.locator('[data-trend-range="5y"]').click();
    await expect(trendSection.locator('[data-trend-range="5y"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('trend-date-range')).toContainText('21.12.20~');
    expect(longSpanFetchCount).toBe(1);
    await trendSection.locator('[data-trend-range="3y"]').click();
    await expect(trendSection.locator('[data-trend-range="3y"]')).toHaveAttribute('aria-pressed', 'true');
    expect(longSpanFetchCount).toBe(1);
    await trendSection.locator('[data-trend-metric="flow_share"]').click();
    await expect(page.getByTestId('trend-readout')).toContainText('주간');
    const weeklyFlowLayout = await measureTrendStability();
    expect(Math.abs(weeklyFlowLayout.headerH - preHoverLayout.headerH)).toBeLessThanOrEqual(1);
    expect(Math.abs(weeklyFlowLayout.readoutH - preHoverLayout.readoutH)).toBeLessThanOrEqual(1);
    expect(Math.abs(weeklyFlowLayout.svgOffsetTop - preHoverLayout.svgOffsetTop)).toBeLessThanOrEqual(1);
    await trendSection.locator('[data-trend-metric="return"]').click();
    await trendSection.locator('[data-trend-range="1m"]').click();
    await expect(trendSection.locator('[data-trend-range="1m"]')).toHaveAttribute('aria-pressed', 'true');

    // Bottom 9-sector legend toggles enforce max 5 visible lines and keep readout height stable on 5-line weekly flow
    const inactiveToggles = trendSection.locator('[data-trend-toggle][aria-pressed="false"]');
    while ((await trendSection.locator('[data-trend-toggle][aria-pressed="true"]').count()) < 5) {
      await inactiveToggles.first().click();
    }
    expect(await trendSection.locator('[data-trend-line]').count()).toBe(5);
    await trendSection.locator('[data-trend-range="5y"]').click();
    await trendSection.locator('[data-trend-metric="flow_share"]').click();
    while ((await trendSection.locator('[data-trend-toggle][aria-pressed="true"]').count()) < 5) {
      await inactiveToggles.first().click();
    }
    expect(await trendSection.locator('[data-trend-line]').count()).toBe(5);
    const fiveLineWeeklyLayout = await measureTrendStability();
    expect(Math.abs(fiveLineWeeklyLayout.headerH - preHoverLayout.headerH)).toBeLessThanOrEqual(1);
    expect(Math.abs(fiveLineWeeklyLayout.readoutH - preHoverLayout.readoutH)).toBeLessThanOrEqual(1);
    expect(Math.abs(fiveLineWeeklyLayout.svgOffsetTop - preHoverLayout.svgOffsetTop)).toBeLessThanOrEqual(1);
    await trendSection.locator('[data-trend-metric="return"]').click();
    await trendSection.locator('[data-trend-range="1m"]').click();
    while ((await trendSection.locator('[data-trend-toggle][aria-pressed="true"]').count()) < 5) {
      await inactiveToggles.first().click();
    }
    const sixthTicker = await inactiveToggles.first().getAttribute('data-trend-toggle');
    expect(sixthTicker).toBeTruthy();
    await inactiveToggles.first().click();
    expect(await trendSection.locator('[data-trend-line]').count()).toBe(5);
    await expect(trendSection.locator(`[data-trend-line="${sixthTicker}"]`)).toBeVisible();

    // Desktop hover-only sync from left Round map legend row -> right trend chart emphasis line
    if (viewport.width >= 1280) {
      const legendXlv = page.locator('[data-legend-ticker="XLV"]');
      if (await legendXlv.isVisible()) {
        await legendXlv.hover();
        await expect(trendSection).toHaveAttribute('data-trend-focused-ticker', 'XLV');
        await expect(trendSection.locator('[data-trend-line="XLV"]')).toHaveAttribute(
          'data-trend-emphasized',
          'true',
        );
        await page.mouse.move(10, 10);
        await expect(trendSection).toHaveAttribute('data-trend-focused-ticker', '');
      }
    }

    // Left/Top Round map click syncs directly to trend chart main emphasis line & filters bottom feed
    // without shifting donut header height or bubble lens vertical offset
    await donutSection.scrollIntoViewIfNeeded();
    await expect(donutSection).toBeVisible();
    await expect(trendSection).toBeVisible();
    const measureDonutHeader = () =>
      page.evaluate(() => {
        const donut = document.querySelector('[data-testid="signature-donut"]')?.getBoundingClientRect();
        const header = document.querySelector('[data-testid="donut-header"]')?.getBoundingClientRect();
        const svg = document.querySelector('[data-testid="signature-donut"] svg[role="group"]')?.getBoundingClientRect();
        return {
          headerH: header ? Math.round(header.height) : 0,
          svgOffsetTop: donut && svg ? Math.round(svg.top - donut.top) : 0,
        };
      });
    const beforeDrilldown = await measureDonutHeader();
    await page.locator('[data-donut-ticker="XLE"]').click();
    await expect(trendSection).toHaveAttribute('data-trend-focused-ticker', 'XLE');
    await expect(trendSection.locator('[data-trend-line="XLE"]')).toHaveAttribute(
      'data-trend-emphasized',
      'true',
    );
    expect(page.url()).toContain('sector=power_energy');
    const duringDrilldown = await measureDonutHeader();
    expect(Math.abs(duringDrilldown.headerH - beforeDrilldown.headerH)).toBeLessThanOrEqual(1);
    expect(Math.abs(duringDrilldown.svgOffsetTop - beforeDrilldown.svgOffsetTop)).toBeLessThanOrEqual(1);
    await page.getByTestId('sector-drilldown-back').click();
    await expect(trendSection).toHaveAttribute('data-trend-focused-ticker', '');
    const afterDrilldown = await measureDonutHeader();
    expect(Math.abs(afterDrilldown.headerH - beforeDrilldown.headerH)).toBeLessThanOrEqual(1);
    expect(Math.abs(afterDrilldown.svgOffsetTop - beforeDrilldown.svgOffsetTop)).toBeLessThanOrEqual(1);

    // Auto-unlocked PER tab when perHistory.ready === true (5+ trading days accumulated)
    perReadyFlag = true;
    await page.goto('/');
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
    await expect(page.getByTestId('market-board-mobile-tabs')).toHaveCount(0);
    const perTab = page.getByTestId('sector-trend-chart').locator('[data-trend-metric="per"]');
    await expect(perTab).toBeVisible();
    await perTab.click();
    await expect(perTab).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('trend-readout')).toContainText('TTM');
    await expect(page.getByTestId('trend-readout')).toContainText('배');
    expect(await page.getByTestId('sector-trend-chart').locator('[data-trend-line]').count()).toBe(4);

    // Zero JetBrains Mono on Hangul and zero unauthorized box-shadows inside SectorTrendChart
    const styleAudit = await page.evaluate(() => {
      const monoHangul: string[] = [];
      const badShadows: string[] = [];
      for (const el of document.querySelectorAll('[data-testid="sector-trend-chart"] *')) {
        const style = getComputedStyle(el);
        if (style.boxShadow && style.boxShadow !== 'none') {
          badShadows.push(el.tagName);
        }
        if (style.fontFamily.includes('JetBrains Mono')) {
          let text = '';
          for (const node of el.childNodes) {
            if (node.nodeType === 3) text += node.textContent || '';
          }
          if (/[가-힣]/.test(text)) monoHangul.push(text.trim());
        }
      }
      return { monoHangul, badShadows };
    });
    expect(styleAudit).toEqual({ monoHangul: [], badShadows: [] });
    expect(consoleErrors).toEqual([]);
  });
});
