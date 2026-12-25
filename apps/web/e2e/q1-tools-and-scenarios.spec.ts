import { expect, test } from '@playwright/test';

test.describe('Q1 Wave 1 SSR-Progressive Calculators, Dividend Tax & /tools/scenarios E2E', () => {
  test('Dividend tax (/tools/dividend-tax): _q1sync=1 no-store fragment sync, shared benchmark preservation & ToolQuickShareBar', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // Verify _q1sync=1 returns lightweight no-store fragment without full HTML shell
    const syncRes = await request.get('/tools/dividend-tax?kr=600&us=600&int=0&other=2800&ins=employee&_q1sync=1', {
      headers: { 'X-Requested-With': 'round-q1-sync' },
    });
    expect(syncRes.status()).toBe(200);
    expect(syncRes.headers()['cache-control'] ?? '').toContain('no-store');
    const syncHtml = await syncRes.text();
    expect(syncHtml).toContain('data-q1-sync-fragment="1"');
    expect(syncHtml).not.toContain('<!DOCTYPE html>');

    // Open privacy-safe shared benchmark URL and verify live benchmark comparison updates on preset click
    const syncUrls: string[] = [];
    page.on('request', (req) => {
      if (req.url().includes('_q1sync=1')) syncUrls.push(req.url());
    });

    await page.goto('/tools/dividend-tax?sh=1&ins=employee&ct=1&cl=1&ld=0&tr=194&br=228&hd=0');
    await expect(page.getByTestId('tool-shared-benchmark-banner')).toBeVisible();
    const initialMine = await page.locator('[data-q1-sync="div-bench-mine"]').textContent();

    await page.getByTestId('dividend-preset-monthly_1m').click();
    await expect.poll(() => syncUrls.length).toBeGreaterThanOrEqual(1);
    await expect.poll(() => page.locator('[data-q1-sync="div-bench-mine"]').textContent()).not.toBe(initialMine);

    // History preserves sh=1 benchmark context and never leaks _q1sync=1
    const currentUrl = new URL(page.url());
    expect(currentUrl.searchParams.get('sh')).toBe('1');
    expect(currentUrl.searchParams.get('_q1sync')).toBeNull();
    expect(currentUrl.searchParams.get('kr')).toBe('600');

    // Quick share bar + privacy copy buttons work cleanly
    await page.getByTestId('quick-share-link-btn').click();
    await expect(page.getByTestId('quick-share-link-btn')).toContainText('복사됨');
    await page.getByTestId('copy-dividend-summary').click();
    await expect(page.getByTestId('copy-dividend-summary')).toContainText('복사됨');

    expect(consoleErrors).toEqual([]);
  });

  test('Q1 Calculator 1 (/tools/us-etf-real-cost): index/provider sync, ToolQuickShareBar & JSON-LD', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const syncRes = await request.get('/tools/us-etf-real-cost?index=nasdaq100&monthly=100&years=20&_q1sync=1');
    expect(syncRes.status()).toBe(200);
    expect(syncRes.headers()['cache-control'] ?? '').toContain('no-store');
    expect(await syncRes.text()).toContain('data-q1-sync-fragment="1"');

    await page.goto('/tools/us-etf-real-cost');
    await expect(page.getByTestId('us-etf-real-cost-calculator')).toBeVisible();
    const beforeCost = await page.getByTestId('etf-selected-real-cost').textContent();

    await page.getByTestId('etf-index-nasdaq100').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('index')).toBe('nasdaq100');
    expect(new URL(page.url()).searchParams.get('_q1sync')).toBeNull();

    await page.getByTestId('quick-share-summary-btn').click();
    await expect(page.getByTestId('quick-share-summary-btn')).toContainText('복사됨');
    expect(beforeCost).toBeTruthy();

    const jsonLdRaw = await page.locator('script[type="application/ld+json"]').textContent();
    const jsonLd = JSON.parse(jsonLdRaw || '{}') as { '@graph'?: Array<{ '@type': string }> };
    const types = (jsonLd['@graph'] ?? []).map((n) => n['@type']);
    expect(types).toContain('WebApplication');
    expect(types).toContain('FAQPage');
    expect(consoleErrors).toEqual([]);
  });

  test('Q1 Calculators 2 & 3 (/tools/productive-isa, /tools/dependent-1m-check): presets, conditional fields & share bar', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/tools/productive-isa');
    await expect(page.getByTestId('productive-isa-calculator')).toBeVisible();
    await page.getByTestId('pisa-preset-worker_40s').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('age')).toBe('42');
    await expect(page.getByTestId('pisa-tier-label')).toBeVisible();
    await page.getByTestId('quick-share-link-btn').click();
    await expect(page.getByTestId('quick-share-link-btn')).toContainText('복사됨');

    await page.goto('/tools/dependent-1m-check');
    await expect(page.getByTestId('dependent-1m-check-calculator')).toBeVisible();
    await page.getByTestId('dep-preset-spouse_div_safe').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('rel')).toBe('spouse');
    await expect(page.getByTestId('dep-child-count')).toBeHidden();
    await expect(page.getByTestId('dep-verdict-headline')).toBeVisible();

    await page.getByTestId('dep-preset-child_180m_trap').click();
    await expect.poll(() => new URL(page.url()).searchParams.get('rel')).toBe('child');
    await expect(page.getByTestId('dep-child-count')).toBeVisible();
    await expect(page.getByTestId('dep-tlh-recovery')).toBeVisible();

    expect(consoleErrors).toEqual([]);
  });

  test('Utility Scenarios (/tools/scenarios & /tools/scenarios/[slug]): directory, detail CTA, 404 & layout hygiene', async ({
    page,
    request,
  }) => {
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/tools/scenarios');
    await expect(page.getByTestId('tools-scenarios-index')).toBeVisible();
    const cards = page.locator('[data-scenario-card]');
    expect(await cards.count()).toBeGreaterThanOrEqual(12);

    // Open first scenario detail page and verify primary pre-filled calculator CTA
    await cards.first().locator('a').first().click();
    await expect(page.getByTestId('scenario-detail-page')).toBeVisible();
    const cta = page.getByTestId('scenario-primary-cta');
    await expect(cta).toBeVisible();
    const ctaHref = await cta.getAttribute('href');
    expect(ctaHref).toMatch(/^\/tools\//);

    // Unknown scenario slug returns 404 with noindex header
    const missingRes = await request.get('/tools/scenarios/does-not-exist-999');
    expect(missingRes.status()).toBe(404);
    expect(missingRes.headers()['x-robots-tag'] ?? '').toContain('noindex');

    // Zero horizontal overflow & zero JetBrains Mono on Hangul
    const hygiene = await page.evaluate(() => {
      const overflowPx = document.documentElement.scrollWidth - window.innerWidth;
      const monoHangul: string[] = [];
      for (const el of document.querySelectorAll('*')) {
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) continue;
        if (getComputedStyle(el).fontFamily.includes('JetBrains Mono')) {
          let direct = '';
          for (const node of el.childNodes) {
            if (node.nodeType === 3) direct += node.textContent || '';
          }
          if (/[가-힣]/.test(direct)) monoHangul.push(direct.trim());
        }
      }
      return { overflowPx, monoHangul };
    });
    expect(hygiene.overflowPx).toBeLessThanOrEqual(2);
    expect(hygiene.monoHangul).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
