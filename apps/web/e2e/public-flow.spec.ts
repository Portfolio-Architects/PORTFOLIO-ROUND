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
    await expect(page.getByTestId('home-feed-archive-link')).toHaveAttribute('href', '/research');

    const loadMoreBtn = page.getByTestId('home-feed-load-more');
    await expect(loadMoreBtn).toBeVisible();
    await loadMoreBtn.click();

    const expandedVisible = Number(await page.getByTestId('feed-visible-count').textContent());
    expect(expandedVisible).toBe(6);
    expect(await page.locator('[data-feed-card]').count()).toBe(6);
    await expect(loadMoreBtn).toHaveCount(0);

    // Click macro_shift bubble -> visible count and DOM card count MUST match
    const macroBubble = page.locator('[data-donut-slice="macro_shift"]').first();
    const expectedMacroCount = Number(await macroBubble.getAttribute('data-sector-count'));
    expect(expectedMacroCount).toBeGreaterThanOrEqual(1);
    await macroBubble.click();
    await expect(page.getByTestId('feed-visible-count')).toHaveText(String(expectedMacroCount));
    expect(await page.locator('[data-feed-card]').count()).toBe(expectedMacroCount);
    expect(page.url()).toContain('sector=macro_shift');
    await macroBubble.click(); // unselect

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
      // Mobile / narrow viewport: borderless equal-width bottom bar with coral active dot, zero footer overlap
      const mobileState = await inspectPlacement();
      expect(mobileState.position).toBe('fixed');
      expect(Math.abs(mobileState.bottom - mobileState.innerHeight)).toBeLessThanOrEqual(1);
      expect(mobileState.top).toBeGreaterThan(mobileState.innerHeight / 2);
      expect(mobileState.borderTopWidth).toBe('0px');
      expect(mobileState.borderBottomWidth).toBe('0px');
      expect(mobileState.dockBorderRadius).toBe(0);
      expect(mobileState.dockBorderTopWidth).toBe('0px');
      expect(mobileState.dockBorderBottomWidth).toBe('0px');
      expect(mobileState.activeBg).toBe('rgba(0, 0, 0, 0)');
      expect(mobileState.afterWidth).toBe('4px');
      expect(mobileState.afterHeight).toBe('4px');
      expect(mobileState.tabWidthSpread).toBeLessThanOrEqual(1);
      expect(mobileState.tabGapSpread).toBeLessThanOrEqual(1);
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

      // Desktop masthead height parity: section pages match Home (/) height across lg & xl viewports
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
          ).toBeLessThanOrEqual(1);
        }
      }
      await page.setViewportSize(originalDesktopVp);
      await page.goto('/');

      // Resizing desktop window to narrow view (900px) switches nav bar to borderless equal-width bottom bar
      await page.setViewportSize({ width: 900, height: 760 });
      const narrowState = await inspectPlacement();
      expect(narrowState.position).toBe('fixed');
      expect(Math.abs(narrowState.bottom - narrowState.innerHeight)).toBeLessThanOrEqual(1);
      expect(narrowState.borderTopWidth).toBe('0px');
      expect(narrowState.borderBottomWidth).toBe('0px');
      expect(narrowState.dockBorderRadius).toBe(0);
      expect(narrowState.dockBorderTopWidth).toBe('0px');
      expect(narrowState.dockBorderBottomWidth).toBe('0px');
      expect(narrowState.activeBg).toBe('rgba(0, 0, 0, 0)');
      expect(narrowState.afterWidth).toBe('4px');
      expect(narrowState.afterHeight).toBe('4px');
      expect(narrowState.tabWidthSpread).toBeLessThanOrEqual(1);
      expect(narrowState.tabGapSpread).toBeLessThanOrEqual(1);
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

    // Force SSR MarketPulseStrip prop to hydrate with null snapshot so mocked 4-item /api/market-pulse is deterministic regardless of local D1 cache
    await page.route('**/', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname !== '/' || route.request().resourceType() !== 'document') {
        await route.continue();
        return;
      }
      const response = await route.fetch();
      let html = await response.text();
      html = html.replace(
        /props="\{&quot;initialSnapshot&quot;:\[0,(?:null|\{[\s\S]*?\})\]\}"/,
        'props="{&quot;initialSnapshot&quot;:[0,null]}"',
      );
      await route.fulfill({ response, body: html });
    });

    await page.route('**/api/sector-flow', (route) => route.abort());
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
      // Mobile: compact sticky top masthead (<= 115px) with USD/KRW top-right & S&P 500 / KOSPI / US 10Y single bottom row
      expect(checks.mastheadPosition).toBe('sticky');
      expect(checks.mastheadTop).toBe(0);
      expect(checks.mastheadHeight).toBeLessThanOrEqual(115);
      expect(checks.spRect.top).toBeGreaterThanOrEqual(checks.fxRect.bottom);

      // 360px narrow mobile audit: brand, USD/KRW anchor & search button never overlap and nav fits 4 tabs cleanly
      await page.setViewportSize({ width: 360, height: 640 });
      const narrowMasthead = await page.evaluate(() => {
        const brand = document.querySelector('a[data-masthead-brand]')!.getBoundingClientRect();
        const fx = document.querySelector('[data-market-item="usdkrw"]')!.getBoundingClientRect();
        const searchBtn = document.getElementById('mobile-search-toggle')!.getBoundingClientRect();
        const nav = document.querySelector('header[data-site-nav] nav')!;
        return {
          brandRight: brand.right,
          fxLeft: fx.left,
          fxRight: fx.right,
          searchLeft: searchBtn.left,
          searchWidth: searchBtn.width,
          searchHeight: searchBtn.height,
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          navOverflow: nav.scrollWidth - nav.clientWidth,
        };
      });
      expect(narrowMasthead.brandRight).toBeLessThanOrEqual(narrowMasthead.fxLeft + 1);
      expect(narrowMasthead.fxRight).toBeLessThanOrEqual(narrowMasthead.searchLeft + 1);
      expect(narrowMasthead.searchWidth).toBeGreaterThanOrEqual(36);
      expect(narrowMasthead.searchHeight).toBeGreaterThanOrEqual(36);
      expect(narrowMasthead.docOverflow).toBeLessThanOrEqual(1);
      expect(narrowMasthead.navOverflow).toBeLessThanOrEqual(1);

      // Scroll down to trigger compact 1-row masthead and verify brand, USD/KRW & 32px search button never overlap
      await page.evaluate(() => window.scrollTo(0, 260));
      await expect(page.locator('section[data-site-masthead]')).toHaveAttribute(
        'data-compact',
        'true',
      );
      const compactMasthead = await page.evaluate(() => {
        const brand = document.querySelector('a[data-masthead-brand]')!.getBoundingClientRect();
        const fx = document.querySelector('[data-market-item="usdkrw"]')!.getBoundingClientRect();
        const searchBtn = document.getElementById('mobile-search-toggle')!.getBoundingClientRect();
        const marqueeEl = document.querySelector('[data-testid="market-pulse-marquee"]')!;
        return {
          brandRight: brand.right,
          fxLeft: fx.left,
          fxRight: fx.right,
          searchLeft: searchBtn.left,
          searchWidth: searchBtn.width,
          searchHeight: searchBtn.height,
          marqueeVisibility: getComputedStyle(marqueeEl).visibility,
        };
      });
      expect(compactMasthead.brandRight).toBeLessThanOrEqual(compactMasthead.fxLeft + 1);
      expect(compactMasthead.fxRight).toBeLessThanOrEqual(compactMasthead.searchLeft + 1);
      expect(compactMasthead.searchWidth).toBeGreaterThanOrEqual(32);
      expect(compactMasthead.searchHeight).toBeGreaterThanOrEqual(32);
      expect(compactMasthead.marqueeVisibility).toBe('hidden');
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.setViewportSize(viewport);
    } else if (viewport.width >= 1024) {
      // Desktop: non-sticky masthead below sticky top nav bar, single inline row on right
      expect(checks.mastheadPosition).toBe('static');
      expect(Math.abs(checks.fxRect.top - checks.spRect.top)).toBeLessThanOrEqual(2);
      expect(checks.stripRect.top).toBeGreaterThanOrEqual(checks.navRect.bottom);
    }

    // Marquee keyboard pause/resume via Enter & Space genuinely toggles animation-play-state with unmasked outline
    const marquee = page.getByTestId('market-pulse-marquee');
    const track = marquee.locator('.market-marquee-track');
    await expect(marquee).toHaveAttribute('aria-pressed', 'false');
    await page.locator('a[data-masthead-brand]').focus();
    await page.keyboard.press('Tab');
    if (viewport.width < 1024) {
      // On mobile/tablet, #mobile-search-toggle sits between brand and marquee
      await page.keyboard.press('Tab');
    }
    const marqueeFocused = await marquee.evaluate((el) => ({
      isActive: document.activeElement === el,
      outlineStyle: getComputedStyle(el).outlineStyle,
      maskImage: getComputedStyle(el).maskImage,
    }));
    expect(marqueeFocused.isActive).toBe(true);
    expect(marqueeFocused.outlineStyle).toBe('solid');
    expect(marqueeFocused.maskImage).toBe('none');
    await expect(track).toHaveCSS('animation-play-state', 'running');
    await page.keyboard.press('Enter');
    await expect(marquee).toHaveAttribute('aria-pressed', 'true');
    await expect(track).toHaveAttribute('data-paused', 'true');
    await expect(track).toHaveCSS('animation-play-state', 'paused');
    await page.keyboard.press('Space');
    await expect(marquee).toHaveAttribute('aria-pressed', 'false');
    await expect(track).toHaveAttribute('data-paused', 'false');
    await expect(track).toHaveCSS('animation-play-state', 'running');

    // Non-home pages (e.g. /about) MUST NOT render market pulse strip
    await page.goto('/about');
    await expect(page.getByTestId('market-pulse-strip')).toHaveCount(0);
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
            '1d': { returnPct: 2.08, returnDisplay: '+2.08%', direction: 'up', dollarVolume: 2_760_000_000, dollarVolumeDisplay: '$2.76B', sharePct: 18.2 },
            '1w': { returnPct: 5.4, returnDisplay: '+5.40%', direction: 'up', dollarVolume: 14_200_000_000, dollarVolumeDisplay: '$14.2B', sharePct: 19.1 },
            '1m': { returnPct: 3.1, returnDisplay: '+3.10%', direction: 'up', dollarVolume: 56_000_000_000, dollarVolumeDisplay: '$56.0B', sharePct: 18.5 },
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
            '1d': { returnPct: -0.49, returnDisplay: '-0.49%', direction: 'down', dollarVolume: 2_370_000_000, dollarVolumeDisplay: '$2.37B', sharePct: 15.6 },
            '1w': { returnPct: 1.8, returnDisplay: '+1.80%', direction: 'up', dollarVolume: 15_100_000_000, dollarVolumeDisplay: '$15.1B', sharePct: 20.3 },
            '1m': { returnPct: -0.85, returnDisplay: '-0.85%', direction: 'down', dollarVolume: 48_000_000_000, dollarVolumeDisplay: '$48.0B', sharePct: 15.9 },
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
            '1d': { returnPct: -0.31, returnDisplay: '-0.31%', direction: 'down', dollarVolume: 2_280_000_000, dollarVolumeDisplay: '$2.28B', sharePct: 15.0 },
            '1w': { returnPct: 1.2, returnDisplay: '+1.20%', direction: 'up', dollarVolume: 10_500_000_000, dollarVolumeDisplay: '$10.5B', sharePct: 14.1 },
            '1m': { returnPct: 0.9, returnDisplay: '+0.90%', direction: 'up', dollarVolume: 42_000_000_000, dollarVolumeDisplay: '$42.0B', sharePct: 13.9 },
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
        '1d': { totalDollarVolume: 15_220_000_000, totalDollarVolumeDisplay: '$15.2B', avgReturnPct: 0.48, avgReturnDisplay: '+0.48%', direction: 'up', upCount: 6, downCount: 3, flatCount: 0, leaderTicker: 'XLK' },
        '1w': { totalDollarVolume: 74_400_000_000, totalDollarVolumeDisplay: '$74.4B', avgReturnPct: 2.66, avgReturnDisplay: '+2.66%', direction: 'up', upCount: 9, downCount: 0, flatCount: 0, leaderTicker: 'XLV' },
        '1m': { totalDollarVolume: 302_000_000_000, totalDollarVolumeDisplay: '$302B', avgReturnPct: 1.5, avgReturnDisplay: '+1.50%', direction: 'up', upCount: 7, downCount: 2, flatCount: 0, leaderTicker: 'XLK' },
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
    await page.route('**/api/sector-flow', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockSectorFlow),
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

    // 1D default: KPI shows 21.3조원 ($15.22B × 1,400 KRW/USD) + sector average PER (TTM first, FWD second); #1 ranked bubble is XLK
    await expect(page.getByTestId('donut-center-value')).toHaveText('21.3조원');
    await expect(page.getByTestId('sector-valuation-avg')).toContainText('TTM PER 21.1배 · FWD 17.4배');

    // Dotted-underline TTM trigger opens the PER glossary popover cleanly and closes on Escape
    const flowTtmTrigger = page.getByTestId('sector-valuation-avg').locator('[data-per-term="ttm"]');
    await flowTtmTrigger.click();
    const perPopover = page.getByTestId('per-term-popover');
    await expect(perPopover).toBeVisible();
    await expect(perPopover).toHaveAttribute('data-highlighted-term', 'ttm');
    await expect(perPopover).toContainText('최근 12개월 실제 실적 기준 PER');
    await expect(perPopover).toContainText('향후 1년 예상 실적 기준 PER');
    await page.keyboard.press('Escape');
    await expect(perPopover).toHaveCount(0);

    await expect(page.locator('[data-donut-ticker]').first()).toHaveAttribute(
      'data-donut-ticker',
      'XLK',
    );
    const kpiHeightFlowDefault = await page
      .getByTestId('sector-flow-kpi')
      .evaluate((el) => el.getBoundingClientRect().height);

    // Switch to 1W -> KPI updates to 104.2조원 ($74.4B × 1,400) and #1 ranked bubble shifts to XLV ($15.1B)
    await page.locator('[data-period-btn="1w"]').click();
    await expect(page.getByTestId('donut-center-value')).toHaveText('104.2조원');
    await expect(page.locator('[data-donut-ticker]').first()).toHaveAttribute(
      'data-donut-ticker',
      'XLV',
    );

    // Clicking XLK updates KPI readout to 19.9조 ($14.2B × 1,400), displays trailing & forward PER, fills Focus Ring share, and syncs ?sector=semiconductor_ai URL filter
    await page.locator('[data-donut-ticker="XLK"]').click();
    await expect(page.getByTestId('donut-center-value')).toHaveText('19.9조');
    await expect(page.getByTestId('sector-valuation-detail')).toContainText('TTM PER 25.5배');
    await expect(page.getByTestId('sector-valuation-detail')).toContainText('FWD 18.2배');
    await expect(page.getByTestId('sector-focus-ring')).toHaveAttribute('data-focus-share', '19.1');
    expect(page.url()).toContain('sector=semiconductor_ai');
    const kpiHeightFlowActive = await page
      .getByTestId('sector-flow-kpi')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(Math.abs(kpiHeightFlowActive - kpiHeightFlowDefault)).toBeLessThanOrEqual(1);

    // Switch to PER view tab -> shows 9 sectors sorted by Trailing (TTM) PER with TTM primary & FWD sub inside bubbles + min/max/avg stats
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

    // Clear selection in PER mode -> KPI shows 9-sector average TTM & FWD PER with zero layout shift
    await page.getByRole('button', { name: '전체 보기' }).click();
    await expect(page.getByTestId('donut-center-value')).toHaveText('21.1배');
    await expect(page.getByTestId('sector-valuation-avg')).toContainText('FWD 평균 17.4배');
    const kpiHeightPerDefault = await page
      .getByTestId('sector-flow-kpi')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(Math.abs(kpiHeightPerDefault - kpiHeightFlowDefault)).toBeLessThanOrEqual(1);

    // Clicking FWD trigger in PER mode opens popover highlighting FWD and toggles closed on second click
    const perFwdTrigger = page.getByTestId('sector-valuation-avg').locator('[data-per-term="fwd"]');
    await perFwdTrigger.click();
    await expect(perPopover).toBeVisible();
    await expect(perPopover).toHaveAttribute('data-highlighted-term', 'fwd');
    await perFwdTrigger.click();
    await expect(perPopover).toHaveCount(0);

    // Clicking Lowest PER stat cell filters feed to power_energy
    await page.locator('[data-flow-stat="low-pe"]').click();
    expect(page.url()).toContain('sector=power_energy');
    await expect(page.getByTestId('donut-center-value')).toHaveText('12.9배');

    // Verify zero JetBrains Mono on Hangul inside SignatureDonut
    const monoHangul = await page.evaluate(() => {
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
    expect(monoHangul).toEqual([]);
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
});
