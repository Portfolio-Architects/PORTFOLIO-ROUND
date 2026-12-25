import type {
  DividendTaxInput,
  DividendTaxResult,
  NhisStatus,
} from './dividend-tax.js';

export const MAX_INCOME_INPUT_KRW = 10_000_000_000;

export const NHIS_STATUS_LABELS: Record<NhisStatus, string> = {
  employee: '직장가입자',
  dependent: '피부양자',
  local: '지역가입자',
};

export function clampKrw(value: unknown, fallback = 0): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num <= 0) return fallback;
  return Math.min(MAX_INCOME_INPUT_KRW, Math.round(num));
}

export function normalizeNhisStatus(raw: unknown): NhisStatus {
  if (raw === 'dependent' || raw === 'local' || raw === 'employee') return raw;
  return 'employee';
}

export function normalizeDividendTaxInput(
  raw?: Partial<DividendTaxInput> | null,
): DividendTaxInput {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    krDividendKrw: clampKrw(src.krDividendKrw, 0),
    usDividendKrw: clampKrw(src.usDividendKrw, 0),
    interestKrw: clampKrw(src.interestKrw, 0),
    krDividendIsGrossUpEligible: src.krDividendIsGrossUpEligible !== false,
    otherTaxableIncomeKrw: clampKrw(src.otherTaxableIncomeKrw, 0),
    nhisStatus: normalizeNhisStatus(src.nhisStatus),
    otherNonSalaryIncomeKrw: clampKrw(src.otherNonSalaryIncomeKrw, 0),
    highPropertyDependent: src.highPropertyDependent === true,
  };
}

function parseManParam(raw: string | null): number | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^(?:\d{1,7}|\d{1,3}(?:,\d{3})+)$/.test(trimmed)) return undefined;
  const num = Number(trimmed.replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return undefined;
  return Math.min(MAX_INCOME_INPUT_KRW, Math.round(num * 10_000));
}

/**
 * Parses safe URL search params (`?kr=1500&us=1200&int=300&other=5400&ins=employee&gu=1&ns=0&hp=0`)
 * where currency values are expressed in 만 원 (10,000 KRW) for compact share links.
 */
export function parseDividendTaxQuery(
  searchParams: URLSearchParams,
): Partial<DividendTaxInput> | null {
  if (!searchParams) return null;
  const kr = parseManParam(searchParams.get('kr'));
  const us = parseManParam(searchParams.get('us'));
  const interest = parseManParam(searchParams.get('int'));
  const other = parseManParam(searchParams.get('other'));
  const ns = parseManParam(searchParams.get('ns'));
  const insRaw = searchParams.get('ins');
  const guRaw = searchParams.get('gu');
  const hpRaw = searchParams.get('hp');

  const hasAny =
    kr !== undefined ||
    us !== undefined ||
    interest !== undefined ||
    other !== undefined ||
    ns !== undefined ||
    insRaw === 'employee' ||
    insRaw === 'dependent' ||
    insRaw === 'local';

  if (!hasAny) return null;

  return {
    ...(kr !== undefined ? { krDividendKrw: kr } : {}),
    ...(us !== undefined ? { usDividendKrw: us } : {}),
    ...(interest !== undefined ? { interestKrw: interest } : {}),
    ...(other !== undefined ? { otherTaxableIncomeKrw: other } : {}),
    ...(ns !== undefined ? { otherNonSalaryIncomeKrw: ns } : {}),
    ...(insRaw === 'employee' || insRaw === 'dependent' || insRaw === 'local'
      ? { nhisStatus: insRaw }
      : {}),
    ...(guRaw === '0' ? { krDividendIsGrossUpEligible: false } : {}),
    ...(hpRaw === '1' ? { highPropertyDependent: true } : {}),
  };
}

export function buildDividendTaxPresetUrl(origin: string, input: DividendTaxInput): string {
  const safeOrigin = origin.replace(/\/+$/, '');
  const norm = normalizeDividendTaxInput(input);
  const params = new URLSearchParams();
  params.set('kr', String(Math.round(norm.krDividendKrw / 10_000)));
  params.set('us', String(Math.round(norm.usDividendKrw / 10_000)));
  params.set('int', String(Math.round(norm.interestKrw / 10_000)));
  params.set('other', String(Math.round(norm.otherTaxableIncomeKrw / 10_000)));
  params.set('ins', norm.nhisStatus);
  if (!norm.krDividendIsGrossUpEligible) params.set('gu', '0');
  if (norm.otherNonSalaryIncomeKrw > 0) params.set('ns', String(Math.round(norm.otherNonSalaryIncomeKrw / 10_000)));
  if (norm.nhisStatus === 'dependent' && norm.highPropertyDependent) params.set('hp', '1');
  return `${safeOrigin}/tools/dividend-tax?${params.toString()}`;
}

export interface DividendTaxShareSummary {
  kind: 'dividend_tax';
  nhisStatus: NhisStatus;
  comprehensiveTaxTriggered: boolean;
  crossed10mCliff: boolean;
  losesDependentStatus: boolean;
  effectiveTaxRatePct: number;
  effectiveTotalBurdenPct: number;
  recommendedHighDivSeparate: boolean;
}

function clampTenths(val: number, maxTenths: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.min(maxTenths, Math.max(0, Math.round(val * 10)));
}

