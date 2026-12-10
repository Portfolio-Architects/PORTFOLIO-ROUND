import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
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
import { buildClientLifeSimResult } from '../src/lib/investor-life/result-builder.js';
import { RunBatchTelemetrySchema } from '../src/lib/investor-life/telemetry-schema.js';
import { applySecurityHeaders, GLOBAL_SECURITY_HEADERS } from '../src/lib/security-headers.js';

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

  it('matches _headers static config with GLOBAL_SECURITY_HEADERS', () => {
    const headersFile = fs.readFileSync(path.join(process.cwd(), 'public', '_headers'), 'utf-8');
    expect(headersFile).toContain('/*');
    for (const [name] of GLOBAL_SECURITY_HEADERS) {
      expect(headersFile.toLowerCase()).toContain(`${name.toLowerCase()}:`);
    }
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
        path.join(process.cwd(), 'public', 'data', 'investor-life', 'market-timeline.json'),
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
});
