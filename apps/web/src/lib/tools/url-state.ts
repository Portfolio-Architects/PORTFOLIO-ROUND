import { cleanShareOrigin } from '../share/share-codec-core.js';
import type { DividendTaxInput, DividendTaxResult } from './dividend-tax.js';
import { NHIS_STATUS_LABELS, normalizeDividendTaxInput } from './dividend-tax-share.js';
import { formatKrwKorean } from './format-krw.js';
import type { ShareCardPayload } from './share-card-canvas.js';
import type {
  AccountPresetId,
  AccountStrategyCode,
  SalaryBracket,
  WithdrawalMode,
} from './tax-saving-accounts.js';
import type { ReverseLimitMode, ToolGrade } from './us-stock-tax.js';
import type { UsStockReverseIntent, UsStockTaxMode } from './tool-deeplink-presets.js';

export type QueryParamValue = string | number | boolean | null | undefined;

export function parseBoundedInt(
  raw: string | null,
  min: number,
  max: number,
): number | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^(?:\d{1,7}|\d{1,3}(?:,\d{3})+)$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed.replace(/,/g, ''));
  if (!Number.isFinite(parsed)) return undefined;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

export function parseBoundedFloat(
  raw: string | null,
  min: number,
  max: number,
  decimals = 1,
): number | undefined {
  if (raw === null) return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !/^\d{1,6}(?:\.\d{1,2})?$/.test(trimmed)) return undefined;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  const factor = 10 ** decimals;
  const clamped = Math.min(max, Math.max(min, parsed));
  return Math.round(clamped * factor) / factor;
}

export function parseBoolFlag(raw: string | null): boolean | undefined {
  if (raw === '1') return true;
  if (raw === '0') return false;
  return undefined;
}

export function parseEnumParam<T extends string>(
  raw: string | null,
  allowed: readonly T[],
): T | undefined {
  if (!raw) return undefined;
  return (allowed as readonly string[]).includes(raw) ? (raw as T) : undefined;
}

const META_TRACKING_KEY_RE =
  /^(?:logging_media_(?:author_)?id|ranking_info_token|xmt|slof|fbclid|igsh(?:id)?)$/i;
const SOCIAL_TRACKING_KEY_RE =
  /^(?:logging_media_(?:author_)?id|ranking_info_token|xmt|slof|fbclid|igsh(?:id)?|utm_(?:source|medium|campaign|content|term))$/i;

export interface StripSocialTrackingOptions {
  keepUtm?: boolean;
}

/**
 * Removes noisy Meta/Threads/social/UTM tracking query params while preserving all
 * calculator state parameters (`gain`, `loss`, `tlh`, `mode`, `salary`, `sh`, etc.).
 */
export function stripSocialTrackingParams(
  urlOrParams: URLSearchParams,
  options?: StripSocialTrackingOptions,
): URLSearchParams;
export function stripSocialTrackingParams(
  urlOrParams: URL,
  options?: StripSocialTrackingOptions,
): URL;
export function stripSocialTrackingParams(
  urlOrParams: string,
  options?: StripSocialTrackingOptions,
): string;
export function stripSocialTrackingParams(
  urlOrParams: string | URL | URLSearchParams,
  options?: StripSocialTrackingOptions,
): string | URL | URLSearchParams {
  const re = options?.keepUtm ? META_TRACKING_KEY_RE : SOCIAL_TRACKING_KEY_RE;
  if (urlOrParams instanceof URLSearchParams) {
    const clean = new URLSearchParams();
    for (const [k, v] of urlOrParams.entries()) {
      if (!re.test(k)) clean.append(k, v);
    }
    return clean;
  }
  if (urlOrParams instanceof URL) {
    const clean = new URL(urlOrParams.href);
    for (const k of [...clean.searchParams.keys()]) {
      if (re.test(k)) clean.searchParams.delete(k);
    }
    return clean;
  }
  const trimmed = urlOrParams.trim();
  if (!trimmed) return trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return stripSocialTrackingParams(new URL(trimmed), options).toString();
    } catch {
      return trimmed;
    }
  }
  if (trimmed.startsWith('/')) {
    try {
      const parsed = stripSocialTrackingParams(new URL(trimmed, 'https://roundfolio.net'), options);
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return trimmed;
    }
  }
  const hasLeadingQ = trimmed.startsWith('?');
  const cleaned = stripSocialTrackingParams(new URLSearchParams(trimmed), options).toString();
  return cleaned ? (hasLeadingQ ? `?${cleaned}` : cleaned) : '';
}