function parseStrictTenths(raw: string | null, maxTenths: number): number | null {
  if (!raw || !/^\d{1,4}$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > maxTenths) return null;
  return Number((parsed / 10).toFixed(1));
}

function sanitizeShareOrigin(origin: string): string {
  try {
    const parsed = new URL(origin.trim());
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password) {
      return parsed.origin;
    }
  } catch { /* fall back */ }
  return 'https://roundfolio.net';
}

export function buildDividendTaxShareUrl(origin: string, result: DividendTaxResult): string {
  const sp = new URLSearchParams({
    sh: '1',
    ins: normalizeNhisStatus(result.input.nhisStatus),
    ct: result.comprehensiveTaxTriggered ? '1' : '0',
    cl: result.nhisImpact.crossed10mCliff ? '1' : '0',
    ld: result.nhisImpact.losesDependentStatus ? '1' : '0',
    tr: String(clampTenths(result.effectiveTaxRatePct, 600)),
    br: String(clampTenths(result.effectiveTotalBurdenPct, 800)),
    hd: result.highDividendComparison.applicable && result.highDividendComparison.recommendedMode === 'high_dividend_separate' ? '1' : '0',
  });
  return `${sanitizeShareOrigin(origin)}/tools/dividend-tax?${sp.toString()}`;
}

export function parseDividendTaxShare(searchParams: URLSearchParams | null | undefined): DividendTaxShareSummary | null {
  if (!searchParams || searchParams.get('sh') !== '1') return null;
  const ins = searchParams.get('b_ins') ?? searchParams.get('ins');
  const ct = searchParams.get('ct');
  const cl = searchParams.get('cl');
  const ld = searchParams.get('ld');
  const hd = searchParams.get('hd');
  const tr = parseStrictTenths(searchParams.get('tr'), 600);
  const br = parseStrictTenths(searchParams.get('br'), 800);
  if ((ins !== 'employee' && ins !== 'dependent' && ins !== 'local') || (ct !== '0' && ct !== '1') || (cl !== '0' && cl !== '1') || (ld !== '0' && ld !== '1') || (hd !== '0' && hd !== '1') || tr === null || br === null) {
    return null;
  }
  return {
    kind: 'dividend_tax',
    nhisStatus: ins,
    comprehensiveTaxTriggered: ct === '1',
    crossed10mCliff: cl === '1',
    losesDependentStatus: ld === '1',
    effectiveTaxRatePct: tr,
    effectiveTotalBurdenPct: br,
    recommendedHighDivSeparate: hd === '1',
  };
}

export function buildDividendTaxShareText(
  result: DividendTaxResult,
  shareUrl: string,
  options?: { includeUrl?: boolean },
): string {
  const statusLabel = NHIS_STATUS_LABELS[result.nhisImpact.status];
  const taxLine = result.comprehensiveTaxTriggered ? '금융소득종합과세 대상' : '분리과세 종결 구간';
  const nhisLine = result.nhisImpact.losesDependentStatus
    ? '건보 피부양자 탈락 위험'
    : result.nhisImpact.crossed10mCliff
      ? '건보료 금융소득 합산 구간'
      : '건보료 미반영 구간';
  const lines = [
    `[라운드 배당소득세 건보료 계산기] ${statusLabel} 점검 결과`,
    `실효 총부담률 ${result.effectiveTotalBurdenPct.toFixed(1)}% (세금 ${result.effectiveTaxRatePct.toFixed(1)}%)`,
    `판정: ${taxLine}, ${nhisLine}`,
  ];
  if (result.highDividendComparison.applicable && result.highDividendComparison.recommendedMode === 'high_dividend_separate') {
    lines.push('2026 고배당 분리과세 특례 유리');
  }
  if (options?.includeUrl !== false) lines.push(`직접 계산해 보기: ${shareUrl}`);
  return lines.join('\n');
}

export function buildDividendTaxShareOgMeta(origin: string, share: DividendTaxShareSummary) {
  const statusLabel = NHIS_STATUS_LABELS[share.nhisStatus];
  const taxSummary = share.comprehensiveTaxTriggered ? '금융소득종합과세 대상' : '분리과세 종결';
  const nhisSummary = share.losesDependentStatus ? '피부양자 탈락 주의' : share.crossed10mCliff ? '건보료 합산 구간' : '건보료 미반영';
  const sp = new URLSearchParams({
    sh: '1', ins: share.nhisStatus, ct: share.comprehensiveTaxTriggered ? '1' : '0',
    cl: share.crossed10mCliff ? '1' : '0', ld: share.losesDependentStatus ? '1' : '0',
    tr: String(clampTenths(share.effectiveTaxRatePct, 600)),
    br: String(clampTenths(share.effectiveTotalBurdenPct, 800)),
    hd: share.recommendedHighDivSeparate ? '1' : '0',
  });
  return {
    ogTitle: `${statusLabel} 배당 건보료 실효 부담률 ${share.effectiveTotalBurdenPct.toFixed(1)}% | 라운드`,
    ogDescription: `${taxSummary}, ${nhisSummary}. 실제 배당금과 연봉 노출 없이 내 실효 세율과 건보료 부담을 비교해 보세요.`,
    ogImage: '/og/tools-dividend-tax.png',
    ogUrl: `${sanitizeShareOrigin(origin)}/tools/dividend-tax?${sp.toString()}`,
    ogImageAlt: `${statusLabel} 배당소득세 건보료 점검 결과`,
  };
}
