import type { CountryCapitalProfile, CountryId } from './types.js';

export const COUNTRY_IDS: readonly CountryId[] = ['kr', 'us', 'jp', 'eu', 'em'] as const;
export const DEFAULT_COUNTRY_ID: CountryId = 'kr';

const COUNTRY_ID_SET = new Set<string>(COUNTRY_IDS);

export function isCountryId(value: unknown): value is CountryId {
  return typeof value === 'string' && COUNTRY_ID_SET.has(value);
}

export function resolveCountryId(value?: CountryId | null): CountryId {
  return isCountryId(value) ? value : DEFAULT_COUNTRY_ID;
}

/**
 * Phase 2 multi-country capital archetype seam.
 * Phase 1 runs exclusively on 'kr'; the other 4 archetypes reserve clean interfaces.
 */
export const COUNTRY_CAPITAL_PROFILES: Readonly<Record<CountryId, CountryCapitalProfile>> = {
  kr: {
    id: 'kr',
    label: '대한민국',
    currencyCode: 'KRW',
    currencySymbol: '원',
    housingSystemTag: 'jeonse_and_apt',
    defaultAssetLabels: {
      cash: '예적금',
      domesticEquity: '국내주식',
      globalEquity: '미국주식',
      highRisk: '고위험자산',
    },
  },
  us: {
    id: 'us',
    label: '미국',
    currencyCode: 'USD',
    currencySymbol: '$',
    housingSystemTag: 'mortgage_30y',
    defaultAssetLabels: {
      cash: '달러 현금',
      domesticEquity: '미국주식',
      globalEquity: '글로벌주식',
      highRisk: '벤처 성장주',
    },
  },
  jp: {
    id: 'jp',
    label: '일본',
    currencyCode: 'JPY',
    currencySymbol: '¥',
    housingSystemTag: 'low_rate_mansion',
    defaultAssetLabels: {
      cash: '엔화 예금',
      domesticEquity: '일본주식',
      globalEquity: '해외주식',
      highRisk: '성장 자산',
    },
  },
  eu: {
    id: 'eu',
    label: '유럽',
    currencyCode: 'EUR',
    currencySymbol: '€',
    housingSystemTag: 'pension_and_rent',
    defaultAssetLabels: {
      cash: '유로 예금',
      domesticEquity: '유럽주식',
      globalEquity: '글로벌주식',
      highRisk: '대체자산',
    },
  },
  em: {
    id: 'em',
    label: '신흥국',
    currencyCode: 'USD',
    currencySymbol: '$',
    housingSystemTag: 'high_inflation_real',
    defaultAssetLabels: {
      cash: '외화 예금',
      domesticEquity: '현지주식',
      globalEquity: '달러주식',
      highRisk: '실물 원자재',
    },
  },
};
