import {
  inferGenderFromHair,
  isAvatarFaceDetailId,
  isAvatarGenderId,
  isAvatarHairId,
  sanitizeAvatarCustomization,
} from '../investor-life/avatar-catalog.js';
import { isCountryId } from '../investor-life/diorama-country.js';
import { BIRTH_TIER_META, formatKrwMan } from '../investor-life/birth.js';
import type { BirthPreview } from '../investor-life/birth-preview.js';
import {
  getAdaptiveCityLabel,
  LIFE_AXIS_IDS,
  LIFE_AXIS_LABELS,
  WEALTH_BAND_IDS,
} from '../investor-life/era-birth-helpers.js';
import type {
  AvatarCustomization,
  CountryId,
  LifeAxisId,
  LifeEndReason,
  WealthBandId,
} from '../investor-life/types.js';
import type { SectorFlowPeriod, SectorFlowSnapshot } from '../sector-flow.js';
import {
  ACCOUNT_STRATEGY_LABELS,
  type AccountPresetId,
  type AccountStrategyCode,
} from '../tools/tax-saving-accounts.js';
import {
  US_STOCK_STRATEGY_LABELS,
  type ToolGrade,
  type UsStockStrategyCode,
} from '../tools/us-stock-tax.js';
import { resolveHomeSectorOgImage, resolveToolGradeOgImage } from './og-meta.js';
import {
  ACCOUNT_PRESET_SHARE_LABELS,
  buildHomeSectorFlowShareUrl,
  buildTaxSavingAccountsShareUrl,
  buildUsStockTaxShareUrl,
  clampShareInt,
  cleanShareOrigin,
  formatInvestorLifeChallengeUrl,
  formatSignedPct,
  type BriefingShareRef,
  type HomeSectorFlowShare,
  type InvestorLifeChallengeShare,
  type TaxSavingAccountsScorecardShare,
  type UsStockTaxScorecardShare,
} from './share-codec-core.js';

export interface PageOgMetaOverride {
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  ogUrl: string;
  ogImageAlt?: string;
}

const VALID_GRADES = new Set<string>(['S', 'A', 'B', 'C', 'D']);
const VALID_LIFE_AXES = new Set<string>(LIFE_AXIS_IDS);
const VALID_WEALTH_BANDS = new Set<string>(WEALTH_BAND_IDS);
const VALID_END_REASONS = new Set<string>([
  'natural_passing',
  'health_passing',
  'crisis_passing',
  'cyber_transcendence',
  'retirement_60',
  'bankruptcy',
]);
const VALID_US_STOCK_STRATEGIES = new Set<string>([
  'none',
  'tlh_only',
  'split_only',
  'tlh_split',
  'spouse_gift_combo',
]);
const VALID_ACCOUNT_STRATEGIES = new Set<string>([
  'direct_only',
  'isa_only',
  'pension_only',
  'combo_optimal',
]);
const VALID_ACCOUNT_PRESETS = new Set<string>(['sp500', 'nasdaq100', 'us_dividend']);
const VALID_FLOW_PERIODS = new Set<string>(['1d', '1w', '1m']);

function parseStrictInt(raw: string | null, min: number, max: number): number | null {
  if (!raw || !/^-?\d{1,10}$/.test(raw)) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) return null;
  return parsed === 0 ? 0 : parsed;
}

function hasSearchParams(params: URLSearchParams | null | undefined): params is URLSearchParams {
  return params != null && typeof params.get === 'function';
}

