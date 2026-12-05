import { describe, expect, it } from 'vitest';
import {
  buildToolRankingSnapshot,
  computeTopPercentile,
  LIVE_RANKING_MIN_TOTAL,
  type RawRankingBucketRow,
} from '../src/lib/tools/ranking-stats.js';
import { ToolRankingSubmissionSchema } from '../src/lib/tools/ranking-schema.js';
import { buildKakaoShareText, formatKrwKorean } from '../src/lib/tools/share-card-canvas.js';

describe('익명 랭킹 기준선·100건 전환·백분위·Zod 검증', () => {
  it('유효한 익명 버킷 제출은 통과시키고, 원금 등 미허용 필드나 전략 none + efficiencyBucket > 0 불일치는 거부한다', () => {
    const valid = ToolRankingSubmissionSchema.safeParse({
      toolId: 'us-stock-tax',
      profileBand: 'gain_10m_50m',
      strategyCode: 'tlh_split',
      efficiencyBucket: 90,
      sessionId: 'abcdef1234567890',
    });
    expect(valid.success).toBe(true);

    // Strategy 'none' cannot claim positive tax defense
    const inconsistent = ToolRankingSubmissionSchema.safeParse({
      toolId: 'us-stock-tax',
      profileBand: 'gain_10m_50m',
      strategyCode: 'none',
      efficiencyBucket: 40,
      sessionId: 'abcdef1234567890',
    });
    expect(inconsistent.success).toBe(false);

    // Strict schema rejects any extra financial / PII fields
    const withPii = ToolRankingSubmissionSchema.safeParse({
      toolId: 'tax-saving-accounts',
      profileBand: 'under_50m',
      strategyCode: 'combo_optimal',
      efficiencyBucket: 100,
      sessionId: 'abcdef1234567890',
      monthlyContributionKrw: 1_000_000,
    });
    expect(withPii.success).toBe(false);

    // Non-multiple-of-10 bucket rejected
    const badBucket = ToolRankingSubmissionSchema.safeParse({
      toolId: 'tax-saving-accounts',
      profileBand: 'under_50m',
      strategyCode: 'isa_only',
      efficiencyBucket: 75,
      sessionId: 'abcdef1234567890',
    });
    expect(badBucket.success).toBe(false);

    // Cross-tool band mismatch rejected
    const wrongBand = ToolRankingSubmissionSchema.safeParse({
      toolId: 'us-stock-tax',
      profileBand: 'under_50m',
      strategyCode: 'tlh_only',
      efficiencyBucket: 50,
      sessionId: 'abcdef1234567890',
    });
    expect(wrongBand.success).toBe(false);
  });

  it('전체 누적 100건 미만은 baseline 모드를 반환하고, 100건 이상부터 live 모드로 전환한다(구간 30건 미만 시 전체 폴백)', () => {
    const under100Rows: RawRankingBucketRow[] = [
      {
        profile_band: 'gain_10m_50m',
        strategy_code: 'tlh_split',
        efficiency_bucket: 90,
        submission_count: LIVE_RANKING_MIN_TOTAL - 1,
      },
    ];
    const baselineSnap = buildToolRankingSnapshot('us-stock-tax', 'gain_10m_50m', under100Rows);
    expect(baselineSnap.mode).toBe('baseline');
    expect(baselineSnap.totalToolSubmissions).toBe(99);
    expect(baselineSnap.bandFallbackToAll).toBe(false);
    expect(baselineSnap.strategies.length).toBeGreaterThanOrEqual(4);

    // 100건 이상 도달했으나 요청 구간(gain_over_50m)은 10건(< 30건) -> all 실집계로 폴백
    const liveSparseBandRows: RawRankingBucketRow[] = [
      {
        profile_band: 'gain_10m_50m',
        strategy_code: 'tlh_split',
        efficiency_bucket: 90,
        submission_count: 95,
      },
      {
        profile_band: 'gain_over_50m',
        strategy_code: 'spouse_gift_combo',
        efficiency_bucket: 100,
        submission_count: 10,
      },
    ];
    const fallbackSnap = buildToolRankingSnapshot(
      'us-stock-tax',
      'gain_over_50m',
      liveSparseBandRows,
    );
    expect(fallbackSnap.mode).toBe('live');
    expect(fallbackSnap.totalToolSubmissions).toBe(105);
    expect(fallbackSnap.bandFallbackToAll).toBe(true);
    expect(fallbackSnap.effectiveBand).toBe('all');
    expect(fallbackSnap.effectiveSampleCount).toBe(105);

    // 요청 구간(gain_10m_50m)이 30건 이상이면 해당 구간 실집계 그대로 사용
    const exactBandSnap = buildToolRankingSnapshot(
      'us-stock-tax',
      'gain_10m_50m',
      liveSparseBandRows,
    );
    expect(exactBandSnap.mode).toBe('live');
    expect(exactBandSnap.bandFallbackToAll).toBe(false);
    expect(exactBandSnap.effectiveBand).toBe('gain_10m_50m');
    expect(exactBandSnap.effectiveSampleCount).toBe(95);
    expect(exactBandSnap.strategies[0]?.strategyCode).toBe('tlh_split');
    expect(exactBandSnap.strategies[0]?.sharePct).toBe(100);
  });

  it('효율 버킷이 높을수록 상위 % 백분위가 단조 개선(감소 또는 유지)된다', () => {
    const buckets = [
      { bucket: 0, count: 10 },
      { bucket: 30, count: 20 },
      { bucket: 60, count: 30 },
      { bucket: 80, count: 25 },
      { bucket: 100, count: 15 },
    ];
    const p0 = computeTopPercentile(0, buckets);
    const p30 = computeTopPercentile(30, buckets);
    const p60 = computeTopPercentile(60, buckets);
    const p80 = computeTopPercentile(80, buckets);
    const p100 = computeTopPercentile(100, buckets);

    expect(p0).toBeGreaterThanOrEqual(p30);
    expect(p30).toBeGreaterThanOrEqual(p60);
    expect(p60).toBeGreaterThanOrEqual(p80);
    expect(p80).toBeGreaterThanOrEqual(p100);
    expect(p100).toBeGreaterThanOrEqual(1);
    expect(p0).toBeLessThanOrEqual(99);
  });

  it('금액 포매터와 카카오톡 공유 텍스트 포매터가 원금 노출 없이 4줄 요약을 생성한다', () => {
    expect(formatKrwKorean(0)).toBe('0원');
    expect(formatKrwKorean(1_650_000)).toBe('165만 원');
    expect(formatKrwKorean(125_000_000)).toBe('1억 2,500만 원');
    expect(formatKrwKorean(-420_000)).toBe('-42만 원');
    // Rounding boundaries near 1억 / 2억 / 10억 must carry over instead of outputting "10,000만 원"
    expect(formatKrwKorean(99_996_000)).toBe('1억 원');
    expect(formatKrwKorean(199_996_000)).toBe('2억 원');
    expect(formatKrwKorean(999_996_000)).toBe('10억 원');
    expect(formatKrwKorean(-99_996_000)).toBe('-1억 원');
    expect(formatKrwKorean(Number.NaN)).toBe('0원');
    expect(formatKrwKorean(Number.POSITIVE_INFINITY)).toBe('0원');

    const text = buildKakaoShareText({
      toolTitle: '해외주식 양도소득세 계산기',
      grade: 'S',
      headlineLabel: '줄인 예상 양도세',
      headlineValue: '165만 원',
      strategyLabel: '손익통산 + 2년 분할',
      topPercentile: 12,
      rankingModeLabel: '세법 시나리오 기준선',
      metrics: [],
      shareUrl: 'https://roundfolio.net/tools/us-stock-tax',
    });
    const lines = text.split('\n');
    expect(lines).toHaveLength(4);
    expect(text).toContain('S등급');
    expect(text).toContain('165만 원');
    expect(text).toContain('https://roundfolio.net/tools/us-stock-tax');
  });
});
