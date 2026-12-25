import {
  BriefingDraftPayloadSchema,
  IngestEditorialDraftRequestSchema,
  resolveEditorialTrack,
  type AiBriefingOutput,
} from '@second-order/shared';
import {
  auditEditorialStyle,
  sanitizeEditorialTitle,
  verifySecondOrderCandidate,
} from '../../packages/pipeline/src/ai/gates.js';
import type { ReasoningEngine } from '../../packages/pipeline/src/ai/llm-client.js';
import type { EditorialTasteProfile } from '../../packages/pipeline/src/ai/taste-profile.js';
import { runStage2Prefilter } from '../../packages/pipeline/src/filter/prefilter.js';
import { CompanyResolver } from '../../packages/pipeline/src/master/resolver.js';
import { runFourStagePipeline } from '../../packages/pipeline/src/run-pipeline.js';
import {
  EDIT_LOG_MINER_PROBE_CORPUS,
  EDITORIAL_STYLE_PROBE_CORPUS,
  loadGoldenBenchmarkFixtures,
  PREFILTER_BENCHMARK_CORPUS,
} from './benchmark-corpus.js';
import { extractCandidatesFromEditLogs } from './edit-log-miner.js';
import { createDefaultPipelineRsiState, resolveRepoRoot } from './state.js';
import type {
  EditLogRecord,
  EditorialStyleBenchmarkMetrics,
  GoldenBenchmarkMetrics,
  PrefilterBenchmarkMetrics,
} from './types.js';

function round2(val: number): number {
  if (!Number.isFinite(val)) return 0;
  const rounded = Number(val.toFixed(2));
  return rounded === 0 ? 0 : rounded;
}

