import { useRef, useState } from 'react';
import {
  trackToolShare,
  type AnalyticsToolId,
} from '../../lib/analytics-events.js';
import type { ShareCardPayload } from '../../lib/tools/share-card-canvas.js';
import {
  runToolShareImage,
  runToolShareText,
  useTransientStatus,
} from './ToolSharedUi.js';

export interface ToolQuickShareBarProps {
  toolId: AnalyticsToolId;
  conditionUrl: string;
  summaryText: string;
  summaryTitle: string;
  cardPayload: ShareCardPayload;
  pngFilename: string;
  strategyCode?: string;
  compact?: boolean;
  hint?: string;
}

const SECONDARY_BTN_CLASS =
  'cursor-pointer rounded-[4px] border border-[var(--border-hairline)] bg-[var(--surface-canvas)] px-3 py-2 text-xs font-semibold text-[var(--ink-primary)] transition-colors duration-150 hover:border-[var(--accent-border)] hover:bg-[var(--surface-accent-soft)] hover:text-[var(--accent-ink)]';

export function ToolQuickShareBar({
  toolId,
  conditionUrl,
  summaryText,
  summaryTitle,
  cardPayload,
  pngFilename,
  strategyCode = 'condition_share',
  compact = false,
  hint = '입력 조건이 담긴 링크와 요약 텍스트를 블로그·카페에 바로 붙여넣을 수 있습니다.',
}: ToolQuickShareBarProps) {
  const linkStatus = useTransientStatus<'idle' | 'copied' | 'shared' | 'error'>('idle', 2200);
  const summaryStatus = useTransientStatus<'idle' | 'copied' | 'shared' | 'error'>('idle', 2200);
  const pngStatus = useTransientStatus<'idle' | 'saving' | 'saved' | 'error'>('idle', 2500);
  const [liveMessage, setLiveMessage] = useState<string>('');
  const lastLiveRef = useRef<string>('');

  const announce = (msg: string) => {
    const next = msg === lastLiveRef.current ? `${msg}\u00A0` : msg;
    lastLiveRef.current = next;
    setLiveMessage(next);
  };

  const handleCopyLink = async () => {
    if (import.meta.env.SSR && import.meta.env.PROD) return;
    try {
      const outcome = await runToolShareText({
        title: summaryTitle,
        text: summaryTitle,
        url: conditionUrl,
        clipboardText: conditionUrl,
        fallbackMethod: 'copy_link',
      });
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') {
        linkStatus.flash('error');
        announce('조건 링크 복사에 실패했습니다.');
        return;
      }
      linkStatus.flash(outcome === 'native_share' ? 'shared' : 'copied');
      announce(outcome === 'native_share' ? '조건 링크를 공유했습니다.' : '조건 링크를 복사했습니다.');
      trackToolShare({
        toolId,
        method: outcome === 'native_share' ? 'native_share' : 'copy_link',
        grade: cardPayload.grade,
        strategyCode,
        hasChallengeLink: true,
      });
    } catch {
      linkStatus.flash('error');
      announce('조건 링크 복사에 실패했습니다.');
    }
  };

  const handleCopySummary = async () => {
    if (import.meta.env.SSR && import.meta.env.PROD) return;
    try {
      const nativeText = summaryText.replace(conditionUrl, '').trim();
      const outcome = await runToolShareText({
        title: summaryTitle,
        text: nativeText,
        url: conditionUrl,
        clipboardText: summaryText,
        fallbackMethod: 'copy_text',
      });
      if (outcome === 'cancelled') return;
      if (outcome === 'failed') {
        summaryStatus.flash('error');
        announce('결과 요약 복사에 실패했습니다.');
        return;
      }
      summaryStatus.flash(outcome === 'native_share' ? 'shared' : 'copied');
      announce(outcome === 'native_share' ? '결과 요약을 공유했습니다.' : '결과 요약을 복사했습니다.');
      trackToolShare({
        toolId,
        method: outcome === 'native_share' ? 'native_share' : 'copy_text',
        grade: cardPayload.grade,
        strategyCode,
        hasChallengeLink: true,
      });
    } catch {
      summaryStatus.flash('error');
      announce('결과 요약 복사에 실패했습니다.');
    }
  };

  const handleSavePng = async () => {
    if ((import.meta.env.SSR && import.meta.env.PROD) || pngStatus.status === 'saving') return;
    pngStatus.setImmediate('saving');
    try {
      const { renderResultCardPngDataUrl } = await import('../../lib/tools/share-card-canvas.js');
      const dataUrl = await renderResultCardPngDataUrl(cardPayload);
      const outcome = await runToolShareImage({
        dataUrl,
        filename: pngFilename,
        title: summaryTitle,
        url: conditionUrl,
      });
      if (outcome === 'cancelled' || outcome === 'failed') {
        pngStatus.setImmediate('idle');
        if (outcome === 'failed') announce('결과 카드 저장에 실패했습니다.');
        return;
      }
      pngStatus.flash('saved');
      announce('결과 카드 PNG를 저장했습니다.');
      trackToolShare({
        toolId,
        method: outcome === 'native_share_image' ? 'native_share_image' : 'download_png',
        grade: cardPayload.grade,
        strategyCode,
        hasChallengeLink: true,
      });
    } catch {
      pngStatus.flash('error');
      announce('결과 카드 저장에 실패했습니다.');
    }
  };

  return (
    <div
      data-testid={`tool-quick-share-bar-${toolId}`}
      className={compact ? 'space-y-2 border-t border-[var(--border-hairline)] pt-3.5' : 'space-y-2 border-t border-[var(--border-hairline)] pt-4'}
    >
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button
          type="button"
          data-testid="quick-share-link-btn"
          onClick={() => void handleCopyLink()}
          className={SECONDARY_BTN_CLASS}
        >
          {linkStatus.status === 'copied'
            ? '링크 복사됨'
            : linkStatus.status === 'shared'
              ? '공유 완료'
              : linkStatus.status === 'error'
                ? '복사 실패'
                : '조건 링크 복사'}
        </button>
        <button
          type="button"
          data-testid="quick-share-summary-btn"
          onClick={() => void handleCopySummary()}
          className="cursor-pointer rounded-[4px] bg-[var(--ink-primary)] px-3 py-2 text-xs font-semibold text-[var(--surface-content)] transition-opacity duration-150 hover:opacity-90"
        >
          {summaryStatus.status === 'copied'
            ? '요약 복사됨'
            : summaryStatus.status === 'shared'
              ? '공유 완료'
              : summaryStatus.status === 'error'
                ? '복사 실패'
                : '결과 요약 복사'}
        </button>
        <button
          type="button"
          data-testid="quick-share-png-btn"
          data-png-status={pngStatus.status}
          onClick={() => void handleSavePng()}
          className={SECONDARY_BTN_CLASS}
        >
          {pngStatus.status === 'saving'
            ? '카드 생성 중…'
            : pngStatus.status === 'saved'
              ? '카드 저장됨'
              : pngStatus.status === 'error'
                ? '저장 실패'
                : '결과 카드 저장(PNG)'}
        </button>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
        <span className="break-keep">{hint}</span>
        <span role="status" aria-live="polite" className="font-semibold text-[var(--accent-ink)]">
          {liveMessage}
        </span>
      </div>
    </div>
  );
}
