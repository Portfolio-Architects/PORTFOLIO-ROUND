import { INVESTOR_LIFE_TITLE } from '../../data/investor-life/archive-guide.js';
import type { MarketPulseId, MarketPulseSnapshot } from '../market-pulse.js';

export const RED_DAY_THRESHOLD_PCT = -2.0;

const WATCHED_INDEX_IDS: readonly MarketPulseId[] = ['sp500', 'nasdaq', 'kospi'];

const UNIFIED_TITLE = INVESTOR_LIFE_TITLE;
const UNIFIED_DESCRIPTION =
  '1900년부터 2026년 사이 한국 어딘가에 0세로 태어나 학업, 직장, 내 집 마련, 투자 선택을 직접 겪어보세요. 로그인 없이 3분이면 한 평생을 살아볼 수 있습니다.';
const UNIFIED_CTA_LABEL = '태어나보기';

export interface RedDayHospitalityState {
  isRedDay: boolean;
  triggeredIndexId: 'sp500' | 'nasdaq' | 'kospi' | null;
  triggeredLabel: string | null;
  changePct: number | null;
  title: string;
  description: string;
  ctaLabel: string;
}

export function resolveInvestorLifeHospitality(
  snapshot: MarketPulseSnapshot | null | undefined,
): RedDayHospitalityState {
  const defaultState: RedDayHospitalityState = {
    isRedDay: false,
    triggeredIndexId: null,
    triggeredLabel: null,
    changePct: null,
    title: UNIFIED_TITLE,
    description: UNIFIED_DESCRIPTION,
    ctaLabel: UNIFIED_CTA_LABEL,
  };

  if (!snapshot || !Array.isArray(snapshot.items) || snapshot.items.length === 0) {
    return defaultState;
  }

  let steepestDrop: {
    id: 'sp500' | 'nasdaq' | 'kospi';
    label: string;
    changePct: number;
    priority: number;
  } | null = null;

  for (const item of snapshot.items) {
    if (!item || typeof item !== 'object') continue;
    const priority = WATCHED_INDEX_IDS.indexOf(item.id);
    if (priority === -1) continue;
    if (typeof item.changePct !== 'number' || !Number.isFinite(item.changePct)) continue;
    if (item.changePct <= RED_DAY_THRESHOLD_PCT) {
      if (
        !steepestDrop ||
        item.changePct < steepestDrop.changePct ||
        (item.changePct === steepestDrop.changePct && priority < steepestDrop.priority)
      ) {
        steepestDrop = {
          id: item.id as 'sp500' | 'nasdaq' | 'kospi',
          label: item.label,
          changePct: item.changePct,
          priority,
        };
      }
    }
  }

  if (!steepestDrop) {
    return defaultState;
  }

  return {
    isRedDay: true,
    triggeredIndexId: steepestDrop.id,
    triggeredLabel: steepestDrop.label,
    changePct: steepestDrop.changePct,
    title: UNIFIED_TITLE,
    description: UNIFIED_DESCRIPTION,
    ctaLabel: UNIFIED_CTA_LABEL,
  };
}