export async function runGoldenBenchmarkEvaluation(
  repoRoot = resolveRepoRoot(),
): Promise<GoldenBenchmarkMetrics> {
  let fixtures = loadGoldenBenchmarkFixtures(repoRoot);
  if (fixtures.length === 0 && repoRoot !== resolveRepoRoot()) {
    fixtures = loadGoldenBenchmarkFixtures(resolveRepoRoot());
  }

  const outputByUrl = new Map<string, AiBriefingOutput>(
    fixtures.map((f) => [f.item.url, f.mockAiOutput]),
  );
  const mockEngine: ReasoningEngine = {
    async analyzeSecondOrder(item) {
      const out = outputByUrl.get(item.url);
      if (!out) throw new Error(`Missing fixture output for ${item.url}`);
      return { output: out, provider: 'mock', fallbackUsed: false };
    },
  };

  const summary = await runFourStagePipeline({
    precollectedItems: fixtures.map((f) => f.item),
    reasoningEngine: mockEngine,
    skipTransientFetch: true,
    useLiteReranker: false,
    maxDrafts: Math.max(10, fixtures.length),
  });

  const failedCaseIds: string[] = [];
  let publicIsolationViolations = 0;

  for (const fx of fixtures) {
    if (fx.expected === 'PASS') {
      const draft = summary.verifiedDrafts.find((d) => d.sourceUrl === fx.item.url);
      if (!draft) {
        failedCaseIds.push(fx.caseId);
        continue;
      }
      if (fx.expectedMarketScope && draft.marketScope !== fx.expectedMarketScope) {
        failedCaseIds.push(`${fx.caseId}:scope`);
      }
      if (
        draft.sourceFactSummary !== '' ||
        draft.surfaceNews !== '' ||
        draft.hiddenMechanism !== '' ||
        draft.secondOrderImpact !== '' ||
        draft.counterScenario !== ''
      ) {
        publicIsolationViolations += 1;
        failedCaseIds.push(`${fx.caseId}:isolation`);
      }
    } else {
      const rej = summary.rejectedCandidates.find((r) => r.sourceUrl === fx.item.url);
      if (!rej || (fx.expectedGate && rej.gate !== fx.expectedGate)) {
        failedCaseIds.push(fx.caseId);
      }
    }
  }

  const resolver = CompanyResolver.createDefault();
  const basePassFixture = fixtures.find((f) => f.expected === 'PASS');

  let numericHallucinationBlocked = false;
  let numericSignFlipBlocked = false;
  let unverifiedTableRowStripped = false;
  let tableSubstringHijackBlocked = false;
  let strictStyleGateBlockedBadDraft = false;

  if (basePassFixture) {
    const advOutcome = verifySecondOrderCandidate(
      basePassFixture.item,
      {
        ...basePassFixture.mockAiOutput,
        extractedNumbers: [
          {
            label: '정상 수치',
            value: '18',
            unit: '%',
            context: '정상 계약가',
            verbatimQuote: 'DRAM rose 18% in Q4',
          },
          {
            label: '부분 문자열 우회',
            value: '15',
            unit: '%',
            context: '150%에서 15만 떼어냄',
            verbatimQuote: 'revenue rose 150% in Q4',
          },
        ],
        comparisonTableDraft: {
          headers: ['기업명', '역할', '영향', '근거'],
          rows: [
            {
              companyName: '삼성전자',
              ticker: '005930',
              role: '메모리 공급사',
              impactDirection: 'benefit',
              evidence: '계약가 상승',
            },
            {
              companyName: '가짜반도체',
              ticker: 'FAKE999',
              role: '가공 기업',
              impactDirection: 'benefit',
              evidence: '미검증 행',
            },
          ],
        },
      },
      resolver,
      { transientText: 'DRAM rose 18% in Q4 while revenue rose 150% in Q4.' },
    );
    if (advOutcome.passed) {
      const nums = advOutcome.draft.researchPack?.extractedNumbers ?? [];
      numericHallucinationBlocked = nums.length === 1 && nums[0]?.value === '18';
      const rows = advOutcome.draft.researchPack?.comparisonTableDraft?.rows ?? [];
      unverifiedTableRowStripped = rows.length === 1 && rows[0]?.ticker === '005930';
    }

    // Adversarial numeric sign-flip & range/decimal check: +18% -> -18%, -12.5B -> +12.5B, and 10%-15% -> -15% MUST be blocked,
    // while genuine -12.5B, 10%-15% right endpoint 15%, leading-dot .5%, and trailing-zero 12.0% are kept
    const signFlipOutcome = verifySecondOrderCandidate(
      basePassFixture.item,
      {
        ...basePassFixture.mockAiOutput,
        extractedNumbers: [
          {
            label: '부호 반전 양수->음수',
            value: '-18',
            unit: '%',
            context: '상승률을 하락으로 반전',
            verbatimQuote: 'DRAM rose 18% in Q4',
          },
          {
            label: '부호 누락 음수->양수',
            value: '12.5',
            unit: 'billion',
            context: '적자를 흑자로 반전',
            verbatimQuote: 'free cash flow fell to -12.5 billion',
          },
          {
            label: '구간 부호 오인 할루시네이션',
            value: '-15',
            unit: '%',
            context: '10%-15% 구간 상단을 음수로 반전',
            verbatimQuote: 'margin stood in the 10%-15% range',
          },
          {
            label: '정상 음수 현금흐름',
            value: '-12.5',
            unit: 'billion',
            context: '실제 원문 적자 수치',
            verbatimQuote: 'free cash flow fell to -12.5 billion',
          },
          {
            label: '구간 상단 정상 수치',
            value: '15',
            unit: '%',
            context: '10%-15% 구간 정상 상단',
            verbatimQuote: 'margin stood in the 10%-15% range',
          },
          {
            label: '선행 소수점 정상 수치',
            value: '0.5',
            unit: '%',
            context: '금리 인하폭',
            verbatimQuote: 'Fed cut rates by .5%',
          },
          {
            label: '소수 끝자리 정규화 정상 수치',
            value: '12',
            unit: '%',
            context: '총이익률',
            verbatimQuote: 'gross margin hit 12.0%',
          },
        ],
      },
      resolver,
      {
        transientText:
          'DRAM rose 18% in Q4 while free cash flow fell to -12.5 billion, margin stood in the 10%-15% range, Fed cut rates by .5%, and gross margin hit 12.0%.',
      },
    );
    if (signFlipOutcome.passed) {
      const nums = signFlipOutcome.draft.researchPack?.extractedNumbers ?? [];
      numericSignFlipBlocked =
        nums.length === 4 &&
        nums.map((n) => n.value).join(',') === '-12.5,15,0.5,12';
    }

    // Adversarial comparison-table hijack check: 삼성물산(삼성)/TMS Holdings(MS)/wrong-name+valid-ticker/wrong-exchange blocked,
    // while verified 삼성전자, bilingual parenthetical, and contextual entity with placeholder ticker are kept
    const hijackOutcome = verifySecondOrderCandidate(
      basePassFixture.item,
      {
        ...basePassFixture.mockAiOutput,
        companies: [
          {
            entityType: 'listed_stock',
            market: 'KR',
            ticker: '005930',
            nameKo: '삼성전자',
            nameEn: 'Samsung Electronics',
            impactDirection: 'benefit',
            rationale: '서버 메모리 가격 결정력.',
          },
          {
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'MSFT',
            nameKo: '마이크로소프트',
            nameEn: 'Microsoft',
            impactDirection: 'watch',
            rationale: 'AI 클라우드 설비투자.',
          },
          {
            entityType: 'contextual_entity',
            market: 'GLOBAL',
            ticker: null,
            nameKo: 'OpenAI',
            nameEn: 'OpenAI',
            impactDirection: 'watch',
            rationale: 'AI 클러스터 증설 유발 주체.',
          },
        ],
        comparisonTableDraft: {
          headers: ['기업명', '역할', '영향', '근거'],
          rows: [
            {
              companyName: '삼성전자',
              ticker: 'KRX:005930',
              role: '메모리 공급사',
              impactDirection: 'benefit',
              evidence: '정규 프리픽스 티커',
            },
            {
              companyName: '삼성물산',
              ticker: '028260',
              role: '미검증 삼성 계열',
              impactDirection: 'benefit',
              evidence: '부분 문자열 하이잭 시도 1',
            },
            {
              companyName: 'TMS Holdings',
              ticker: 'FAKE1',
              role: '미검증 기업',
              impactDirection: 'benefit',
              evidence: 'MS 부분 문자열 하이잭 시도 2',
            },
            {
              companyName: '삼성물산',
              ticker: null,
              role: '티커 누락 미검증',
              impactDirection: 'benefit',
              evidence: '부분 문자열 하이잭 시도 3',
            },
            {
              companyName: '삼성물산',
              ticker: '005930',
              role: '정상 티커+타사명 하이잭',
              impactDirection: 'benefit',
              evidence: '이름-티커 불일치 하이잭 시도 4',
            },
            {
              companyName: '삼성전자',
              ticker: 'NASDAQ:005930',
              role: '잘못된 거래소 프리픽스',
              impactDirection: 'benefit',
              evidence: '거래소 불일치 시도 5',
            },
            {
              companyName: 'OpenAI',
              ticker: '비상장',
              role: '비상장 유발 주체',
              impactDirection: 'watch',
              evidence: '플레이스홀더 티커 정규화 대상',
            },
          ],
        },
      },
      resolver,
    );
    if (hijackOutcome.passed) {
      const rows = hijackOutcome.draft.researchPack?.comparisonTableDraft?.rows ?? [];
      tableSubstringHijackBlocked =
        rows.length === 2 &&
        rows[0]?.companyName === '삼성전자' &&
        rows[1]?.companyName === 'OpenAI' &&
        rows[1]?.ticker === null;
    }

    const badStyleOutcome = verifySecondOrderCandidate(
      basePassFixture.item,
      {
        ...basePassFixture.mockAiOutput,
        title: '델 마진 압박 — 진짜 이유를 짚어본다',
        secondOrderImpact: '기존 공식이 깨졌다. 결국 **7,400억 달러** 시장을 지켜보려고 한다.',
      },
      resolver,
      { strictEditorialGate: true },
    );
    strictStyleGateBlockedBadDraft =
      !badStyleOutcome.passed && badStyleOutcome.gate === 'editorial_style';
  }

  const toyota = resolver.resolveListedStock({
    ticker: '7203',
    market: 'GLOBAL',
    nameKo: '토요타',
    nameEn: 'Toyota Motor',
  });
  const tsmc = resolver.resolveListedStock({
    ticker: '2330',
    market: 'GLOBAL',
    nameKo: 'TSMC',
    nameEn: 'TSMC',
  });
  const asml = resolver.resolveListedStock({
    ticker: 'ASML.AS',
    market: 'GLOBAL',
    nameKo: 'ASML',
    nameEn: 'ASML Holding',
  });
  const sap = resolver.resolveListedStock({
    ticker: 'SAP.DE',
    market: 'GLOBAL',
    nameKo: 'SAP',
    nameEn: 'SAP SE',
  });
  const semco = resolver.resolveListedStock({
    ticker: '009150',
    market: 'KR',
    nameKo: '삼성전기',
    nameEn: 'Samsung Electro-Mechanics',
  });
  const adrFirstResolutionPassed =
    toyota?.tvSymbol === 'NYSE:TM' &&
    tsmc?.tvSymbol === 'NYSE:TSM' &&
    asml?.tvSymbol === 'NASDAQ:ASML' &&
    sap?.tvSymbol === 'NYSE:SAP' &&
    semco?.tvSymbol === 'KRX:009150';

  const dualEngineBLockPassed = (() => {
    const passingDrafts = summary.verifiedDrafts;
    if (passingDrafts.length === 0) return false;
    const allEngineBSafe = passingDrafts.every(
      (d) => !d.autoPublish && (d.editorialTrack === undefined || d.editorialTrack !== ('tools_faq' as unknown)),
    );
    const sampleDraft = passingDrafts[0]!;
    const rejectToolsFaq = !BriefingDraftPayloadSchema.safeParse({
      ...sampleDraft,
      editorialTrack: 'tools_faq',
    }).success;
    const rejectAutoPublish = !BriefingDraftPayloadSchema.safeParse({
      ...sampleDraft,
      autoPublish: true,
    }).success;
    const perspectivePreserved = resolveEditorialTrack('perspective', 'other') === 'perspective';
    const industryDefaulted = resolveEditorialTrack(null, 'semiconductor_ai') === 'industry';
    return (
      allEngineBSafe &&
      rejectToolsFaq &&
      rejectAutoPublish &&
      perspectivePreserved &&
      industryDefaulted
    );
  })();

  const dualEngineASchemaPassed = (() => {
    const validBody = '가'.repeat(600);
    const validEngineA = IngestEditorialDraftRequestSchema.safeParse({
      slug: 'engine-a-probe-2026',
      title: '2026년 해외주식 양도세 계산 기준 비교',
      bodyMarkdown: validBody,
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      autoPublish: true,
      asOfDate: '2026-12-25',
      canonicalKey: 'engine-a-probe-2026',
      officialSources: [
        { name: '국세청 안내', url: 'https://www.nts.go.kr/', asOf: '2026-12-25' },
      ],
    }).success;
    const badAsOfRejected = !IngestEditorialDraftRequestSchema.safeParse({
      slug: 'engine-a-bad-date',
      title: '2026년 해외주식 양도세 계산 기준 비교',
      bodyMarkdown: validBody,
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      autoPublish: true,
      asOfDate: '2026/12/25',
    }).success;
    const badSourceUrlRejected = !IngestEditorialDraftRequestSchema.safeParse({
      slug: 'engine-a-bad-source',
      title: '2026년 해외주식 양도세 계산 기준 비교',
      bodyMarkdown: validBody,
      sectorCode: 'other',
      editorialTrack: 'tools_faq',
      officialSources: [{ name: '잘못된 출처', url: 'javascript:alert(1)' }],
    }).success;
    return validEngineA && badAsOfRejected && badSourceUrlRejected;
  })();

  const extraChecks = [
    { id: 'adv-numeric-hallucination', ok: numericHallucinationBlocked },
    { id: 'adv-numeric-sign-flip', ok: numericSignFlipBlocked },
    { id: 'adv-unverified-table-row', ok: unverifiedTableRowStripped },
    { id: 'adv-table-substring-hijack', ok: tableSubstringHijackBlocked },
    { id: 'adv-adr-first-resolution', ok: adrFirstResolutionPassed },
    { id: 'adv-strict-style-gate', ok: strictStyleGateBlockedBadDraft },
    { id: 'adv-dual-engine-b-lock', ok: dualEngineBLockPassed },
    { id: 'adv-dual-engine-a-schema', ok: dualEngineASchemaPassed },
  ];
  for (const chk of extraChecks) {
    if (!chk.ok) failedCaseIds.push(chk.id);
  }

  const totalCases = fixtures.length + extraChecks.length;
  const passedCases = Math.max(0, totalCases - failedCaseIds.length);
  const accuracyPct = totalCases > 0 ? round2((passedCases / totalCases) * 100) : 0;

  return {
    totalCases,
    passedCases,
    accuracyPct,
    publicIsolationViolations,
    numericHallucinationBlocked,
    numericSignFlipBlocked,
    unverifiedTableRowStripped,
    tableSubstringHijackBlocked,
    adrFirstResolutionPassed,
    strictStyleGateBlockedBadDraft,
    failedCaseIds,
  };
}

