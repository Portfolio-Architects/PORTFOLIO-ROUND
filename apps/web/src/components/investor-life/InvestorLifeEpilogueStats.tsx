import { useEffect, useRef } from 'react';
import type { LifeArchiveStorage } from '../../lib/investor-life/archive-storage.js';
import type { InvestorLifeStatsSnapshot } from '../../lib/investor-life/stats.js';
import type { LifeSimResult } from '../../lib/investor-life/types.js';
import { InvestorLifeArchiveDrawer } from './InvestorLifeArchiveDrawer.tsx';

export type StatsRecordStatus = 'idle' | 'submitting' | 'recorded' | 'duplicate' | 'limited' | 'error';

export interface InvestorLifeEpilogueStatsProps {
  activeTierStats: InvestorLifeStatsSnapshot;
  displayedLifeAxes: InvestorLifeStatsSnapshot['lifeAxes'];
  result: LifeSimResult;
  recordStatus: StatsRecordStatus;
  archive: LifeArchiveStorage;
  archiveOpen: boolean;
  onRecordAnonymousStats: () => void;
  onToggleArchive: () => void;
}

interface DistributionBarItem {
  key: string;
  label: string;
  sharePct: number;
}

function DistributionColumn({
  title,
  items,
  myKey,
  myPrefix,
  className = '',
}: {
  title: string;
  items: readonly DistributionBarItem[];
  myKey: string;
  myPrefix: string;
  className?: string;
}) {
  const scaleMax = Math.max(25, ...items.map((item) => item.sharePct));

  return (
    <div className={`min-w-0 ${className}`.trim()}>
      <h4 className="font-editorial-serif border-b border-[var(--border-hairline)] pb-1.5 text-[13.5px] font-bold text-[var(--ink-primary)]">
        {title}
      </h4>
      <div className="mt-2.5 space-y-2">
        {items.map((item) => {
          const isMine = item.key === myKey;
          const barPct =
            item.sharePct > 0
              ? Math.max(3, Math.min(100, Math.round((item.sharePct / scaleMax) * 100)))
              : 0;
          return (
            <div
              key={item.key}
              data-il-stat-mine={isMine ? 'true' : undefined}
              className={`border-l-2 pl-2.5 pr-2 ${
                isMine
                  ? 'border-l-[var(--brand-coral)] bg-[var(--il-tint-band)] py-1.5'
                  : 'border-l-transparent py-0.5'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                  <span
                    className={
                      isMine
                        ? 'font-bold text-[var(--accent-ink)]'
                        : 'font-medium text-[var(--ink-primary)]'
                    }
                  >
                    {isMine ? `${myPrefix} ${item.label}` : item.label}
                  </span>
                  <span
                    className={`shrink-0 font-mono-num text-xs font-bold ${
                      isMine ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-secondary)]'
                    }`}
                  >
                    {item.sharePct}%
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-[2px] bg-[var(--il-dio-wall-alt)]">
                  <div
                    data-il-dist-bar
                    data-bar-pct={barPct}
                    className="h-full rounded-[2px]"
                    style={{
                      width: `${barPct}%`,
                      backgroundColor: isMine ? 'var(--accent-ink)' : 'var(--il-dio-ink-soft)',
                    }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function InvestorLifeEpilogueStats({
  activeTierStats,
  displayedLifeAxes,
  result,
  recordStatus,
  archive,
  archiveOpen,
  onRecordAnonymousStats,
  onToggleArchive,
}: InvestorLifeEpilogueStatsProps) {
  const feedbackRef = useRef<HTMLDivElement | null>(null);
  const prevStatusRef = useRef<StatsRecordStatus>(recordStatus);

  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = recordStatus;
    const isTerminal =
      recordStatus === 'recorded' ||
      recordStatus === 'duplicate' ||
      recordStatus === 'limited' ||
      recordStatus === 'error';
    if (prev !== recordStatus && isTerminal && typeof document !== 'undefined') {
      const active = document.activeElement as HTMLElement | null;
      if (
        !active ||
        active === document.body ||
        active.getAttribute('data-testid') === 'il-record-stats-btn'
      ) {
        feedbackRef.current?.focus({ preventScroll: true });
      }
    }
  }, [recordStatus]);

  const showFeedback = recordStatus !== 'idle' && recordStatus !== 'submitting';
  const feedbackBarCls =
    recordStatus === 'recorded'
      ? 'bg-[var(--semantic-benefit)]'
      : recordStatus === 'error'
        ? 'bg-[var(--semantic-pressure)]'
        : 'bg-[var(--brand-coral)]';
  const feedbackTextCls =
    recordStatus === 'recorded'
      ? 'font-medium text-[var(--semantic-benefit)]'
      : recordStatus === 'error'
        ? 'font-semibold text-[var(--semantic-pressure)]'
        : 'font-medium text-[var(--ink-primary)]';

  return (
    <div
      data-testid="il-stats-section"
      className="border-t border-[var(--border-ink)] pt-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[var(--border-hairline)] pb-3.5">
        <div>
          <h3 className="font-editorial-serif text-[17px] font-bold text-[var(--ink-primary)]">
            {activeTierStats.birthTierLabel} 출발 참여자 생애 분포
          </h3>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            {activeTierStats.mode === 'live'
              ? `실제 익명 참여 ${activeTierStats.totalCompletions.toLocaleString('ko-KR')}건 기준`
              : '통계 시뮬레이션 기준'}
          </p>
        </div>
        <button
          type="button"
          data-testid="il-record-stats-btn"
          disabled={recordStatus === 'submitting' || recordStatus === 'recorded'}
          onClick={onRecordAnonymousStats}
          className={`inline-flex min-h-9 cursor-pointer items-center justify-center rounded-sm border px-3.5 py-2 text-xs font-semibold transition-colors ${
            recordStatus === 'recorded'
              ? 'text-[var(--semantic-benefit)]'
              : 'border-[var(--border-strong)] bg-[var(--surface-content)] text-[var(--ink-primary)] active:bg-[var(--il-dio-wall-alt)] hover:bg-[var(--il-dio-wall)]'
          }`}
          style={
            recordStatus === 'recorded'
              ? { borderColor: 'var(--semantic-benefit)' }
              : undefined
          }
        >
          {recordStatus === 'submitting'
            ? '기록 중'
            : recordStatus === 'recorded'
              ? '익명 기록 완료'
              : '내 생애 익명 기록하기'}
        </button>
      </div>

      {showFeedback && (
        <div
          ref={feedbackRef}
          tabIndex={-1}
          role={recordStatus === 'error' ? 'alert' : 'status'}
          data-testid="il-record-stats-feedback"
          data-record-status={recordStatus}
          className="mt-3 flex items-stretch gap-2.5 border-y border-[var(--il-dio-floor-line)] bg-[var(--il-tint-band)] px-3 py-2 text-xs leading-snug"
        >
          <span
            aria-hidden="true"
            className={`w-0.5 shrink-0 self-stretch rounded-[2px] ${feedbackBarCls}`}
          />
          <p className={`break-keep ${feedbackTextCls}`}>
            {recordStatus === 'recorded' &&
              '순자산 금액 없이 출발 분위, 수명, 자산 구간, 삶의 축만 익명으로 집계했습니다.'}
            {recordStatus === 'duplicate' &&
              '오늘 같은 출발 분위 기록이 이미 반영되었습니다.'}
            {recordStatus === 'limited' &&
              '하루 최대 기록 한도에 도달했습니다. 내일 다시 참여할 수 있습니다.'}
            {recordStatus === 'error' &&
              '잠시 집계 저장소 연결이 원활하지 않습니다. 내 인생 아카이브에는 이미 저장되었습니다.'}
          </p>
        </div>
      )}

      {/* 3 Lifespan Summary Numbers */}
      <div
        data-il-stats-lifespan
        className="mt-4 grid grid-cols-3 divide-x divide-[var(--border-hairline)] border-y border-[var(--border-hairline)] bg-[var(--il-tint-soft)] py-2.5 tabular-num sm:py-3"
      >
        <div className="flex min-w-0 flex-col justify-between px-2 sm:px-4">
          <div className="whitespace-nowrap text-[10.5px] leading-tight text-[var(--ink-muted)] sm:text-[11px]">
            평균 수명
          </div>
          <div className="mt-1 text-[15px] font-bold text-[var(--ink-primary)] sm:text-base">
            <span className="font-mono-num">{activeTierStats.avgLifespanAge}</span>세
          </div>
        </div>
        <div className="flex min-w-0 flex-col justify-between px-2 sm:px-4">
          <div className="whitespace-nowrap text-[10.5px] leading-tight text-[var(--ink-muted)] sm:text-[11px]">
            60세 은퇴 정산
          </div>
          <div className="mt-1 text-[15px] font-bold text-[var(--ink-primary)] sm:text-base">
            <span className="font-mono-num">{activeTierStats.retired60SharePct}</span>%
          </div>
        </div>
        <div className="flex min-w-0 flex-col justify-between px-2 sm:px-4">
          <div className="whitespace-nowrap text-[10.5px] leading-tight text-[var(--ink-muted)] sm:text-[11px]">
            100세 이상 장수
          </div>
          <div className="mt-1 text-[15px] font-bold text-[var(--ink-primary)] sm:text-base">
            <span className="font-mono-num">{activeTierStats.cyberLongevitySharePct}</span>%
          </div>
        </div>
      </div>

      {/* Wealth Band + Life Axis 2-Column Monograph Breakdown */}
      <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2 md:gap-0 md:divide-x md:divide-[var(--border-hairline)]">
        <DistributionColumn
          title="최종 자산 구간"
          items={activeTierStats.wealthBands}
          myKey={result.openEnding.wealthBand}
          myPrefix="내 구간"
          className="md:pr-6"
        />
        <DistributionColumn
          title="삶의 핵심 축"
          items={displayedLifeAxes}
          myKey={result.openEnding.lifeAxis}
          myPrefix="내 궤적"
          className="md:pl-6"
        />
      </div>

      <div className="mt-6">
        <InvestorLifeArchiveDrawer
          archive={archive}
          open={archiveOpen}
          onToggle={onToggleArchive}
        />
      </div>
    </div>
  );
}