export function parseInvestorLifeChallenge(
  params: URLSearchParams,
): InvestorLifeChallengeShare | null {
  if (!hasSearchParams(params)) return null;
  const seed = parseStrictInt(params.get('seed'), 1, 4_294_967_295);
  const la = params.get('la');
  const wb = params.get('wb');
  const fa = parseStrictInt(params.get('fa'), 1, 150);
  const nw = parseStrictInt(params.get('nw'), -500_000, 50_000_000);
  const tp = parseStrictInt(params.get('tp'), 1, 99);
  const rawEr = params.get('er');

  if (
    seed === null ||
    !la ||
    !VALID_LIFE_AXES.has(la) ||
    !wb ||
    !VALID_WEALTH_BANDS.has(wb) ||
    fa === null ||
    nw === null ||
    tp === null
  ) {
    return null;
  }

  let endReason: LifeEndReason | undefined;
  if (rawEr !== null) {
    if (!VALID_END_REASONS.has(rawEr)) return null;
    endReason = rawEr as LifeEndReason;
  }

  const rawCid = params.get('cid');
  let countryId: CountryId | undefined;
  if (rawCid !== null) {
    if (!isCountryId(rawCid)) return null;
    countryId = rawCid;
  }

  const rawAg = params.get('ag');
  const rawAh = params.get('ah');
  const rawAf = params.get('af');
  let avatar: AvatarCustomization | undefined;
  if (rawAg !== null || rawAh !== null || rawAf !== null) {
    if (!isAvatarHairId(rawAh) || !isAvatarFaceDetailId(rawAf)) return null;
    if (rawAg !== null && !isAvatarGenderId(rawAg)) return null;
    avatar = {
      gender: rawAg !== null ? rawAg : inferGenderFromHair(rawAh),
      hair: rawAh,
      faceDetail: rawAf,
    };
  }

  return {
    kind: 'investor_life',
    seed,
    ...(countryId ? { countryId } : {}),
    lifeAxis: la as LifeAxisId,
    wealthBand: wb as WealthBandId,
    finalAge: fa,
    finalNetWorthMan: nw,
    topPercentile: tp,
    ...(endReason ? { endReason } : {}),
    ...(avatar ? { avatar } : {}),
  };
}

export function parseUsStockTaxShare(params: URLSearchParams): UsStockTaxScorecardShare | null {
  if (!hasSearchParams(params) || params.get('sh') !== '1') return null;
  const g = params.get('g');
  const d = parseStrictInt(params.get('d'), 0, 100);
  const st = params.get('st');
  const rawTp = params.get('tp');

  if (!g || !VALID_GRADES.has(g) || d === null || !st || !VALID_US_STOCK_STRATEGIES.has(st)) {
    return null;
  }

  let topPercentile: number | undefined;
  if (rawTp !== null) {
    const parsedTp = parseStrictInt(rawTp, 1, 99);
    if (parsedTp === null) return null;
    topPercentile = parsedTp;
  }

  return {
    kind: 'us_stock_tax',
    grade: g as ToolGrade,
    defenseRatePct: d,
    strategyCode: st as UsStockStrategyCode,
    ...(topPercentile !== undefined ? { topPercentile } : {}),
  };
}

export function parseTaxSavingAccountsShare(
  params: URLSearchParams,
): TaxSavingAccountsScorecardShare | null {
  if (!hasSearchParams(params) || params.get('sh') !== '1') return null;
  const g = params.get('g');
  const st = params.get('st');
  const adv = parseStrictInt(params.get('adv'), -99, 500);
  const y = parseStrictInt(params.get('y'), 3, 30);
  const rawPr = params.get('pr');
  const rawTp = params.get('tp');

  if (
    !g ||
    !VALID_GRADES.has(g) ||
    !st ||
    !VALID_ACCOUNT_STRATEGIES.has(st) ||
    adv === null ||
    y === null
  ) {
    return null;
  }

  let presetId: AccountPresetId | undefined;
  if (rawPr !== null) {
    if (!VALID_ACCOUNT_PRESETS.has(rawPr)) return null;
    presetId = rawPr as AccountPresetId;
  }

  let topPercentile: number | undefined;
  if (rawTp !== null) {
    const parsedTp = parseStrictInt(rawTp, 1, 99);
    if (parsedTp === null) return null;
    topPercentile = parsedTp;
  }

  return {
    kind: 'tax_saving_accounts',
    grade: g as ToolGrade,
    strategyCode: st as AccountStrategyCode,
    vsDirectPct: adv,
    horizonYears: y,
    ...(presetId ? { presetId } : {}),
    ...(topPercentile !== undefined ? { topPercentile } : {}),
  };
}