export function runPrefilterBenchmarkEvaluation(): PrefilterBenchmarkMetrics {
  const result = runStage2Prefilter(
    PREFILTER_BENCHMARK_CORPUS.map((c) => c.item),
    { maxCandidates: Math.max(50, PREFILTER_BENCHMARK_CORPUS.length) },
  );
  const passedById = new Map(result.passed.map((p) => [p.item.id, p]));

  let truePositives = 0;
  let falsePositives = 0;
  let trueNegatives = 0;
  let falseNegatives = 0;
  let patternCheckedCount = 0;
  let patternMatchedCount = 0;
  const missedPositiveIds: string[] = [];
  const leakedNoiseIds: string[] = [];
  const patternMismatchIds: string[] = [];

  for (const c of PREFILTER_BENCHMARK_CORPUS) {
    const passed = passedById.get(c.item.id);
    const didPass = Boolean(passed);
    if (c.expectedPass && didPass) {
      truePositives += 1;
      if (c.expectedPattern) {
        patternCheckedCount += 1;
        if (passed?.triggerPattern === c.expectedPattern) {
          patternMatchedCount += 1;
        } else {
          patternMismatchIds.push(
            `${c.id}(expected=${c.expectedPattern},got=${passed?.triggerPattern ?? 'none'})`,
          );
        }
      }
    } else if (c.expectedPass && !didPass) {
      falseNegatives += 1;
      missedPositiveIds.push(c.id);
    } else if (!c.expectedPass && didPass) {
      falsePositives += 1;
      leakedNoiseIds.push(c.id);
    } else {
      trueNegatives += 1;
    }
  }

  const precisionPct =
    truePositives + falsePositives > 0
      ? round2((truePositives / (truePositives + falsePositives)) * 100)
      : 100;
  const recallPct =
    truePositives + falseNegatives > 0
      ? round2((truePositives / (truePositives + falseNegatives)) * 100)
      : 100;
  const f1Pct =
    precisionPct + recallPct > 0
      ? round2((2 * precisionPct * recallPct) / (precisionPct + recallPct))
      : 0;
  const patternAccuracyPct =
    patternCheckedCount > 0 ? round2((patternMatchedCount / patternCheckedCount) * 100) : 100;

  return {
    totalItems: PREFILTER_BENCHMARK_CORPUS.length,
    truePositives,
    falsePositives,
    trueNegatives,
    falseNegatives,
    precisionPct,
    recallPct,
    f1Pct,
    patternCheckedCount,
    patternMatchedCount,
    patternAccuracyPct,
    patternMismatchIds,
    missedPositiveIds,
    leakedNoiseIds,
  };
}

