import { expect, test } from '@playwright/test';

// Valid minimal 1x1 PNG binary
const VALID_PNG_BYTES = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

test.describe('Admin CMS & Unified Writing Studio E2E (Desktop)', () => {
  test.skip(({ isMobile }) => isMobile, 'Admin CMS mutation E2E runs once on desktop to keep DB clean');

  test('Edits site tab text -> reflects publicly -> restores default; rejects unauthenticated ingest', async ({
    page,
    request,
  }) => {
    const unauthIngest = await request.post('/api/ingest/drafts', {
      data: { drafts: [] },
    });
    expect(unauthIngest.status()).toBe(401);
    const unauthState = await request.get('/api/ingest/state');
    expect(unauthState.status()).toBe(401);

    await page.goto('/admin/texts');
    await expect(page.getByTestId('site-texts-form')).toHaveAttribute('data-hydrated', 'true');
    const tabHomeInput = page.locator('[data-site-text-input="nav.tab_home"]');
    await expect(tabHomeInput).toBeVisible();
    await tabHomeInput.fill('밸류체인 리서치');
    await page.getByTestId('save-texts-btn').click();
    await expect(page.getByTestId('texts-save-feedback')).toContainText('저장되었으며');

    await page.goto('/');
    await expect(page.locator('[data-nav-tab="home"]')).toHaveText('밸류체인 리서치');

    await page.goto('/admin/texts');
    await expect(page.getByTestId('site-texts-form')).toHaveAttribute('data-hydrated', 'true');
    await page.getByTestId('restore-tab-defaults-btn').click();
    await page.getByTestId('save-texts-btn').click();
    await expect(page.getByTestId('texts-save-feedback')).toContainText('저장되었으며');

    await page.goto('/');
    await expect(page.locator('[data-nav-tab="home"]')).toHaveText('오늘의 관점');
  });

  test('Unified Studio: Readiness bar, AI research assistant 1-click table import, GUI chart builder, <1200 soft warning, publish & delete cleanly', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/admin/drafts');
    await expect(page.getByTestId('draft-editor')).toHaveAttribute('data-hydrated', 'true');

    // 1. AdSense Readiness Dashboard bar visible with live DB counts
    await expect(page.getByTestId('adsense-readiness-bar')).toBeVisible();
    await expect(page.getByTestId('readiness-thinpages-status')).toContainText('안전 ON');

    // 2. Open seeded AI draft -> verify read-only AI research panel, snippet_only badge, empty body, 1-click comparison table import
    const aiDraft = page.locator('[data-draft-item="brf-draft-liquid-cooling-06"]');
    await expect(aiDraft).toBeVisible();
    await aiDraft.click();
    await expect(page.getByTestId('ai-research-panel')).toBeVisible();
    await expect(page.getByTestId('snippet-only-badge')).toContainText('요약본 기반 수집');
    await expect(page.getByTestId('briefing-body-input')).toHaveValue('');

    await page.getByTestId('import-comparison-table-btn').click();
    await expect(page.getByTestId('briefing-body-input')).toContainText('버티브 홀딩스');
    await expect(page.getByTestId('live-markdown-preview').locator('table')).toBeVisible();

    // Test all remaining 1-click AI import buttons & confirm they auto-open the target accordions
    await page.getByTestId('import-causal-summary-btn').click();
    await expect(page.getByTestId('accordion-summary')).toHaveAttribute('open', '');
    await expect(page.getByTestId('accordion-scenario')).toHaveAttribute('open', '');
    await expect(page.getByTestId('briefing-counter-scenario-input')).not.toHaveValue('');

    await page.getByTestId('import-checkpoints-btn').click();
    await expect(
      page.getByTestId('accordion-scenario').getByPlaceholder('핵심 지표 (예: 서버 DDR5 계약 단가)').first(),
    ).toHaveValue(/직접 액체냉각\(DLC\)/);

    await page.getByTestId('import-companies-btn').click();
    await expect(page.getByTestId('accordion-companies')).toHaveAttribute('open', '');
    await expect(page.getByTestId('accordion-companies')).toContainText('버티브 홀딩스');

    // 3. Create new pure macro post directly -> test skeleton, TableBuilderPanel, ChartBuilderPanel, English company search, checkpoints, follow-up logs -> trigger <1200 soft warning -> confirm publish -> verify publicly -> delete
    const uniqueTitle = `E2E 거시 관점 리포트 ${Date.now()}`;
    await page.getByTestId('new-briefing-btn').click();
    await page.getByTestId('briefing-title-input').fill(uniqueTitle);
    await page.getByTestId('briefing-sector-select').selectOption('macro_shift');

    // Insert skeleton template
    await page.getByTestId('insert-skeleton-btn').click();
    await expect(page.getByTestId('briefing-body-input')).toContainText('## 1. 왜 지금 이 이슈를 봐야 하는가');

    // GUI Table builder inserts valid GFM table
    await page.getByTestId('open-table-builder-btn').click();
    await expect(page.getByTestId('table-builder-panel')).toBeVisible();
    await page.getByLabel('표 1행 1열').fill('테스트기업A');
    await page.getByTestId('insert-table-confirm-btn').click();
    await expect(page.getByTestId('briefing-body-input')).toContainText('테스트기업A');

    // GUI Chart builder inserts valid ```chart block and live preview renders it immediately
    await page.getByTestId('open-chart-builder-btn').click();
    await expect(page.getByTestId('chart-builder-panel')).toBeVisible();
    await page.getByTestId('chart-builder-title').fill('E2E 인라인 막대 차트');
    await page.getByTestId('chart-builder-unit').fill('pt');
    await page.getByTestId('insert-chart-confirm-btn').click();
    await expect(
      page.getByTestId('live-markdown-preview').locator('[data-editorial-chart="bar"]'),
    ).toBeVisible();

    // Expand Scenario/Bias, Thesis/Follow-up, and Company Tag accordions and populate fields
    await page.getByTestId('accordion-scenario').locator('summary').click();
    await page.getByTestId('briefing-base-scenario-input').fill('기본 시나리오 E2E 검증');
    await page.getByTestId('briefing-counter-scenario-input').fill('반대 시나리오 E2E 검증');
    await page.getByTestId('enable-confidence-btn').click();
    await page.getByTestId('briefing-bias-note-input').fill('편향 고백 E2E 메모');
    await page.getByRole('button', { name: '+ 체크포인트 추가' }).click();
    await page.getByPlaceholder('핵심 지표 (예: 서버 DDR5 계약 단가)').fill('E2E 핵심 체크포인트');

    await page.getByTestId('accordion-thesis').locator('summary').click();
    await page.getByTestId('briefing-thesis-status-select').selectOption('revised');
    await page.getByTestId('add-followup-log-btn').click();
    await page.getByPlaceholder('현실 검증 및 복기 메모 1~2줄').fill('E2E 사후 복기 메모 확인');

    // English company search in Accordion 4 must surface Micron (MU) via nameEn/API match
    await page.getByTestId('accordion-companies').locator('summary').first().click();
    await page.getByPlaceholder('전 상장사 검색 (예: NVDA, 005930)').fill('Micron');
    await expect(page.locator('[data-company-tag-btn="us-mu"]')).toBeVisible();
    await page.locator('[data-company-tag-btn="us-mu"]').click();

    // Publish with <1200 chars -> soft warning modal appears
    await page.getByTestId('publish-briefing-btn').click();
    await expect(page.getByTestId('short-publish-warning-modal')).toBeVisible();
    await page.getByTestId('confirm-short-publish-btn').click();
    await expect(page.getByTestId('draft-save-feedback')).toContainText('발행 완료');

    // Verify new report appears on home page & detail page persists all interactive fields
    await page.goto('/');
    await expect(page.getByTestId('donut-center-count')).toHaveText('7');
    await expect(page.locator('body')).toContainText(uniqueTitle);
    await page.getByRole('link', { name: uniqueTitle }).click();
    await expect(page.getByTestId('detail-thesis-status')).toContainText('수정됨');
    await expect(page.getByTestId('scenario-flip-card')).toContainText('기본 시나리오 E2E 검증');
    await expect(page.getByTestId('bias-checkpoints-card')).toContainText('E2E 핵심 체크포인트');
    await expect(page.getByTestId('bias-checkpoints-card')).toContainText('60%');
    await expect(page.getByTestId('followup-timeline')).toContainText('E2E 사후 복기 메모 확인');
    await expect(page.locator('[data-detail-company-chip="listed_stock"]')).toContainText('MU');

    // Clean up test report via Delete button
    await page.goto('/admin/drafts');
    await expect(page.getByTestId('draft-editor')).toHaveAttribute('data-hydrated', 'true');
    await page.locator('[data-status-tab="published"]').click();
    await page.getByRole('button', { name: new RegExp(uniqueTitle) }).click();
    await page.getByTestId('delete-briefing-btn').click();
    await expect(page.getByTestId('draft-save-feedback')).toContainText('삭제되었으며');

    expect(errors).toEqual([]);
  });

  test('Validates R2 image upload (rejects fake SVG/HTML, accepts valid PNG and serves via /api/media)', async ({
    request,
  }) => {
    const badRes = await request.post('/api/admin/upload', {
      multipart: {
        file: {
          name: 'evil.png',
          mimeType: 'image/png',
          buffer: Buffer.from('<script>alert(1)</script>'),
        },
      },
    });
    expect(badRes.status()).toBe(400);

    const okRes = await request.post('/api/admin/upload', {
      multipart: {
        file: {
          name: 'sample.png',
          mimeType: 'image/png',
          buffer: VALID_PNG_BYTES,
        },
      },
    });
    expect(okRes.status()).toBe(201);
    const json = (await okRes.json()) as { url: string; contentType: string; sizeBytes: number };
    expect(json.contentType).toBe('image/png');
    expect(json.sizeBytes).toBe(VALID_PNG_BYTES.length);
    expect(json.url).toContain('/api/media/columns/');

    const mediaPath = new URL(json.url).pathname;
    const served = await request.get(mediaPath);
    expect(served.status()).toBe(200);
    expect(served.headers()['content-type']).toBe('image/png');
  });

  test('Feature toggles re-enable /map, /companies TradingView RSI & /columns cleanly and restore 404 shield on reset', async ({
    page,
    request,
  }) => {
    const enableRes = await request.put('/api/admin/texts', {
      data: {
        texts: {
          'features.enable_map': 'true',
          'features.enable_company_pages': 'true',
          'features.enable_columns_tab': 'true',
        },
      },
    });
    expect(enableRes.status()).toBe(200);

    try {
      // /map loads cleanly
      await page.goto('/map');
      await expect(page.getByTestId('connection-flow-stage')).toBeVisible();
      await page.locator('[data-issue-pill="ai-server-memory-pricing-power"]').click();
      await page.locator('[data-map-company="kr-005930"]').click();
      await expect(page.getByTestId('drawer-company-detail-link')).toHaveAttribute(
        'href',
        '/companies/kr/005930',
      );

      // /companies/kr/005930 loads TradingView RSI widget
      await page.goto('/companies/kr/005930');
      await expect(page.locator('[data-tv-widget="chart"]')).toHaveAttribute(
        'data-tv-symbol',
        'KRX:005930',
      );

      // /briefings/... conditionally shows legacy mini-map & TradingView widgets
      await page.goto('/briefings/dell-ai-server-margin-squeeze-memory-pricing-power');
      await expect(page.getByTestId('briefing-legacy-minimap')).toBeVisible();
      await expect(page.getByTestId('briefing-legacy-tradingview')).toBeVisible();

      // /columns loads cleanly
      await page.goto('/columns');
      await expect(page.locator('[data-column-card]').first()).toBeVisible();

      // Cross-toggle safety: enable ONLY /map (company pages OFF) -> EvidenceDrawer routes to /?q=... (no 404 link!)
      await request.put('/api/admin/texts', {
        data: {
          texts: {
            'features.enable_map': 'true',
            'features.enable_company_pages': 'false',
            'features.enable_columns_tab': 'false',
          },
        },
      });
      await page.goto('/map');
      await page.locator('[data-issue-pill="ai-server-memory-pricing-power"]').click();
      await page.locator('[data-map-company="kr-005930"]').click();
      await expect(page.getByTestId('drawer-company-detail-link')).toHaveAttribute(
        'href',
        '/?q=005930',
      );

      // Cross-toggle safety: enable ONLY company pages (/map OFF) -> /companies/kr/005930 has zero /map links
      await request.put('/api/admin/texts', {
        data: {
          texts: {
            'features.enable_map': 'false',
            'features.enable_company_pages': 'true',
          },
        },
      });
      await page.goto('/companies/kr/005930');
      await expect(page.locator('main a[href^="/map"]')).toHaveCount(0);
    } finally {
      await request.put('/api/admin/texts', {
        data: {
          texts: {
            'features.enable_map': null,
            'features.enable_company_pages': null,
            'features.enable_columns_tab': null,
          },
        },
      });
    }

    // Back to 404 shield
    expect((await request.get('/map')).status()).toBe(404);
    expect((await request.get('/companies/kr/005930')).status()).toBe(404);
    expect((await request.get('/columns')).status()).toBe(404);
  });

  test('AdSense verification meta outputs while disabled, never shows empty placeholder slots, and renders valid configured slots cleanly', async ({
    page,
    request,
  }) => {
    try {
      // 1. adsense_client set while ads.enabled=false -> meta tag present, ZERO empty ad boxes, ZERO adsbygoogle.js
      await request.put('/api/admin/texts', {
        data: {
          texts: {
            'ads.adsense_client': 'ca-pub-1234567890123456',
            'ads.enabled': 'false',
            'ads.ads_txt': 'google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0',
          },
        },
      });
      await page.goto('/');
      await expect(page.locator('meta[name="google-adsense-account"]')).toHaveAttribute(
        'content',
        'ca-pub-1234567890123456',
      );
      await expect(page.locator('[data-ad-slot]')).toHaveCount(0);
      expect((await request.get('/ads.txt')).status()).toBe(200);

      // 2. ads.enabled=true WITHOUT valid slot IDs -> STILL zero empty placeholder boxes!
      await request.put('/api/admin/texts', {
        data: { texts: { 'ads.enabled': 'true', 'ads.slot_feed': '', 'ads.slot_detail': '' } },
      });
      await page.goto('/');
      await expect(page.locator('[data-ad-slot]')).toHaveCount(0);

      // 3. ads.enabled=true WITH valid client + numeric slot IDs -> renders non-intrusive ad slots cleanly
      await request.put('/api/admin/texts', {
        data: {
          texts: {
            'ads.enabled': 'true',
            'ads.slot_feed': '1234567890',
            'ads.slot_detail': '9876543210',
          },
        },
      });
      await page.goto('/');
      const inlineAd = page.locator('[data-ad-slot="feed-inline"]').first();
      await expect(inlineAd).toBeVisible();
      await expect(inlineAd).toContainText('광고');

      await page.goto('/briefings/dell-ai-server-margin-squeeze-memory-pricing-power');
      const detailAd = page.locator('[data-ad-slot="detail"]');
      await expect(detailAd).toBeVisible();
      await expect(detailAd).toContainText('광고');
    } finally {
      await request.put('/api/admin/texts', {
        data: {
          texts: {
            'ads.enabled': null,
            'ads.adsense_client': null,
            'ads.slot_feed': null,
            'ads.slot_detail': null,
            'ads.ads_txt': null,
          },
        },
      });
    }

    await page.goto('/');
    await expect(page.locator('[data-ad-slot]')).toHaveCount(0);
  });

  test('About page renders mailto link only for valid safe contact emails and escapes invalid values as plain text', async ({
    page,
    request,
  }) => {
    try {
      // 1. Unsafe mailto query injection -> NO mailto anchor, plain escaped text rendered
      const unsafeVal = 'editor@example.com?subject=hack&body=<script>alert(1)</script>';
      await request.put('/api/admin/texts', {
        data: { texts: { 'about.contact_email': unsafeVal } },
      });
      await page.goto('/about');
      await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
      await expect(page.locator('main')).toContainText(unsafeVal);

      // 2. Valid safe email -> renders proper mailto link
      await request.put('/api/admin/texts', {
        data: { texts: { 'about.contact_email': 'editor@example.com' } },
      });
      await page.goto('/about');
      const mailLink = page.locator('a[href="mailto:editor@example.com"]');
      await expect(mailLink).toBeVisible();
      await expect(mailLink).toHaveText('editor@example.com');
    } finally {
      await request.put('/api/admin/texts', {
        data: { texts: { 'about.contact_email': null } },
      });
    }
  });

  test('Creates & deletes manual edge via GraphEditor without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/admin/map');
    await expect(page.getByTestId('graph-editor')).toHaveAttribute('data-hydrated', 'true');
    await expect(page.locator('[data-admin-edge]').first()).toBeVisible();

    const uniqueRationale = `E2E 수동 연결 테스트 ${Date.now()}`;
    await page.getByTestId('manual-edge-rationale-input').fill(uniqueRationale);
    await page.getByTestId('add-manual-edge-btn').click();
    await expect(page.getByTestId('graph-save-feedback')).toContainText('새 수동 연결이 추가');

    const createdRow = page.locator('[data-admin-edge]').filter({
      has: page.locator(`input[value="${uniqueRationale}"]`),
    });
    await expect(createdRow).toHaveCount(1);
    await createdRow.locator('button[data-delete-edge]').click();
    await expect(page.getByTestId('graph-save-feedback')).toContainText('연결선이 삭제되었으며');

    expect(errors).toEqual([]);
  });
});