export function parseBriefingShareRef(params: URLSearchParams): BriefingShareRef | null {
  if (!hasSearchParams(params) || params.get('sh') !== '1') return null;
  return { kind: 'briefing', shared: true };
}

export function parseHomeSectorFlowShare(params: URLSearchParams): HomeSectorFlowShare | null {
  if (!hasSearchParams(params) || params.get('sh') !== '1') return null;
  const rawFp = params.get('fp');
  if (rawFp === null) {
    return { kind: 'home_sector_flow', period: '1d' };
  }
  if (!VALID_FLOW_PERIODS.has(rawFp)) return null;
  return { kind: 'home_sector_flow', period: rawFp as SectorFlowPeriod };
}

export function buildInvestorLifeChallengeOgMeta(
  origin: string,
  challenge: InvestorLifeChallengeShare,
  birthPreview: BirthPreview,
): PageOgMetaOverride {
  const { profile } = birthPreview;
  const cityLabel = getAdaptiveCityLabel(profile.birthCityName, profile.birthYear);
  const tierShort = Object.prototype.hasOwnProperty.call(BIRTH_TIER_META, profile.birthTier)
    ? BIRTH_TIER_META[profile.birthTier].shortLabel
    : BIRTH_TIER_META.middle.shortLabel;
  const safeLifeAxis: LifeAxisId = Object.prototype.hasOwnProperty.call(
    LIFE_AXIS_LABELS,
    challenge.lifeAxis,
  )
    ? challenge.lifeAxis
    : 'ordinary_steady';
  const axisLabel = LIFE_AXIS_LABELS[safeLifeAxis];
  const safeFinalAge = clampShareInt(challenge.finalAge, 1, 150);
  const safeNetWorthMan = clampShareInt(challenge.finalNetWorthMan, -500_000, 50_000_000);
  const safeTopPercentile = clampShareInt(challenge.topPercentile, 1, 99);
  const nwText = formatKrwMan(safeNetWorthMan);
  const safeChallenge: InvestorLifeChallengeShare = {
    ...challenge,
    lifeAxis: safeLifeAxis,
    finalAge: safeFinalAge,
    finalNetWorthMan: safeNetWorthMan,
    topPercentile: safeTopPercentile,
    ...(challenge.avatar ? { avatar: sanitizeAvatarCustomization(challenge.avatar) } : {}),
  };

  return {
    ogTitle: `${profile.birthYear}년생 ${cityLabel} ${tierShort} → ${safeFinalAge}세 ${axisLabel} · 같은 출발선 도전`,
    ogDescription:
      challenge.endReason === 'bankruptcy'
        ? `친구는 ${safeFinalAge}세에 최종 순자산 ${nwText} 상태로 파산했습니다. 같은 출발선에서 내 선택을 비교해 보세요.`
        : `친구는 최종 순자산 ${nwText}(상위 ${safeTopPercentile}%)으로 마쳤습니다. 같은 출발선에서 내 선택을 비교해 보세요.`,
    ogImage: `/og/life/${safeLifeAxis}.png`,
    ogUrl: formatInvestorLifeChallengeUrl(origin, safeChallenge),
    ogImageAlt: `라운드 투자 인생 도전장 ${axisLabel}`,
  };
}

