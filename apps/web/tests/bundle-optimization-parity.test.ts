import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import {
  buildInvestorLifeEventCopyManifest,
  injectEventCopyRuntimeManifest,
  investorLifeEventCopyPlugin,
  transformEventModuleAst,
} from '../../../scripts/investor-life-event-copy-plugin.mjs';
import { ENDING_IDS } from '../src/lib/investor-life/ending-ids.js';
import { INVESTOR_LIFE_ENDINGS } from '../src/lib/investor-life/endings.js';
import { BASE_LIFE_EVENTS } from '../src/lib/investor-life/event-catalog.js';
import { BASE_EVENT_CHOICE_IDS } from '../src/lib/investor-life/event-choice-ids.js';
import {
  __ilText,
  ensureEventCopyLoaded,
  hasExternalEventCopyManifest,
  hasLoadedEventCopyTable,
  registerEventCopyTable,
  resetEventCopyTableForTests,
} from '../src/lib/investor-life/event-copy-runtime.js';

describe('Bundle & Worker SSR optimization parity and AST prose externalization', () => {
  it('keeps lightweight ENDING_IDS in exact 60/60 bidirectional parity with INVESTOR_LIFE_ENDINGS', () => {
    const fullIds = INVESTOR_LIFE_ENDINGS.map((e) => e.id);
    expect(ENDING_IDS).toEqual(fullIds);
    expect(new Set(ENDING_IDS).size).toBe(fullIds.length);
  });

  it('keeps Worker-safe BASE_EVENT_CHOICE_IDS in 100% bidirectional parity with BASE_LIFE_EVENTS', () => {
    const manifestKeys = Object.keys(BASE_EVENT_CHOICE_IDS);
    expect(manifestKeys).toHaveLength(BASE_LIFE_EVENTS.length);
    for (const ev of BASE_LIFE_EVENTS) {
      const choiceIds = BASE_EVENT_CHOICE_IDS[ev.id];
      expect(choiceIds, `Missing eventId ${ev.id} in BASE_EVENT_CHOICE_IDS`).toEqual(
        ev.choices.map((c) => c.id),
      );
    }
  });

  it('keeps telemetry-schema isolated from event-catalog and endings prose modules', async () => {
    vi.resetModules();
    vi.doMock('../src/lib/investor-life/event-catalog.js', () => {
      throw new Error('telemetry-schema must never import event-catalog.js');
    });
    vi.doMock('../src/lib/investor-life/endings.js', () => {
      throw new Error('telemetry-schema must never import endings.js');
    });
    try {
      const telemetryMod = await import('../src/lib/investor-life/telemetry-schema.js');
      const okBatch = telemetryMod.InvestorLifeTelemetryPayloadSchema.safeParse({
        kind: 'run_batch',
        runId: 'worker-lean-check-01',
        outcomeType: 'completed',
        finalAge: 62,
        picks: [
          { eventId: 'opening_0_hanok_market_morning', choiceId: 'open_hanok_abacus' },
          { eventId: 'youth_10_new_year_money', choiceId: 'buy_first_stock' },
        ],
      });
      expect(okBatch.success).toBe(true);

      const okReaction = telemetryMod.InvestorLifeTelemetryPayloadSchema.safeParse({
        kind: 'reaction',
        runId: 'worker-lean-check-01',
        endingId: 'childhood_shareholder_50y',
        reactionCode: 'fun',
      });
      expect(okReaction.success).toBe(true);

      const badEvent = telemetryMod.InvestorLifeTelemetryPayloadSchema.safeParse({
        kind: 'run_batch',
        runId: 'worker-lean-check-02',
        outcomeType: 'completed',
        finalAge: 62,
        picks: [{ eventId: 'does_not_exist_event', choiceId: 'x' }],
      });
      expect(badEvent.success).toBe(false);
    } finally {
      vi.doUnmock('../src/lib/investor-life/event-catalog.js');
      vi.doUnmock('../src/lib/investor-life/endings.js');
      vi.resetModules();
    }
  });

  it('AST event copy plugin strips detail/unlockLabel and round-trips all prose edge cases faithfully', () => {
    const sampleTs = `
      export interface SampleType {
        title: 'should_not_be_touched_in_type_annotation';
        detail: 'type_detail_must_stay_untouched';
      }
      export const SAMPLE_EVENTS = [
        {
          id: 'ev_edge_case_id_long_enough',
          title: '짧은제목',
          description: '작은따옴표 \\'이스케이프\\'와 큰따옴표 "테스트" 문장입니다.',
          dynamicDesc: (n: number) => \`보간된 템플릿 \${n}은 그대로 남아야 합니다.\`,
          choices: [
            {
              detail: '첫 번째 위치 메타 설명 제거 대상',
              id: 'c1',
              label: \`백틱 정적 문자열도 정확히 추출되어야 합니다.\`,
              unlockLabel: '해금 힌트 제거 대상',
              effect: {
                outcomeText: '동일한 결과 문구는 테이블에서 중복 제거됩니다.',
              },
            },
            {
              id: 'c2',
              label: '두 번째 선택지 라벨 문구입니다.',
              effect: {
                outcomeText: '동일한 결과 문구는 테이블에서 중복 제거됩니다.',
              },
              detail: '마지막 위치 쉼표 없는 메타 설명'
            },
            {
              detail: '단독 속성 제거 테스트'
            },
          ],
        },
      ];
    `;

    const table: string[] = [];
    const indexByText = new Map<string, number>();
    const transformed = transformEventModuleAst(sampleTs, 'sample.ts', {
      table,
      indexByText,
      extractProse: true,
    });

    expect(transformed.changed).toBe(true);
    expect(transformed.strippedCount).toBe(4);
    expect(transformed.extractedCount).toBe(5);
    // Identical outcomeText deduplicated to 4 unique table entries
    expect(table).toHaveLength(4);
    // Type annotations and interpolated templates remain untouched
    expect(transformed.code).toContain("title: 'should_not_be_touched_in_type_annotation'");
    expect(transformed.code).toContain("detail: 'type_detail_must_stay_untouched'");
    expect(transformed.code).toContain('보간된 템플릿 ${n}은 그대로 남아야 합니다.');
    // Short title (< 12 chars) and non-prose id remain inline
    expect(transformed.code).toContain("title: '짧은제목'");
    expect(transformed.code).toContain("id: 'ev_edge_case_id_long_enough'");

    // Transpile and execute transformed JS to verify syntax validity and exact runtime parity
    const withoutImport = transformed.code.replace(
      /^import\s+\{\s*__ilText\s*\}\s+from\s+'[^']+';\r?\n/,
      '',
    );
    const transpiled = ts.transpileModule(withoutImport, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    expect(transpiled.diagnostics ?? []).toHaveLength(0);

    const exportsObj: { SAMPLE_EVENTS?: unknown[] } = {};
    const run = new Function('exports', '__ilText', transpiled.outputText) as (
      exports: { SAMPLE_EVENTS?: unknown[] },
      lookup: (idx: number) => string,
    ) => void;
    run(exportsObj, (idx) => table[idx]!);

    const ev = exportsObj.SAMPLE_EVENTS?.[0] as {
      title: string;
      description: string;
      dynamicDesc: (n: number) => string;
      choices: Array<{
        id?: string;
        label?: string;
        detail?: string;
        unlockLabel?: string;
        effect?: { outcomeText?: string };
      }>;
    };
    expect(ev.title).toBe('짧은제목');
    expect(ev.description).toBe('작은따옴표 \'이스케이프\'와 큰따옴표 "테스트" 문장입니다.');
    expect(ev.dynamicDesc(42)).toBe('보간된 템플릿 42은 그대로 남아야 합니다.');
    expect(ev.choices[0]?.detail).toBeUndefined();
    expect(ev.choices[0]?.unlockLabel).toBeUndefined();
    expect(ev.choices[0]?.label).toBe('백틱 정적 문자열도 정확히 추출되어야 합니다.');
    expect(ev.choices[0]?.effect?.outcomeText).toBe('동일한 결과 문구는 테이블에서 중복 제거됩니다.');
    expect(ev.choices[1]?.detail).toBeUndefined();
    expect(ev.choices[1]?.effect?.outcomeText).toBe(ev.choices[0]?.effect?.outcomeText);
    expect(ev.choices[2]).toEqual({});
  });

  it('AST event copy plugin strips detail/unlockLabel cleanly across comments and newline commas and fails fast on missing runtime placeholders', () => {
    const trickyCases = [
      'export const A = { detail: "x" /* trailing block comment */, id: "1" };',
      'export const B = { detail: "x"\n, id: "2" };',
      'export const C = { id: "3", detail: "x" // trailing line comment\n, label: "abcdefghijklmnop" };',
      'export const D = { id: "4", unlockLabel: "hint" /* c */ };',
    ];
    for (const src of trickyCases) {
      const table: string[] = [];
      const indexByText = new Map<string, number>();
      const transformed = transformEventModuleAst(src, 'tricky.ts', {
        table,
        indexByText,
        extractProse: true,
      });
      expect(transformed.strippedCount).toBe(1);
      const withoutImport = transformed.code.replace(
        /^import\s+\{\s*__ilText\s*\}\s+from\s+'[^']+';\r?\n/,
        '',
      );
      const transpiled = ts.transpileModule(withoutImport, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        reportDiagnostics: true,
      });
      expect(transpiled.diagnostics ?? [], `Diagnostics for ${src}`).toHaveLength(0);
    }

    const fakeManifest = {
      assetFileName: '_astro/event-copy.12345678.json',
      table: ['첫 번째 문장입니다.', '두 번째 문장입니다.'],
    };
    const doubleQuotedRuntime = `
      const URL = "__INVESTOR_LIFE_EVENT_COPY_URL__";
      const COUNT = /* __INVESTOR_LIFE_EVENT_COPY_COUNT__ */ 0;
    `;
    const injected = injectEventCopyRuntimeManifest(doubleQuotedRuntime, fakeManifest, '/sub/');
    expect(injected.changed).toBe(true);
    expect(injected.code).toContain('"/sub/_astro/event-copy.12345678.json"');
    expect(injected.code).toContain('const COUNT = 2;');

    expect(() =>
      injectEventCopyRuntimeManifest('const URL = "broken"; const COUNT = 0;', fakeManifest, '/'),
    ).toThrow(/failed to inject manifest/);

    const plugin = investorLifeEventCopyPlugin();
    plugin.configResolved({
      command: 'serve',
      base: '/',
      root: fileURLToPath(new URL('..', import.meta.url)),
      build: { ssr: false },
    });
    expect(
      plugin.transform.call(
        {},
        doubleQuotedRuntime,
        '/app/src/lib/investor-life/event-copy-runtime.ts',
        { ssr: false },
      ),
    ).toBeNull();

    plugin.configResolved({
      command: 'build',
      base: '/nested/',
      root: fileURLToPath(new URL('..', import.meta.url)),
      build: { ssr: false },
    });
    const buildRes = plugin.transform.call(
      {},
      doubleQuotedRuntime,
      '/app/src/lib/investor-life/event-copy-runtime.ts',
      { ssr: false },
    );
    expect(buildRes?.code).toContain('"/nested/_astro/event-copy.');
    expect(
      plugin.transform.call(
        {},
        doubleQuotedRuntime,
        '/app/src/lib/investor-life/event-copy-runtime.ts',
        { ssr: true },
      ),
    ).toBeNull();
  });

  it('builds a deterministic manifest across all 10 Investor-Life event files', () => {
    const investorLifeDir = fileURLToPath(new URL('../src/lib/investor-life', import.meta.url));
    const first = buildInvestorLifeEventCopyManifest(investorLifeDir);
    const second = buildInvestorLifeEventCopyManifest(investorLifeDir);

    expect(first.files).toHaveLength(10);
    expect(first.totalStripped).toBeGreaterThanOrEqual(1200);
    expect(first.table.length).toBeGreaterThan(2500);
    expect(first.hash).toMatch(/^[0-9a-f]{8}$/);
    expect(first.assetUrl).toBe(`/_astro/event-copy.${first.hash}.json`);
    expect(second.hash).toBe(first.hash);
    expect(second.table).toEqual(first.table);
  });

  it('handles event-copy-runtime retry, validation errors, and out-of-bounds guards cleanly', async () => {
    resetEventCopyTableForTests();
    expect(hasExternalEventCopyManifest()).toBe(false);
    expect(hasLoadedEventCopyTable()).toBe(false);
    expect(() => __ilText(0)).toThrow(/requested before copy table loaded/);

    // No-op in dev/test when manifest is absent (zero fetch calls)
    const noopFetch = vi.fn();
    vi.stubGlobal('fetch', noopFetch);
    try {
      await ensureEventCopyLoaded();
      expect(noopFetch).not.toHaveBeenCalled();

      // Simulate production manifest with transient failure -> invalid payload -> success
      let attempt = 0;
      const flakyFetch = vi.fn(async () => {
        attempt += 1;
        if (attempt === 1) throw new Error('Network offline');
        if (attempt === 2) {
          return new Response(JSON.stringify(['only-one']), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(JSON.stringify(['첫 번째 문장입니다.', '두 번째 문장입니다.']), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      });
      vi.stubGlobal('fetch', flakyFetch);

      await expect(
        ensureEventCopyLoaded({ urlOverride: '/_astro/event-copy.deadbeef.json', expectedCountOverride: 2 }),
      ).rejects.toThrow('Network offline');
      expect(hasLoadedEventCopyTable()).toBe(false);

      await expect(
        ensureEventCopyLoaded({ urlOverride: '/_astro/event-copy.deadbeef.json', expectedCountOverride: 2 }),
      ).rejects.toThrow(/Invalid Investor-Life event copy payload/);
      expect(hasLoadedEventCopyTable()).toBe(false);

      await ensureEventCopyLoaded({
        urlOverride: '/_astro/event-copy.deadbeef.json',
        expectedCountOverride: 2,
      });
      expect(hasLoadedEventCopyTable()).toBe(true);
      expect(__ilText(0)).toBe('첫 번째 문장입니다.');
      expect(__ilText(1)).toBe('두 번째 문장입니다.');
      expect(() => __ilText(2)).toThrow(/requested before copy table loaded/);

      // Cached hit: zero redundant network calls
      await ensureEventCopyLoaded({
        urlOverride: '/_astro/event-copy.deadbeef.json',
        expectedCountOverride: 2,
      });
      expect(flakyFetch).toHaveBeenCalledTimes(3);

      registerEventCopyTable(['override']);
      expect(__ilText(0)).toBe('override');
    } finally {
      resetEventCopyTableForTests();
      vi.unstubAllGlobals();
    }
  });
});