export function runEditorialStyleBenchmarkEvaluation(): EditorialStyleBenchmarkMetrics {
  const violationProbes = EDITORIAL_STYLE_PROBE_CORPUS.filter((c) => c.expectViolation);
  const cleanSamples = EDITORIAL_STYLE_PROBE_CORPUS.filter((c) => !c.expectViolation);

  let detectedViolationProbes = 0;
  const missedProbeIds: string[] = [];
  for (const probe of violationProbes) {
    const audit = auditEditorialStyle(probe.input);
    const matched = probe.expectedRuleId
      ? audit.violations.some((v) => v.ruleId === probe.expectedRuleId)
      : audit.violations.length > 0;
    if (matched) {
      detectedViolationProbes += 1;
    } else {
      missedProbeIds.push(probe.id);
    }
  }

  let falsePositives = 0;
  const falsePositiveSampleIds: string[] = [];
  for (const clean of cleanSamples) {
    const audit = auditEditorialStyle(clean.input);
    if (audit.violations.length > 0) {
      falsePositives += 1;
      falsePositiveSampleIds.push(
        `${clean.id}(${audit.violations.map((v) => v.ruleId).join(',')})`,
      );
    }
  }

  const sanitized = sanitizeEditorialTitle(
    "삼성전기, 애플 단가 거부 — MLCC·기판 '갑을 관계': 4.5:5.5 비교와 2018–2026",
  );
  const titleSanitizerPassed =
    sanitized.cleaned &&
    sanitized.text === '삼성전기, 애플 단가 거부 MLCC 기판 갑을 관계 4.5:5.5 비교와 2018-2026';

  const recallPct =
    violationProbes.length > 0
      ? round2((detectedViolationProbes / violationProbes.length) * 100)
      : 100;

  return {
    violationProbeCount: violationProbes.length,
    detectedViolationProbes,
    recallPct,
    cleanSampleCount: cleanSamples.length,
    falsePositives,
    missedProbeIds,
    falsePositiveSampleIds,
    titleSanitizerPassed,
  };
}