export function buildUsStockTaxShareOgMeta(
  origin: string,
  share: UsStockTaxScorecardShare,
): PageOgMetaOverride {
  const safeGrade: ToolGrade = VALID_GRADES.has(share.grade) ? share.grade : 'C';
  const safeDefensePct = clampShareInt(share.defenseRatePct, 0, 100);
  const safeStrategyCode: UsStockStrategyCode = Object.prototype.hasOwnProperty.call(
    US_STOCK_STRATEGY_LABELS,
    share.strategyCode,
  )
    ? share.strategyCode
    : 'none';
  const strategyLabel = US_STOCK_STRATEGY_LABELS[safeStrategyCode];
  const safeTopPercentile =
    typeof share.topPercentile === 'number' && Number.isFinite(share.topPercentile)
      ? clampShareInt(share.topPercentile, 1, 99)
      : undefined;
  const tpSuffix = safeTopPercentile !== undefined ? `, 상위 ${safeTopPercentile}%` : '';
  return {
    ogTitle: `해외주식 양도세 방어 ${safeGrade}등급 · 세금 ${safeDefensePct}% 방어 | 라운드`,
    ogDescription: `${strategyLabel} 전략(${safeGrade}등급${tpSuffix}). 실제 원금과 금액 없이 내 절세 방어율과 바로 비교해 보세요.`,
    ogImage: resolveToolGradeOgImage('us-stock-tax', safeGrade),
    ogUrl: buildUsStockTaxShareUrl(origin, {
      ...share,
      grade: safeGrade,
      defenseRatePct: safeDefensePct,
      strategyCode: safeStrategyCode,
      ...(safeTopPercentile !== undefined ? { topPercentile: safeTopPercentile } : {}),
    }),
    ogImageAlt: `해외주식 양도세 방어 ${safeGrade}등급 성적표`,
  };
}

export function buildTaxSavingAccountsShareOgMeta(
  origin: string,
  share: TaxSavingAccountsScorecardShare,
): PageOgMetaOverride {
  const safeGrade: ToolGrade = VALID_GRADES.has(share.grade) ? share.grade : 'C';
  const safeStrategyCode: AccountStrategyCode = Object.prototype.hasOwnProperty.call(
    ACCOUNT_STRATEGY_LABELS,
    share.strategyCode,
  )
    ? share.strategyCode
    : 'combo_optimal';
  const strategyLabel = ACCOUNT_STRATEGY_LABELS[safeStrategyCode];
  const safeVsDirectPct = clampShareInt(share.vsDirectPct, -99, 500);
  const safeHorizonYears = clampShareInt(share.horizonYears, 3, 30);
  const advText = formatSignedPct(safeVsDirectPct);
  const safePresetId =
    share.presetId &&
    Object.prototype.hasOwnProperty.call(ACCOUNT_PRESET_SHARE_LABELS, share.presetId)
      ? share.presetId
      : undefined;
  const presetText = safePresetId ? `${ACCOUNT_PRESET_SHARE_LABELS[safePresetId]} · ` : '';
  const safeTopPercentile =
    typeof share.topPercentile === 'number' && Number.isFinite(share.topPercentile)
      ? clampShareInt(share.topPercentile, 1, 99)
      : undefined;
  const tpSuffix = safeTopPercentile !== undefined ? ` · 상위 ${safeTopPercentile}%` : '';

  return {
    ogTitle: `절세계좌 ${safeGrade}등급 · ${strategyLabel} 직투 대비 세후 ${advText} | 라운드`,
    ogDescription: `${presetText}${safeHorizonYears}년 기준${tpSuffix}. 월 투자금과 원금 노출 없이 내 계좌 전략 효율과 비교해 보세요.`,
    ogImage: resolveToolGradeOgImage('tax-saving-accounts', safeGrade),
    ogUrl: buildTaxSavingAccountsShareUrl(origin, {
      ...share,
      grade: safeGrade,
      strategyCode: safeStrategyCode,
      vsDirectPct: safeVsDirectPct,
      horizonYears: safeHorizonYears,
      ...(safePresetId ? { presetId: safePresetId } : { presetId: undefined }),
      ...(safeTopPercentile !== undefined ? { topPercentile: safeTopPercentile } : {}),
    }),
    ogImageAlt: `절세계좌 전략 ${safeGrade}등급 성적표`,
  };
}

