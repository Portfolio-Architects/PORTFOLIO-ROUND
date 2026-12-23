import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';
import { describe, expect, it, vi } from 'vitest';
import {
  buildInvestorLifeEventCopyManifest,
  compactDioramaPaletteAst,
  discoverInvestorLifeEventFiles,
  encodeEventCopyPayload,
  EVENT_STRINGS_VIRTUAL_ID,
  injectEventCopyRuntimeManifest,
  investorLifeEventCopyPlugin,
  MIN_HUB_DECK_PROSE_LENGTH,
  transformEventModuleAst,
  transformPlayRuntimeProseAst,
  transformTuningRuntimeSource,
} from '../../../scripts/investor-life-event-copy-plugin.mjs';
import { compactEventModuleStructureAst } from '../../../scripts/investor-life-event-compact-ast.mjs';
import { compactSvgPathWhitespace, DIORAMA_BIRTH_STRINGS_FILE_RE, DIORAMA_BIRTH_STRINGS_VIRTUAL_ID, DIORAMA_PALETTE_COMPACT_FILE_RE, DIORAMA_PALETTE_KEY_TO_SHORT, DIORAMA_SHARED_STRINGS_FILE_RE, DIORAMA_STRINGS_VIRTUAL_ID } from '../../../scripts/investor-life-diorama-compact.mjs';
import {
  applySequentialCursorsAst,
  discoverPlayRuntimeProseFiles,
  encodeCompactIdTable,
} from '../../../scripts/investor-life-event-cursor-ast.mjs';
import * as avatarBirthCore from '../src/lib/investor-life/avatar-birth-core.js';
import * as avatarDioramaMod from '../src/lib/investor-life/avatar-diorama.js';
import * as dioramaPortrait from '../src/lib/investor-life/diorama-portrait-svg.js';
import * as dioramaBuilder from '../src/lib/investor-life/diorama-svg-builder.js';
import * as dioramaPrimitives from '../src/lib/investor-life/diorama-svg-primitives.js';
import * as habitTracesMod from '../src/lib/investor-life/habit-traces.js';
import * as birthMod from '../src/lib/investor-life/birth.js';
import * as birthBackdrop from '../src/lib/investor-life/birth-backdrop.js';
import * as choiceHelpers from '../src/lib/investor-life/choice-helpers.js';
import { ENDING_IDS } from '../src/lib/investor-life/ending-ids.js';
import { INVESTOR_LIFE_ENDINGS } from '../src/lib/investor-life/endings.js';
import { createInitialLifeState } from '../src/lib/investor-life/engine.js';
import * as eraContext from '../src/lib/investor-life/era-context.js';
import { BASE_LIFE_EVENTS } from '../src/lib/investor-life/event-catalog.js';
import { BASE_EVENT_CHOICE_IDS } from '../src/lib/investor-life/event-choice-ids.js';
import {
  __ilCursor,
  __ilText,
  decodeEventCopyPayload,
  ensureEventCopyLoaded,
  hasExternalEventCopyManifest,
  hasLoadedEventCopyTable,
  registerEventCopyTable,
  resetEventCopyTableForTests,
} from '../src/lib/investor-life/event-copy-runtime.js';
import * as packHelpers from '../src/lib/investor-life/event-pack-helpers.js';
import * as packUtils from '../src/lib/investor-life/event-pack-utils.js';
import * as hubActionsCareerAssets from '../src/lib/investor-life/hub-actions-career-assets.js';
import * as hubActionsRelationsGrowth from '../src/lib/investor-life/hub-actions-relations-growth.js';
import * as hubActionsShared from '../src/lib/investor-life/hub-actions-shared.js';
import * as hubActionsViews from '../src/lib/investor-life/hub-actions-views.js';
import * as hubDeckDecorations from '../src/lib/investor-life/hub-deck-decorations.js';
import * as marketTimelineCore from '../src/lib/investor-life/market-timeline-core.js';
import * as openEndingMod from '../src/lib/investor-life/open-ending.js';
import * as openEndingClassifierMod from '../src/lib/investor-life/open-ending-classifier.js';
import * as relationships from '../src/lib/investor-life/relationships.js';
import * as resultBuilderMod from '../src/lib/investor-life/result-builder.js';
import * as statusAxes from '../src/lib/investor-life/status-axes.js';
import * as storyImmersion from '../src/lib/investor-life/story-immersion.js';
import type { LifeEventDefinition } from '../src/lib/investor-life/types.js';

const { __ilCh, __ilCi, __ilCp, __ilDf, __ilDr, __ilEv, __ilFx, __ilRo, __ilSa, __ilSd, __ilSe } =
  packHelpers;