/**
 * Strips Meta/Threads tracking junk from the browser address bar via `history.replaceState`
 * after GA4 bootstrap captures `landing_source` (preserves `utm_*` by default for async gtag).
 */
export function cleanBrowserTrackingParams(options?: StripSocialTrackingOptions): boolean {
  if (
    typeof window === 'undefined' ||
    !window.location.search ||
    typeof window.history?.replaceState !== 'function'
  ) {
    return false;
  }
  const re = options?.keepUtm === false ? SOCIAL_TRACKING_KEY_RE : META_TRACKING_KEY_RE;
  const sp = new URLSearchParams(window.location.search);
  let stripped = false;
  for (const k of [...sp.keys()]) {
    if (re.test(k)) {
      sp.delete(k);
      stripped = true;
    }
  }
  if (!stripped) return false;
  const qs = sp.toString();
  window.history.replaceState(null, '', `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`);
  return true;
}

/**
 * Builds a condition-preserving share URL (`?key=val&...&sh=1`) using a safe HTTP(S) origin.
 */
export function buildConditionShareUrl(
  origin: string,
  pathname: string,
  entries: ReadonlyArray<readonly [string, QueryParamValue]>,
): string {
  const safeOrigin = cleanShareOrigin(origin);
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const sp = new URLSearchParams();
  for (const [key, value] of entries) {
    if (value === undefined || value === null || value === '' || SOCIAL_TRACKING_KEY_RE.test(key)) continue;
    if (typeof value === 'boolean') {
      sp.set(key, value ? '1' : '0');
    } else if (typeof value === 'number') {
      if (!Number.isFinite(value)) continue;
      sp.set(key, String(value === 0 ? 0 : value));
    } else {
      sp.set(key, value);
    }
  }
  sp.set('sh', '1');
  return `${safeOrigin}${cleanPath}?${sp.toString()}`;
}