export function buildHomeSectorFlowOgMeta(
  origin: string,
  snapshot: SectorFlowSnapshot | null,
  period: SectorFlowPeriod,
  isSharedUrl: boolean,
  fallbackDescription: string,
): PageOgMetaOverride {
  const safePeriod: SectorFlowPeriod =
    period === '1d' || period === '1w' || period === '1m' ? period : '1d';
  const ogUrl = isSharedUrl
    ? buildHomeSectorFlowShareUrl(origin, safePeriod)
    : `${cleanShareOrigin(origin)}/`;

  const safeFallback = typeof fallbackDescription === 'string' ? fallbackDescription : '';
  if (!snapshot || !Array.isArray(snapshot.items) || snapshot.items.length === 0) {
    return {
      ogTitle: '라운드 | 다르게 보는 주식과 세상',
      ogDescription: safeFallback,
      ogImage: '/og/home.png',
      ogUrl,
      ogImageAlt: '라운드 미국 섹터 자금 흐름과 연결 기업 리서치',
    };
  }

  const periodSummary = snapshot.summary?.[safePeriod];
  const validItems = snapshot.items.filter(
    (item) => Boolean(item) && Number.isFinite(item.periods?.[safePeriod]?.returnPct),
  );
  const sortedByReturn = [...validItems].sort((a, b) => {
    const diff = (b.periods[safePeriod]?.returnPct ?? 0) - (a.periods[safePeriod]?.returnPct ?? 0);
    if (diff !== 0) return diff;
    return (typeof a.ticker === 'string' ? a.ticker : '').localeCompare(
      typeof b.ticker === 'string' ? b.ticker : '',
    );
  });

  const bestUp = sortedByReturn.find((item) => item.periods[safePeriod].returnPct > 0) ?? null;
  const sortedAscendingDown = validItems
    .filter((item) => item.periods[safePeriod].returnPct < 0)
    .sort((a, b) => {
      const diff = (a.periods[safePeriod]?.returnPct ?? 0) - (b.periods[safePeriod]?.returnPct ?? 0);
      if (diff !== 0) return diff;
      return (typeof a.ticker === 'string' ? a.ticker : '').localeCompare(
        typeof b.ticker === 'string' ? b.ticker : '',
      );
    });
  const worstDown = sortedAscendingDown[0] ?? null;
  const topRow = sortedByReturn[0] ?? null;
  const leaderTicker = (bestUp ?? topRow)?.ticker ?? periodSummary?.leaderTicker ?? null;
  const periodHeading =
    safePeriod === '1d'
      ? '오늘 미국 섹터 자금 흐름'
      : safePeriod === '1w'
        ? '최근 5일 미국 섹터 자금 흐름'
        : '최근 20일 미국 섹터 자금 흐름';

  const ogTitle = bestUp
    ? `${periodHeading} · ${bestUp.label} ${bestUp.periods[safePeriod].returnDisplay} 1위 | 라운드`
    : topRow
      ? `${periodHeading} · ${topRow.label} ${topRow.periods[safePeriod].returnDisplay} 상대 강세 | 라운드`
      : `${periodHeading} | 라운드`;

  const parts: string[] = [];
  if (periodSummary?.dateRangeDisplay) {
    parts.push(`${periodSummary.dateRangeDisplay} 기준`);
  }
  if (bestUp) {
    parts.push(`상승 1위 ${bestUp.label} ${bestUp.periods[safePeriod].returnDisplay}`);
  } else if (topRow) {
    parts.push(`낙폭 최소 ${topRow.label} ${topRow.periods[safePeriod].returnDisplay}`);
  }
  if (worstDown && worstDown.ticker !== (bestUp ?? topRow)?.ticker) {
    parts.push(`하락 1위 ${worstDown.label} ${worstDown.periods[safePeriod].returnDisplay}`);
  }
  if (periodSummary) {
    parts.push(`상승 ${periodSummary.upCount} · 하락 ${periodSummary.downCount}`);
  }

  return {
    ogTitle,
    ogDescription:
      parts.length > 0
        ? `${parts.join(' / ')}. 9개 미국 섹터 자금 이동을 확인해 보세요.`
        : safeFallback,
    ogImage: resolveHomeSectorOgImage(leaderTicker),
    ogUrl,
    ogImageAlt: bestUp ?? topRow
      ? `${(bestUp ?? topRow)!.label} 중심 미국 섹터 자금 흐름`
      : '오늘 미국 섹터 자금 흐름',
  };
}