describe('Bundle & Worker SSR optimization parity and AST prose externalization', () => {
  const sharedInvestorLifeDir = fileURLToPath(new URL('../src/lib/investor-life', import.meta.url));
  let cachedManifest: ReturnType<typeof buildInvestorLifeEventCopyManifest> | null = null;
  const getSharedManifest = () => {
    if (!cachedManifest) {
      cachedManifest = buildInvestorLifeEventCopyManifest(sharedInvestorLifeDir);
    }
    return cachedManifest;
  };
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

  it(
    'AST event copy plugin strips detail/unlockLabel cleanly across comments and newline commas and fails fast on missing runtime placeholders',
    () => {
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
    },
    30_000,
  );

  it('AST event copy plugin safely extracts long conditional & arrow-return prose while keeping conditions and short branches inline', () => {
    const condSrc = `
      export const COND_EVENTS = [
        {
          id: 'cond_test',
          title: (s: { year: number; career: string }) =>
            s.career === 'very_long_career_identifier_must_not_extract'
              ? '1970년대 산업화 현장에서 첫 급여를 손에 쥐고 가계부 정리를 시작했습니다.'
              : '짧은 조건부 제목',
          description: (s: { year: number }) =>
            s.year < 1980
              ? ('중첩 괄호 안의 충분히 긴 조건부 사건 설명 문장은 안전하게 외부 테이블로 추출되어야 합니다.')
              : \`템플릿 보간 \${s.year}년은 그대로 인라인 유지되어야 합니다.\`,
          choices: [
            {
              id: 'c1',
              effect: {
                outcomeText: (ok: boolean) =>
                  ok
                    ? '성공 분기의 긴 결과 서사는 외부 JSON 테이블에서 조회되어 정확히 복원됩니다.'
                    : '실패 분기의 긴 결과 서사도 동일하게 외부 JSON 테이블로 분리되어 JS 크기를 줄입니다.',
              },
            },
          ],
        },
      ];
    `;
    const table: string[] = [];
    const indexByText = new Map<string, number>();
    const transformed = transformEventModuleAst(condSrc, 'cond.ts', {
      table,
      indexByText,
      extractProse: true,
    });

    expect(transformed.changed).toBe(true);
    expect(transformed.extractedCount).toBe(4);
    expect(table).toHaveLength(4);
    // Condition comparison string, short branch (< 36 chars), and interpolated template stay inline
    expect(transformed.code).toContain("'very_long_career_identifier_must_not_extract'");
    expect(transformed.code).toContain("'짧은 조건부 제목'");
    expect(transformed.code).toContain('템플릿 보간 ${s.year}년은 그대로 인라인 유지되어야 합니다.');

    const withoutImport = transformed.code.replace(
      /^import\s+\{\s*__ilText\s*\}\s+from\s+'[^']+';\r?\n/,
      '',
    );
    const transpiled = ts.transpileModule(withoutImport, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    expect(transpiled.diagnostics ?? []).toHaveLength(0);

    const exportsObj: { COND_EVENTS?: unknown[] } = {};
    const run = new Function('exports', '__ilText', transpiled.outputText) as (
      exports: { COND_EVENTS?: unknown[] },
      lookup: (idx: number) => string,
    ) => void;
    run(exportsObj, (idx) => table[idx]!);

    const ev = exportsObj.COND_EVENTS?.[0] as {
      title: (s: { year: number; career: string }) => string;
      description: (s: { year: number }) => string;
      choices: Array<{ effect: { outcomeText: (ok: boolean) => string } }>;
    };
    expect(ev.title({ year: 1972, career: 'very_long_career_identifier_must_not_extract' })).toBe(
      '1970년대 산업화 현장에서 첫 급여를 손에 쥐고 가계부 정리를 시작했습니다.',
    );
    expect(ev.title({ year: 1995, career: 'other' })).toBe('짧은 조건부 제목');
    expect(ev.description({ year: 1975 })).toBe(
      '중첩 괄호 안의 충분히 긴 조건부 사건 설명 문장은 안전하게 외부 테이블로 추출되어야 합니다.',
    );
    expect(ev.description({ year: 2020 })).toBe(
      '템플릿 보간 2020년은 그대로 인라인 유지되어야 합니다.',
    );
    expect(ev.choices[0]?.effect.outcomeText(true)).toBe(
      '성공 분기의 긴 결과 서사는 외부 JSON 테이블에서 조회되어 정확히 복원됩니다.',
    );
    expect(ev.choices[0]?.effect.outcomeText(false)).toBe(
      '실패 분기의 긴 결과 서사도 동일하게 외부 JSON 테이블로 분리되어 JS 크기를 줄입니다.',
    );
  });

  it(
    'builds a deterministic manifest and parses all 10 transformed Investor-Life event modules with in-bounds __ilText indices',
    () => {
      const first = getSharedManifest();
      const second = buildInvestorLifeEventCopyManifest(sharedInvestorLifeDir);

      expect(first.files).toHaveLength(10);
      expect(first.totalStripped).toBeGreaterThanOrEqual(1200);
      expect(first.table.length).toBeGreaterThan(2500);
      expect(first.hash).toMatch(/^[0-9a-f]{8}$/);
      expect(first.assetUrl).toBe(`/_astro/event-copy.${first.hash}.json`);
      expect(second.hash).toBe(first.hash);
      expect(second.table).toEqual(first.table);

      // Every single transformed event module must parse cleanly with 0 TS syntax diagnostics and in-bounds __ilText indices
      for (const filePath of first.files) {
        const src = fs.readFileSync(filePath, 'utf-8');
        const res = transformEventModuleAst(src, filePath, {
          indexByText: first.indexByText,
          extractProse: true,
        });
        const sf = ts.createSourceFile(
          filePath,
          res.code,
          ts.ScriptTarget.Latest,
          false,
          ts.ScriptKind.TS,
        ) as ts.SourceFile & {
          parseDiagnostics?: ts.Diagnostic[];
        };
        expect(sf.parseDiagnostics ?? [], `Parse diagnostics for ${filePath}`).toHaveLength(0);
        for (const match of res.code.matchAll(/__ilText\(([^)]+)\)/g)) {
          const idx = Number(match[1]);
          expect(Number.isInteger(idx), `Integer index in ${filePath}: ${match[0]}`).toBe(true);
          expect(idx, `In-bounds index in ${filePath}`).toBeGreaterThanOrEqual(0);
          expect(idx, `In-bounds index in ${filePath}`).toBeLessThan(first.table.length);
        }
      }
    },
    30_000,
  );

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

  it('compactStructure AST transform preserves exact runtime parity across edge cases and all 10 event modules', async () => {
    const sampleTs = `
      export const COMPACT_TEST_EVENTS = [
        {
          id: 'ev_compact_1',
          category: 'market',
          minAge: 25,
          maxAge: 45,
          minYear: 1990,
          maxYear: 2040,
          isSpecial: true,
          priority: 80,
          title: '구조 압축 라운드트립 검증용 이벤트 제목',
          description: '구조 압축 변환 후에도 모든 속성과 동적 효과가 동일하게 복원되어야 합니다.',
          condition: (s: { cashMan: number }) => s.cashMan >= 500,
          choices: [
            {
              id: 'ch_static',
              label: '정적 효과와 스케줄 및 자산 배분을 함께 적용하기',
              effect: {
                cashDeltaMan: -500,
                statsDelta: { career: 5, health: -2 },
                setAllocation: { cashPct: 20, krStockPct: 30, usStockPct: 40, highRiskPct: 10 },
                scheduleEvent: { eventId: 'next_ev', arcId: 'arc_1', delayYears: 3, windowYears: 5 },
                addFlags: ['flag_a'],
                outcomeText: '정적 효과 객체가 구조 압축 헬퍼를 거쳐 완벽히 복원됩니다.',
              },
            },
            {
              id: 'ch_arrow_and_extra',
              depthAffinity: 2,
              label: '화살표 함수와 조건부 분기 및 단축 속성을 검증하기',
              effect: (s: { cashMan: number; flag: boolean }) => {
                const outcomeText = '블록 본문 단축 속성 결과 문구입니다.';
                if (s.flag) {
                  return {
                    cashDeltaMan: 300,
                    statsDelta: { literacy: 4, happiness: 3 },
                    scheduleEvent: { eventId: 'no_arc_ev', delayYears: 2, windowYears: 4 },
                    outcomeText,
                  };
                }
                return {
                  cashDeltaMan: -100,
                  statsDelta: { career: 0, happiness: -1 },
                  outcomeText: '부정 분기에서도 0 스탯이 유실되지 않고 보존되어야 합니다.',
                };
              },
            },
            {
              id: 'ch_implicit_arrow',
              label: '암시적 반환 화살표 효과와 전개 구문을 검증하기',
              effect: (extra: Record<string, unknown>) => ({
                ...extra,
                cashDeltaMan: 50,
                outcomeText: '전개 연산자가 있는 객체도 안전하게 그대로 유지되어야 합니다.',
              }),
            },
            {
              id: 'ch_roll_outcome',
              label: '확률형 분기 압축이 동일한 성공·실패 결과를 돌려주는지 검증하기',
              effect: (s: unknown, _m: unknown, ctx: unknown) =>
                rollDeterministicOutcome({
                  state: s,
                  eventId: 'ev_compact_1',
                  choiceId: 'ch_roll_outcome',
                  successProb: 0.6,
                  ctx,
                  preview: {
                    cashDeltaMan: 0,
                    outcomeText: '클라이언트 빌드에서는 제거되는 프리뷰 문구입니다.',
                  },
                  success: {
                    cashDeltaMan: 800,
                    statsDelta: { literacy: 3 },
                    outcomeText: '확률형 분기 성공 결과가 그대로 복원되어야 합니다.',
                  },
                  failure: {
                    cashDeltaMan: -400,
                    statsDelta: { happiness: -2 },
                    outcomeText: '확률형 분기 실패 결과가 그대로 복원되어야 합니다.',
                  },
                }),
            },
          ],
        },
      ];
    `;

    const table: string[] = [];
    const indexByText = new Map<string, number>();
    const transformed = transformEventModuleAst(sampleTs, 'compact-sample.ts', {
      table,
      indexByText,
      extractProse: true,
      compactStructure: true,
    });

    expect(transformed.changed).toBe(true);
    expect(transformed.compactedCount).toBeGreaterThanOrEqual(10);
    expect(transformed.code).toContain('__ilEv(');
    expect(transformed.code).toContain('__ilCh(');
    expect(transformed.code).toContain('__ilFx(');
    expect(transformed.code).toContain('__ilRo(');
    expect(transformed.code).toContain('__ilSd(5,0,-2)');
    expect(transformed.code).toContain('__ilSa(20,30,40,10)');
    expect(transformed.code).toContain('__ilSe(');
    // Explicit 0 in statsDelta falls back to raw object literal to preserve exact keys
    expect(transformed.code).toContain('{ career: 0, happiness: -1 }');

    const withoutImport = transformed.code.replace(
      /^(?:import\s+\{[^}]+\}\s+from\s+'[^']+';\r?\n)+/,
      '',
    );
    const transpiled = ts.transpileModule(withoutImport, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    expect(transpiled.diagnostics ?? []).toHaveLength(0);

    registerEventCopyTable(table);
    try {
      const exportsObj: { COMPACT_TEST_EVENTS?: Array<Record<string, unknown>> } = {};
      const run = new Function(
        'exports',
        '__ilText',
        '__ilSd',
        '__ilSe',
        '__ilSa',
        '__ilFx',
        '__ilCh',
        '__ilEv',
        '__ilRo',
        transpiled.outputText,
      ) as (...args: unknown[]) => void;
      run(exportsObj, __ilText, __ilSd, __ilSe, __ilSa, __ilFx, __ilCh, __ilEv, __ilRo);

      const ev = exportsObj.COMPACT_TEST_EVENTS?.[0] as {
        id: string;
        category: string;
        minAge: number;
        maxAge: number;
        minYear: number;
        maxYear: number;
        isSpecial: boolean;
        priority: number;
        title: string;
        description: string;
        condition: (s: { cashMan: number }) => boolean;
        choices: Array<{
          id: string;
          depthAffinity?: number;
          label: string;
          effect: unknown;
        }>;
      };
      expect(ev.id).toBe('ev_compact_1');
      expect(ev.category).toBe('market');
      expect(ev.minAge).toBe(25);
      expect(ev.maxAge).toBe(45);
      expect(ev.minYear).toBe(1990);
      expect(ev.maxYear).toBe(2040);
      expect(ev.isSpecial).toBe(true);
      expect(ev.priority).toBe(80);
      expect(ev.title).toBe('구조 압축 라운드트립 검증용 이벤트 제목');
      expect(ev.condition({ cashMan: 600 })).toBe(true);
      expect(ev.choices[0]?.effect).toEqual({
        cashDeltaMan: -500,
        statsDelta: { career: 5, health: -2 },
        setAllocation: { cashPct: 20, krStockPct: 30, usStockPct: 40, highRiskPct: 10 },
        scheduleEvent: { eventId: 'next_ev', arcId: 'arc_1', delayYears: 3, windowYears: 5 },
        addFlags: ['flag_a'],
        outcomeText: '정적 효과 객체가 구조 압축 헬퍼를 거쳐 완벽히 복원됩니다.',
      });
      expect(ev.choices[1]?.depthAffinity).toBe(2);
      const eff1 = ev.choices[1]?.effect as (s: { cashMan: number; flag: boolean }) => unknown;
      expect(eff1({ cashMan: 0, flag: true })).toEqual({
        cashDeltaMan: 300,
        statsDelta: { literacy: 4, happiness: 3 },
        scheduleEvent: { eventId: 'no_arc_ev', delayYears: 2, windowYears: 4 },
        outcomeText: '블록 본문 단축 속성 결과 문구입니다.',
      });
      expect(eff1({ cashMan: 0, flag: false })).toEqual({
        cashDeltaMan: -100,
        statsDelta: { career: 0, happiness: -1 },
        outcomeText: '부정 분기에서도 0 스탯이 유실되지 않고 보존되어야 합니다.',
      });
      const eff2 = ev.choices[2]?.effect as (extra: Record<string, unknown>) => unknown;
      expect(eff2({ addFlags: ['spread_ok'] })).toEqual({
        addFlags: ['spread_ok'],
        cashDeltaMan: 50,
        outcomeText: '전개 연산자가 있는 객체도 안전하게 그대로 유지되어야 합니다.',
      });
      const eff3 = ev.choices[3]?.effect as (
        s: { profile: { seed: number }; age: number },
        m: unknown,
        ctx?: { forceOutcome?: 'success' | 'failure' },
      ) => unknown;
      expect(eff3({ profile: { seed: 42 }, age: 30 }, {}, { forceOutcome: 'success' })).toEqual({
        cashDeltaMan: 800,
        statsDelta: { literacy: 3 },
        outcomeText: '확률형 분기 성공 결과가 그대로 복원되어야 합니다.',
      });
      expect(eff3({ profile: { seed: 42 }, age: 30 }, {}, { forceOutcome: 'failure' })).toEqual({
        cashDeltaMan: -400,
        statsDelta: { happiness: -2 },
        outcomeText: '확률형 분기 실패 결과가 그대로 복원되어야 합니다.',
      });

      // Verify __ilCp and __ilCi compact helpers expand cleanly to choice-helpers
      const mockState = {
        stats: { career: 60, literacy: 70, health: 65, happiness: 60 },
        currentMarket: { regime: 'normal', loanRatePct: 4.5, kospiPct: 8, usStockKrwPct: 10 },
        cashMan: 2000,
        otherDebtMan: 0,
        mortgageDebtMan: 0,
        flags: [],
      };
      const probVal = __ilCp({ b: 0.5, s: mockState, l: 1, c: 0.5 });
      expect(probVal).toBeGreaterThan(0.5);
      expect(probVal).toBeLessThanOrEqual(0.88);
      const invEff = __ilCi({
        s: mockState,
        m: mockState.currentMarket,
        b: 'usStockMan',
        a: 600,
        d: __ilSd(0, 3),
        t: '미국 지수에 분할 매수했습니다.',
      });
      expect(invEff.cashDeltaMan).toBe(-600);
      expect(invEff.usStockDeltaMan).toBe(600);
      expect(invEff.outcomeText).toBe('미국 지수에 분할 매수했습니다.');
    } finally {
      resetEventCopyTableForTests();
    }

    // Short-key collision & prototype-key safety: AST compaction refuses objects whose unmapped key
    // collides with a target short key, and runtime helpers never collide with Object.prototype keys.
    const collisionSrc = `
      export const COLLISION_EVENTS = [{
        id: 'ev_col',
        category: 'market',
        title: '충돌 테스트 이벤트 제목',
        description: '충돌 테스트 이벤트 설명입니다.',
        choices: [{
          id: 'ch_col',
          label: '충돌 테스트 선택지입니다.',
          effect: {
            cashDeltaMan: 100,
            outcomeText: '단축 키 s와 충돌하는 미매핑 속성은 안전하게 보존되어야 합니다.',
            s: 'keep_literal_s',
          },
        }],
      }];
    `;
    const colRes = transformEventModuleAst(collisionSrc, 'col.ts', {
      extractProse: false,
      compactStructure: true,
    });
    expect(colRes.code).toContain("s: 'keep_literal_s'");
    expect(colRes.code).not.toContain('__ilFx(');
    expect(__ilFx({ c: 100, toString: 'raw_proto_key' })).toEqual({
      cashDeltaMan: 100,
      toString: 'raw_proto_key',
    });

    // Execute ALL 10 real Investor-Life event modules after Stage 1 + Stage 2 compaction and verify
    // exact deep-strict runtime parity across all 335 events, choices, conditions, and effects!
    const manifest = getSharedManifest();
    const decodedManifestTable = decodeEventCopyPayload(
      JSON.parse(manifest.jsonSource),
      manifest.table.length,
    );
    expect(decodedManifestTable).toEqual(manifest.table);
    expect(Buffer.byteLength(manifest.jsonSource, 'utf-8')).toBeLessThan(
      Buffer.byteLength(JSON.stringify(manifest.table), 'utf-8'),
    );
    const orderedFiles = [
      ...manifest.files.filter((f: string) => path.basename(f).startsWith('opening-events-')),
      ...manifest.files.filter((f: string) => !path.basename(f).startsWith('opening-events-')),
    ];
    const origById = new Map<string, LifeEventDefinition>();
    const compactedById = new Map<string, LifeEventDefinition>();
    const compactedOpenings: LifeEventDefinition[] = [];
    let totalCompacted = 0;

    registerEventCopyTable(manifest.table);
    try {
      for (const filePath of orderedFiles) {
        const origMod = (await import(pathToFileURL(filePath).href)) as Record<string, unknown>;
        for (const val of Object.values(origMod)) {
          if (Array.isArray(val)) {
            for (const ev of val) {
              if (ev && typeof ev === 'object' && 'id' in ev) {
                origById.set((ev as LifeEventDefinition).id, ev as LifeEventDefinition);
              }
            }
          }
        }

        const src = fs.readFileSync(filePath, 'utf-8');
        const res = transformEventModuleAst(src, filePath, {
          indexByText: manifest.indexByText,
          extractProse: true,
          compactStructure: true,
          cursorRange: manifest.fileCursorRanges.get(path.basename(filePath)) ?? null,
        });
        totalCompacted += res.compactedCount;
        const transpiledMod = ts.transpileModule(res.code, {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
          reportDiagnostics: true,
        });
        expect(transpiledMod.diagnostics ?? [], `Transpile diagnostics for ${filePath}`).toHaveLength(0);

        const mod = { exports: {} as Record<string, unknown> };
        const fakeRequire = (spec: string) => {
          if (spec.includes('event-copy-runtime')) return { __ilText, __ilCursor };
          if (spec.includes('event-pack-helpers')) return packHelpers;
          if (spec.includes('event-pack-utils')) return packUtils;
          if (spec.includes('choice-helpers')) return choiceHelpers;
          if (spec.includes('era-context')) return eraContext;
          if (spec.includes('relationships')) return relationships;
          if (spec.includes('status-axes')) return statusAxes;
          if (spec.includes('story-immersion')) return storyImmersion;
          if (spec.includes('market-timeline-core')) return marketTimelineCore;
          if (spec.includes('opening-events')) return { OPENING_CHILDHOOD_EVENTS: compactedOpenings };
          if (spec.includes('types')) return {};
          throw new Error(`Unexpected module import in compacted event file: ${spec}`);
        };
        const runMod = new Function('exports', 'require', 'module', transpiledMod.outputText) as (
          e: Record<string, unknown>,
          r: (s: string) => unknown,
          m: { exports: Record<string, unknown> },
        ) => void;
        runMod(mod.exports, fakeRequire, mod);

        for (const val of Object.values(mod.exports)) {
          if (Array.isArray(val)) {
            for (const ev of val) {
              if (ev && typeof ev === 'object' && 'id' in ev) {
                const typedEv = ev as LifeEventDefinition;
                compactedById.set(typedEv.id, typedEv);
                if (path.basename(filePath).startsWith('opening-events-')) {
                  compactedOpenings.push(typedEv);
                }
              }
            }
          }
        }
      }

      expect(totalCompacted).toBeGreaterThan(2500);
      expect(compactedById.size).toBe(origById.size);
      expect(origById.size).toBeGreaterThanOrEqual(335);

      const base1 = createInitialLifeState(19830515);
      const base2 = createInitialLifeState(20240901);
      const probes = [
        base1,
        base2,
        {
          ...base1,
          age: 35,
          year: 2018,
          cashMan: 50_000,
          otherDebtMan: 0,
          mortgageDebtMan: 0,
          career: 'tech_it' as const,
          housing: 'jeonse' as const,
          flags: ['has_partner', 'college_grad', 'employed'],
        },
        {
          ...base2,
          age: 42,
          year: 2066,
          cashMan: 0,
          otherDebtMan: 6_000,
          mortgageDebtMan: 0,
          career: 'freelancer' as const,
          housing: 'monthly_rent' as const,
          flags: [],
        },
      ];

      for (const [id, orig] of origById) {
        const comp = compactedById.get(id);
        expect(comp, `Missing compacted event ${id}`).toBeDefined();
        expect(Object.keys(comp!).sort()).toEqual(Object.keys(orig).sort());
        expect({
          id: comp!.id,
          category: comp!.category,
          minAge: comp!.minAge,
          maxAge: comp!.maxAge,
          minYear: comp!.minYear,
          maxYear: comp!.maxYear,
          priority: comp!.priority,
          selectionWeight: comp!.selectionWeight,
          minInvestDepth: comp!.minInvestDepth,
          maxInvestDepth: comp!.maxInvestDepth,
          depthAffinity: comp!.depthAffinity,
          isScheduledOnly: comp!.isScheduledOnly,
          isCrisisSubStep: comp!.isCrisisSubStep,
          isMortalityCrisis: comp!.isMortalityCrisis,
          declarativeAudit: comp!.declarativeAudit,
        }).toEqual({
          id: orig.id,
          category: orig.category,
          minAge: orig.minAge,
          maxAge: orig.maxAge,
          minYear: orig.minYear,
          maxYear: orig.maxYear,
          priority: orig.priority,
          selectionWeight: orig.selectionWeight,
          minInvestDepth: orig.minInvestDepth,
          maxInvestDepth: orig.maxInvestDepth,
          depthAffinity: orig.depthAffinity,
          isScheduledOnly: orig.isScheduledOnly,
          isCrisisSubStep: orig.isCrisisSubStep,
          isMortalityCrisis: orig.isMortalityCrisis,
          declarativeAudit: orig.declarativeAudit,
        });

        for (const s of probes) {
          const m = s.currentMarket;
          expect(typeof comp!.title === 'function' ? comp!.title(s, m) : comp!.title).toBe(
            typeof orig.title === 'function' ? orig.title(s, m) : orig.title,
          );
          expect(
            typeof comp!.description === 'function' ? comp!.description(s, m) : comp!.description,
          ).toBe(
            typeof orig.description === 'function' ? orig.description(s, m) : orig.description,
          );
          if (orig.condition) {
            expect(Boolean(comp!.condition?.(s, m))).toBe(Boolean(orig.condition(s, m)));
          }
          expect(comp!.choices).toHaveLength(orig.choices.length);
          for (let i = 0; i < orig.choices.length; i += 1) {
            const oc = orig.choices[i]!;
            const cc = comp!.choices[i]!;
            expect(cc.id).toBe(oc.id);
            expect(cc.isSpecial).toBe(oc.isSpecial);
            expect(typeof cc.label === 'function' ? cc.label(s, m) : cc.label).toBe(
              typeof oc.label === 'function' ? oc.label(s, m) : oc.label,
            );
            if (oc.condition) {
              expect(Boolean(cc.condition?.(s, m))).toBe(Boolean(oc.condition(s, m)));
            }
            for (const ctx of [
              undefined,
              { forceOutcome: 'success' as const },
              { forceOutcome: 'failure' as const },
            ]) {
              const oEff = typeof oc.effect === 'function' ? oc.effect(s, m, ctx) : oc.effect;
              const cEff = typeof cc.effect === 'function' ? cc.effect(s, m, ctx) : cc.effect;
              expect(cEff, `Effect parity mismatch on ${id}/${oc.id}`).toEqual(oEff);
            }
          }
        }
      }
    } finally {
      resetEventCopyTableForTests();
    }
  }, 25_000);

  it('encodes and decodes Hangul codebook event-copy payloads losslessly across edge cases and rejects malformed payloads', () => {
    // 1. Small table stays plain JSON array
    const small = ['짧은 문장 하나', '짧은 문장 둘'];
    const smallEncoded = encodeEventCopyPayload(small);
    expect(JSON.parse(smallEncoded)).toEqual(small);
    expect(decodeEventCopyPayload(JSON.parse(smallEncoded), small.length)).toEqual(small);

    // 2. Large Korean table with quotes, backslashes, emojis (surrogate pairs), and Latin-1 chars
    const richTable = Array.from({ length: 64 }, (_, i) =>
      `[${i}] "투자"와 \\자산\\ 복리 성장 기록 — café résumé 📈🏡 (수익률 ${i}% 달성했습니다.)`,
    );
    const richJson = encodeEventCopyPayload(richTable);
    const richParsed = JSON.parse(richJson) as { v: number; k: string; d: string; t: string };
    expect(richParsed.v).toBe(1);
    expect(typeof richParsed.t).toBe('string');
    expect(Buffer.byteLength(richJson, 'utf-8')).toBeLessThan(
      Buffer.byteLength(JSON.stringify(richTable), 'utf-8'),
    );
    expect(decodeEventCopyPayload(richParsed, richTable.length)).toEqual(richTable);

    // 3. Newline inside an entry switches safely to string[] mode without splitting entries
    const multilineTable = Array.from({ length: 48 }, (_, i) =>
      i === 7 ? `첫 줄 자산 기록\n둘째 줄 복리 성장 문장입니다 (${i})` : `평범한 한국어 문장 기록입니다 (${i})`,
    );
    const multiJson = encodeEventCopyPayload(multilineTable);
    const multiParsed = JSON.parse(multiJson) as { v: number; k: string; d: string; t: string[] };
    expect(multiParsed.v).toBe(1);
    expect(Array.isArray(multiParsed.t)).toBe(true);
    expect(decodeEventCopyPayload(multiParsed, multilineTable.length)).toEqual(multilineTable);

    // 4. Rejects malformed payloads cleanly
    expect(decodeEventCopyPayload(null, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 2, k: '!', d: '가', t: '!' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: '!!', d: '가나', t: '!' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: '!#', d: '가', t: '!' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: '!', d: '가', t: '!\n!' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: '!', d: '가', t: ['!', 42] }, 2)).toBeNull();
  });

  it('enforces sequential cursor fail-fast guards, __ilDr/__ilDf parity, and cold-path play-runtime prose parity without module-init table reads', () => {
    // 1. Fail-fast cursor mismatch guard
    expect(() =>
      applySequentialCursorsAst('export const X = [__ilText(0)];', 'bad.ts', { start: 0, end: 2 }),
    ).toThrow(/sequential cursor mismatch/);

    // 2. __ilDr and __ilDf exact parity with resolveDebtRepayEffect / resolveSafeDefenseEffect
    const baseState = {
      ...createInitialLifeState(19900412),
      age: 38,
      year: 2028,
      cashMan: 3000,
      otherDebtMan: 1500,
      mortgageDebtMan: 2000,
    };
    const market = { ...baseState.currentMarket, loanRatePct: 6.5, inflationPct: 5.1 };
    expect(
      __ilDr({
        s: baseState,
        m: market,
        r: 1200,
        d: __ilSd(0, 4),
        t: '고금리 대출 원금을 미리 줄였습니다.',
        l: '현금이 얇아 일부만 갚았습니다.',
        n: '대출이 없어 비상금을 늘렸습니다.',
      }),
    ).toEqual(
      choiceHelpers.resolveDebtRepayEffect({
        state: baseState,
        market,
        maxRepayMan: 1200,
        statsDelta: { literacy: 4 },
        successText: '고금리 대출 원금을 미리 줄였습니다.',
        lowCashText: '현금이 얇아 일부만 갚았습니다.',
        noDebtText: '대출이 없어 비상금을 늘렸습니다.',
      }),
    );
    expect(
      __ilDf({
        s: baseState,
        m: market,
        l: __ilSa(50, 20, 20, 10),
        d: __ilSd(0, 2, 2, 1),
        c: '안전 자산으로 변동성을 피했습니다.',
        e: '높은 물가 탓에 실질 구매력이 줄었습니다.',
      }),
    ).toEqual(
      choiceHelpers.resolveSafeDefenseEffect({
        state: baseState,
        market,
        setAllocation: { cashPct: 50, krStockPct: 20, usStockPct: 20, highRiskPct: 10 },
        statsDelta: { literacy: 2, health: 2, happiness: 1 },
        calmText: '안전 자산으로 변동성을 피했습니다.',
        inflationErosionText: '높은 물가 탓에 실질 구매력이 줄었습니다.',
      }),
    );

    // 3. Guard: top-level eager IIFE must NEVER be treated as a deferred function body
    const iifeTable: string[] = [];
    const iifeIndex = new Map<string, number>();
    const iifeSrc = `
      export const EAGER_IIFE = (() => '모듈 초기화 시점에 즉시 실행되는 긴 한글 문구입니다.')();
      export function lazyFn() { return '함수 호출 시점에만 읽히는 충분히 긴 한글 문구입니다.'; }
    `;
    const iifeRes = transformPlayRuntimeProseAst(iifeSrc, 'sample-play.ts', {
      table: iifeTable,
      indexByText: iifeIndex,
    });
    expect(iifeTable).toEqual(['함수 호출 시점에만 읽히는 충분히 긴 한글 문구입니다.']);
    expect(iifeRes.code).toContain('모듈 초기화 시점에 즉시 실행되는 긴 한글 문구입니다.');
    expect(iifeRes.code).toContain('__ilText(0)');

    // 4. All 5 play-runtime prose modules must import cleanly BEFORE copy table loads (zero top-level reads)
    // and produce 100% identical outputs to originals once copy table loads.
    const investorLifeDir = sharedInvestorLifeDir;
    const manifest = getSharedManifest();
    expect(manifest.playProseFiles).toHaveLength(16);
    expect(manifest.totalPlayProseExtracted).toBeGreaterThan(150);

    const compilePlayMod = (fileName: string) => {
      const fp = path.join(investorLifeDir, fileName);
      const src = fs.readFileSync(fp, 'utf-8');
      const res = transformPlayRuntimeProseAst(src, fp, {
        indexByText: manifest.indexByText,
        baseOffset: manifest.fileBaseOffsets.get(fileName),
      });
      expect(res.changed, `Expected play prose extraction for ${fileName}`).toBe(true);
      const transpiled = ts.transpileModule(res.code, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        reportDiagnostics: true,
      });
      expect(transpiled.diagnostics ?? [], `Diagnostics for ${fileName}`).toHaveLength(0);
      const mod = { exports: {} as Record<string, unknown> };
      const fakeRequire = (spec: string) => {
        if (spec.includes('event-copy-runtime')) return { __ilText };
        if (spec.includes('birth-backdrop')) return birthBackdrop;
        if (spec.includes('birth')) return birthMod;
        if (spec.includes('era-context')) return eraContext;
        if (spec.includes('status-axes')) return statusAxes;
        if (spec.includes('story-immersion')) return storyImmersion;
        if (spec.includes('relationships')) return relationships;
        if (spec.includes('open-ending')) return openEndingMod;
        if (spec.includes('hub-actions-shared')) return hubActionsShared;
        if (spec.includes('hub-actions-career-assets')) return hubActionsCareerAssets;
        if (spec.includes('hub-actions-relations-growth')) return hubActionsRelationsGrowth;
        if (spec.includes('types')) return {};
        throw new Error(`Unexpected import in play-runtime prose file ${fileName}: ${spec}`);
      };
      const runMod = new Function('exports', 'require', 'module', transpiled.outputText) as (
        e: Record<string, unknown>,
        r: (s: string) => unknown,
        m: { exports: Record<string, unknown> },
      ) => void;
      runMod(mod.exports, fakeRequire, mod);
      return mod.exports;
    };

    resetEventCopyTableForTests();
    let compiledOpenEnding: Record<string, unknown>;
    let compiledHubViews: Record<string, unknown>;
    let compiledHubCareer: Record<string, unknown>;
    let compiledHubRelations: Record<string, unknown>;
    let compiledResultBuilder: Record<string, unknown>;
    let compiledStoryImmersion: Record<string, unknown>;
    let compiledRelationships: Record<string, unknown>;
    try {
      // Module evaluation MUST NOT touch __ilText when table is unloaded
      compiledOpenEnding = compilePlayMod('open-ending.ts');
      compiledHubViews = compilePlayMod('hub-actions-views.ts');
      compiledHubCareer = compilePlayMod('hub-actions-career-assets.ts');
      compiledHubRelations = compilePlayMod('hub-actions-relations-growth.ts');
      compiledResultBuilder = compilePlayMod('result-builder.ts');
      compiledStoryImmersion = compilePlayMod('story-immersion.ts');
      compiledRelationships = compilePlayMod('relationships.ts');

      registerEventCopyTable(manifest.table);

      const adultState = {
        ...createInitialLifeState(19850620),
        age: 34,
        year: 2019,
        cashMan: 6500,
        krStockMan: 4000,
        usStockMan: 5000,
        otherDebtMan: 1200,
        career: 'tech_it' as const,
        housing: 'jeonse' as const,
        flags: ['married', 'has_child', 'employed', 'childhood_shareholder', 'econ_club', 'arc_startup_success'],
      };
      const seniorState = {
        ...adultState,
        age: 74,
        year: 2059,
        career: 'retired' as const,
        housing: 'owner' as const,
        homeValueMan: 90000,
        homeOwnedYears: 24,
      };

      const compCompose = compiledOpenEnding.composeOpenLifeEnding as typeof openEndingMod.composeOpenLifeEnding;
      for (const reason of [
        'natural_passing',
        'health_passing',
        'crisis_passing',
        'cyber_transcendence',
      ] as const) {
        expect(compCompose(adultState, reason)).toEqual(
          openEndingMod.composeOpenLifeEnding(adultState, reason),
        );
        expect(compCompose(seniorState, reason)).toEqual(
          openEndingMod.composeOpenLifeEnding(seniorState, reason),
        );
      }

      const compButterfly =
        compiledResultBuilder.buildButterflyReport as typeof resultBuilderMod.buildButterflyReport;
      expect(compButterfly(adultState)).toEqual(resultBuilderMod.buildButterflyReport(adultState));
      expect(compButterfly(seniorState)).toEqual(resultBuilderMod.buildButterflyReport(seniorState));

      const compForeshadow =
        compiledStoryImmersion.deriveActiveForeshadowing as typeof storyImmersion.deriveActiveForeshadowing;
      for (const schedId of storyImmersion.SCHEDULED_FORESHADOW_KEYS) {
        const probe = {
          ...adultState,
          year: 2024,
          scheduledEvents: [{ arcId: 'test_arc', eventId: schedId, targetAge: 36, maxAge: 40 }],
        };
        expect(compForeshadow(probe)).toEqual(storyImmersion.deriveActiveForeshadowing(probe));
      }
      const compInitRel =
        compiledRelationships.createInitialRelationships as typeof relationships.createInitialRelationships;
      expect(compInitRel(adultState.profile)).toEqual(
        relationships.createInitialRelationships(adultState.profile),
      );

      const compGetHub = compiledHubViews.getAvailableHubActions as typeof hubActionsViews.getAvailableHubActions;
      const adultActions = hubActionsViews.getAvailableHubActions(adultState);
      const seniorActions = hubActionsViews.getAvailableHubActions(seniorState);
      expect(compGetHub(adultState)).toEqual(adultActions);
      expect(compGetHub(seniorState)).toEqual(seniorActions);

      const compExecCareer =
        compiledHubCareer.resolveCareerOrAssetsHubAction as typeof hubActionsCareerAssets.resolveCareerOrAssetsHubAction;
      const compExecRel =
        compiledHubRelations.resolveRelationsOrGrowthHubAction as typeof hubActionsRelationsGrowth.resolveRelationsOrGrowthHubAction;

      for (const stateProbe of [adultState, seniorState]) {
        const actions = hubActionsViews.getAvailableHubActions(stateProbe);
        for (const view of actions) {
          if (view.axis === 'career' || view.axis === 'assets') {
            expect(compExecCareer(stateProbe, view), `Career/assets parity for ${view.id}`).toEqual(
              hubActionsCareerAssets.resolveCareerOrAssetsHubAction(stateProbe, view),
            );
          } else {
            expect(compExecRel(stateProbe, view), `Relations/growth parity for ${view.id}`).toEqual(
              hubActionsRelationsGrowth.resolveRelationsOrGrowthHubAction(stateProbe, view),
            );
          }
        }
      }
    } finally {
      resetEventCopyTableForTests();
    }
  });

  it('externalizes hub-deck-decorations prose strictly inside function bodies with zero module-init reads and 100% tile parity', () => {
    const manifest = getSharedManifest();
    const fp = path.join(sharedInvestorLifeDir, 'hub-deck-decorations.ts');
    const src = fs.readFileSync(fp, 'utf-8');
    const res = transformPlayRuntimeProseAst(src, fp, {
      indexByText: manifest.indexByText,
      minLength: MIN_HUB_DECK_PROSE_LENGTH,
      baseOffset: manifest.fileBaseOffsets.get('hub-deck-decorations.ts'),
    });
    expect(res.changed).toBe(true);
    expect(res.extractedCount).toBeGreaterThan(100);
    const transpiled = ts.transpileModule(res.code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    expect(transpiled.diagnostics ?? []).toHaveLength(0);

    resetEventCopyTableForTests();
    try {
      const mod = { exports: {} as Record<string, unknown> };
      const fakeRequire = (spec: string) => {
        if (spec.includes('event-copy-runtime')) return { __ilText };
        if (spec.includes('birth-backdrop')) return birthBackdrop;
        if (spec.includes('birth')) return birthMod;
        if (spec.includes('hub-actions-shared')) return hubActionsShared;
        if (spec.includes('relationships')) return relationships;
        if (spec.includes('story-immersion')) return storyImmersion;
        if (spec.includes('types')) return {};
        throw new Error(`Unexpected import in hub-deck-decorations.ts: ${spec}`);
      };
      const runMod = new Function('exports', 'require', 'module', transpiled.outputText) as (
        e: Record<string, unknown>,
        r: (s: string) => unknown,
        m: { exports: Record<string, unknown> },
      ) => void;
      // Module evaluation MUST NOT touch __ilText before event-copy table loads
      runMod(mod.exports, fakeRequire, mod);

      registerEventCopyTable(manifest.table);
      const compDecorate =
        mod.exports.decorateHubActionTile as typeof hubDeckDecorations.decorateHubActionTile;
      const base = createInitialLifeState(19900412);
      const mkMkt = (
        year: number,
        regime: 'crash' | 'expansion' | 'rate_shock' | 'sideways',
        extra?: Partial<typeof base.currentMarket>,
      ) => ({
        ...base.currentMarket,
        year,
        regime,
        ...extra,
      });
      const probes = [
        { ...base, age: 21, year: 1955, career: 'student' as const, housing: 'parents' as const, currentMarket: mkMkt(1955, 'crash', { inflationPct: 8 }) },
        { ...base, age: 26, year: 1965, career: 'sme_office' as const, housing: 'monthly_rent' as const, otherDebtMan: 500, currentMarket: mkMkt(1965, 'rate_shock', { loanRatePct: 10, inflationPct: 7 }) },
        { ...base, age: 36, year: 1988, career: 'startup_founder' as const, housing: 'jeonse' as const, flags: ['married', 'has_child', 'spouse_conflict_strained'], currentMarket: mkMkt(1988, 'expansion', { housingPct: 12 }) },
        { ...base, age: 38, year: 1997, career: 'public_servant' as const, housing: 'owner' as const, mortgageDebtMan: 4000, stats: { ...base.stats, health: 44 }, flags: ['divorced'], currentMarket: mkMkt(1997, 'crash', { loanRatePct: 12, housingPct: -6 }) },
        { ...base, age: 46, year: 2008, career: 'conglomerate' as const, housing: 'owner' as const, flags: ['married', 'has_child'], currentMarket: mkMkt(2008, 'crash') },
        { ...base, age: 34, year: 2026, career: 'fulltime_trader' as const, housing: 'jeonse' as const, currentMarket: mkMkt(2026, 'sideways') },
        { ...base, age: 52, year: 2032, career: 'tech_it' as const, housing: 'owner' as const, currentMarket: mkMkt(2032, 'expansion') },
        { ...base, age: 76, year: 2072, career: 'retired' as const, housing: 'owner' as const, bioAugmentLevel: 2, currentMarket: mkMkt(2072, 'sideways') },
      ];
      const allActionIds: Array<{ id: string; axis: 'career' | 'assets' | 'relations' | 'growth' }> = [
        { id: 'career_work_hard', axis: 'career' },
        { id: 'career_first_job', axis: 'career' },
        { id: 'career_negotiate_raise', axis: 'career' },
        { id: 'career_pivot_corporate', axis: 'career' },
        { id: 'career_pivot_independent', axis: 'career' },
        { id: 'career_side_hustle', axis: 'career' },
        { id: 'career_rest', axis: 'career' },
        { id: 'career_retire_now', axis: 'career' },
        { id: 'assets_repay_debt', axis: 'assets' },
        { id: 'assets_sell_home', axis: 'assets' },
        { id: 'assets_buy_home', axis: 'assets' },
        { id: 'assets_move_independent', axis: 'assets' },
        { id: 'assets_upgrade_jeonse', axis: 'assets' },
        { id: 'assets_move_seoul', axis: 'assets' },
        { id: 'assets_move_rural', axis: 'assets' },
        { id: 'assets_trim_budget', axis: 'assets' },
        { id: 'assets_reverse_mortgage', axis: 'assets' },
        { id: 'assets_pension_plan', axis: 'assets' },
        { id: 'rel_date_partner', axis: 'relations' },
        { id: 'rel_propose_marriage', axis: 'relations' },
        { id: 'rel_plan_child', axis: 'relations' },
        { id: 'rel_find_partner', axis: 'relations' },
        { id: 'rel_care_child', axis: 'relations' },
        { id: 'rel_hangout_friend', axis: 'relations' },
        { id: 'rel_meet_mentor', axis: 'relations' },
        { id: 'rel_care_mother', axis: 'relations' },
        { id: 'rel_care_father', axis: 'relations' },
        { id: 'growth_exercise_health', axis: 'growth' },
        { id: 'growth_study_finance', axis: 'growth' },
        { id: 'growth_skill_cert', axis: 'growth' },
        { id: 'growth_bold_bet', axis: 'growth' },
        { id: 'growth_bio_clinic', axis: 'growth' },
        { id: 'growth_legacy_share', axis: 'growth' },
        { id: 'growth_open_arc', axis: 'growth' },
      ];
      expect(allActionIds).toHaveLength(34);
      for (const s of probes) {
        const liveActions = hubActionsViews.getAvailableHubActions(s);
        for (const view of liveActions) {
          expect(compDecorate(view, s), `live decorateHubActionTile parity for ${s.year}/${view.id}`).toEqual(
            hubDeckDecorations.decorateHubActionTile(view, s),
          );
        }
        // Exhaustively verify every one of the 34 hub action IDs across every probe state (including rare bio/reverse_mortgage/divorced branches)
        for (const meta of allActionIds) {
          const synthView = {
            id: meta.id,
            axis: meta.axis,
            label: meta.id,
            subtitle: '부제 테스트',
            disabled: false,
            alreadyUsed: false,
          } as Parameters<typeof hubDeckDecorations.decorateHubActionTile>[0];
          const compTile = compDecorate(synthView, s);
          const origTile = hubDeckDecorations.decorateHubActionTile(synthView, s);
          expect(compTile, `exhaustive 34-action parity for ${s.year}/${meta.id}`).toEqual(origTile);
          expect(compTile.shortTitle.length).toBeGreaterThan(0);
          expect(compTile.shortSub.length).toBeGreaterThan(0);
        }
      }
    } finally {
      resetEventCopyTableForTests();
    }
  });

  it('Cycle 14: pure-ASCII phrase+prefix+0x7f codebook, choice-helpers deferred prose, play template segments & baseOffset preserve 100% lossless parity', () => {
    const manifest = getSharedManifest();
    const parsedManifest = JSON.parse(manifest.jsonSource) as Record<string, unknown>;
    expect(parsedManifest.v).toBe(1);
    expect(typeof parsedManifest.wk).toBe('string');
    expect(Array.isArray(parsedManifest.w)).toBe(true);
    expect(typeof parsedManifest.p).toBe('string');
    expect(typeof parsedManifest.a).toBe('string');
    expect(typeof parsedManifest.d2).toBe('string');
    expect(parsedManifest.s).toBe('\x7f');
    expect(decodeEventCopyPayload(parsedManifest, manifest.table.length)).toEqual(manifest.table);

    // Edge case: table containing literal 0x7f falls back cleanly to newline separator without corruption
    const delTable = Array.from({ length: 48 }, (_, i) =>
      i === 5
        ? `제어문자\x7f포함 복리 자산 성장 테스트 문장입니다 (${i})`
        : `일반 한국어 자산 운용 테스트 문장입니다 (${i})`,
    );
    const delJson = encodeEventCopyPayload(delTable);
    const delParsed = JSON.parse(delJson) as Record<string, unknown>;
    expect(delParsed.s).toBeUndefined();
    expect(decodeEventCopyPayload(delParsed, delTable.length)).toEqual(delTable);

    // Adversarial codec stress: dense printable ASCII + 1,200 Hangul + rare ASCII in phrases + control/surrogates + \n+\x7f
    const allAscii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(0x20 + i)).join('');
    const hangul1200 = Array.from({ length: 1200 }, (_, i) => String.fromCharCode(0xac00 + i * 7));
    const adversarialTables = [
      Array.from({ length: 120 }, (_, i) => {
        const asc = allAscii.slice(i % 80, (i % 80) + 15);
        return asc + hangul1200.slice((i * 10) % 1180, ((i * 10) % 1180) + 20).join('');
      }),
      Array.from({ length: 120 }, (_, i) => {
        const h = Array.from({ length: 15 }, (_, j) => String.fromCharCode(0xac00 + ((i * 3 + j) % 150))).join('');
        return (i === 0 ? '~' : '') + '가~나~다 ' + h;
      }),
      Array.from({ length: 80 }, (_, i) =>
        i === 0
          ? ''
          : i === 1
            ? '\x00\t\r\x1f\x7f테스트한글문장입니다'
            : i === 2
              ? '\ud800한글\udfff테스트\ud83d\ude80'
              : (i % 9 === 0 ? '줄바꿈\n과\x7f동시' : '복리 성장 문장') + String.fromCharCode(0xac00 + i * 5),
      ),
    ];
    for (const adv of adversarialTables) {
      const advJson = encodeEventCopyPayload(adv);
      expect(decodeEventCopyPayload(JSON.parse(advJson), adv.length)).toEqual(adv);
    }

    // Strict malformed validation on Cycle 14 optional fields (wk/w, p/a/d2, s)
    expect(decodeEventCopyPayload({ v: 1, k: 'a', d: '가', wk: 'a', w: ['을 '], t: 'a' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'a', d: '가', wk: 'b', w: ['을 ', '를 '], t: 'a' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'a', d: '가', p: 'a', a: 'bc', d2: '나다', t: 'ab' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'a', d: '가', p: 'z', a: 'bc', d2: '나다', t: 'z' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'a', d: '가', p: 'z', a: 'bc', d2: '나다', t: 'zx' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'a', d: '가', p: 'z', a: 'bc', d2: '나', t: 'zc' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'a', d: '가', s: '::', t: 'a' }, 1)).toBeNull();

    // Template-segment extraction + baseOffset (__ilO) preserves exact output & leaves tagged templates untouched
    const tplTable: string[] = ['기존 항목'];
    const tplIndex = new Map<string, number>([['기존 항목', 0]]);
    const tplSrc = `
      function tag(s: TemplateStringsArray, v: number) { return s[0] + String(v) + s[1]; }
      export function fmt(age: number, name: string) {
        const tagged = tag\`태그된 템플릿 문자열은 그대로 남아야 합니다 \${age}세 끝\`;
        const plain = \`\${age}세에 \${name}와 함께 오랜 기간 모은 비상금과 자산을 점검했습니다.\`;
        return { tagged, plain };
      }
    `;
    const tplRes = transformPlayRuntimeProseAst(tplSrc, 'tpl-sample.ts', {
      table: tplTable,
      indexByText: tplIndex,
      baseOffset: 1,
    });
    expect(tplRes.changed).toBe(true);
    expect(tplRes.code).toContain('const __ilO = (i: number) => __ilText(1 + i);');
    expect(tplRes.code).toContain('__ilO(0)');
    expect(tplRes.code).toContain('태그된 템플릿 문자열은 그대로 남아야 합니다');
    const tplTranspiled = ts.transpileModule(
      tplRes.code.replace(/^import\s+\{\s*__ilText\s*\}\s+from\s+'[^']+';\r?\n/, ''),
      { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, reportDiagnostics: true },
    );
    expect(tplTranspiled.diagnostics ?? []).toHaveLength(0);
    const tplExp: Record<string, unknown> = {};
    new Function('exports', '__ilText', tplTranspiled.outputText)(tplExp, (i: number) => tplTable[i]!);
    const fmtFn = tplExp.fmt as (age: number, name: string) => { tagged: string; plain: string };
    expect(fmtFn(35, '지민')).toEqual({
      tagged: '태그된 템플릿 문자열은 그대로 남아야 합니다 35세 끝',
      plain: '35세에 지민와 함께 오랜 기간 모은 비상금과 자산을 점검했습니다.',
    });

    // choice-helpers.ts deferred prose externalization: zero module-init reads & 100% runtime parity
    const chPath = path.join(sharedInvestorLifeDir, 'choice-helpers.ts');
    const chSrc = fs.readFileSync(chPath, 'utf-8');
    const chRes = transformPlayRuntimeProseAst(chSrc, chPath, {
      indexByText: manifest.indexByText,
      baseOffset: manifest.fileBaseOffsets.get('choice-helpers.ts'),
    });
    expect(chRes.changed).toBe(true);
    expect(chRes.extractedCount).toBeGreaterThanOrEqual(8);
    const chTranspiled = ts.transpileModule(chRes.code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    expect(chTranspiled.diagnostics ?? []).toHaveLength(0);

    resetEventCopyTableForTests();
    try {
      const chMod = { exports: {} as Record<string, unknown> };
      const fakeReq = (spec: string) => {
        if (spec.includes('event-copy-runtime')) return { __ilText };
        if (spec.includes('birth-backdrop')) return birthBackdrop;
        if (spec.includes('birth')) return birthMod;
        if (spec.includes('status-axes')) return statusAxes;
        if (spec.includes('types')) return {};
        throw new Error(`Unexpected import in choice-helpers.ts: ${spec}`);
      };
      // Module evaluation MUST NOT touch __ilText before event-copy table loads
      new Function('exports', 'require', 'module', chTranspiled.outputText)(chMod.exports, fakeReq, chMod);

      registerEventCopyTable(manifest.table);
      const baseChoiceState = { ...createInitialLifeState(19900412), age: 34, year: 2024 };
      const hotMarket = { ...baseChoiceState.currentMarket, regime: 'expansion' as const, kospiPct: 26, inflationPct: 5.2, loanRatePct: 6.5 };
      const compInvest = chMod.exports.resolveContextualInvestEffect as typeof choiceHelpers.resolveContextualInvestEffect;
      const compRepay = chMod.exports.resolveDebtRepayEffect as typeof choiceHelpers.resolveDebtRepayEffect;
      const compSafe = chMod.exports.resolveSafeDefenseEffect as typeof choiceHelpers.resolveSafeDefenseEffect;
      const choiceStates = [
        { ...baseChoiceState, cashMan: 0, otherDebtMan: 0, mortgageDebtMan: 0 },
        { ...baseChoiceState, cashMan: 250, otherDebtMan: 0, mortgageDebtMan: 0 },
        { ...baseChoiceState, cashMan: 4000, otherDebtMan: 3000, mortgageDebtMan: 0 },
        { ...baseChoiceState, cashMan: 4000, otherDebtMan: 0, mortgageDebtMan: 0, stats: { ...baseChoiceState.stats, literacy: 40 } },
      ];
      for (const st of choiceStates) {
        for (const ctx of [undefined, { forceOutcome: 'failure' as const }]) {
          const invArgs = {
            state: st,
            market: hotMarket,
            ctx,
            targetBucket: 'krStockMan' as const,
            amountMan: 1000,
            chaseRisk: true,
            statsDelta: { literacy: 2 },
            successText: '성공',
          };
          expect(compInvest(invArgs)).toEqual(choiceHelpers.resolveContextualInvestEffect(invArgs));
          const repArgs = {
            state: st,
            market: hotMarket,
            ctx,
            maxRepayMan: 500,
            statsDelta: { literacy: 2 },
            successText: '상환',
          };
          expect(compRepay(repArgs)).toEqual(choiceHelpers.resolveDebtRepayEffect(repArgs));
          const safeArgs = {
            state: st,
            market: hotMarket,
            ctx,
            setAllocation: { cashPct: 50, krStockPct: 20, usStockPct: 20, highRiskPct: 10 },
            statsDelta: { literacy: 2 },
            calmText: '방어',
          };
          expect(compSafe(safeArgs)).toEqual(choiceHelpers.resolveSafeDefenseEffect(safeArgs));
        }
      }
    } finally {
      resetEventCopyTableForTests();
    }
  });

  it('Cycle 16: diorama palette+path AST compaction (all 19 modules + fail-fast guards), chunk-local event strings (\\0il-event-strings), __ilF/__ilM/__ilFo & hubRes compaction preserve 100% lossless parity', async () => {
    // 1. Verify compactDioramaPaletteAst across ALL 19 diorama-* modules + fail-fast guards
    const manifestForDiorama = getSharedManifest();
    const dioramaStringsMap = new Map<string, number>(
      manifestForDiorama.dioramaStrings.map((s: string, i: number) => [s, i]),
    );
    const dioramaBirthStringsMap = new Map<string, number>(
      manifestForDiorama.dioramaBirthStrings.map((s: string, i: number) => [s, i]),
    );
    const dioramaCache = new Map<string, Record<string, unknown>>();
    const loadCompactedDiorama = (fileName: string): Record<string, unknown> => {
      if (dioramaCache.has(fileName)) return dioramaCache.get(fileName)!;
      const fp = path.join(sharedInvestorLifeDir, fileName);
      const raw = fs.readFileSync(fp, 'utf-8');
      const clean = fp.replace(/\\/g, '/');
      const isStageShared = DIORAMA_SHARED_STRINGS_FILE_RE.test(clean);
      const isBirthShared = DIORAMA_BIRTH_STRINGS_FILE_RE.test(clean);
      const res = DIORAMA_PALETTE_COMPACT_FILE_RE.test(clean)
        ? compactDioramaPaletteAst(raw, fp, {
            sharedStringsMap: isStageShared
              ? dioramaStringsMap
              : isBirthShared
                ? dioramaBirthStringsMap
                : null,
            sharedStringsVirtualId: isBirthShared
              ? DIORAMA_BIRTH_STRINGS_VIRTUAL_ID
              : DIORAMA_STRINGS_VIRTUAL_ID,
          })
        : { code: raw, changed: false, count: 0 };
      const out = ts.transpileModule(res.code, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        reportDiagnostics: true,
      });
      expect(out.diagnostics ?? [], `TS diagnostics for compacted ${fileName}`).toHaveLength(0);
      const mod = { exports: {} as Record<string, unknown> };
      dioramaCache.set(fileName, mod.exports);
      const req = (spec: string) => {
        if (spec === DIORAMA_STRINGS_VIRTUAL_ID) return { __ilDs: manifestForDiorama.dioramaStrings };
        if (spec === DIORAMA_BIRTH_STRINGS_VIRTUAL_ID) return { __ilDb: manifestForDiorama.dioramaBirthStrings };
        const baseName = path.basename(spec).replace(/\.js$/, '.ts');
        if (baseName.startsWith('diorama-') && fs.existsSync(path.join(sharedInvestorLifeDir, baseName))) {
          return loadCompactedDiorama(baseName);
        }
        if (baseName === 'avatar-diorama.ts') return avatarDioramaMod;
        if (baseName === 'habit-traces.ts') return habitTracesMod;
        return {};
      };
      new Function('exports', 'require', 'module', out.outputText)(mod.exports, req, mod);
      return mod.exports;
    };

    const cPrim = loadCompactedDiorama('diorama-svg-primitives.ts') as typeof dioramaPrimitives;
    const cBuilder = loadCompactedDiorama('diorama-svg-builder.ts') as typeof dioramaBuilder;
    const cPortrait = loadCompactedDiorama('diorama-portrait-svg.ts') as typeof dioramaPortrait;
    expect(dioramaCache.size, 'must compile and link all 19 diorama-* modules').toBeGreaterThanOrEqual(19);

    const origCss = dioramaPrimitives.DIORAMA_CSS_PALETTE as unknown as Record<string, string>;
    const compCss = cPrim.DIORAMA_CSS_PALETTE as unknown as Record<string, string>;
    for (const [origKey, shortKey] of Object.entries(DIORAMA_PALETTE_KEY_TO_SHORT) as Array<[string, string]>) {
      expect(compCss[shortKey], `CSS palette token ${origKey} -> ${shortKey}`).toBe(origCss[origKey]);
    }

    const normalizePaths = (svg: string) =>
      svg.replace(/d="([^"]+)"/g, (_, d: string) => `d="${compactSvgPathWhitespace(d)}"`);

    const base = createInitialLifeState(20260401);
    const allVenues = ['home', 'school', 'office', 'market_floor', 'contract_office', 'bio_lab', 'cafe_street', 'park_gym', 'clinic', 'airport', 'banquet'] as const;
    for (const year of [1952, 1968, 1978, 1992, 2022, 2042, 2085] as const) {
      for (const loc of allVenues) {
        const spec = avatarDioramaMod.deriveDioramaSceneFromState(
          { ...base, age: year >= 2080 ? 96 : 40, year, bioAugmentLevel: year >= 2080 ? 3 : 0, flags: ['married', 'has_child'] },
          { location: loc },
        );
        const origSvg = dioramaPrimitives.serializeSvgTreeToString({
          viewBox: '0 0 720 480',
          width: 720,
          height: 480,
          nodes: dioramaBuilder.buildDioramaSvgTree(spec, dioramaPrimitives.DIORAMA_CSS_PALETTE, 'c16-p'),
        });
        const compSvg = cPrim.serializeSvgTreeToString({
          viewBox: '0 0 720 480',
          width: 720,
          height: 480,
          nodes: cBuilder.buildDioramaSvgTree(spec, cPrim.DIORAMA_CSS_PALETTE, 'c16-p'),
        });
        expect(compSvg).not.toContain('undefined');
        expect(normalizePaths(compSvg), `compacted ${year} ${loc} SVG must match original byte-for-byte`).toBe(normalizePaths(origSvg));
      }
    }
    const pSpec = avatarDioramaMod.deriveDioramaSceneFromState({ ...base, age: 32, year: 2022 }, { location: 'home' });
    expect(
      normalizePaths(cPrim.serializeSvgTreeToString({ viewBox: '0 0 120 120', width: 120, height: 120, nodes: cPortrait.buildPortraitSvgTree(pSpec, cPrim.DIORAMA_CSS_PALETTE, 'pt') })),
    ).toBe(
      normalizePaths(dioramaPrimitives.serializeSvgTreeToString({ viewBox: '0 0 120 120', width: 120, height: 120, nodes: dioramaPortrait.buildPortraitSvgTree(pSpec, dioramaPrimitives.DIORAMA_CSS_PALETTE, 'pt') })),
    );
    expect(
      normalizePaths(cPrim.serializeSvgTreeToString({ viewBox: '0 0 220 220', width: 220, height: 220, nodes: cPortrait.buildMakerStageSvgTree(pSpec.avatar, cPrim.DIORAMA_CSS_PALETTE) })),
    ).toBe(
      normalizePaths(dioramaPrimitives.serializeSvgTreeToString({ viewBox: '0 0 220 220', width: 220, height: 220, nodes: dioramaPortrait.buildMakerStageSvgTree(pSpec.avatar, dioramaPrimitives.DIORAMA_CSS_PALETTE) })),
    );
    // Cycle 5 diorama compaction guards: A/a arcs, .0 float trim, birth shared strings, and svgGlow/svgTwinkle lowering
    expect(compactSvgPathWhitespace('M 10.0 -20.0 A 5.0 5.0 0 0 1 20.0 -20.0 Z')).toBe('M10-20A5 5 0 0 1 20-20Z');
    expect(manifestForDiorama.dioramaBirthStrings.length).toBeGreaterThan(0);
    const glowSample = compactDioramaPaletteAst(
      `export const x = (p: DioramaPalette) => [G({ 'data-il-amb-glow': 'true' }, [C(1, 2, 3, p.ochre)]), G({ 'data-il-amb-twinkle': 'slow' }, [C(1, 2, 3, p.lamp)])];`,
      '/lib/investor-life/diorama-test.ts',
    );
    expect(glowSample.code).toContain('__ilGl(');
    expect(glowSample.code).toContain('__ilTw("slow",');
    expect(dioramaCache.has('diorama-room-defs-svg.ts')).toBe(true);

    // Fail-fast guards: computed palette access, destructuring, unmapped property, or drifted DIORAMA_LIGHT_PALETTE keys must throw
    expect(() => compactDioramaPaletteAst('export const f = (p: DioramaPalette, k: string) => p[k];', '/lib/investor-life/diorama-test.ts')).toThrow(/computed palette access/);
    expect(() => compactDioramaPaletteAst('export const f = (p: DioramaPalette) => { const { ink } = p; return ink; };', '/lib/investor-life/diorama-test.ts')).toThrow(/destructuring palette/);
    expect(() => compactDioramaPaletteAst('export const f = (p: DioramaPalette) => p.unknownToken;', '/lib/investor-life/diorama-test.ts')).toThrow(/unmapped palette property/);
    expect(() => compactDioramaPaletteAst('export const DIORAMA_LIGHT_PALETTE = { ink: "#000" };', '/lib/investor-life/diorama-svg-primitives.ts')).toThrow(/drifted from DIORAMA_PALETTE_KEYS/);

    // 2. Verify chunk-local \0il-event-strings + __ilF/__ilM/__ilFo across all 10 event modules (335 events x 3 outcomes)
    const manifest = getSharedManifest();
    expect(manifest.eventStrings.length).toBeGreaterThanOrEqual(100);
    resetEventCopyTableForTests();
    registerEventCopyTable(manifest.table);
    try {
      const probes = [
        { ...createInitialLifeState(19900412), age: 34, year: 2024, cashMan: 5000, flags: ['married', 'has_child', 'arc_startup_deal_ready'] },
        { ...createInitialLifeState(19740501), age: 24, year: 1998, cashMan: 150, otherDebtMan: 2500, flags: ['margin_addicted'] },
      ];
      const compactedOpenings: LifeEventDefinition[] = [];
      const orderedFiles = [
        ...manifest.files.filter((fp: string) => path.basename(fp).startsWith('opening-events-')),
        ...manifest.files.filter((fp: string) => !path.basename(fp).startsWith('opening-events-')),
      ];
      const serializedVirtualId = JSON.stringify(EVENT_STRINGS_VIRTUAL_ID);
      let virtualIdFileCount = 0;
      for (const filePath of orderedFiles) {
        const origMod = (await import(pathToFileURL(filePath).href)) as Record<string, unknown>;
        const origList = Object.values(origMod).flatMap((v) => (Array.isArray(v) ? (v as LifeEventDefinition[]) : []));
        const src = fs.readFileSync(filePath, 'utf-8');
        const res = transformEventModuleAst(src, filePath, {
          indexByText: manifest.indexByText,
          extractProse: true,
          compactStructure: true,
          cursorRange: manifest.fileCursorRanges.get(path.basename(filePath)) ?? null,
          sharedStringsMap: manifest.eventStringsMap,
        });
        if (res.code.includes('__ilS[')) {
          expect(res.code).toContain(serializedVirtualId);
          virtualIdFileCount += 1;
        }
        const out = ts.transpileModule(res.code, {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
          reportDiagnostics: true,
        });
        expect(out.diagnostics ?? []).toHaveLength(0);
        const mod = { exports: {} as Record<string, unknown> };
        const fakeReq = (spec: string) => {
          if (spec === EVENT_STRINGS_VIRTUAL_ID) return { __ilS: manifest.eventStrings };
          if (spec.includes('event-copy-runtime')) return { __ilText, __ilCursor };
          if (spec.includes('event-pack-helpers')) return packHelpers;
          if (spec.includes('event-pack-utils')) return packUtils;
          if (spec.includes('choice-helpers')) return choiceHelpers;
          if (spec.includes('era-context')) return eraContext;
          if (spec.includes('relationships')) return relationships;
          if (spec.includes('status-axes')) return statusAxes;
          if (spec.includes('story-immersion')) return storyImmersion;
          if (spec.includes('market-timeline-core')) return marketTimelineCore;
          if (spec.includes('opening-events')) return { OPENING_CHILDHOOD_EVENTS: compactedOpenings };
          return {};
        };
        new Function('exports', 'require', 'module', out.outputText)(mod.exports, fakeReq, mod);
        const compList = Object.values(mod.exports).flatMap((v) => (Array.isArray(v) ? (v as LifeEventDefinition[]) : []));
        if (path.basename(filePath).startsWith('opening-events-')) compactedOpenings.push(...compList);
        expect(compList.length).toBe(origList.length);
        for (let i = 0; i < origList.length; i += 1) {
          const oe = origList[i]!;
          const ce = compList[i]!;
          expect(ce.id).toBe(oe.id);
          expect(ce.category).toBe(oe.category);
          expect(ce.depthAffinity).toBe(oe.depthAffinity);
          for (const st of probes) {
            expect(Boolean(ce.condition ? ce.condition(st, st.currentMarket) : true)).toBe(
              Boolean(oe.condition ? oe.condition(st, st.currentMarket) : true),
            );
            for (let ci = 0; ci < oe.choices.length; ci += 1) {
              const oc = oe.choices[ci]!;
              const cc = ce.choices[ci]!;
              expect(cc.id).toBe(oc.id);
              const oLabel = typeof oc.label === 'function' ? oc.label(st, st.currentMarket) : oc.label;
              const cLabel = typeof cc.label === 'function' ? cc.label(st, st.currentMarket) : cc.label;
              expect(cLabel, `${oe.id}/${oc.id} label`).toBe(oLabel);
              expect((cc as unknown as Record<string, unknown>).depthAffinity).toBe(
                (oc as unknown as Record<string, unknown>).depthAffinity,
              );
              for (const fo of [undefined, 'success', 'failure'] as const) {
                const ctx = fo ? { forceOutcome: fo } : undefined;
                const oEff = typeof oc.effect === 'function' ? oc.effect(st, st.currentMarket, ctx) : oc.effect;
                const cEff = typeof cc.effect === 'function' ? cc.effect(st, st.currentMarket, ctx) : cc.effect;
                expect(cEff, `${oe.id}/${oc.id}/${fo ?? 'auto'}`).toEqual(oEff);
              }
            }
          }
        }
      }
      expect(virtualIdFileCount, 'chunk-local \\0il-event-strings must be used across event packs').toBeGreaterThanOrEqual(8);

      // 3. Verify hubRes + hub-actions structural compaction parity
      for (const [fileName, origMod, exportFn] of [
        ['hub-actions-career-assets.ts', hubActionsCareerAssets, 'resolveCareerOrAssetsHubAction'],
        ['hub-actions-relations-growth.ts', hubActionsRelationsGrowth, 'resolveRelationsOrGrowthHubAction'],
      ] as const) {
        const fp = path.join(sharedInvestorLifeDir, fileName);
        const src = fs.readFileSync(fp, 'utf-8');
        const proseRes = transformPlayRuntimeProseAst(src, fp, {
          indexByText: manifest.indexByText,
          baseOffset: manifest.fileBaseOffsets.get(fileName),
        });
        const structRes = compactEventModuleStructureAst(proseRes.code, fp, { hoistSharedStrings: true });
        expect(structRes.compactedCount, `${fileName} must compact hubRes effect literals`).toBeGreaterThanOrEqual(15);
        const helpers = Array.from(structRes.usedHelpers);
        const code = `import { ${helpers.join(', ')} } from './event-pack-helpers.js';\n${structRes.code}`;
        const out = ts.transpileModule(code, {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
          reportDiagnostics: true,
        });
        expect(out.diagnostics ?? []).toHaveLength(0);
        const mod = { exports: {} as Record<string, unknown> };
        const fakeReq = (spec: string) => {
          if (spec.includes('event-copy-runtime')) return { __ilText };
          if (spec.includes('event-pack-helpers')) return packHelpers;
          if (spec.includes('hub-actions-shared')) return hubActionsShared;
          if (spec.includes('relationships')) return relationships;
          if (spec.includes('status-axes')) return statusAxes;
          if (spec.includes('story-immersion')) return storyImmersion;
          if (spec.includes('birth')) return birthMod;
          return {};
        };
        new Function('exports', 'require', 'module', out.outputText)(mod.exports, fakeReq, mod);
        const compFn = mod.exports[exportFn] as typeof hubActionsCareerAssets.resolveCareerOrAssetsHubAction;
        const origFn = (origMod as Record<string, unknown>)[exportFn] as typeof compFn;
        const st = { ...createInitialLifeState(20260401), age: 34, year: 2022, cashMan: 4500 };
        const views = hubActionsViews.getAvailableHubActions(st);
        for (const v of views) {
          expect(compFn(st, v), `hub action ${v.id} parity`).toEqual(origFn(st, v));
        }
      }
    } finally {
      resetEventCopyTableForTests();
    }
  }, 30_000);

  it('Cycle 17: open-ending <= 600L split, contiguous __ilI ID cursor, __ilRk/__ilCf/single-flag unboxing, tuning.json weight folding exact IEEE-754 parity, empty generated-events short-circuit & birth-shell market-timeline decoupling', async () => {
    // 1. Preemptive split guard: open-ending.ts <= 600 lines and re-exports classifier symbols cleanly
    const openEndingPath = path.join(sharedInvestorLifeDir, 'open-ending.ts');
    const classifierPath = path.join(sharedInvestorLifeDir, 'open-ending-classifier.ts');
    expect(fs.readFileSync(openEndingPath, 'utf-8').split(/\r?\n/).length).toBeLessThanOrEqual(600);
    expect(fs.existsSync(classifierPath)).toBe(true);
    expect(openEndingMod.classifyLifeAxis).toBe(openEndingClassifierMod.classifyLifeAxis);
    expect(openEndingMod.getShortCityName).toBe(openEndingClassifierMod.getShortCityName);
    expect(openEndingMod.resolveEndingFamilyKey).toBe(openEndingClassifierMod.resolveEndingFamilyKey);
    expect(openEndingMod.hashEndingSignature).toBe(openEndingClassifierMod.hashEndingSignature);

    // 2. Birth shell decoupling + home-dashboard coalescing guards
    const clientRuntimeSrc = fs.readFileSync(path.join(sharedInvestorLifeDir, 'client-runtime.ts'), 'utf-8');
    expect(clientRuntimeSrc).not.toContain('./market-timeline-core.js');
    const astroCfg = fs.readFileSync(fileURLToPath(new URL('../astro.config.mjs', import.meta.url)), 'utf-8');
    expect(astroCfg).toContain("return 'home-dashboard'");

    // 3. Full Cycle 17 AST transform parity (contiguous __ilI IDs + __ilRk + __ilCf + single-flag + folded tuning weights)
    const manifest = getSharedManifest();
    expect(manifest.eventIds.length).toBeGreaterThanOrEqual(1500);
    expect(manifest.foldedWeightIds.size).toBeGreaterThanOrEqual(115);
    expect(manifest.prunedTuningConfig).not.toBeNull();
    expect(Object.keys(manifest.prunedTuningConfig.eventWeightOverrides)).toHaveLength(0);
    expect(manifest.isGeneratedEventsEmpty).toBe(true);

    // Fail-fast guard on tuning-runtime source transform
    const tuningRuntimeSrc = fs.readFileSync(path.join(sharedInvestorLifeDir, 'tuning-runtime.ts'), 'utf-8');
    const tuningRes = transformTuningRuntimeSource(tuningRuntimeSrc, manifest.prunedTuningConfig);
    expect(tuningRes.changed).toBe(true);
    expect(tuningRes.code).not.toContain('import rawTuning');
    expect(tuningRes.code).toContain('"eventWeightOverrides":{}');
    expect(() => transformTuningRuntimeSource('export const x = 1;', manifest.prunedTuningConfig)).toThrow(
      /failed to locate rawTuning/,
    );
    // Fail-fast guard on eager ID count mismatch
    const youthPath = path.join(sharedInvestorLifeDir, 'events-youth.ts');
    const youthSrc = fs.readFileSync(youthPath, 'utf-8');
    const youthRange = manifest.fileIdRanges.get('events-youth.ts')!;
    expect(() =>
      transformEventModuleAst(youthSrc, youthPath, {
        indexByText: manifest.indexByText,
        extractProse: true,
        compactStructure: true,
        cursorRange: manifest.fileCursorRanges.get('events-youth.ts') ?? null,
        idRange: { start: youthRange.start, end: youthRange.end - 1 },
        expectedEventIds: manifest.eventIds,
        sharedStringsMap: manifest.eventStringsMap,
        eventWeightOverrides: manifest.eventWeightOverrides,
      }),
    ).toThrow(/eager ID count mismatch/);

    const rawTuning = JSON.parse(
      fs.readFileSync(path.resolve(sharedInvestorLifeDir, '../../data/investor-life/tuning.json'), 'utf-8'),
    ) as { eventWeightOverrides: Record<string, number> };

    resetEventCopyTableForTests();
    registerEventCopyTable(manifest.table);
    try {
      const probes = [
        { ...createInitialLifeState(20260417), age: 12, year: 2005, cashMan: 500, flags: ['allowance_ledger'] },
        {
          ...createInitialLifeState(20260418),
          age: 36,
          year: 2022,
          cashMan: 5200,
          krStockMan: 2400,
          usStockMan: 3000,
          otherDebtMan: 1500,
          career: 'tech_it' as const,
          housing: 'jeonse' as const,
          flags: ['married', 'has_child', 'arc_leverage_active', 'margin_addicted'],
        },
        {
          ...createInitialLifeState(20260419),
          age: 72,
          year: 2068,
          cashMan: 12000,
          bioAugmentLevel: 1,
          career: 'retired' as const,
          housing: 'owner' as const,
          flags: ['pension_disciplined'],
        },
      ];

      let idCursorFiles = 0;
      let rkCount = 0;
      let cfCount = 0;
      const compactedOpenings: LifeEventDefinition[] = [];
      let totalMatchedWeights = 0;

      // Evaluate opening packs in canonical classic->modern order, and all 8 remaining packs in REVERSE order
      // to prove __ilI per-file idStart is completely module-order-independent
      const orderedFiles = [
        ...manifest.files.filter((f) => path.basename(f).startsWith('opening-events-')).sort(),
        ...manifest.files.filter((f) => !path.basename(f).startsWith('opening-events-')).sort().reverse(),
      ];
      for (const filePath of orderedFiles) {
        const baseName = path.basename(filePath);
        const src = fs.readFileSync(filePath, 'utf-8');
        const modUrl = pathToFileURL(filePath).href;
        const origExports = (await import(modUrl)) as Record<string, unknown>;
        const origList = Object.values(origExports).flatMap((v) =>
          Array.isArray(v) ? (v as LifeEventDefinition[]) : [],
        );
        const res = transformEventModuleAst(src, filePath, {
          indexByText: manifest.indexByText,
          extractProse: true,
          compactStructure: true,
          cursorRange: manifest.fileCursorRanges.get(baseName) ?? null,
          idRange: manifest.fileIdRanges.get(baseName) ?? null,
          expectedEventIds: manifest.eventIds,
          sharedStringsMap: manifest.eventStringsMap,
          eventWeightOverrides: manifest.eventWeightOverrides,
        });
        if (res.code.includes('__ilI')) idCursorFiles += 1;
        rkCount += (res.code.match(/\b__ilRk\(/g) ?? []).length;
        cfCount += (res.code.match(/\b__ilCf\(/g) ?? []).length;

        const out = ts.transpileModule(res.code, {
          compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
          reportDiagnostics: true,
        });
        expect(out.diagnostics ?? []).toHaveLength(0);
        const mod = { exports: {} as Record<string, unknown> };
        const fakeReq = (spec: string) => {
          if (spec === EVENT_STRINGS_VIRTUAL_ID) return { __ilS: manifest.eventStrings, __ilI: manifest.eventIds };
          if (spec.includes('event-copy-runtime')) return { __ilText, __ilCursor };
          if (spec.includes('event-pack-helpers')) return packHelpers;
          if (spec.includes('event-pack-utils')) return packUtils;
          if (spec.includes('choice-helpers')) return choiceHelpers;
          if (spec.includes('era-context')) return eraContext;
          if (spec.includes('relationships')) return relationships;
          if (spec.includes('status-axes')) return statusAxes;
          if (spec.includes('story-immersion')) return storyImmersion;
          if (spec.includes('market-timeline-core')) return marketTimelineCore;
          if (spec.includes('opening-events')) return { OPENING_CHILDHOOD_EVENTS: compactedOpenings };
          return {};
        };
        new Function('exports', 'require', 'module', out.outputText)(mod.exports, fakeReq, mod);
        const compList = Object.values(mod.exports).flatMap((v) =>
          Array.isArray(v) ? (v as LifeEventDefinition[]) : [],
        );
        if (baseName.startsWith('opening-events-')) compactedOpenings.push(...compList);
        expect(compList.length).toBe(origList.length);

        for (let i = 0; i < origList.length; i += 1) {
          const oe = origList[i]!;
          const ce = compList[i]!;
          expect(ce.id, `${baseName}[${i}] event id`).toBe(oe.id);
          // Exact IEEE-754 effective weight parity
          const origEffW = (oe.selectionWeight ?? 1) * (rawTuning.eventWeightOverrides[oe.id] ?? 1);
          const compEffW =
            (ce.selectionWeight ?? 1) * (manifest.prunedTuningConfig.eventWeightOverrides[ce.id] ?? 1);
          expect(Object.is(compEffW, origEffW), `${oe.id} effective selection weight parity`).toBe(true);
          if (rawTuning.eventWeightOverrides[oe.id] !== undefined) totalMatchedWeights += 1;

          expect(ce.choices.length).toBe(oe.choices.length);
          for (let ci = 0; ci < oe.choices.length; ci += 1) {
            const oc = oe.choices[ci]!;
            const cc = ce.choices[ci]!;
            expect(cc.id, `${oe.id}[${ci}] choice id`).toBe(oc.id);
            for (const st of probes) {
              const oEff = typeof oc.effect === 'function' ? oc.effect(st, st.currentMarket) : oc.effect;
              const cEff = typeof cc.effect === 'function' ? cc.effect(st, st.currentMarket) : cc.effect;
              expect(cEff, `${oe.id}/${oc.id} effect parity`).toEqual(oEff);
            }
          }
        }
      }
      expect(idCursorFiles).toBe(10);
      expect(rkCount).toBeGreaterThanOrEqual(80);
      expect(cfCount).toBeGreaterThanOrEqual(300);
      expect(totalMatchedWeights).toBe(Object.keys(rawTuning.eventWeightOverrides).length);

      // 4. AST safety: compound success/failure expressions inside rollDeterministicOutcome must stay on __ilRo (never slice invalid JS into __ilRk)
      const compoundRollSrc = `
        export const EDGE_EVENTS = [{
          id: 'ev_edge_roll',
          category: 'market',
          minAge: 25,
          maxAge: 50,
          priority: 60,
          title: '복합 성공식 안전성 테스트 제목',
          description: '복합 성공식 안전성 테스트 설명입니다.',
          choices: [{
            id: 'ch_edge',
            label: '복합 분기를 실행합니다.',
            effect: (s: any, _m: any, ctx: any) => rollDeterministicOutcome({
              state: s,
              eventId: 'ev_edge_roll',
              choiceId: 'ch_edge',
              successProb: 0.5,
              ctx,
              success: ({ cashDeltaMan: 100, outcomeText: '첫 분기 성공 결과 문구입니다.' }) || ({ cashDeltaMan: 200, outcomeText: '대체 분기 성공 결과 문구입니다.' }),
              failure: { cashDeltaMan: -50, outcomeText: '실패 결과 문구입니다.' },
            }),
          }],
        }];
      `;
      const compoundRes = compactEventModuleStructureAst(compoundRollSrc, 'edge-roll.ts', {
        hoistSharedStrings: true,
      });
      expect(compoundRes.code).toContain('__ilRo(');
      expect(compoundRes.code).not.toContain('__ilRk(');
      const compoundTranspiled = ts.transpileModule(compoundRes.code, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        reportDiagnostics: true,
      });
      expect(compoundTranspiled.diagnostics ?? []).toHaveLength(0);

      // 5. generated-events.json non-empty fallback: plugin must NOT short-circuit generated-events-runtime.ts when declarative events exist
      const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'il-gen-nonempty-'));
      try {
        const tmpLib = path.join(tmpRoot, 'src/lib/investor-life');
        const tmpData = path.join(tmpRoot, 'src/data/investor-life');
        fs.mkdirSync(tmpLib, { recursive: true });
        fs.mkdirSync(tmpData, { recursive: true });
        fs.writeFileSync(path.join(tmpData, 'generated-events.json'), JSON.stringify([{ id: 'gen_1' }]));
        const nonEmptyManifest = buildInvestorLifeEventCopyManifest(tmpLib);
        expect(nonEmptyManifest.isGeneratedEventsEmpty).toBe(false);
        const plugin = investorLifeEventCopyPlugin({ investorLifeDir: tmpLib });
        plugin.configResolved({ command: 'build', build: { ssr: false }, base: '/', root: tmpRoot });
        plugin.buildStart();
        const rawGenRuntime = fs.readFileSync(path.join(sharedInvestorLifeDir, 'generated-events-runtime.ts'), 'utf-8');
        const transformedGen = plugin.transform(
          rawGenRuntime,
          path.join(tmpLib, 'generated-events-runtime.ts'),
          { ssr: false },
        );
        expect(transformedGen).toBeNull();
      } finally {
        fs.rmSync(tmpRoot, { recursive: true, force: true });
      }
    } finally {
      resetEventCopyTableForTests();
    }
  }, 30_000);

  it('Cycle 18 plugin split & Worker SSR isolation: <=550-line split modules, re-export parity, and share-og/share-codec-core Worker isolation', async () => {
    const scriptsDir = fileURLToPath(new URL('../../../scripts', import.meta.url));
    const pluginPath = path.join(scriptsDir, 'investor-life-event-copy-plugin.mjs');
    const moduleAstPath = path.join(scriptsDir, 'investor-life-event-module-ast.mjs');
    const pluginLines = fs.readFileSync(pluginPath, 'utf-8').split(/\r?\n/).length;
    const moduleAstLines = fs.readFileSync(moduleAstPath, 'utf-8').split(/\r?\n/).length;
    expect(pluginLines, 'investor-life-event-copy-plugin.mjs must stay <= 550 lines').toBeLessThanOrEqual(550);
    expect(moduleAstLines, 'investor-life-event-module-ast.mjs must stay <= 550 lines').toBeLessThanOrEqual(550);

    const [pluginMod, directMod] = await Promise.all([
      import('../../../scripts/investor-life-event-copy-plugin.mjs'),
      import('../../../scripts/investor-life-event-module-ast.mjs'),
    ]);
    expect(directMod.transformEventModuleAst).toBe(pluginMod.transformEventModuleAst);
    expect(directMod.EVENT_STRINGS_VIRTUAL_ID).toBe(pluginMod.EVENT_STRINGS_VIRTUAL_ID);

    // Worker SSR isolation: share-og.ts must not import share-codec.ts or avatar-diorama.ts barrel (keeps appearance-evolution & status-axes out of Worker SSR)
    const shareDir = fileURLToPath(new URL('../src/lib/share', import.meta.url));
    const shareOgSrc = fs.readFileSync(path.join(shareDir, 'share-og.ts'), 'utf-8');
    expect(shareOgSrc).not.toMatch(/from\s+['"]\.\/share-codec\.js['"]/);
    expect(shareOgSrc).not.toMatch(/from\s+['"]\.\.\/investor-life\/avatar-diorama\.js['"]/);

    const shareCoreMod = await import('../src/lib/share/share-codec-core.js');
    const shareCodecMod = await import('../src/lib/share/share-codec.js');
    const sampleChallenge = {
      kind: 'investor_life' as const,
      seed: 24,
      countryId: 'kr' as const,
      lifeAxis: 'compound_investor' as const,
      wealthBand: 'over_10eok' as const,
      finalAge: 112,
      finalNetWorthMan: 120000,
      topPercentile: 5,
      endReason: 'cyber_transcendence' as const,
      avatar: { gender: 'female' as const, hair: 'bun' as const, faceDetail: 'hoop_earrings' as const },
    };
    expect(shareCoreMod.formatInvestorLifeChallengeUrl('https://roundfolio.net/', sampleChallenge)).toBe(
      shareCodecMod.buildInvestorLifeChallengeUrl('https://roundfolio.net/', sampleChallenge),
    );
  });

  it('Cycle 19: <=600L AST script splits, numeric _strList refs, array statsDelta, __ilY/__ilA/__ilD, shared __ilI/__ilS dict, diorama strings & helper parity', async () => {
    // 1. All /investor-life build & AST scripts must stay <= 600 lines with clean re-export parity
    const scriptsDir = fileURLToPath(new URL('../../../scripts', import.meta.url));
    const ilScripts = fs
      .readdirSync(scriptsDir)
      .filter((f) => f.startsWith('investor-life-') && f.endsWith('.mjs'))
      .sort();
    expect(ilScripts.length).toBeGreaterThanOrEqual(8);
    for (const f of ilScripts) {
      const lineCount = fs.readFileSync(path.join(scriptsDir, f), 'utf-8').split(/\r?\n/).length;
      expect(lineCount, `${f} must stay <= 600 lines`).toBeLessThanOrEqual(600);
    }

    const [compactMod, mapsMod, cursorMod, playProseMod, dioramaMod] = await Promise.all([
      import('../../../scripts/investor-life-event-compact-ast.mjs'),
      import('../../../scripts/investor-life-event-compact-maps.mjs'),
      import('../../../scripts/investor-life-event-cursor-ast.mjs'),
      import('../../../scripts/investor-life-play-prose-ast.mjs'),
      import('../../../scripts/investor-life-diorama-compact.mjs'),
    ]);
    expect(compactMod.PACK_HELPER_IMPORT_ORDER).toBe(mapsMod.PACK_HELPER_IMPORT_ORDER);
    expect(compactMod.compactCursorChoicesAst).toBe(cursorMod.compactCursorChoicesAst);
    expect(compactMod.collectEligibleEventStrings).toBe(playProseMod.collectEligibleEventStrings);
    expect(cursorMod.transformPlayRuntimeProseAst).toBe(playProseMod.transformPlayRuntimeProseAst);
    expect(cursorMod.encodeCompactIdTable).toBe(playProseMod.encodeCompactIdTable);

    // 2. Shared __ilI + __ilS token-dictionary roundtrip parity
    const manifest = getSharedManifest();
    const tableEnc = playProseMod.encodeCompactIdTable(manifest.eventIds, manifest.eventStrings);
    const decodePacked = (str: string) =>
      tableEnc.dict.length === 0
        ? str.split(' ')
        : str
            .replace(/[!#$%&'()*+,.;<=>?@[\]^`{|}~]/g, (c: string) => tableEnc.dict[tableEnc.codes.indexOf(c)]!)
            .split(' ');
    expect(decodePacked(tableEnc.encoded)).toEqual(manifest.eventIds);
    expect(typeof tableEnc.encodedExtra).toBe('string');
    expect(decodePacked(tableEnc.encodedExtra!)).toEqual(manifest.eventStrings);
    expect(manifest.dioramaStrings.length).toBeGreaterThan(20);
    expect(dioramaMod.DIORAMA_STRINGS_VIRTUAL_ID).toBe('\0il-diorama-strings');

    // 3. __ilY (both < and negative >=), __ilA, __ilD, 1-arg __ilCf, numeric _strList refs, array statsDelta
    const { __ilA, __ilCf, __ilD, __ilF, __ilUse, __ilY } = packHelpers;
    const dummyStrs = ['married', 'has_child', 'tech_it', 'arc_startup_s2_crunch', 'arc_startup', 'us_stock'];
    const seq = ['v0', 'v1', 'v2', 'a0', 'a1', 'd0', 'd1', 'lbl', 'out', 'lbl2', 'out2'];
    let cur = 0;
    const next = () => seq[cur++]!;
    const take = (n: number) => Array.from({ length: n }, next);
    __ilUse([next, take], ['ch_auto_1', 'ch_auto_2'], 0, dummyStrs);

    const yFn = __ilY(1975, -2010);
    expect(yFn(null, { year: 1960 })).toBe('v0');
    expect(yFn(null, { year: 2010 })).toBe('v1');
    expect(yFn(null, { year: 1995 })).toBe('v2');

    const aFn = __ilA(-45);
    expect(aFn({ age: 50 })).toBe('a0');
    expect(aFn({ age: 30 })).toBe('a1');

    const dFn = __ilD(100);
    expect(dFn({ otherDebtMan: 80, mortgageDebtMan: 50 })).toBe('d0');
    expect(dFn({ otherDebtMan: 50, mortgageDebtMan: 50 })).toBe('d1');

    const cf1 = __ilCf((o: unknown) => () => __ilFx({ s: [2, '', -1, 4], f: 0, F: [1], k: 2, q: __ilSe(3, 4, 2, 3), o }));
    expect(cf1.id).toBe('ch_auto_1');
    expect(cf1.label).toBe('lbl');
    const eff1 = (cf1.effect as () => Record<string, unknown>)();
    expect(eff1).toEqual({
      statsDelta: { career: 2, literacy: 0, health: -1, happiness: 4 },
      addFlags: ['married'],
      removeFlags: ['has_child'],
      setCareer: 'tech_it',
      scheduleEvent: { eventId: 'arc_startup_s2_crunch', arcId: 'arc_startup', delayYears: 2, windowYears: 3 },
      outcomeText: 'out',
    });
    expect(__ilF({ flags: ['married'] }, 0)).toBe(true);
    expect(__ilF({ flags: ['married'] }, 1)).toBe(false);
    expect(__ilF({ flags: ['married'] }, 'married')).toBe(true);

    // 4. era-context compacted young/native age tables & pure ID arrays parity
    expect(eraContext.LIFE_AXIS_IDS).toEqual(Object.keys(eraContext.LIFE_AXIS_LABELS));
    expect(eraContext.WEALTH_BAND_IDS).toEqual(Object.keys(eraContext.WEALTH_BAND_LABELS));
    expect(eraContext.formatKoreanYoungAge(7)).toBe('7세');
    expect(eraContext.formatKoreanYoungAge(8)).toBe('여덟 살');
    expect(eraContext.formatKoreanYoungAge(14)).toBe('열네 살');
    expect(eraContext.formatKoreanYoungAge(14, 'short')).toBe('열넷');
    expect(eraContext.formatKoreanYoungAge(19, 'short')).toBe('열아홉');
    expect(eraContext.formatKoreanYoungAge(13, 'short')).toBe('13세');
    expect(eraContext.formatKoreanYoungAge(20, 'short')).toBe('20세');
    expect(eraContext.formatKoreanYoungAge(22)).toBe('스물두 살');
    expect(eraContext.formatKoreanYoungAge(23)).toBe('23세');
    expect(eraContext.formatKoreanNativeAgeBand(29)).toBe('29세');
    expect(eraContext.formatKoreanNativeAgeBand(30)).toBe('서른');
    expect(eraContext.formatKoreanNativeAgeBand(72)).toBe('일흔 초반');
    expect(eraContext.formatKoreanNativeAgeBand(75)).toBe('일흔 중반');
    expect(eraContext.formatKoreanNativeAgeBand(99)).toBe('아흔 후반');
    expect(eraContext.formatKoreanNativeAgeBand(100)).toBe('백 세');
    expect(eraContext.formatKoreanNativeAgeBand(102)).toBe('102세');

    // 5. decodeEventCopyPayload strict validation parity after Map -> indexOf compaction
    expect(decodeEventCopyPayload({ v: 1, k: 'ab', d: '가나', p: 'xx', a: '01', d2: '다라', t: 'a' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'ab', d: '가나', p: 'a', a: '01', d2: '다', t: 'a' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'ab', d: '가나', p: 'x', a: '00', d2: '다', t: 'a' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'ab', d: '가나', p: 'x', a: '01', d2: '다', t: 'x' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'ab', d: '가나', p: 'x', a: '01', d2: '다', t: 'x1' }, 1)).toBeNull();
    expect(decodeEventCopyPayload({ v: 1, k: 'ab', d: '가나', p: 'x', a: '01', d2: '다', t: 'x0a' }, 1)).toEqual(['다가']);

    // 6. story-immersion compacted foreshadow suffix & chapter parity
    expect(storyImmersion.LIFE_CHAPTERS).toHaveLength(5);
    expect(storyImmersion.LIFE_CHAPTERS[0]).toEqual({
      index: 1,
      label: '제1장 유년과 성장',
      subtitle: '세상을 처음 배우며 바탕을 다지는 시절',
    });
    expect(storyImmersion.SCHEDULED_FORESHADOW_KEYS).toHaveLength(29);
    const probeState = {
      ...createInitialLifeState(20260401),
      age: 35,
      year: 2020,
      scheduledEvents: [
        { eventId: 'arc_startup_s3_inflection', arcId: 'arc_startup', targetAge: 39, maxAge: 42 },
      ],
    };
    expect(storyImmersion.deriveActiveForeshadowing(probeState)).toBe('사업 확장과 매각 갈림길 다가옴');
    expect(
      storyImmersion.deriveActiveForeshadowing({
        ...probeState,
        scheduledEvents: [{ eventId: 'arc_startup_s4_settlement', arcId: 'arc_startup', targetAge: 36, maxAge: 42 }],
      }),
    ).toBe('창업 최종 결산 앞두고 있음 (곧 분기)');
    expect(
      storyImmersion.deriveActiveForeshadowing({
        ...probeState,
        scheduledEvents: [{ eventId: 'arc_family_s2_strain', arcId: 'arc_family', targetAge: 40, maxAge: 45 }],
      }),
    ).toBe('가족 돌봄 비용과 시간 부담 누적 중');

    // 7. Adversarial AST guard: empty cursorRange ({ start: 5, end: 5 }) + sharedStringsMap must NOT emit unbound numeric _strList refs
    const emptyRangeSrc = `
      export const EMPTY_CURSOR_EVENTS = [{
        id: 'ev_empty_cur',
        category: 'life',
        minAge: 25,
        maxAge: 40,
        priority: 50,
        title: '짧음',
        description: '짧음',
        condition: (s: { flags: readonly string[] }) => s.flags.includes('married'),
        choices: [{
          id: 'ch_empty_1',
          label: '선택',
          effect: {
            addFlags: ['married'],
            setCareer: 'tech_it',
            outcomeText: '짧음',
          },
        }],
      }];
    `;
    const emptyStrs = ['married', 'tech_it'];
    const emptyStrMap = new Map(emptyStrs.map((s, i) => [s, i]));
    const emptyRes = transformEventModuleAst(emptyRangeSrc, 'empty-cursor.ts', {
      extractProse: true,
      compactStructure: true,
      cursorRange: { start: 5, end: 5 },
      sharedStringsMap: emptyStrMap,
    });
    expect(emptyRes.code).not.toContain('__ilUse(');
    expect(emptyRes.code).toContain('__ilS[0]');
    expect(emptyRes.code).toContain('__ilS[1]');
    // Execute with fresh empty _strList = [] to prove zero undefined corruption
    __ilUse([() => '', () => []], [], 0, []);
    const emptyOut = ts.transpileModule(emptyRes.code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    expect(emptyOut.diagnostics ?? []).toHaveLength(0);
    const emptyMod = { exports: {} as Record<string, unknown> };
    new Function('exports', 'require', 'module', emptyOut.outputText)(
      emptyMod.exports,
      (spec: string) => {
        if (spec === EVENT_STRINGS_VIRTUAL_ID) return { __ilS: emptyStrs };
        if (spec.includes('event-pack-helpers')) return packHelpers;
        return {};
      },
      emptyMod,
    );
    const emptyEv = (emptyMod.exports.EMPTY_CURSOR_EVENTS as Array<Record<string, unknown>>)[0]!;
    expect((emptyEv.condition as (s: { flags: string[] }) => boolean)({ flags: ['married'] })).toBe(true);
    expect(((emptyEv.choices as Array<Record<string, unknown>>)[0]!.effect as Record<string, unknown>)).toEqual({
      addFlags: ['married'],
      setCareer: 'tech_it',
      outcomeText: '짧음',
    });
  }, 30_000);

  it('App-RSI Cycle 6: quality-rules/engine-core <=800L splits, svgDataG AST parity, birth-shell stage-shared decoupling & cold-path status-axes/appearance-evolution parity', () => {
    const investorLifeDir = sharedInvestorLifeDir;
    const manifest = getSharedManifest();

    // 1. All split quality-rules and engine-core modules stay <= 800 lines
    const qualityDir = path.join(investorLifeDir, 'quality-rules');
    const qualityFiles = fs.readdirSync(qualityDir).filter((f) => f.endsWith('.ts'));
    expect(qualityFiles.length).toBeGreaterThanOrEqual(8);
    for (const f of qualityFiles) {
      const lines = fs.readFileSync(path.join(qualityDir, f), 'utf-8').split(/\r?\n/).length;
      expect(lines, `quality-rules/${f} must stay <= 800 lines`).toBeLessThanOrEqual(800);
    }
    const engineCoreFiles = fs
      .readdirSync(investorLifeDir)
      .filter((f) => /^engine-core(?:-[^/]+)?\.ts$/.test(f));
    expect(engineCoreFiles.length).toBeGreaterThanOrEqual(6);
    for (const f of engineCoreFiles) {
      const lines = fs.readFileSync(path.join(investorLifeDir, f), 'utf-8').split(/\r?\n/).length;
      expect(lines, `${f} must stay <= 800 lines`).toBeLessThanOrEqual(800);
    }

    // 2. svgDataG AST lowering produces 100% identical SVG nodes for all 5 data-il-* wrapper keys
    const dgSrc = `
      import { svgG as G, svgRect as R } from './diorama-svg-primitives.js';
      export const makeNodes = () => [
        G({ 'data-il-pose-motion': 'walk' }, [R(0, 0, 10, 10, '#111')]),
        G({ 'data-il-fx-part': 'spark' }, [R(1, 1, 8, 8, '#222')]),
        G({ 'data-il-amb-mote': 'float' }, [R(2, 2, 6, 6, '#333')]),
        G({ 'data-il-amb-sway': 'slow' }, [R(3, 3, 4, 4, '#444')]),
        G({ 'data-il-habit-prop': 'book' }, [R(4, 4, 2, 2, '#555')]),
      ];
    `;
    const dgRes = compactDioramaPaletteAst(dgSrc, path.join(investorLifeDir, 'diorama-sample-dg.ts'), {
      compactPalette: true,
      sharedStringsMap: manifest.dioramaStringsMap,
      sharedStringsVirtualId: DIORAMA_STRINGS_VIRTUAL_ID,
    });
    expect(dgRes.changed).toBe(true);
    expect(dgRes.code).toContain('svgDataG as __ilDg');
    expect(dgRes.code).toContain('__ilDg(0,');
    expect(dgRes.code).toContain('__ilDg(4,');
    const dgTranspiled = ts.transpileModule(dgRes.code, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
      reportDiagnostics: true,
    });
    expect(dgTranspiled.diagnostics ?? []).toHaveLength(0);
    const dgMod = { exports: {} as Record<string, unknown> };
    new Function('exports', 'require', 'module', dgTranspiled.outputText)(
      dgMod.exports,
      (spec: string) => {
        if (spec === DIORAMA_STRINGS_VIRTUAL_ID) return { __ilDs: manifest.dioramaStrings };
        if (spec.includes('diorama-svg-primitives')) return dioramaPrimitives;
        return {};
      },
      dgMod,
    );
    const actualNodes = (dgMod.exports.makeNodes as () => dioramaPrimitives.SvgNode[])();
    expect(actualNodes).toEqual([
      dioramaPrimitives.svgG({ 'data-il-pose-motion': 'walk' }, [dioramaPrimitives.svgRect(0, 0, 10, 10, '#111')]),
      dioramaPrimitives.svgG({ 'data-il-fx-part': 'spark' }, [dioramaPrimitives.svgRect(1, 1, 8, 8, '#222')]),
      dioramaPrimitives.svgG({ 'data-il-amb-mote': 'float' }, [dioramaPrimitives.svgRect(2, 2, 6, 6, '#333')]),
      dioramaPrimitives.svgG({ 'data-il-amb-sway': 'slow' }, [dioramaPrimitives.svgRect(3, 3, 4, 4, '#444')]),
      dioramaPrimitives.svgG({ 'data-il-habit-prop': 'book' }, [dioramaPrimitives.svgRect(4, 4, 2, 2, '#555')]),
    ]);

    // 3. Cold-path status-axes.ts & appearance-evolution.ts load cleanly BEFORE copy table & match originals after load
    const compileColdMod = (fileName: string) => {
      const fp = path.join(investorLifeDir, fileName);
      const src = fs.readFileSync(fp, 'utf-8');
      const res = transformPlayRuntimeProseAst(src, fp, {
        indexByText: manifest.indexByText,
        baseOffset: manifest.fileBaseOffsets.get(fileName),
      });
      expect(res.changed, `Expected play prose extraction in ${fileName}`).toBe(true);
      const out = ts.transpileModule(res.code, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
        reportDiagnostics: true,
      });
      expect(out.diagnostics ?? []).toHaveLength(0);
      const mod = { exports: {} as Record<string, unknown> };
      new Function('exports', 'require', 'module', out.outputText)(
        mod.exports,
        (spec: string) => {
          if (spec.includes('event-copy-runtime')) return { __ilText };
          if (spec.includes('avatar-birth-core')) return avatarBirthCore;
          if (spec.includes('birth-backdrop')) return birthBackdrop;
          if (spec.includes('era-context')) return eraContext;
          if (spec.includes('status-axes')) return statusAxes;
          if (spec.includes('types')) return {};
          throw new Error(`Unexpected import in ${fileName}: ${spec}`);
        },
        mod,
      );
      return mod.exports;
    };

    resetEventCopyTableForTests();
    const compiledStatusAxes = compileColdMod('status-axes.ts');
    const compiledEvolution = compileColdMod('appearance-evolution.ts');

    registerEventCopyTable(manifest.table);
    try {
      const probe = {
        ...createInitialLifeState(20260401),
        age: 36,
        year: 2021,
        career: 'tech_it' as const,
        cashMan: 8000,
        usStockMan: 12000,
        otherDebtMan: 500,
        flags: ['married', 'has_child'],
      };
      expect(
        (compiledStatusAxes.deriveLifeStatusProfile as typeof statusAxes.deriveLifeStatusProfile)(probe),
      ).toEqual(statusAxes.deriveLifeStatusProfile(probe));
      expect(
        (
          compiledEvolution.syncEvolvedAppearanceOnTransition as typeof avatarDioramaMod.syncEvolvedAppearanceOnTransition
        )(probe),
      ).toEqual(avatarDioramaMod.syncEvolvedAppearanceOnTransition(probe));
    } finally {
      resetEventCopyTableForTests();
    }

    // 4. Built investor-life-birth chunk remains completely decoupled from stage-shared & play-runtime-entry
    const distAstroDir = fileURLToPath(new URL('../dist/_astro', import.meta.url));
    if (fs.existsSync(distAstroDir)) {
      const files = fs.readdirSync(distAstroDir);
      const birthFile = files.find((f) => f.startsWith('investor-life-birth.') && f.endsWith('.js'));
      const stageFile = files.find((f) => f.startsWith('investor-life-stage-shared.') && f.endsWith('.js'));
      const playFile = files.find((f) => f.startsWith('play-runtime-entry.') && f.endsWith('.js'));
      expect(birthFile).toBeTruthy();
      if (birthFile) {
        const birthSrc = fs.readFileSync(path.join(distAstroDir, birthFile), 'utf-8');
        if (stageFile) expect(birthSrc).not.toContain(`from"./${stageFile}"`);
        if (playFile) expect(birthSrc).not.toContain(`from"./${playFile}"`);
      }
    }

    // 5. Worker SSR guide-markdown decoupling & birth-shell era/scene-art isolation
    const ilPageSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/pages/investor-life.astro', import.meta.url)),
      'utf-8',
    );
    const toolsHubSrc = fs.readFileSync(
      fileURLToPath(new URL('../src/pages/tools/index.astro', import.meta.url)),
      'utf-8',
    );
    expect(ilPageSrc).not.toContain('us-stock-tax-guide');
    expect(ilPageSrc).not.toContain('tax-saving-accounts-guide');
    expect(ilPageSrc).not.toContain('dividend-tax-guide');
    expect(toolsHubSrc).not.toContain('us-stock-tax-guide');
    expect(toolsHubSrc).not.toContain('tax-saving-accounts-guide');
    expect(toolsHubSrc).not.toContain('dividend-tax-guide');
    expect(toolsHubSrc).not.toContain('archive-guide');
  }, 30_000);

  it('preserves $-pattern payloads in runtime transforms and emits empty arrays (not [""]) for empty virtual string modules (RSI Cycle 93)', () => {
    const tuningSrc = [
      "import rawTuning from '../../data/investor-life/tuning.json';",
      'export const TUNING = rawTuning as unknown as InvestorLifeTuningConfig;',
    ].join('\n');
    const dollarConfig = {
      version: 1,
      note: 'literal $& and $` and $$ must survive replacement intact',
      eventWeightOverrides: {},
    };
    const transformedTuning = transformTuningRuntimeSource(tuningSrc, dollarConfig);
    expect(transformedTuning.changed).toBe(true);
    expect(transformedTuning.code).toContain('literal $& and $` and $$ must survive replacement intact');
    expect(transformedTuning.code).not.toContain('rawTuning as unknown');

    const runtimeSrc = `
      const URL = "__INVESTOR_LIFE_EVENT_COPY_URL__";
      const COUNT = /* __INVESTOR_LIFE_EVENT_COPY_COUNT__ */ 0;
    `;
    const injectedDollar = injectEventCopyRuntimeManifest(
      runtimeSrc,
      { assetFileName: '_astro/event-copy.$&.json', table: ['x'] },
      '/$`/',
    );
    expect(injectedDollar.changed).toBe(true);
    expect(injectedDollar.code).toContain('"/$`/_astro/event-copy.$&.json"');
    expect(injectedDollar.code).toContain('const COUNT = 1;');

    // Empty investor-life directory -> virtual modules emit clean [] rather than "".split(' ') === [""]
    const emptyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'il-empty-plugin-'));
    try {
      const plugin = investorLifeEventCopyPlugin({ investorLifeDir: emptyDir });
      plugin.configResolved({
        command: 'build',
        base: '/',
        root: emptyDir,
        build: { ssr: false },
      });
      plugin.buildStart.call({});
      expect(plugin.load(DIORAMA_STRINGS_VIRTUAL_ID)).toBe('export const __ilDs = [];');
      expect(plugin.load(DIORAMA_BIRTH_STRINGS_VIRTUAL_ID)).toBe('export const __ilDb = [];');
      expect(plugin.load(EVENT_STRINGS_VIRTUAL_ID)).toBe(
        'export const __ilS = [];\nexport const __ilI = [];',
      );
    } finally {
      fs.rmSync(emptyDir, { recursive: true, force: true });
    }
  });

  it('hardens AST/codec scripts against CR/DEL chars, punctuation code collisions, directory spoofing, and non-string inputs (Cycle 101)', () => {
    // 1. Codec preserves CR (\r) and DEL (\x7f) losslessly and never picks them into phrases
    const crDelTable = Array.from(
      { length: 90 },
      (_, i) => `반복되는 투자 기록 문장입니다\r\x7f번호_${i}_테스트`,
    );
    const encodedPayload = encodeEventCopyPayload(crDelTable);
    const parsedPayload = JSON.parse(encodedPayload) as { w?: string[] };
    expect(decodeEventCopyPayload(parsedPayload, crDelTable.length)).toEqual(crDelTable);
    if (Array.isArray(parsedPayload.w)) {
      for (const phrase of parsedPayload.w) {
        expect(phrase).not.toContain('\r');
        expect(phrase).not.toContain('\x7f');
      }
    }

    // 2. encodeCompactIdTable avoids characters already present in corpus & handles non-array safely
    expect(encodeCompactIdTable(null as unknown as string[])).toEqual({
      encoded: '',
      encodedExtra: null,
      dict: [],
      codes: '',
    });
    const punctIds = Array.from({ length: 20 }, (_, i) => `event_alpha_!#${i}`);
    const compactPunct = encodeCompactIdTable(punctIds);
    expect(compactPunct.codes).not.toContain('!');
    expect(compactPunct.codes).not.toContain('#');
    expect(compactPunct.dict.length).toBeGreaterThan(0);
    const decodedPunct = compactPunct.encoded
      .replace(
        new RegExp(`[${compactPunct.codes.replace(/[\\\]^/-]/g, '\\$&')}]`, 'g'),
        (c) => compactPunct.dict[compactPunct.codes.indexOf(c)] ?? c,
      )
      .split(' ');
    expect(decodedPunct).toEqual(punctIds);

    // 3. CR strings/template segments are not extracted into inline prose tables
    const crProseSrc = 'export function fn(x: number) { return `한글 문장 테스트입니다\\r${x}추가 한글 문장 테스트입니다\\r`; }';
    const crPlayTable: string[] = [];
    const crPlayRes = transformPlayRuntimeProseAst(crProseSrc, 'open-ending.ts', {
      table: crPlayTable,
      indexByText: new Map(),
    });
    expect(crPlayRes.extractedCount).toBe(0);

    const crEvSrc =
      'export const E = [{ id: "e1", description: `첫번째 한글 세그먼트입니다\\r${1}두번째 한글 세그먼트입니다\\r` }];';
    const crEvTable: string[] = [];
    const crEvRes = transformEventModuleAst(crEvSrc, 'events-sample.ts', {
      table: crEvTable,
      indexByText: new Map(),
      extractProse: true,
      compactStructure: true,
    });
    expect(crEvRes.extractedCount).toBe(0);

    // 4. Discovery helpers safely ignore NUL paths, files passed as dirs, and spoofed subdirectories
    expect(discoverPlayRuntimeProseFiles('bad\0path')).toEqual([]);
    expect(discoverInvestorLifeEventFiles('bad\0path')).toEqual([]);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'il-dir-guard-'));
    try {
      const dummyFile = path.join(tmpDir, 'not-a-dir.ts');
      fs.writeFileSync(dummyFile, 'export const x = 1;', 'utf-8');
      expect(discoverPlayRuntimeProseFiles(dummyFile)).toEqual([]);
      expect(discoverInvestorLifeEventFiles(dummyFile)).toEqual([]);

      fs.mkdirSync(path.join(tmpDir, 'events-fake.ts'));
      fs.mkdirSync(path.join(tmpDir, 'open-ending.ts'));
      expect(discoverInvestorLifeEventFiles(tmpDir)).toEqual([]);
      expect(discoverPlayRuntimeProseFiles(tmpDir)).toEqual([]);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }

    // 5. Non-string guards in diorama compactors
    expect(compactSvgPathWhitespace(null as unknown as string)).toBe('');
    expect(compactDioramaPaletteAst(null as unknown as string, 'diorama-face-svg.ts')).toEqual({
      code: '',
      changed: false,
      count: 0,
    });

    // 6. Interpolated SVG path tail compaction (${s} C 11.4 -27.0 ... Z -> ${s}C11.4-27...Z)
    const hairTplSrc =
      'export const f = (s: string) => `${s} C 11.4 -27.0 13.8 -17.0 15.8 -8.2 L -15.8 -8.2 Z`;\n' +
      'export const keepNum = (s: string) => `${s} 10 20`;';
    const hairTplRes = compactDioramaPaletteAst(hairTplSrc, '/src/lib/investor-life/diorama-hair-svg.ts');
    expect(hairTplRes.changed).toBe(true);
    expect(hairTplRes.code).toContain('`${s}C11.4-27 13.8-17 15.8-8.2L-15.8-8.2Z`');
    expect(hairTplRes.code).toContain('`${s} 10 20`');
  });

  it('guards SVG template trailing .0 before interpolation, non-finite AST bounds, nullish plugin options, and codec undefined input (RSI Cycle 119)', () => {
    // 1. SVG template compaction MUST NOT strip trailing `.0` immediately before `${expr}` (`10.0${frac}` -> `10${frac}` would corrupt 10.05 to 105)
    const fracTplSrc =
      'export const p = (f: number) => `M 10.0${f} 20.0 L 30.0 40.0`;';
    const fracTplRes = compactDioramaPaletteAst(fracTplSrc, '/src/lib/investor-life/diorama-hair-svg.ts');
    expect(fracTplRes.changed).toBe(true);
    expect(fracTplRes.code).toContain('M10.0${f} 20L30 40');

    // 2. Codec always returns a valid JSON string even on undefined/non-array input
    expect(encodeEventCopyPayload(undefined as unknown as string[])).toBe('[]');
    expect(encodeEventCopyPayload(null as unknown as string[])).toBe('null');

    // 3. AST transforms & plugin entrypoints tolerate nullish options, non-string code, and non-finite numeric bounds safely
    expect(
      compactDioramaPaletteAst(
        'export const x = 1;',
        '/src/lib/investor-life/diorama-hair-svg.ts',
        null as unknown as Record<string, unknown>,
      ).changed,
    ).toBe(false);
    expect(
      compactEventModuleStructureAst(null as unknown as string, 'events-x.ts', null as unknown as Record<string, unknown>),
    ).toMatchObject({ code: '', compactedCount: 0 });
    expect(
      transformEventModuleAst(null as unknown as string, 'events-x.ts', null as unknown as Record<string, unknown>),
    ).toMatchObject({ code: '', changed: false, extractedCount: 0 });
    expect(
      applySequentialCursorsAst('const a = __ilText(0);', 'events-x.ts', {
        start: Number.NaN,
        end: 5,
      }),
    ).toMatchObject({ usesCursorNext: false, usesDirectText: true });

    // Non-finite baseOffset (-Infinity / NaN) must NEVER emit `__ilO(Infinity)` or `__ilText(-Infinity + i)`
    const playTable: string[] = [];
    const playRes = transformPlayRuntimeProseAst(
      'export function f() { return "충분히 긴 한글 투자 인생 테스트 문장입니다."; }',
      'open-ending.ts',
      { table: playTable, indexByText: new Map(), baseOffset: Number.NEGATIVE_INFINITY },
    );
    expect(playRes.changed).toBe(true);
    expect(playRes.code).toContain('__ilText(0)');
    expect(playRes.code).not.toContain('__ilO(');
    expect(playRes.code).not.toContain('Infinity');

    // Plugin & manifest helpers guard nullish options/inputs cleanly
    expect(transformTuningRuntimeSource(null as unknown as string, { version: 1 })).toEqual({
      code: '',
      changed: false,
    });
    expect(
      injectEventCopyRuntimeManifest('const x = 1;', {} as unknown as Parameters<typeof injectEventCopyRuntimeManifest>[1]),
    ).toEqual({ code: 'const x = 1;', changed: false });
    expect(buildInvestorLifeEventCopyManifest(null as unknown as string).table).toEqual([]);
    const nullOptsPlugin = investorLifeEventCopyPlugin(null as unknown as Record<string, unknown>);
    nullOptsPlugin.configResolved({ command: 'build', base: '/', root: '', build: { ssr: false } });
    expect(nullOptsPlugin.transform.call({}, null as unknown as string, '/a.ts', { ssr: false })).toBeNull();

    // encodeCompactIdTable ignores non-string entries cleanly
    expect(encodeCompactIdTable(['alpha_one', null as unknown as string, 'alpha_two']).encoded).toContain(
      'alpha_one',
    );
  });

  it('prevents runtime value-import cycles across apps/web/src and verifies built client chunks initialize without TDZ ReferenceErrors', async () => {
    // 1. Static runtime value-import DAG check across all apps/web/src TS/TSX modules
    const srcRoot = fileURLToPath(new URL('../src', import.meta.url));
    const walkTsFiles = (dir: string): string[] => {
      const out: string[] = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const fullPath = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          out.push(...walkTsFiles(fullPath));
        } else if (/\.(?:ts|tsx|mjs|js)$/.test(entry.name)) {
          out.push(fullPath);
        }
      }
      return out;
    };

    const allFiles = walkTsFiles(srcRoot);
    const adj = new Map<string, string[]>();
    for (const filePath of allFiles) {
      const src = fs.readFileSync(filePath, 'utf-8');
      const sf = ts.createSourceFile(
        filePath,
        src,
        ts.ScriptTarget.Latest,
        false,
        filePath.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
      );
      const deps: string[] = [];
      for (const stmt of sf.statements) {
        let spec: string | null = null;
        if (ts.isImportDeclaration(stmt)) {
          if (stmt.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword) continue;
          const nb = stmt.importClause?.namedBindings;
          if (
            stmt.importClause &&
            !stmt.importClause.name &&
            nb &&
            ts.isNamedImports(nb) &&
            nb.elements.length > 0 &&
            nb.elements.every((el) => el.isTypeOnly)
          ) {
            continue;
          }
          if (ts.isStringLiteral(stmt.moduleSpecifier)) spec = stmt.moduleSpecifier.text;
        } else if (ts.isExportDeclaration(stmt)) {
          if (stmt.isTypeOnly) continue;
          if (
            stmt.exportClause &&
            ts.isNamedExports(stmt.exportClause) &&
            stmt.exportClause.elements.length > 0 &&
            stmt.exportClause.elements.every((el) => el.isTypeOnly)
          ) {
            continue;
          }
          if (stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
            spec = stmt.moduleSpecifier.text;
          }
        }
        if (!spec || !spec.startsWith('.')) continue;
        const base = path.resolve(path.dirname(filePath), spec);
        const candidates = [
          base,
          base.replace(/\.js$/, '.ts'),
          base.replace(/\.js$/, '.tsx'),
          `${base}.ts`,
          `${base}.tsx`,
          path.join(base, 'index.ts'),
        ];
        const found = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
        if (found) deps.push(found);
      }
      adj.set(filePath, [...new Set(deps)]);
    }

    const visited = new Set<string>();
    const onStack = new Set<string>();
    const stackPath: string[] = [];
    const cycles: string[] = [];
    const dfs = (node: string) => {
      visited.add(node);
      onStack.add(node);
      stackPath.push(node);
      for (const next of adj.get(node) ?? []) {
        if (!visited.has(next)) {
          dfs(next);
        } else if (onStack.has(next)) {
          const cycleNodes = stackPath
            .slice(stackPath.indexOf(next))
            .concat(next)
            .map((p) => path.relative(srcRoot, p).replace(/\\/g, '/'));
          cycles.push(cycleNodes.join(' -> '));
        }
      }
      stackPath.pop();
      onStack.delete(node);
    };
    for (const filePath of allFiles) {
      if (!visited.has(filePath)) dfs(filePath);
    }
    expect(cycles, `Found runtime import cycles:\n${cycles.join('\n')}`).toEqual([]);

    // 2. Built client chunks (when dist/_astro is present) must evaluate cleanly without TDZ ReferenceErrors
    const distAstroDir = fileURLToPath(new URL('../dist/_astro', import.meta.url));
    if (fs.existsSync(distAstroDir)) {
      const builtChunks = fs
        .readdirSync(distAstroDir)
        .filter((f) => f.endsWith('.js') && !f.startsWith('event-packs.'))
        .sort();
      expect(builtChunks.some((f) => f.startsWith('InvestorLifeSim.'))).toBe(true);
      expect(builtChunks.some((f) => f.startsWith('investor-life-birth.'))).toBe(true);
      const initErrors: string[] = [];
      for (const chunkFile of builtChunks) {
        try {
          const mod = await import(/* @vite-ignore */ pathToFileURL(path.join(distAstroDir, chunkFile)).href);
          if (chunkFile.startsWith('InvestorLifeSim.')) {
            expect(typeof mod.InvestorLifeSim).toBe('function');
          }
        } catch (err) {
          const message = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
          initErrors.push(`${chunkFile} -> ${message}`);
        }
      }
      expect(initErrors, `Built client chunk init failures:\n${initErrors.join('\n')}`).toEqual([]);
    }
  }, 30_000);
});
