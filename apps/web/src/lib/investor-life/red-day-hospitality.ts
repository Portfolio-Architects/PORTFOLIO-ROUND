import { INVESTOR_LIFE_TITLE } from '../../data/investor-life/archive-guide.js';
import type { MarketPulseId, MarketPulseSnapshot } from '../market-pulse.js';

export const RED_DAY_THRESHOLD_PCT = -2.0;

const WATCHED_INDEX_IDS: readonly MarketPulseId[] = ['sp500', 'nasdaq', 'kospi'];

const INDEX_SUBJECT_PARTICLE: Record<'sp500' | 'nasdaq' | 'kospi', string> = {
  sp500: 'S&P 500이',
  nasdaq: '나스닥이',
  kospi: '코스피가',
};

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
    title: INVESTOR_LIFE_TITLE,
    description:
      '1900년부터 2026년 사이 한국 어딘가에 0세로 태어나 평온한 해는 넘기고 큰 분기점은 깊게 선택하며 한 평생을 살아보세요.',
    ctaLabel: '태어나보기',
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

  const subject = INDEX_SUBJECT_PARTICLE[steepestDrop.id];
  const dropDisplay = `${steepestDrop.changePct.toFixed(1)}%`;

  return {
    isRedDay: true,
    triggeredIndexId: steepestDrop.id,
    triggeredLabel: steepestDrop.label,
    changePct: steepestDrop.changePct,
    title: `장이 크게 내린 날 ${INVESTOR_LIFE_TITLE} 살아보기`,
    description: `오늘 ${subject} ${dropDisplay} 내렸습니다. 잠시 시세 창을 내려놓고 0세부터 한 평생의 선택을 직접 살아보세요.`,
    ctaLabel: '한 평생 살아보기',
  };
}
