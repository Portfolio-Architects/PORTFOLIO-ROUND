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
    title: '대한민국 개인 투자자 인생 시뮬레이션',
    description:
      '실제 한국 통계에 따라 출생 연도와 지역, 부모 소득 분위를 배정받고 10세부터 60세 은퇴까지 한 해씩 살아보세요.',
    ctaLabel: '태어나보기',
  };

  if (!snapshot || !Array.isArray(snapshot.items) || snapshot.items.length === 0) {
    return defaultState;
  }

  let steepestDrop: {
    id: 'sp500' | 'nasdaq' | 'kospi';
    label: string;
    changePct: number;
  } | null = null;

  for (const item of snapshot.items) {
    if (!WATCHED_INDEX_IDS.includes(item.id)) continue;
    if (typeof item.changePct !== 'number' || !Number.isFinite(item.changePct)) continue;
    if (item.changePct <= RED_DAY_THRESHOLD_PCT) {
      if (!steepestDrop || item.changePct < steepestDrop.changePct) {
        steepestDrop = {
          id: item.id as 'sp500' | 'nasdaq' | 'kospi',
          label: item.label,
          changePct: item.changePct,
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
    title: '장이 크게 내린 날 50년 투자 인생 살아보기',
    description: `오늘 ${subject} ${dropDisplay} 내렸습니다. 잠시 시세 창을 내려놓고 대한민국 투자자의 50년 연대기를 직접 살아보세요.`,
    ctaLabel: '50년 살아보기',
  };
}
