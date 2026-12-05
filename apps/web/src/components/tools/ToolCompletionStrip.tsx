import { useEffect, useState } from 'react';
import {
  countCompletedTools,
  readToolProgress,
  TOOL_PROGRESS_EVENT,
  type ToolProgressMap,
} from '../../lib/tools/tool-progress.js';
import type { ToolId } from '../../lib/tools/ranking-stats.js';

interface ToolCompletionStripProps {
  variant: 'hub' | 'home' | 'next';
  currentToolId?: ToolId;
}

const TOOL_META: Record<
  ToolId,
  { href: string; title: string; subtitle: string; cta: string }
> = {
  'us-stock-tax': {
    href: '/tools/us-stock-tax',
    title: '해외주식 양도소득세 계산기',
    subtitle: '손익통산, 2년 분할 익절, 배우자 증여로 줄일 수 있는 양도세를 확인합니다.',
    cta: '양도세 계산하러 가기',
  },
  'tax-saving-accounts': {
    href: '/tools/tax-saving-accounts',
    title: '연금저축·ISA vs 미국 직투 비교',
    subtitle: '2026년 세법 기준 4가지 계좌 전략의 세후 실수령액 격차를 시뮬레이션합니다.',
    cta: '절세계좌 비교하러 가기',
  },
};

export function ToolCompletionStrip({ variant, currentToolId }: ToolCompletionStripProps) {
  const [progress, setProgress] = useState<ToolProgressMap>({});

  useEffect(() => {
    setProgress(readToolProgress());
    const sync = () => setProgress(readToolProgress());
    window.addEventListener(TOOL_PROGRESS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(TOOL_PROGRESS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const completedCount = countCompletedTools(progress);

  if (variant === 'next' && currentToolId) {
    const otherId: ToolId =
      currentToolId === 'us-stock-tax' ? 'tax-saving-accounts' : 'us-stock-tax';
    const other = TOOL_META[otherId];
    const otherDone = progress[otherId];

    return (
      <div
        data-testid="tool-next-challenge"
        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-hairline)] pb-3">
          <div className="text-xs font-bold text-[var(--ink-primary)]">
            {otherDone ? '두 번째 계산기 다시 확인하기' : '아직 안 해본 계산기 이어서 해보기'}
          </div>
          <div
            data-testid="tool-completion-count"
            className="text-xs font-semibold text-[var(--ink-secondary)]"
          >
            완료 진행도{' '}
            <span className="font-mono-num font-bold text-[var(--accent-ink)]">
              {completedCount}/2
            </span>
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[15.5px] font-bold text-[var(--ink-primary)]">{other.title}</h3>
              {otherDone && (
                <span className="text-xs font-bold text-[var(--semantic-benefit)]">
                  <span className="font-mono-num">{otherDone.bestGrade}</span>등급 완료
                </span>
              )}
            </div>
            <p className="mt-1 break-keep text-[13px] leading-[1.6] text-[var(--ink-secondary)]">
              {other.subtitle}
            </p>
          </div>
          <a
            href={other.href}
            className="inline-flex shrink-0 items-center justify-center rounded-lg bg-[var(--ink-primary)] px-4 py-2 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
          >
            {other.cta}
          </a>
        </div>
      </div>
    );
  }

  if (variant === 'home') {
    return (
      <div
        data-testid="home-tools-progress"
        className="flex flex-wrap items-center gap-3 text-xs text-[var(--ink-secondary)]"
      >
        <span>
          완료한 계산기{' '}
          <strong className="font-mono-num text-[var(--ink-primary)]">{completedCount}/2</strong>
        </span>
        {progress['us-stock-tax'] && (
          <span className="text-[var(--semantic-benefit)]">
            양도세 <span className="font-mono-num font-bold">{progress['us-stock-tax'].bestGrade}</span>등급
          </span>
        )}
        {progress['tax-saving-accounts'] && (
          <span className="text-[var(--semantic-benefit)]">
            절세계좌{' '}
            <span className="font-mono-num font-bold">{progress['tax-saving-accounts'].bestGrade}</span>
            등급
          </span>
        )}
      </div>
    );
  }

  // variant === 'hub'
  const pct = Math.round((completedCount / 2) * 100);
  return (
    <div
      data-testid="hub-tools-progress"
      className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-content)] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-[13px] font-bold text-[var(--ink-primary)]">
          절세 점검 완료 현황
        </div>
        <div className="text-xs font-semibold text-[var(--ink-secondary)]">
          <span
            data-testid="hub-completion-ratio"
            className="font-mono-num font-bold text-[var(--accent-ink)]"
          >
            {completedCount}/2
          </span>{' '}
          완료
        </div>
      </div>
      <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--surface-recessed)]">
        <div
          className="h-full rounded-full bg-[var(--brand-coral)] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-[var(--ink-secondary)]">
        {(['us-stock-tax', 'tax-saving-accounts'] as const).map((id) => {
          const done = progress[id];
          const label = id === 'us-stock-tax' ? '해외주식 양도세' : '절세계좌 비교';
          return (
            <span key={id} className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: done ? 'var(--semantic-benefit)' : 'var(--border-strong)',
                }}
              />
              <span>{label}</span>
              {done ? (
                <span className="font-semibold text-[var(--semantic-benefit)]">
                  <span className="font-mono-num">{done.bestGrade}</span>등급
                </span>
              ) : (
                <span className="text-[var(--ink-muted)]">미완료</span>
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
}
