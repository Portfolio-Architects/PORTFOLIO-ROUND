import fs from 'node:fs';
import path from 'node:path';
import type {
  AdsenseMaturationAssessment,
  AdsenseMaturationGate,
  AdsenseMaturationState,
  EngineeringGuardSnapshot,
  GrowthLaggingBreakdown,
  GrowthLeadingBreakdown,
  ProdGrowthProbeResult,
} from './types.js';

export const DEFAULT_BASELINE_DATE = '2026-12-20';
export const DEFAULT_BASELINE_PUBLISHED_COUNT = 25;
export const DEFAULT_TARGET_REVIEW_WINDOW = '2027-01-05..2027-01-12';

const GATE_GOOGLE_INDEXED_TARGET = 20;
const GATE_CADENCE_NEW_ARTICLES_TARGET = 4;
const GATE_CADENCE_DISTINCT_DAYS_TARGET = 3;
const GATE_TRACTION_GSC_IMPRESSIONS_TARGET = 100;
const GATE_TRACTION_GA4_KR_USERS_TARGET = 20;

export interface MaturationUpdatePatch {
  indexedUrls?: number;
  gscBatch?: string;
  naverSubmitted?: boolean;
  shareNote?: string;
  aboutUpdated?: boolean;
  sourcesFilled?: boolean;
  nowDate?: string;
}

export function getMaturationStatePath(repoRoot: string): string {
  return path.join(repoRoot, 'editorial', 'growth-reports', 'maturation-state.json');
}

export function createDefaultMaturationState(): AdsenseMaturationState {
  return {
    schemaVersion: 1,
    baselineDate: DEFAULT_BASELINE_DATE,
    baselinePublishedCount: DEFAULT_BASELINE_PUBLISHED_COUNT,
    targetReviewWindow: DEFAULT_TARGET_REVIEW_WINDOW,
    siteQueryIndexedUrls: 0,
    siteQueryCheckedAt: null,
    gscSubmittedBatches: [],
    naverSubmittedAt: null,
    naturalShareLogs: [],
    trustAudit: {
      aboutUpdated: false,
      missingSourceUrlsFilled: false,
    },
  };
}

function sanitizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

export function loadMaturationState(repoRoot: string): AdsenseMaturationState {
  const defaults = createDefaultMaturationState();
  const statePath = getMaturationStatePath(repoRoot);
  if (!fs.existsSync(statePath)) return defaults;

  try {
    const raw = JSON.parse(fs.readFileSync(statePath, 'utf-8')) as Record<string, unknown>;
    const rawTrust =
      raw.trustAudit && typeof raw.trustAudit === 'object'
        ? (raw.trustAudit as Record<string, unknown>)
        : {};
    const baselinePublishedCount =
      typeof raw.baselinePublishedCount === 'number' &&
      Number.isFinite(raw.baselinePublishedCount) &&
      raw.baselinePublishedCount >= 0
        ? Math.floor(raw.baselinePublishedCount)
        : defaults.baselinePublishedCount;
    const siteQueryIndexedUrls =
      typeof raw.siteQueryIndexedUrls === 'number' &&
      Number.isFinite(raw.siteQueryIndexedUrls) &&
      raw.siteQueryIndexedUrls >= 0
        ? Math.floor(raw.siteQueryIndexedUrls)
        : defaults.siteQueryIndexedUrls;

    return {
      schemaVersion: 1,
      baselineDate:
        typeof raw.baselineDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.baselineDate.trim())
          ? raw.baselineDate.trim()
          : defaults.baselineDate,
      baselinePublishedCount,
      targetReviewWindow:
        typeof raw.targetReviewWindow === 'string' && raw.targetReviewWindow.trim().length > 0
          ? raw.targetReviewWindow.trim()
          : defaults.targetReviewWindow,
      siteQueryIndexedUrls,
      siteQueryCheckedAt:
        typeof raw.siteQueryCheckedAt === 'string' && raw.siteQueryCheckedAt.trim().length > 0
          ? raw.siteQueryCheckedAt.trim()
          : null,
      gscSubmittedBatches: sanitizeStringArray(raw.gscSubmittedBatches),
      naverSubmittedAt:
        typeof raw.naverSubmittedAt === 'string' && raw.naverSubmittedAt.trim().length > 0
          ? raw.naverSubmittedAt.trim()
          : null,
      naturalShareLogs: sanitizeStringArray(raw.naturalShareLogs),
      trustAudit: {
        aboutUpdated: Boolean(rawTrust.aboutUpdated),
        missingSourceUrlsFilled: Boolean(rawTrust.missingSourceUrlsFilled),
      },
    };
  } catch {
    return defaults;
  }
}

