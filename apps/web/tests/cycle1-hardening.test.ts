import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

const WEB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
import { createBirthPreview } from '../src/lib/investor-life/birth-preview.js';
import { buildLifeSimResult, INVESTOR_LIFE_ENDINGS } from '../src/lib/investor-life/endings.js';
import {
  ALL_LIFE_EVENTS,
  buildLifeStateFromProfile,
  createInitialLifeState,
  resolveYearlyChoice,
  startPlayingLife,
  withInvestorLifeRuntimeConfig,
} from '../src/lib/investor-life/engine.js';
import { RUNTIME_LIFE_EVENTS } from '../src/lib/investor-life/event-catalog.js';
import { compileDeclarativeEvents } from '../src/lib/investor-life/generated-events.js';
import {
  compileDeclarativeEvent as compileRuntimeDeclarativeEvent,
  type DeclarativeLifeEvent as RuntimeDeclarativeLifeEvent,
} from '../src/lib/investor-life/generated-events-runtime.js';
import { LEGACY_V1_ENDING_TITLES } from '../src/lib/investor-life/legacy-v1-ending-titles.js';
import {
  getAllHistoricalYears,
  HISTORICAL_END_YEAR,
  HISTORICAL_START_YEAR,
} from '../src/lib/investor-life/market-timeline.js';
import { readRequestJsonBounded, readResponseTextBounded } from '../src/lib/bounded-fetch.js';
import { GET as mediaGet, isValidMediaKey } from '../src/pages/api/media/[...key].js';
import { decodeHtmlEntities, isSafeUrl, renderSafeMarkdown, sanitizeHtmlStrict } from '../src/lib/markdown.js';
import { buildClientLifeSimResult } from '../src/lib/investor-life/result-builder.js';
import { RunBatchTelemetrySchema } from '../src/lib/investor-life/telemetry-schema.js';
import {
  applySecurityHeaders,
  GLOBAL_SECURITY_HEADERS,
  HSTS_SECURITY_HEADER,
} from '../src/lib/security-headers.js';