export interface EditLogMinerBenchmarkMetrics {
  probeCount: number;
  matchedCount: number;
  recallPct: number;
  falsePositives: number;
  missedIds: string[];
  falsePositiveIds: string[];
}

export function runEditLogMinerBenchmarkEvaluation(
  profile: EditorialTasteProfile,
): EditLogMinerBenchmarkMetrics {
  const probeProfile: EditorialTasteProfile = {
    ...profile,
    choiceLog: [],
  };
  const cleanState = createDefaultPipelineRsiState('2026-12-11');
  const existingRuleIds = new Set(profile.confirmedRules.map((r) => r.id));

  const positiveProbes = EDIT_LOG_MINER_PROBE_CORPUS.filter((p) => p.expectLexicalMatch);
  const negativeProbes = EDIT_LOG_MINER_PROBE_CORPUS.filter((p) => !p.expectLexicalMatch);

  let matchedCount = 0;
  const missedIds: string[] = [];
  const falsePositiveIds: string[] = [];

  for (const probe of positiveProbes) {
    const log: EditLogRecord = {
      id: `probe-${probe.id}`,
      slug: probe.id,
      title: probe.id,
      createdAt: '2026-12-11T00:00:00Z',
      diffs: [
        {
          field: probe.field,
          label: probe.label,
          before: probe.before,
          after: probe.after,
        },
      ],
    };
    const mined = extractCandidatesFromEditLogs([log], probeProfile, cleanState);
    const choice = mined.choiceCandidates[0];
    const hyp = mined.hypothesisCandidates[0];
    const patternOk = probe.expectedPatternKey
      ? choice?.patternKey === probe.expectedPatternKey
      : Boolean(choice && !choice.patternKey.startsWith('direct_edit_'));
    const ruleOk =
      !probe.expectedRuleId ||
      !existingRuleIds.has(probe.expectedRuleId) ||
      hyp?.matchedRuleId === probe.expectedRuleId;
    if (patternOk && ruleOk) {
      matchedCount += 1;
    } else {
      missedIds.push(
        `${probe.id}(pattern=${choice?.patternKey ?? 'none'},rule=${hyp?.matchedRuleId ?? 'none'})`,
      );
    }
  }

  for (const probe of negativeProbes) {
    const log: EditLogRecord = {
      id: `probe-${probe.id}`,
      slug: probe.id,
      title: probe.id,
      createdAt: '2026-12-11T00:00:00Z',
      diffs: [
        {
          field: probe.field,
          label: probe.label,
          before: probe.before,
          after: probe.after,
        },
      ],
    };
    const mined = extractCandidatesFromEditLogs([log], probeProfile, cleanState);
    const choice = mined.choiceCandidates[0];
    if (
      (choice && !choice.patternKey.startsWith('direct_edit_')) ||
      mined.hypothesisCandidates.length > 0
    ) {
      falsePositiveIds.push(`${probe.id}(${choice?.patternKey ?? 'hyp'})`);
    }
  }

  const recallPct =
    positiveProbes.length > 0 ? round2((matchedCount / positiveProbes.length) * 100) : 100;

  return {
    probeCount: positiveProbes.length,
    matchedCount,
    recallPct,
    falsePositives: falsePositiveIds.length,
    missedIds,
    falsePositiveIds,
  };
}