export function saveMaturationState(
  repoRoot: string,
  state: AdsenseMaturationState,
): string {
  const statePath = getMaturationStatePath(repoRoot);
  fs.mkdirSync(path.dirname(statePath), { recursive: true });
  fs.writeFileSync(statePath, `${JSON.stringify(state, null, 2)}\n`, 'utf-8');
  return statePath;
}

export function recordMaturationUpdate(
  repoRoot: string,
  patch: MaturationUpdatePatch,
): { statePath: string; state: AdsenseMaturationState } {
  const state = loadMaturationState(repoRoot);
  const today =
    patch.nowDate && /^\d{4}-\d{2}-\d{2}$/.test(patch.nowDate.trim())
      ? patch.nowDate.trim()
      : new Date().toISOString().slice(0, 10);

  if (patch.indexedUrls !== undefined) {
    if (!Number.isInteger(patch.indexedUrls) || patch.indexedUrls < 0 || patch.indexedUrls > 10_000) {
      throw new Error(`Invalid indexedUrls value "${String(patch.indexedUrls)}" (expected integer 0..10000).`);
    }
    state.siteQueryIndexedUrls = patch.indexedUrls;
    state.siteQueryCheckedAt = today;
  }

  if (patch.gscBatch !== undefined) {
    const label = patch.gscBatch.trim();
    if (!label) {
      throw new Error('gscBatch label cannot be empty.');
    }
    const entry = `${today}: ${label}`;
    if (!state.gscSubmittedBatches.includes(entry)) {
      state.gscSubmittedBatches.push(entry);
    }
  }

  if (patch.naverSubmitted) {
    state.naverSubmittedAt = today;
  }

  if (patch.shareNote !== undefined) {
    const note = patch.shareNote.trim();
    if (!note) {
      throw new Error('shareNote cannot be empty.');
    }
    const entry = `${today}: ${note}`;
    if (!state.naturalShareLogs.includes(entry)) {
      state.naturalShareLogs.push(entry);
    }
  }

  if (patch.aboutUpdated) {
    state.trustAudit.aboutUpdated = true;
  }

  if (patch.sourcesFilled) {
    state.trustAudit.missingSourceUrlsFilled = true;
  }

  const statePath = saveMaturationState(repoRoot, state);
  return { statePath, state };
}

