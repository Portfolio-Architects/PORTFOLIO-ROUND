import fs from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';

async function readPngDimensions(filePath: string): Promise<{ width: number; height: number; magic: string }> {
  const bytes = await fs.readFile(filePath);
  return {
    magic: bytes.subarray(0, 8).toString('hex'),
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  };
}

async function runCleanUiAudit(page: Page) {
  return page.evaluate(() => {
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
    return { overflowPx, unauthorizedShadows, monoHangul };
  });
}

test.describe('Page-Specific Share Hooks, Dynamic OG & Share Cards E2E', () => {
  test('Page 1 (/investor-life): Challenge SSR OG, friend banner, same-seed completion comparison & counter-challenge share', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const challengePath =
      '/investor-life?seed=20260401&la=compound_investor&wb=over_10eok&fa=84&nw=185000&tp=8&ah=curly&af=horn_glasses';
    const ssrRes = await request.get(challengePath);
    expect(ssrRes.status()).toBe(200);
    const html = await ssrRes.text();
    expect(html).toContain('/og/life/compound_investor.png');
    expect(html).toContain('1983년생');
    expect(html).toContain('장기 복리 투자');
    expect(html).toMatch(/<link rel="canonical" href="[^"]+\/investor-life">/);
    expect(html).toMatch(/<meta property="og:url" content="[^"]+\/investor-life\?seed=20260401/);

    await page.goto(challengePath);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    await expect(page.getByTestId('il-challenge-banner')).toBeVisible();
    await expect(page.getByTestId('il-challenge-portrait')).toHaveAttribute(
      'data-avatar-hair',
      'curly',
    );
    await expect(page.getByTestId('il-challenge-portrait')).toHaveAttribute(
      'data-avatar-face',
      'horn_glasses',
    );
    // Editing player gender & name inline keeps challenger banner portrait strictly independent
    await page.getByTestId('il-birth-edit-avatar-toggle').click();
    await expect(page.getByTestId('il-hair-select')).toHaveCount(0);
    await expect(page.getByTestId('il-face-select')).toHaveCount(0);
    await page.getByTestId('il-gender-opt-female').click();
    await page.getByTestId('il-name-input').fill('도전자');
    await expect(page.getByTestId('il-birth-portrait')).toHaveAttribute(
      'data-avatar-gender',
      'female',
    );
    await expect(page.getByTestId('il-birth-portrait')).toHaveAttribute('data-age-stage', 'baby');
    await expect(page.getByTestId('il-birth-name')).toHaveText('도전자');
    await expect(page.getByTestId('il-challenge-portrait')).toHaveAttribute(
      'data-avatar-hair',
      'curly',
    );
    await expect(page.getByTestId('il-challenge-portrait')).toHaveAttribute(
      'data-avatar-face',
      'horn_glasses',
    );
    await page.getByTestId('il-birth-edit-avatar-toggle').click();
    await expect(page.getByTestId('il-challenge-banner')).toContainText('장기 복리 투자');
    await expect(page.getByTestId('il-challenge-banner')).toContainText('18억 5,000만 원');
    await expect(page.getByTestId('il-start-life-btn')).toHaveText('같은 조건으로 도전하기');

    const birthAudit = await runCleanUiAudit(page);
    expect(birthAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(birthAudit.unauthorizedShadows).toEqual([]);
    expect(birthAudit.monoHangul).toEqual([]);

    await page.getByTestId('il-start-life-btn').click();
    await expect(page.getByTestId('il-playing-stage')).toBeVisible();

    for (let guard = 0; guard < 220; guard += 1) {
      if (await page.getByTestId('il-epilogue-stage').isVisible()) break;
      const beatBtn = page.getByTestId('il-result-beat-continue');
      if (await beatBtn.isVisible()) {
        await beatBtn.click();
        continue;
      }
      const hubPanel = page.getByTestId('il-hub-panel');
      if (await hubPanel.isVisible()) {
        const autoAdvancing = (await hubPanel.getAttribute('data-auto-advancing')) === 'true';
        if (autoAdvancing) {
          const skipOverlay = page.getByTestId('il-hub-advance-skip-overlay');
          if (await skipOverlay.isVisible()) {
            await skipOverlay.click();
          } else {
            await page.getByTestId('il-living-canvas').click();
          }
          continue;
        }
        const skipAdvanceBtn = page.getByTestId('il-hub-skip-advance');
        if (await skipAdvanceBtn.isVisible()) {
          await skipAdvanceBtn.click();
          continue;
        }
        const enabledAction = page
          .locator('[data-testid^="il-hub-action-"]:not([disabled])')
          .first();
        if (await enabledAction.isVisible()) {
          await enabledAction.click();
          continue;
        }
        await page.waitForTimeout(50);
        continue;
      }
      const choices = page.locator('[data-testid^="il-choice-"]');
      const count = await choices.count();
      if (count === 0) {
        await page.waitForTimeout(50);
        continue;
      }
      await choices.nth(guard % count).click();
    }

    await expect(page.getByTestId('il-epilogue-stage')).toBeVisible();
    await expect(page.getByTestId('il-challenge-comparison')).toBeVisible();
    await expect(page.getByTestId('il-challenge-verdict')).toBeVisible();
    await expect(page.getByTestId('il-copy-text-btn')).toHaveText('맞도전장 공유하기');

    await page.getByTestId('il-copy-text-btn').click();
    await expect(page.getByTestId('il-copy-text-btn')).toHaveText('복사됨');

    const epilogueAudit = await runCleanUiAudit(page);
    expect(epilogueAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(epilogueAudit.unauthorizedShadows).toEqual([]);
    expect(epilogueAudit.monoHangul).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Page 2 (/tools/us-stock-tax & /tools/tax-saving-accounts): Zero-KRW SSR OG, shared benchmark banners & 1080x1080 PNG cards', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 2A. US Stock Tax shared link
    const taxSharePath = '/tools/us-stock-tax?sh=1&g=S&d=100&st=tlh_split&tp=10';
    const taxSsr = await request.get(taxSharePath);
    expect(taxSsr.status()).toBe(200);
    const taxHtml = await taxSsr.text();
    expect(taxHtml).toContain('/og/tools/us-stock-tax-s.png');
    expect(taxHtml).toContain('해외주식 양도세 방어 S등급');
    expect(taxHtml).toMatch(/<link rel="canonical" href="[^"]+\/tools\/us-stock-tax">/);
    expect(taxHtml).toMatch(/<meta property="og:url" content="[^"]+\/tools\/us-stock-tax\?sh=1/);
    const taxOgTitleMatch = taxHtml.match(/<meta property="og:title" content="([^"]+)"/);
    expect(taxOgTitleMatch?.[1] ?? '').not.toMatch(/\d[\d,]*\s*(?:억|만)\s*원/);

    await page.goto(taxSharePath);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    await expect(page.getByTestId('tool-shared-benchmark-banner')).toBeVisible();
    await expect(page.getByTestId('tool-shared-benchmark-banner')).toContainText('S등급');
    await expect(page.getByTestId('tool-shared-benchmark-live')).toContainText('D등급');

    // Enabling TLH + 2-year split updates live benchmark comparison to S등급
    await page.getByTestId('toggle-tlh').click();
    await page.getByTestId('toggle-two-year-split').click();
    await expect(page.getByTestId('tool-shared-benchmark-live')).toContainText('S등급');

    // Privacy-first PNG toggle defaults to OFF
    const amountToggle = page.getByTestId('share-include-amount-toggle');
    await expect(amountToggle).not.toBeChecked();

    const [taxDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('share-download-png-btn').click(),
    ]);
    expect(taxDownload.suggestedFilename()).toBe('round-us-stock-tax-s.png');
    const taxPngPath = await taxDownload.path();
    expect(taxPngPath).toBeTruthy();
    const taxDims = await readPngDimensions(taxPngPath!);
    expect(taxDims).toEqual({ magic: '89504e470d0a1a0a', width: 1080, height: 1080 });

    const taxAudit = await runCleanUiAudit(page);
    expect(taxAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(taxAudit.unauthorizedShadows).toEqual([]);
    expect(taxAudit.monoHangul).toEqual([]);

    // 2B. Tax-Saving Accounts shared link (preloaded rankings => 0 GET requests on salary switch)
    const accRankingGets: string[] = [];
    page.on('request', (req) => {
      if (req.method() === 'GET' && req.url().includes('/api/tools/ranking')) {
        accRankingGets.push(req.url());
      }
    });

    const accSharePath =
      '/tools/tax-saving-accounts?sh=1&g=S&st=combo_optimal&adv=24&y=20&pr=nasdaq100&tp=12';
    const accSsr = await request.get(accSharePath);
    expect(accSsr.status()).toBe(200);
    const accHtml = await accSsr.text();
    expect(accHtml).toContain('/og/tools/tax-saving-accounts-s.png');
    expect(accHtml).toContain('절세계좌 S등급');
    expect(accHtml).toContain('+24%');
    expect(accHtml).toMatch(/<link rel="canonical" href="[^"]+\/tools\/tax-saving-accounts">/);

    await page.goto(accSharePath);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    await expect(page.getByTestId('tool-shared-benchmark-banner')).toBeVisible();
    await expect(page.getByTestId('vs-hero-etf-pair')).toContainText('QQQ');
    await expect(page.getByTestId('tool-result-panel')).toBeVisible();
    await expect(page.getByTestId('share-include-amount-toggle')).not.toBeChecked();

    await page.getByTestId('salary-over_55m').click();
    await page.waitForTimeout(200);
    expect(accRankingGets).toHaveLength(0);

    // Direct-only baseline must display "0원" (never "+0원")
    await page.getByTestId('strategy-row-direct_only').click();
    await expect(page.getByTestId('tool-headline-value')).toHaveText('0원');
    await page.getByTestId('strategy-row-combo_optimal').click();

    await page.getByTestId('share-copy-text-btn').click();
    await expect(page.getByTestId('share-copy-text-btn')).toContainText('복사됨');

    const [accDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('share-download-png-btn').click(),
    ]);
    expect(accDownload.suggestedFilename()).toMatch(/^round-tax-saving-accounts-[sabcd]\.png$/);
    const accPngPath = await accDownload.path();
    expect(accPngPath).toBeTruthy();
    const accDims = await readPngDimensions(accPngPath!);
    expect(accDims).toEqual({ magic: '89504e470d0a1a0a', width: 1080, height: 1080 });

    const accAudit = await runCleanUiAudit(page);
    expect(accAudit.overflowPx).toBeLessThanOrEqual(1);
    expect(accAudit.unauthorizedShadows).toEqual([]);
    expect(accAudit.monoHangul).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Page 3 (/briefings/[slug]): SSR sector OG, mobile+desktop share bar & 1080x1350 4:5 summary card PNG', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const slug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
    const sharedPath = `/briefings/${slug}?sh=1`;
    const ssrRes = await request.get(sharedPath);
    expect(ssrRes.status()).toBe(200);
    const html = await ssrRes.text();
    expect(html).toMatch(/<meta property="og:image" content="https?:\/\/[^"]+\/og\/research-[^"]+\.png"/);
    expect(html).toMatch(new RegExp(`<link rel="canonical" href="[^"]+/briefings/${slug}">`));
    expect(html).toMatch(new RegExp(`<meta property="og:url" content="[^"]+/briefings/${slug}\\?sh=1">`));

    await page.goto(sharedPath);

    const shareBar = page.getByTestId('briefing-share-bar');
    await shareBar.scrollIntoViewIfNeeded();
    await expect(shareBar).toBeVisible();

    await page.getByTestId('briefing-share-link-btn').click();
    await expect(page.getByTestId('briefing-share-link-btn')).toHaveText('복사됨');

    const [cardDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('briefing-share-card-btn').click(),
    ]);
    expect(cardDownload.suggestedFilename()).toMatch(/^round-briefing-.+\.png$/);
    const pngPath = await cardDownload.path();
    expect(pngPath).toBeTruthy();
    const dims = await readPngDimensions(pngPath!);
    expect(dims).toEqual({ magic: '89504e470d0a1a0a', width: 1080, height: 1350 });

    const audit = await runCleanUiAudit(page);
    expect(audit.overflowPx).toBeLessThanOrEqual(1);
    expect(audit.unauthorizedShadows).toEqual([]);
    expect(audit.monoHangul).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Page 3 (/briefings/[slug]?sh=1): Real-browser share_landing & share_engage on inline company, /companies/, /tools & /investor-life links', async ({
    page,
    request,
    baseURL,
  }) => {
    const slug = 'dell-ai-server-margin-squeeze-memory-pricing-power';
    const localOrigin = (baseURL ?? 'http://127.0.0.1:4322').replace(/\/$/, '');

    await page.route('https://roundfolio.net/**', async (route) => {
      const reqUrl = new URL(route.request().url());
      if (reqUrl.pathname === '/sw.js') {
        await route.abort();
        return;
      }
      const proxied = await request.fetch(`${localOrigin}${reqUrl.pathname}${reqUrl.search}`, {
        method: route.request().method(),
      });
      await route.fulfill({ response: proxied });
    });
    await page.route(/^https:\/\/(?!roundfolio\.net\/)/, (route) => route.abort());

    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false, configurable: true });
      if (navigator.serviceWorker) {
        navigator.serviceWorker.register = () =>
          Promise.reject(new Error('SW disabled in E2E proxy test'));
      }
      const calls: unknown[][] = [];
      (
        window as unknown as { __gtagCalls: unknown[][]; gtag: (...args: unknown[]) => void }
      ).__gtagCalls = calls;
      (window as unknown as { gtag: (...args: unknown[]) => void }).gtag = (...args: unknown[]) => {
        calls.push(args);
      };
    });

    const cases: Array<{
      label: string;
      clickSelector: string;
      dispatchWithoutScroll?: boolean;
      setup: () => Promise<void>;
    }> = [
      {
        label: 'a.company-inline-link',
        clickSelector: 'a.company-inline-link',
        setup: async () => {
          await page.evaluate(() => {
            if (!document.querySelector('a.company-inline-link')) {
              const body =
                document.querySelector('[data-article-body]') ?? document.querySelector('article');
              const p = document.createElement('p');
              p.innerHTML =
                '<a href="/companies/us/NVDA" class="company-inline-link" data-company-inline-link="NASDAQ:NVDA">엔비디아</a>';
              body?.prepend(p);
            }
            document.addEventListener('click', (ev) => ev.preventDefault());
          });

          // Active text selection on a.company-inline-link must suppress share_engage
          await page.evaluate(() => {
            const link = document.querySelector('a.company-inline-link');
            if (!link) return;
            const range = document.createRange();
            range.selectNodeContents(link);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
            link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
            sel?.removeAllRanges();
          });

          const afterDrag = await page.evaluate(
            () => (window as unknown as { __gtagCalls: unknown[][] }).__gtagCalls,
          );
          expect(afterDrag).toEqual([
            [
              'event',
              'share_landing',
              { surface: 'briefing', share_kind: 'summary', shared_ref_id: slug },
            ],
          ]);
        },
      },
      {
        label: 'a[href^="/companies/"]',
        clickSelector: 'a[href^="/companies/"]:not(.company-inline-link)',
        dispatchWithoutScroll: true,
        setup: async () => {
          await page.evaluate(() => {
            if (!document.querySelector('a[href^="/companies/"]:not(.company-inline-link)')) {
              const article = document.querySelector('article');
              const a = document.createElement('a');
              a.href = '/companies/kr/005930';
              a.textContent = '기업 상세 보기';
              article?.prepend(a);
            }
            document.addEventListener('click', (ev) => ev.preventDefault());
          });
        },
      },
      {
        label: 'a[href^="/tools"]',
        clickSelector: 'a[href^="/tools"]',
        setup: async () => {
          await page.evaluate(() => {
            document.addEventListener('click', (ev) => ev.preventDefault());
          });
        },
      },
      {
        label: 'a[href^="/investor-life"]',
        clickSelector: 'a[href^="/investor-life"]',
        setup: async () => {
          await page.evaluate(() => {
            document.addEventListener('click', (ev) => ev.preventDefault());
          });
        },
      },
    ];

    for (const c of cases) {
      await page.goto(`https://roundfolio.net/briefings/${slug}?sh=1`, { waitUntil: 'load' });
      await page.waitForFunction(
        () =>
          document.querySelector('[data-briefing-share-payload]')?.getAttribute('data-share-bound') ===
          'true',
      );
      await c.setup();
      if (c.dispatchWithoutScroll) {
        await page.locator(c.clickSelector).first().dispatchEvent('click');
      } else {
        await page.locator(c.clickSelector).first().click();
      }

      const calls = await page.evaluate(
        () => (window as unknown as { __gtagCalls: unknown[][] }).__gtagCalls,
      );
      expect(calls, c.label).toEqual([
        [
          'event',
          'share_landing',
          { surface: 'briefing', share_kind: 'summary', shared_ref_id: slug },
        ],
        [
          'event',
          'share_engage',
          {
            surface: 'briefing',
            share_kind: 'summary',
            action: 'open_content',
            transport_type: 'beacon',
          },
        ],
      ]);
    }
    await page.unrouteAll({ behavior: 'ignoreErrors' });
  });

  test('Page 4 (/ Home): Shared period landing (?sh=1&fp=1w), SSR OG & 1080x1080 sector flow card PNG', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const sharedHome = '/?sh=1&fp=1w';
    const ssrRes = await request.get(sharedHome);
    expect(ssrRes.status()).toBe(200);
    const html = await ssrRes.text();
    expect(html).toMatch(/<meta property="og:image" content="https?:\/\/[^"]+\/og\/home[^"]*\.png"/);
    expect(html).toMatch(/<link rel="canonical" href="[^"]+\/">/);
    expect(html).toMatch(/<meta property="og:url" content="[^"]+\/\?sh=1(?:&|&amp;)fp=1w">/);

    const mockSectorFlow = {
      items: [
        {
          ticker: 'XLK',
          label: '기술·반도체',
          colorHex: '#2B5CE6',
          sectorCode: 'semiconductor_ai',
          price: 230,
          priceDisplay: '$230.00',
          asOf: '2026-12-10',
          periods: {
            '1d': { returnPct: 1.8, returnDisplay: '+1.80%', direction: 'up', dollarVolume: 2.5e9, dollarVolumeDisplay: '$2.5B', sharePct: 30 },
            '1w': { returnPct: 4.2, returnDisplay: '+4.20%', direction: 'up', dollarVolume: 11e9, dollarVolumeDisplay: '$11.0B', sharePct: 31 },
            '1m': { returnPct: 7.1, returnDisplay: '+7.10%', direction: 'up', dollarVolume: 42e9, dollarVolumeDisplay: '$42.0B', sharePct: 30 },
          },
        },
        {
          ticker: 'XLE',
          label: '에너지',
          colorHex: '#C87D18',
          sectorCode: 'power_energy',
          price: 92,
          priceDisplay: '$92.00',
          asOf: '2026-12-10',
          periods: {
            '1d': { returnPct: -0.9, returnDisplay: '-0.90%', direction: 'down', dollarVolume: 1.1e9, dollarVolumeDisplay: '$1.1B', sharePct: 14 },
            '1w': { returnPct: -2.4, returnDisplay: '-2.40%', direction: 'down', dollarVolume: 4.8e9, dollarVolumeDisplay: '$4.8B', sharePct: 13 },
            '1m': { returnPct: -1.1, returnDisplay: '-1.10%', direction: 'down', dollarVolume: 19e9, dollarVolumeDisplay: '$19.0B', sharePct: 14 },
          },
        },
      ],
      summary: {
        '1d': { totalDollarVolume: 3.6e9, totalDollarVolumeDisplay: '$3.6B', avgReturnPct: 0.45, avgReturnDisplay: '+0.45%', direction: 'up', upCount: 1, downCount: 1, flatCount: 0, leaderTicker: 'XLK', dateRangeDisplay: '12.10' },
        '1w': { totalDollarVolume: 15.8e9, totalDollarVolumeDisplay: '$15.8B', avgReturnPct: 0.9, avgReturnDisplay: '+0.90%', direction: 'up', upCount: 1, downCount: 1, flatCount: 0, leaderTicker: 'XLK', dateRangeDisplay: '12.04~12.10' },
        '1m': { totalDollarVolume: 61e9, totalDollarVolumeDisplay: '$61.0B', avgReturnPct: 3.0, avgReturnDisplay: '+3.00%', direction: 'up', upCount: 1, downCount: 1, flatCount: 0, leaderTicker: 'XLK', dateRangeDisplay: '11.12~12.10' },
      },
      fetchedAt: new Date().toISOString(),
      stale: false,
    };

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
        body: JSON.stringify(mockSectorFlow),
      }),
    );
    await page.route('**/api/sector-trend', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ dates: [], series: [], benchmark: null, fetchedAt: new Date().toISOString(), stale: true }),
      }),
    );

    await page.goto(sharedHome);
    await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));

    // Period '1w' (5일) must be initially active from ?sh=1&fp=1w
    await expect(page.locator('[data-period-btn="1w"]')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('sector-flow-share-bar')).toBeVisible();

    await page.getByTestId('sector-flow-share-link-btn').click();
    await expect(page.getByTestId('sector-flow-share-link-btn')).toHaveText('복사됨');

    const [flowDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.getByTestId('sector-flow-share-card-btn').click(),
    ]);
    expect(flowDownload.suggestedFilename()).toBe('round-sector-flow-1w.png');
    const flowPngPath = await flowDownload.path();
    expect(flowPngPath).toBeTruthy();
    const flowDims = await readPngDimensions(flowPngPath!);
    expect(flowDims).toEqual({ magic: '89504e470d0a1a0a', width: 1080, height: 1080 });

    const audit = await runCleanUiAudit(page);
    expect(audit.overflowPx).toBeLessThanOrEqual(1);
    expect(audit.unauthorizedShadows).toEqual([]);
    expect(audit.monoHangul).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('Adversarial SSR query fuzzing gracefully falls back to safe default OG meta across all routes', async ({
    request,
  }) => {
    const cases = [
      {
        path: '/investor-life?seed=42&la=%3Cimg%20src=x%20onerror=alert(1)%3E&wb=debt&fa=50&nw=100&tp=50',
        expectedOgImage: '/og/investor-life.png',
        expectedOgUrlSuffix: '/investor-life',
      },
      {
        path: '/tools/us-stock-tax?sh=1&g=INVALID&d=9999&st=hacked&extra=500000000%EC%9B%90',
        expectedOgImage: '/og/tools-us-stock-tax.png',
        expectedOgUrlSuffix: '/tools/us-stock-tax',
      },
      {
        path: '/tools/tax-saving-accounts?sh=1&g=S&st=combo_optimal&adv=9999&y=99&pr=evil',
        expectedOgImage: '/og/tools-tax-saving-accounts.png',
        expectedOgUrlSuffix: '/tools/tax-saving-accounts',
      },
      {
        path: '/?sh=1&fp=%3Cscript%3Ealert(1)%3C/script%3E',
        expectedOgImage: '/og/home',
        expectedOgUrlSuffix: '/',
      },
    ];

    for (const c of cases) {
      const res = await request.get(c.path);
      expect(res.status(), c.path).toBe(200);
      const html = await res.text();
      expect(html, c.path).toContain(c.expectedOgImage);
      expect(html, c.path).not.toContain('onerror=alert(1)');
      expect(html, c.path).not.toContain('<script>alert(1)</script>');
      expect(html, c.path).not.toContain('500000000원');
      const ogUrl = html.match(/<meta property="og:url" content="([^"]+)"/)?.[1] ?? '';
      expect(ogUrl.endsWith(c.expectedOgUrlSuffix), `${c.path} -> ${ogUrl}`).toBe(true);
    }
  });
});