function stripShareMarkdown(text: string): string {
  return text.replace(/\*\*|==/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * Formats a concise 2–3 line SNS/Threads-ready result summary (key number upfront,
 * zero raw markdown `**`/`==`, bare `roundfolio.net` link on the final line).
 */
export function buildShareSummary(params: {
  headline: string;
  detail?: string;
  conditionUrl?: string;
  includeUrl?: boolean;
}): string {
  const lines = [stripShareMarkdown(params.headline)];
  const detail = params.detail ? stripShareMarkdown(params.detail) : '';
  if (detail) lines.push(detail);
  const url = params.conditionUrl?.trim();
  if (params.includeUrl !== false && url) {
    lines.push(url);
  }
  return lines.join('\n');
}

/* -------------------------------------------------------------------------- */
/* 1. /tools/us-stock-tax condition URL + Threads/SNS summary                 */
/* -------------------------------------------------------------------------- */

export interface UsStockTaxConditionState {
  mode?: UsStockTaxMode;
  gainMan: number;
  lossMan: number;
  tlh: boolean;
  split: boolean;
  gift: boolean;
  limitMode?: ReverseLimitMode;
  reverseIntent?: UsStockReverseIntent;
  realizedMan?: number;
  buyPriceUsd?: number;
  currentPriceUsd?: number;
}

export function buildUsStockTaxConditionUrl(
  origin: string,
  state: UsStockTaxConditionState,
): string {
  if (state.mode === 'reverse') {
    return buildConditionShareUrl(origin, '/tools/us-stock-tax', [
      ['mode', 'reverse'],
      ['limit', state.limitMode ?? 'basic_250m'],
      ['intent', state.reverseIntent ?? 'profit_cap'],
      ['realized', Math.max(0, Math.round(state.realizedMan ?? 0))],
      ['buy', state.buyPriceUsd],
      ['cur', state.currentPriceUsd],
    ]);
  }
  return buildConditionShareUrl(origin, '/tools/us-stock-tax', [
    ['gain', Math.max(0, Math.round(state.gainMan))],
    ['loss', Math.max(0, Math.round(state.lossMan))],
    ['tlh', state.tlh],
    ['split', state.split],
    ['gift', state.gift],
  ]);
}

export function buildUsStockTaxConditionSummary(params: {
  gainMan: number;
  lossMan: number;
  naiveTaxKrw: number;
  finalTaxKrw: number;
  taxSavedKrw: number;
  defenseRatePct: number;
  strategyLabel: string;
  conditionUrl: string;
  includeUrl?: boolean;
}): string {
  return buildShareSummary({
    headline: `해외주식 예상 양도세 ${formatKrwKorean(params.finalTaxKrw)} (기존 ${formatKrwKorean(params.naiveTaxKrw)} 대비 ${formatKrwKorean(params.taxSavedKrw)} 절감, 방어율 ${params.defenseRatePct}%)`,
    detail: `수익 ${params.gainMan.toLocaleString('ko-KR')}만 원, 손실 ${params.lossMan.toLocaleString('ko-KR')}만 원 기준 (${params.strategyLabel})`,
    conditionUrl: params.conditionUrl,
    includeUrl: params.includeUrl,
  });
}

export function buildUsStockTaxConditionShareConfig(params: {
  origin: string;
  gainMan: number;
  lossMan: number;
  tlh: boolean;
  split: boolean;
  gift: boolean;
  naiveTaxKrw: number;
  finalTaxKrw: number;
  taxSavedKrw: number;
  defenseRatePct: number;
  strategyLabel: string;
}) {
  const conditionUrl = buildUsStockTaxConditionUrl(params.origin, {
    gainMan: params.gainMan,
    lossMan: params.lossMan,
    tlh: params.tlh,
    split: params.split,
    gift: params.gift,
  });
  return {
    conditionUrl,
    summaryTitle: `해외주식 예상 양도세 ${formatKrwKorean(params.finalTaxKrw)} | 라운드`,
    summaryText: buildUsStockTaxConditionSummary({
      gainMan: params.gainMan,
      lossMan: params.lossMan,
      naiveTaxKrw: params.naiveTaxKrw,
      finalTaxKrw: params.finalTaxKrw,
      taxSavedKrw: params.taxSavedKrw,
      defenseRatePct: params.defenseRatePct,
      strategyLabel: params.strategyLabel,
      conditionUrl,
    }),
    pngFilename: `round-us-stock-tax-${params.gainMan}m.png`,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. /tools/tax-saving-accounts condition URL + Threads/SNS summary          */
/* -------------------------------------------------------------------------- */

export interface TaxSavingAccountsConditionState {
  preset?: AccountPresetId | null;
  bracket: SalaryBracket;
  monthlyMan: number;
  years: number;
  strategy: AccountStrategyCode;
  withdraw: WithdrawalMode;
}

export function buildTaxSavingAccountsConditionUrl(
  origin: string,
  state: TaxSavingAccountsConditionState,
): string {
  return buildConditionShareUrl(origin, '/tools/tax-saving-accounts', [
    ['preset', state.preset ?? undefined],
    ['bracket', state.bracket],
    ['monthly', Math.min(500, Math.max(10, Math.round(state.monthlyMan)))],
    ['years', Math.min(30, Math.max(3, Math.round(state.years)))],
    ['strategy', state.strategy],
    ['withdraw', state.withdraw],
  ]);
}

export function buildTaxSavingAccountsConditionSummary(params: {
  presetLabel: string;
  bracketLabel: string;
  monthlyMan: number;
  years: number;
  strategyLabel: string;
  selectedNetKrw: number;
  directNetKrw: number;
  diffKrw: number;
  conditionUrl: string;
  includeUrl?: boolean;
}): string {
  const diffText =
    params.diffKrw >= 0
      ? `+${formatKrwKorean(params.diffKrw)}`
      : `-${formatKrwKorean(Math.abs(params.diffKrw))}`;
  return buildShareSummary({
    headline: `${params.strategyLabel} 세후 ${formatKrwKorean(params.selectedNetKrw)} (미국 직투 ${formatKrwKorean(params.directNetKrw)} 대비 ${diffText})`,
    detail: `${params.presetLabel}, 총급여 ${params.bracketLabel}, 월 ${params.monthlyMan.toLocaleString('ko-KR')}만 원 ${params.years}년 적립`,
    conditionUrl: params.conditionUrl,
    includeUrl: params.includeUrl,
  });
}

/* -------------------------------------------------------------------------- */
/* 3. /tools/dividend-tax condition URL + summary + ShareCardPayload          */
/* -------------------------------------------------------------------------- */

export function buildDividendTaxConditionUrl(origin: string, input: DividendTaxInput): string {
  const norm = normalizeDividendTaxInput(input);
  return buildConditionShareUrl(origin, '/tools/dividend-tax', [
    ['kr', Math.round(norm.krDividendKrw / 10_000)],
    ['us', Math.round(norm.usDividendKrw / 10_000)],
    ['int', Math.round(norm.interestKrw / 10_000)],
    ['other', Math.round(norm.otherTaxableIncomeKrw / 10_000)],
    ['ins', norm.nhisStatus],
    ['gu', norm.krDividendIsGrossUpEligible ? undefined : '0'],
    ['ns', norm.otherNonSalaryIncomeKrw > 0 ? Math.round(norm.otherNonSalaryIncomeKrw / 10_000) : undefined],
    ['hp', norm.nhisStatus === 'dependent' && norm.highPropertyDependent ? '1' : undefined],
  ]);
}

export function buildDividendTaxConditionSummary(
  result: DividendTaxResult,
  conditionUrl: string,
  options?: { includeUrl?: boolean },
): string {
  const statusLabel = NHIS_STATUS_LABELS[result.nhisImpact.status];
  const compText = result.comprehensiveTaxTriggered ? '금융소득종합과세 대상' : '분리과세 종결';
  const nhisText = result.nhisImpact.losesDependentStatus
    ? '피부양자 탈락 위험'
    : result.nhisImpact.annualTotalNhisKrw > 0
      ? `추가 건보료 연 ${formatKrwKorean(result.nhisImpact.annualTotalNhisKrw)}`
      : '추가 건보료 0원';
  return buildShareSummary({
    headline: `배당 세후 월 실수령 ${formatKrwKorean(result.monthlyNetAfterAllKrw)} (세금 ${formatKrwKorean(result.totalTaxKrw)}, 실효 부담 ${result.effectiveTotalBurdenPct}%)`,
    detail: `연 금융소득 ${formatKrwKorean(result.totalFinancialIncomeKrw)} ${statusLabel} 기준, ${compText}, ${nhisText}`,
    conditionUrl,
    includeUrl: options?.includeUrl,
  });
}

export function buildDividendTaxShareCardPayload(
  result: DividendTaxResult,
  shareUrl: string,
): ShareCardPayload {
  const statusLabel = NHIS_STATUS_LABELS[result.nhisImpact.status];
  const burden = result.effectiveTotalBurdenPct;
  let grade: ToolGrade = 'B';
  let topPercentile = 35;
  if (!result.comprehensiveTaxTriggered && !result.nhisImpact.losesDependentStatus && result.nhisImpact.annualTotalNhisKrw === 0) {
    grade = 'S';
    topPercentile = 12;
  } else if (!result.nhisImpact.losesDependentStatus && burden <= 18) {
    grade = 'A';
    topPercentile = 24;
  } else if (result.nhisImpact.losesDependentStatus || burden >= 30) {
    grade = 'D';
    topPercentile = 78;
  } else if (burden >= 23) {
    grade = 'C';
    topPercentile = 58;
  }

  return {
    toolTitle: '배당소득세 건보료 계산기',
    grade,
    headlineLabel: '세후 월 실수령액',
    headlineValue: `월 ${formatKrwKorean(result.monthlyNetAfterAllKrw)}`,
    strategyLabel: `${statusLabel} · 실효부담 ${burden.toFixed(1)}%`,
    topPercentile,
    rankingModeLabel: '2026 세법·건보 기준',
    metrics: [
      { label: '연간 세전 금융소득', value: formatKrwKorean(result.totalFinancialIncomeKrw) },
      { label: '예상 세금 합계', value: formatKrwKorean(result.totalTaxKrw) },
      {
        label: '2026 추가 건보료',
        value: result.nhisImpact.losesDependentStatus
          ? `탈락 (${formatKrwKorean(result.nhisImpact.annualTotalNhisKrw)}+)`
          : formatKrwKorean(result.nhisImpact.annualTotalNhisKrw),
      },
    ],
    shareUrl,
  };
}
