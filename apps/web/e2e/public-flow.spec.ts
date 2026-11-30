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
});