describe('Cycle 1 engineering hardening: security headers & split InvestorLife runtime parity', () => {
  it('sets all 4 global security headers without overwriting explicit route headers', () => {
    const empty = new Headers();
    applySecurityHeaders(empty);
    for (const [name, value] of GLOBAL_SECURITY_HEADERS) {
      expect(empty.get(name)).toBe(value);
    }

    const custom = new Headers({ 'X-Frame-Options': 'DENY' });
    applySecurityHeaders(custom);
    expect(custom.get('X-Frame-Options')).toBe('DENY');
    expect(custom.get('X-Content-Type-Options')).toBe('nosniff');
    expect(custom.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(custom.get('Permissions-Policy')).toContain('camera=()');
  });

  it('matches _headers static config with GLOBAL_SECURITY_HEADERS and enforces HTTPS-only HSTS', () => {
    const headersFile = fs.readFileSync(path.join(WEB_ROOT, 'public', '_headers'), 'utf-8');
    expect(headersFile).toContain('/*');
    for (const [name] of GLOBAL_SECURITY_HEADERS) {
      expect(headersFile.toLowerCase()).toContain(`${name.toLowerCase()}:`);
    }
    expect(headersFile.toLowerCase()).toContain(`${HSTS_SECURITY_HEADER[0].toLowerCase()}:`);

    const httpHeaders = new Headers();
    applySecurityHeaders(httpHeaders, { isHttps: false });
    expect(httpHeaders.get(HSTS_SECURITY_HEADER[0])).toBeNull();

    const httpsHeaders = new Headers();
    applySecurityHeaders(httpsHeaders, { isHttps: true });
    expect(httpsHeaders.get(HSTS_SECURITY_HEADER[0])).toBe(HSTS_SECURITY_HEADER[1]);
  });

  it('hardens /api/media/[...key] against path traversal and same-origin SVG/HTML XSS', async () => {
    expect(isValidMediaKey('covers/photo.webp')).toBe(true);
    expect(isValidMediaKey('../secret')).toBe(false);
    expect(isValidMediaKey('/leading.png')).toBe(false);
    expect(isValidMediaKey('bad\\slash.png')).toBe(false);
    expect(isValidMediaKey('null\0byte.png')).toBe(false);
    expect(isValidMediaKey('crlf\r\ninject.png')).toBe(false);
    expect(isValidMediaKey('tab\tkey.png')).toBe(false);
    expect(isValidMediaKey('   ')).toBe(false);
    expect(isValidMediaKey('covers/')).toBe(false);
    expect(isValidMediaKey('covers//double.png')).toBe(false);
    expect(isValidMediaKey('covers/./dot.png')).toBe(false);
    expect(isValidMediaKey('covers/%2e%2e/secret.png')).toBe(false);
    expect(isValidMediaKey('covers%2fphoto.png')).toBe(false);
    expect(isValidMediaKey('covers%5cphoto.png')).toBe(false);
    expect(isValidMediaKey('covers/photo%00.png')).toBe(false);
    expect(isValidMediaKey(' covers/photo.webp')).toBe(false);
    expect(isValidMediaKey('covers/photo.webp ')).toBe(false);
    expect(isValidMediaKey('covers/ photo.webp')).toBe(false);
    expect(isValidMediaKey('covers/\uD800bad.png')).toBe(false);

    const objects = new Map<string, { body: string; httpMetadata?: { contentType?: string } }>([
      ['ok.png', { body: 'png-bytes', httpMetadata: { contentType: 'image/png' } }],
      ['ok-param.png', { body: 'png-bytes', httpMetadata: { contentType: 'image/png; charset=utf-8' } }],
      ['vector.svg', { body: '<svg onload=alert(1)/>', httpMetadata: { contentType: 'image/svg+xml' } }],
      ['feed.xml', { body: '<xml/>', httpMetadata: { contentType: 'application/xml' } }],
      ['rss.xml', { body: '<rss/>', httpMetadata: { contentType: 'application/rss+xml' } }],
      ['math.xml', { body: '<math/>', httpMetadata: { contentType: 'application/mathml+xml; charset=utf-8' } }],
      ['page.html', { body: '<script>alert(1)</script>', httpMetadata: { contentType: 'text/html; charset=utf-8' } }],
      ['style.css', { body: 'body{}', httpMetadata: { contentType: 'text/css' } }],
      ['legacy.js', { body: 'alert(1)', httpMetadata: { contentType: 'application/x-javascript' } }],
      ['bad-ct.png', { body: 'png-bytes', httpMetadata: { contentType: 'image/png\r\nX-Evil: 1' } }],
      ['non-ascii-ct.pdf', { body: 'pdf-bytes', httpMetadata: { contentType: 'application/pdf; filename=문서.pdf' } }],
    ]);
    const locals = {
      runtime: {
        env: {
          MEDIA_BUCKET: {
            get: async (k: string) => {
              if (k === 'boom.png') throw new Error('R2 temporary outage');
              return objects.get(k) ?? null;
            },
          },
        },
      },
    } as unknown as App.Locals;

    const callMedia = (key: string) =>
      mediaGet({ params: { key }, locals } as unknown as Parameters<typeof mediaGet>[0]);

    const badRes = await callMedia('../etc/passwd');
    expect(badRes.status).toBe(400);
    expect(badRes.headers.get('Cache-Control')).toContain('no-store');

    const pngRes = await callMedia('ok.png');
    expect(pngRes.status).toBe(200);
    expect(pngRes.headers.get('Content-Type')).toBe('image/png');
    expect(pngRes.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(pngRes.headers.get('Content-Disposition')).toBeNull();

    const pngParamRes = await callMedia('ok-param.png');
    expect(pngParamRes.status).toBe(200);
    expect(pngParamRes.headers.get('Content-Type')).toBe('image/png');
    expect(pngParamRes.headers.get('Content-Disposition')).toBeNull();

    const svgRes = await callMedia('vector.svg');
    expect(svgRes.status).toBe(200);
    expect(svgRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(svgRes.headers.get('Content-Security-Policy')).toContain('sandbox');
    expect(svgRes.headers.get('Content-Disposition')).toBe('attachment');

    const xmlRes = await callMedia('feed.xml');
    expect(xmlRes.status).toBe(200);
    expect(xmlRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(xmlRes.headers.get('Content-Disposition')).toBe('attachment');

    const rssRes = await callMedia('rss.xml');
    expect(rssRes.status).toBe(200);
    expect(rssRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(rssRes.headers.get('Content-Security-Policy')).toContain('sandbox');
    expect(rssRes.headers.get('Content-Disposition')).toBe('attachment');

    const mathRes = await callMedia('math.xml');
    expect(mathRes.status).toBe(200);
    expect(mathRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(mathRes.headers.get('Content-Disposition')).toBe('attachment');

    const htmlRes = await callMedia('page.html');
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(htmlRes.headers.get('Content-Security-Policy')).toContain('sandbox');
    expect(htmlRes.headers.get('Content-Disposition')).toBe('attachment');

    const cssRes = await callMedia('style.css');
    expect(cssRes.status).toBe(200);
    expect(cssRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(cssRes.headers.get('Content-Disposition')).toBe('attachment');

    const legacyJsRes = await callMedia('legacy.js');
    expect(legacyJsRes.status).toBe(200);
    expect(legacyJsRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(legacyJsRes.headers.get('Content-Disposition')).toBe('attachment');

    const badCtRes = await callMedia('bad-ct.png');
    expect(badCtRes.status).toBe(200);
    expect(badCtRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(badCtRes.headers.get('Content-Disposition')).toBe('attachment');

    const nonAsciiCtRes = await callMedia('non-ascii-ct.pdf');
    expect(nonAsciiCtRes.status).toBe(200);
    expect(nonAsciiCtRes.headers.get('Content-Type')).toBe('application/octet-stream');
    expect(nonAsciiCtRes.headers.get('Content-Disposition')).toBe('attachment');

    const r2ErrRes = await callMedia('boom.png');
    expect(r2ErrRes.status).toBe(503);
    expect(r2ErrRes.headers.get('Cache-Control')).toContain('no-store');
  });

  it('produces bit-for-bit identical initial state from createBirthPreview + buildLifeStateFromProfile vs createInitialLifeState', () => {
    for (const seed of [1, 4, 42, 20260401, 999999]) {
      const direct = createInitialLifeState(seed);
      const preview = createBirthPreview(seed);
      const fromPreview = buildLifeStateFromProfile(preview.profile, preview.nextRngState, 'birth');

      expect(preview.profile).toEqual(direct.profile);
      expect(preview.stats).toEqual(direct.stats);
      expect(fromPreview).toEqual(direct);
    }
  });

  it('loads all 127 historical years (1900~2026) from public/data/investor-life/market-timeline.json', () => {
    const years = getAllHistoricalYears();
    expect(years).toHaveLength(HISTORICAL_END_YEAR - HISTORICAL_START_YEAR + 1);
    expect(years[0]?.year).toBe(1900);
    expect(years[years.length - 1]?.year).toBe(2026);
  });

  it('keeps client result builder openEnding, net worth, percentile, butterfly & milestones identical to full ending builder', () => {
    let state = startPlayingLife(createInitialLifeState(20260401));
    for (let i = 0; i < 15 && state.phase === 'playing' && state.currentEvent; i += 1) {
      const choice = state.currentEvent.choices[0];
      if (!choice) break;
      state = resolveYearlyChoice(state, choice.id);
    }
    const full = buildLifeSimResult(state, 'natural_passing');
    const client = buildClientLifeSimResult(state, 'natural_passing');

    expect(client.openEnding).toEqual(full.openEnding);
    expect(client.finalNetWorthMan).toBe(full.finalNetWorthMan);
    expect(client.estimatedTopPercentile).toBe(full.estimatedTopPercentile);
    expect(client.peerComparisonLine).toBe(full.peerComparisonLine);
    expect(client.butterflyEffects).toEqual(full.butterflyEffects);
    expect(client.keyMilestones).toEqual(full.keyMilestones);
  });

  it('keeps LEGACY_V1_ENDING_TITLES in exact 60/60 parity with INVESTOR_LIFE_ENDINGS', () => {
    expect(Object.keys(LEGACY_V1_ENDING_TITLES)).toHaveLength(INVESTOR_LIFE_ENDINGS.length);
    for (const ending of INVESTOR_LIFE_ENDINGS) {
      expect(LEGACY_V1_ENDING_TITLES[ending.id]).toBe(ending.title);
    }
  });

  it('keeps Workers-safe RUNTIME_LIFE_EVENTS and telemetry-schema in exact parity with ALL_LIFE_EVENTS and runtime overrides', () => {
    expect(RUNTIME_LIFE_EVENTS.length).toBe(ALL_LIFE_EVENTS.length);
    const runtimeById = new Map(
      RUNTIME_LIFE_EVENTS.map((ev) => [ev.id, ev.choices.map((c) => c.id)]),
    );
    for (const ev of ALL_LIFE_EVENTS) {
      expect(runtimeById.get(ev.id), `Missing or mismatched choices for ${ev.id}`).toEqual(
        ev.choices.map((c) => c.id),
      );
    }

    // Validate base-pool boundary event via RunBatchTelemetrySchema
    const sampleLast = ALL_LIFE_EVENTS[ALL_LIFE_EVENTS.length - 1]!;
    const validRes = RunBatchTelemetrySchema.safeParse({
      kind: 'run_batch',
      runId: 'parity-check-001',
      outcomeType: 'completed',
      finalAge: 65,
      picks: [{ eventId: sampleLast.id, choiceId: sampleLast.choices[0]!.id }],
    });
    expect(validRes.success).toBe(true);

    const badChoice = RunBatchTelemetrySchema.safeParse({
      kind: 'run_batch',
      runId: 'parity-check-002',
      outcomeType: 'completed',
      finalAge: 65,
      picks: [{ eventId: sampleLast.id, choiceId: 'nonexistent_choice_xyz' }],
    });
    expect(badChoice.success).toBe(false);

    // Non-empty declarative event parity (including whitespace trimming & default priority/weight)
    const rawDeclarative = {
      id: ' gen_worker_telemetry_parity ',
      category: 'life' as const,
      minAge: 30,
      maxAge: 45,
      title: ' 중년 자산 점검 시점 ',
      description: ' 연금과 현금흐름 비중을 다시 점검해야 할 시기가 찾아왔습니다. ',
      choices: [
        {
          id: ' opt_rebalance ',
          label: ' 비중을 분산해 조정하기 ',
          detail: ' 변동성을 낮추면서 장기 복리를 유지합니다. ',
          effect: {
            addFlags: [' balanced_plan '],
            milestoneTag: ' 포트폴리오 재정비 ',
            outcomeText: ' 자산 비중을 차분히 정리해 변동성을 낮췄습니다. ',
          },
        },
        {
          id: ' opt_cash_buffer ',
          label: ' 현금 비중을 먼저 확보하기 ',
          detail: ' 비상금을 늘려 돌발 지출에 대비합니다. ',
          effect: {
            outcomeText: ' 생활비 여력을 넓혀 마음의 여유를 얻었습니다. ',
          },
        },
        {
          id: ' opt_keep_plan ',
          label: ' 기존 적립 계획을 유지하기 ',
          detail: ' 단기 흔들림에 흔들리지 않고 기존 규칙을 지킵니다. ',
          effect: {
            outcomeText: ' 정해둔 규칙대로 적립을 이어 갔습니다. ',
          },
        },
      ],
    };
    const zodCompiled = compileDeclarativeEvents([rawDeclarative])[0]!;
    const runtimeCompiled = compileRuntimeDeclarativeEvent(
      rawDeclarative as RuntimeDeclarativeLifeEvent,
    );
    expect(runtimeCompiled.id).toBe(zodCompiled.id);
    expect(runtimeCompiled.id).toBe('gen_worker_telemetry_parity');
    expect(runtimeCompiled.priority).toBe(zodCompiled.priority);
    expect(runtimeCompiled.selectionWeight).toBe(zodCompiled.selectionWeight);
    expect(runtimeCompiled.title).toBe(zodCompiled.title);
    expect(runtimeCompiled.description).toBe(zodCompiled.description);
    expect(runtimeCompiled.choices.map((c) => c.id)).toEqual(zodCompiled.choices.map((c) => c.id));
    expect(runtimeCompiled.choices.map((c) => c.effect)).toEqual(
      zodCompiled.choices.map((c) => c.effect),
    );

    // Runtime override in tests/RSI is honored cleanly without mutating the cached default catalog
    withInvestorLifeRuntimeConfig({ generatedEvents: [runtimeCompiled] }, () => {
      const overrideRes = RunBatchTelemetrySchema.safeParse({
        kind: 'run_batch',
        runId: 'parity-check-003',
        outcomeType: 'completed',
        finalAge: 65,
        picks: [{ eventId: 'gen_worker_telemetry_parity', choiceId: 'opt_rebalance' }],
      });
      expect(overrideRes.success).toBe(true);
    });
    const afterOverrideRes = RunBatchTelemetrySchema.safeParse({
      kind: 'run_batch',
      runId: 'parity-check-004',
      outcomeType: 'completed',
      finalAge: 65,
      picks: [{ eventId: 'gen_worker_telemetry_parity', choiceId: 'opt_rebalance' }],
    });
    expect(afterOverrideRes.success).toBe(false);
  });

  it('imports and executes telemetry-schema in isolation without touching node:fs or engine.ts', async () => {
    vi.resetModules();
    vi.doMock('node:fs', () => {
      throw new Error('node:fs must never be imported by telemetry-schema');
    });
    try {
      const telemetryMod = await import('../src/lib/investor-life/telemetry-schema.js');
      const ok = telemetryMod.InvestorLifeTelemetryPayloadSchema.safeParse({
        kind: 'run_batch',
        runId: 'isolated-worker-check-01',
        outcomeType: 'completed',
        finalAge: 64,
        picks: [
          { eventId: 'youth_10_new_year_money', choiceId: 'buy_first_stock' },
          { eventId: 'market_isa_pension_routine', choiceId: 'build_tax_shield_combo' },
        ],
      });
      expect(ok.success).toBe(true);

      const bad = telemetryMod.InvestorLifeTelemetryPayloadSchema.safeParse({
        kind: 'run_batch',
        runId: 'isolated-worker-check-02',
        outcomeType: 'completed',
        finalAge: 64,
        picks: [{ eventId: 'youth_10_new_year_money', choiceId: 'not_a_real_choice' }],
      });
      expect(bad.success).toBe(false);
    } finally {
      vi.doUnmock('node:fs');
      vi.resetModules();
    }
  });

  it('retries fetching market-timeline.json on subsequent start after a transient prefetch failure', async () => {
    const timelineJson = JSON.parse(
      fs.readFileSync(
        path.join(WEB_ROOT, 'public', 'data', 'investor-life', 'market-timeline.json'),
        'utf-8',
      ),
    ) as Record<string, unknown>;

    vi.resetModules();
    let calls = 0;
    const mockFetch = vi.fn(async () => {
      calls += 1;
      if (calls === 1) {
        throw new Error('Transient network failure');
      }
      return new Response(JSON.stringify(timelineJson), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });
    vi.stubGlobal('fetch', mockFetch);

    try {
      const marketCore = await import('../src/lib/investor-life/market-timeline-core.js');
      const clientRuntime = await import('../src/lib/investor-life/client-runtime.js');

      expect(marketCore.hasHistoricalMarketTimeline()).toBe(false);

      // 1st load (simulating prefetch): timeline fetch fails, runtime modules still cache cleanly
      const firstRuntime = await clientRuntime.ensureInvestorLifeRuntimeLoaded();
      expect(firstRuntime.engine.hasRegisteredLifeEvents()).toBe(true);
      expect(calls).toBe(1);
      expect(marketCore.hasHistoricalMarketTimeline()).toBe(false);

      // 2nd load (simulating user clicking Start): retries timeline JSON and populates 1900~2026 data
      const secondRuntime = await clientRuntime.ensureInvestorLifeRuntimeLoaded();
      expect(secondRuntime).toBe(firstRuntime);
      expect(calls).toBe(2);
      expect(marketCore.hasHistoricalMarketTimeline()).toBe(true);
      expect(marketCore.getHistoricalMarketYear(1998)?.year).toBe(1998);

      // 3rd load: already populated, zero redundant fetches
      await clientRuntime.ensureInvestorLifeRuntimeLoaded();
      expect(calls).toBe(2);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });

  it('hardens markdown HTML sanitization against attribute-bearing closing tags, unclosed comments, and chart XSS', () => {
    const dirty = [
      '<script>alert("xss1")</script foo>',
      '<style>body{display:none}</style bar>',
      '<svg/onload=alert(2)>',
      '<!-- unclosed comment should not swallow following content',
      '<a href="&#x6a;avascript:alert(3)" onclick="alert(4)">safe text</a>',
      '<a href="h&#x09;ttps://evil.example/tab">tab-bypass</a>',
      '<a href="https://">empty-host</a>',
      '<img src="https://example.com/a.png" onerror="alert(5)" alt="a&quot; onmouseover=alert(6)" />',
      '<p>정상 문단</p>',
    ].join('\n');

    const cleaned = sanitizeHtmlStrict(dirty);
    expect(cleaned).not.toContain('<script');
    expect(cleaned).not.toContain('alert("xss1")');
    expect(cleaned).not.toContain('display:none');
    expect(cleaned).not.toContain('<svg');
    expect(cleaned).not.toContain('onload');
    expect(cleaned).not.toContain('onclick');
    expect(cleaned).not.toContain('onerror');
    expect(cleaned).not.toContain('javascript:');
    expect(cleaned).not.toContain('evil.example');
    expect(cleaned).not.toContain('href="https://"');
    expect(cleaned).not.toContain('<!--');
    expect(cleaned).toContain('<p>정상 문단</p>');
    expect(cleaned).toContain('alt="a&quot; onmouseover=alert(6)"');

    // Line chart renders both note and source safely with full HTML escaping
    const { html: chartHtml } = renderSafeMarkdown(
      [
        '```chart',
        'type: line',
        'title: <script>alert(1)</script> 테스트 추이',
        'unit: %',
        'note: "주의" <img src=x onerror=alert(2)> 기준치 참고',
        'source: 공시 <자료>',
        '2025: 10',
        '2026: 15',
        '```',
      ].join('\n'),
    );
    expect(chartHtml).toContain('data-editorial-chart="line"');
    expect(chartHtml).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(chartHtml).toContain('editorial-chart-footer');
    expect(chartHtml).toContain('&quot;주의&quot; &lt;img src=x onerror=alert(2)&gt; 기준치 참고');
    expect(chartHtml).toContain('출처: 공시 &lt;자료&gt;');
    expect(chartHtml).not.toContain('<script>');
    expect(chartHtml).not.toContain('<img src=x');
  });

  it('handles quoted > in HTML attributes, double-encoded XSS URLs, and nested outer code fences around ```chart (RSI Cycle 48)', () => {
    const quotedGtHtml = [
      '<a title="50% > 40%" href="https://example.com/?a=1&amp;lt=2">안전 링크</a>',
      '<img alt="x > y" onerror="alert(1)" src="https://example.com/ok.png" />',
      '<iframe title=">" src="https://evil.example/embed"></iframe>',
      '<a href="&amp;#x6a;avascript:alert(1)">double-encoded</a>',
    ].join('\n');

    const cleaned = sanitizeHtmlStrict(quotedGtHtml);
    expect(cleaned).toContain('<a href="https://example.com/?a=1&amp;lt=2" target="_blank" rel="noopener noreferrer">안전 링크</a>');
    expect(cleaned).toContain('<img src="https://example.com/ok.png" alt="x &gt; y" loading="lazy" />');
    expect(cleaned).not.toContain('onerror');
    expect(cleaned).not.toContain('<iframe');
    expect(cleaned).not.toContain('evil.example');
    expect(cleaned).not.toContain('javascript:');
    expect(cleaned).not.toContain('href="&amp;#x6a;');

    // A ```chart block inside a 4-backtick outer fence must stay verbatim code, not hijack into a live chart
    const nestedMd = [
      '````markdown',
      '```chart',
      'type: bar',
      'title: 예시',
      'A: 10',
      '```',
      '````',
      '',
      '```chart',
      'type: bar',
      'title: 실제 차트',
      'B: 20',
      '```',
    ].join('\n');
    const { html } = renderSafeMarkdown(nestedMd);
    expect((html.match(/data-editorial-chart="bar"/g) ?? []).length).toBe(1);
    expect(html).toContain('실제 차트');
    expect(html).toContain('<code>```chart');
  });

  it('enforces streaming and header byte limits in readRequestJsonBounded (RSI Cycle 67)', async () => {
    const okReq = new Request('https://roundfolio.net/api/test', {
      method: 'POST',
      body: JSON.stringify({ hello: 'world' }),
    });
    expect(await readRequestJsonBounded(okReq, 64)).toEqual({
      ok: true,
      data: { hello: 'world' },
    });

    // Declared Content-Length overflow
    const headerTooBig = new Request('https://roundfolio.net/api/test', {
      method: 'POST',
      headers: { 'Content-Length': '999999' },
      body: '{}',
    });
    expect(await readRequestJsonBounded(headerTooBig, 64)).toEqual({
      ok: false,
      reason: 'too_large',
    });

    // Streamed body exceeding maxBytes without Content-Length header
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"a":"'));
        controller.enqueue(new TextEncoder().encode('x'.repeat(100)));
        controller.enqueue(new TextEncoder().encode('"}'));
        controller.close();
      },
    });
    const streamedTooBig = new Request('https://roundfolio.net/api/test', {
      method: 'POST',
      body: stream,
      duplex: 'half',
    } as RequestInit);
    expect(await readRequestJsonBounded(streamedTooBig, 32)).toEqual({
      ok: false,
      reason: 'too_large',
    });

    // Invalid maxBytes and invalid JSON
    const zeroLimit = new Request('https://roundfolio.net/api/test', {
      method: 'POST',
      body: '{}',
    });
    expect(await readRequestJsonBounded(zeroLimit, 0)).toEqual({
      ok: false,
      reason: 'too_large',
    });
    const badJson = new Request('https://roundfolio.net/api/test', {
      method: 'POST',
      body: '{invalid',
    });
    expect(await readRequestJsonBounded(badJson, 64)).toEqual({
      ok: false,
      reason: 'invalid_json',
    });
  });

  it('blocks encoded path traversal, >2048 URLs, bare-root/hash img src, and accepts leading-space chart fences (RSI Cycle 80)', () => {
    expect(isSafeUrl('/images/%2e%2e/secret.png')).toBe(false);
    expect(isSafeUrl('/images/a%2f..%2fb.png')).toBe(false);
    expect(isSafeUrl('/images/a%00b.png')).toBe(false);
    expect(isSafeUrl(`https://example.com/${'a'.repeat(2050)}`)).toBe(false);
    expect(isSafeUrl(`/${'a'.repeat(2050)}`)).toBe(false);
    expect(isSafeUrl(`#${'a'.repeat(2050)}`)).toBe(false);
    expect(isSafeUrl('/images/ok-1.png')).toBe(true);
    expect(isSafeUrl('/')).toBe(true);
    expect(isSafeUrl('#section-1')).toBe(true);

    // Bare root / and #hash remain valid for <a> but are stripped on <img>
    const cleaned = sanitizeHtmlStrict(
      '<a href="/">홈</a><a href="#top">위</a><img src="/" alt="root" /><img src="/?v=1" alt="q" /><img src="#frag" alt="h" /><img src="/images/ok.png" alt="ok" />',
    );
    expect(cleaned).toContain('<a href="/">홈</a>');
    expect(cleaned).toContain('<a href="#top">위</a>');
    expect(cleaned).not.toContain('alt="root"');
    expect(cleaned).not.toContain('alt="q"');
    expect(cleaned).not.toContain('alt="h"');
    expect(cleaned).toContain('<img src="/images/ok.png" alt="ok" loading="lazy" />');
    expect(sanitizeHtmlStrict(null as unknown as string)).toBe('');

    // CommonMark leading-space info string ``` chart renders as chart consistently with content-metrics
    const { html } = renderSafeMarkdown('``` chart\ntype: bar\ntitle: 공백 허용\nA: 10\n```');
    expect(html).toContain('data-editorial-chart="bar"');
    expect(html).toContain('공백 허용');
  });

  it('guards locked/disturbed bounded streams and forces malformed or obscure scripting media MIME types to octet-stream (RSI Cycle 85)', async () => {
    // 1. Locked response/request streams return null / invalid_json instead of throwing TypeError
    const lockedRes = new Response('{"ok":true}');
    const heldResReader = lockedRes.body!.getReader();
    try {
      expect(await readResponseTextBounded(lockedRes, 1024)).toBeNull();
    } finally {
      heldResReader.releaseLock();
      await lockedRes.body?.cancel().catch(() => {});
    }

    const lockedReq = new Request('https://roundfolio.net/api/test', {
      method: 'POST',
      body: '{"ok":true}',
    });
    const heldReqReader = lockedReq.body!.getReader();
    try {
      expect(await readRequestJsonBounded(lockedReq, 1024)).toEqual({
        ok: false,
        reason: 'invalid_json',
      });
    } finally {
      heldReqReader.releaseLock();
      await lockedReq.body?.cancel().catch(() => {});
    }

    // 2. Media endpoint forces malformed MIME types and obscure scripting types (vbscript/xhtml/not-a-mime) to application/octet-stream
    expect(isValidMediaKey(123 as unknown as string)).toBe(false);
    const objs = new Map<string, { body: string; httpMetadata?: { contentType?: string } }>([
      ['vbs.bin', { body: 'msgbox 1', httpMetadata: { contentType: 'text/vbscript' } }],
      ['bad-mime.bin', { body: 'raw', httpMetadata: { contentType: 'not-a-valid-mime' } }],
      ['html-custom.bin', { body: '<html/>', httpMetadata: { contentType: 'application/x-html' } }],
    ]);
    const mediaLocals = {
      runtime: {
        env: {
          MEDIA_BUCKET: {
            get: async (k: string) => objs.get(k) ?? null,
          },
        },
      },
    } as unknown as App.Locals;
    for (const key of ['vbs.bin', 'bad-mime.bin', 'html-custom.bin']) {
      const res = await mediaGet({
        params: { key },
        locals: mediaLocals,
      } as unknown as Parameters<typeof mediaGet>[0]);
      expect(res.status, key).toBe(200);
      expect(res.headers.get('Content-Type'), key).toBe('application/octet-stream');
      expect(res.headers.get('Content-Disposition'), key).toBe('attachment');
      expect(res.headers.get('Content-Security-Policy'), key).toContain('sandbox');
    }
  });

  it('enforces HTML5 first-wins attributes, strict data:image base64, non-string guards, and CR chart fences (RSI Cycle 93)', () => {
    expect(decodeHtmlEntities(null as unknown as string)).toBe('');
    expect(decodeHtmlEntities(123 as unknown as string)).toBe('');
    expect(renderSafeMarkdown(null as unknown as string)).toEqual({ html: '', toc: [] });

    // HTML5 first-wins duplicate attribute precedence: a trailing benign href must not mask a leading javascript: href
    const dupBadFirst = sanitizeHtmlStrict(
      '<a href="javascript:alert(1)" href="https://safe.example/ok">link</a>',
    );
    expect(dupBadFirst).toBe('<a>link</a>');
    const dupSafeFirst = sanitizeHtmlStrict(
      '<a href="https://safe.example/ok" href="javascript:alert(1)">link</a>',
    );
    expect(dupSafeFirst).toContain('href="https://safe.example/ok"');
    expect(dupSafeFirst).not.toContain('javascript:');

    // Strict base64 validation for data:image/* URLs when allowDataImage=true
    expect(isSafeUrl('data:image/png;base64,iVBORw0KGgo=', true)).toBe(true);
    expect(isSafeUrl('data:image/webp;base64,UklGRh4AAABXRUJQ', true)).toBe(true);
    expect(isSafeUrl('data:image/png;base64,<svg onload=alert(1)>', true)).toBe(false);
    expect(isSafeUrl('data:image/png;base64,', true)).toBe(false);
    expect(isSafeUrl('data:image/png;base64,A', true)).toBe(false);
    expect(isSafeUrl('data:image/png;base64,AB=C', true)).toBe(false);

    // Standalone CR (\r) line endings around ```chart blocks still parse cleanly
    const crMd = '```chart\rtype: bar\rtitle: CR 차트\r항목A: 10\r```';
    const { html: crHtml } = renderSafeMarkdown(crMd);
    expect(crHtml).toContain('data-editorial-chart="bar"');
    expect(crHtml).toContain('CR 차트');
  });

  it('rejects lone-surrogate URLs, strips lone surrogates from TOC, handles CR emphasis, and guards nullish bounded streams (RSI Cycle 107)', async () => {
    expect(isSafeUrl('https://example.com/\uD800path')).toBe(false);
    expect(isSafeUrl('/api/media/\uDC00.png')).toBe(false);
    expect(isSafeUrl('#sec-\uD800')).toBe(false);
    expect(isSafeUrl('https://example.com/📊')).toBe(true);

    const dirtyLinks = sanitizeHtmlStrict(
      '<a href="https://example.com/\uD800bad">bad</a><img src="/api/media/\uDC00.png" alt="bad" />',
    );
    expect(dirtyLinks).toBe('<a>bad</a>');

    // Standalone CR line endings do not leak across Korean bold/underline extensions,
    // lone surrogates are stripped from TOC text, and non-array linkableCompanies is ignored safely
    const rendered = renderSafeMarkdown(
      '## 제목\uD800테스트\r\r**핵심(51.8%)**이 ==중요==하다.\r다음줄',
      {
        cacheStatic: true,
        linkableCompanies: 'not-an-array' as unknown as [],
      },
    );
    expect(rendered.toc).toHaveLength(1);
    expect(rendered.toc[0]?.text).toBe('제목테스트');
    expect(rendered.toc[0]?.text.isWellFormed()).toBe(true);
    expect(rendered.html).toContain('<strong>핵심(51.8%)</strong>이');
    expect(rendered.html).toContain('<u>중요</u>하다.');

    // Nullish Response / Request inputs degrade cleanly without TypeError
    expect(await readResponseTextBounded(null as unknown as Response, 64)).toBeNull();
    expect(await readRequestJsonBounded(null as unknown as Request, 64)).toEqual({
      ok: false,
      reason: 'invalid_json',
    });
  });
});