export function extractPublishedDatePart(publishedAt: string | null): string | null {
  if (!publishedAt) return null;
  const trimmed = publishedAt.trim();
  if (!/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return null;
  if (!Number.isFinite(Date.parse(trimmed))) return null;
  return trimmed.slice(0, 10);
}

export function evaluateAdsenseMaturation(input: {
  state: AdsenseMaturationState;
  leading: GrowthLeadingBreakdown;
  lagging: GrowthLaggingBreakdown;
  engineeringGuard: EngineeringGuardSnapshot;
  prodProbe: ProdGrowthProbeResult;
}): AdsenseMaturationAssessment {
  const { state, leading, lagging, engineeringGuard, prodProbe } = input;

  // Gate 1: Google indexed URLs >= 20 (site: query or active GSC pages)
  const activeGscPages = lagging.rawKpis.activeGscPages;
  const effectiveIndexedUrls = Math.max(state.siteQueryIndexedUrls, activeGscPages ?? 0);
  const gateIndexedPassed = effectiveIndexedUrls >= GATE_GOOGLE_INDEXED_TARGET;

  // Gate 2: Sustained publishing cadence (total >= baseline + 4, >= 4 post-baseline articles across >= 3 dates)
  const targetTotalPublished = state.baselinePublishedCount + GATE_CADENCE_NEW_ARTICLES_TARGET;
  const postBaselineDates: string[] = [];
  for (const audit of prodProbe.publishedAudits) {
    if (!audit.ok) continue;
    const datePart = extractPublishedDatePart(audit.publishedAt);
    if (datePart && datePart > state.baselineDate) {
      postBaselineDates.push(datePart);
    }
  }
  const postBaselineCount = postBaselineDates.length;
  const distinctPostBaselineDays = new Set(postBaselineDates).size;
  const gateCadencePassed =
    leading.publishedCount >= targetTotalPublished &&
    postBaselineCount >= GATE_CADENCE_NEW_ARTICLES_TARGET &&
    distinctPostBaselineDays >= GATE_CADENCE_DISTINCT_DAYS_TARGET;

  // Gate 3: Trust signals & Layer 1 = 100 + engineering guard + /about core tools + filled source URLs
  const gateTrustPassed =
    leading.totalScore === 100 &&
    engineeringGuard.passed &&
    prodProbe.aboutCoversCoreTools &&
    state.trustAudit.missingSourceUrlsFilled;

  // Gate 4: Early organic traction (GSC 28d impressions >= 100 AND GA4 Korea users >= 20)
  const gscImpressions = lagging.rawKpis.gscImpressions;
  const ga4KoreaUsers = lagging.rawKpis.ga4KoreaUsers;
  const gateTractionPassed =
    gscImpressions !== null &&
    gscImpressions >= GATE_TRACTION_GSC_IMPRESSIONS_TARGET &&
    ga4KoreaUsers !== null &&
    ga4KoreaUsers >= GATE_TRACTION_GA4_KR_USERS_TARGET;

  const gates: AdsenseMaturationGate[] = [
    {
      id: 'gate_google_indexed',
      label: '구글 색인 확보',
      passed: gateIndexedPassed,
      current: `site: ${state.siteQueryIndexedUrls}개 / GSC 노출 ${activeGscPages ?? 'N/A'}개 (유효 ${effectiveIndexedUrls}개)`,
      target: `${GATE_GOOGLE_INDEXED_TARGET}개 이상`,
    },
    {
      id: 'gate_sustained_cadence',
      label: '지속 발행 리듬',
      passed: gateCadencePassed,
      current: `발행 ${leading.publishedCount}편 (기준일 이후 ${postBaselineCount}편, ${distinctPostBaselineDays}일 분산)`,
      target: `${targetTotalPublished}편 이상, 기준일(${state.baselineDate}) 이후 ${GATE_CADENCE_NEW_ARTICLES_TARGET}편+ 및 ${GATE_CADENCE_DISTINCT_DAYS_TARGET}일 이상 분산`,
    },
    {
      id: 'gate_trust_and_layer1',
      label: '신뢰 신호와 Layer 1 만점',
      passed: gateTrustPassed,
      current: `Layer1 ${leading.totalScore}/100, eng ${engineeringGuard.passed ? 'PASS' : 'FAIL'}, /about 도구 ${prodProbe.aboutCoversCoreTools ? 'PASS' : 'FAIL'}, 출처 보강 ${state.trustAudit.missingSourceUrlsFilled ? 'PASS' : 'FAIL'}`,
      target: 'Layer1 100점 + eng PASS + /about 핵심 도구 반영 + 누락 출처 0건',
    },
    {
      id: 'gate_early_traction',
      label: '초기 검색 노출과 실유저',
      passed: gateTractionPassed,
      current: `GSC 28일 노출 ${gscImpressions ?? 'N/A'}건, GA4 한국 유저 ${ga4KoreaUsers ?? 'N/A'}명`,
      target: `GSC 노출 ${GATE_TRACTION_GSC_IMPRESSIONS_TARGET}건 이상 + GA4 한국 유저 ${GATE_TRACTION_GA4_KR_USERS_TARGET}명 이상`,
    },
  ];

  const passedCount = gates.filter((g) => g.passed).length;
  return {
    verdict: passedCount === 4 ? 'GO' : 'NO-GO',
    passedCount,
    totalCount: 4,
    targetReviewWindow: state.targetReviewWindow,
    gates,
    state,
  };
}
