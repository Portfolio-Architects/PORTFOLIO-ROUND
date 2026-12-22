import { useEffect, useRef, useState } from 'react';
import { trackHomeSectorShare, trackShareLanding } from '../../lib/analytics-events.js';
import type { SectorFlowPeriod } from '../../lib/sector-flow.js';
import type { SectorFlowCardRow } from '../../lib/share/sector-flow-card-canvas.js';
import { buildHomeSectorFlowShareUrl, FLOW_PERIOD_LABELS } from '../../lib/share/share-codec-core.js';

export interface SectorFlowShareBarProps {
  period: SectorFlowPeriod;
  dateRangeDisplay?: string;
  upCount: number;
  downCount: number;
  leaderTicker?: string | null;
  rows: readonly SectorFlowCardRow[];
  fromSharedHome?: boolean;
}

export function SectorFlowShareBar({
  period,
  dateRangeDisplay,
  upCount,
  downCount,
  leaderTicker,
  rows,
  fromSharedHome = false,
}: SectorFlowShareBarProps) {
  const [cardStatus, setCardStatus] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [linkStatus, setLinkStatus] = useState<'idle' | 'copied' | 'shared'>('idle');
  const trackedLandingRef = useRef(false);
  const cardTimerRef = useRef<number | undefined>(undefined);
  const linkTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!fromSharedHome || trackedLandingRef.current) return;
    trackedLandingRef.current = true;
    trackShareLanding({
      surface: 'home',
      shareKind: 'sector_flow',
      sharedRefId: period,
    });
  }, [fromSharedHome, period]);

  const resolveShareUrl = () => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'https://roundfolio.net';
    return buildHomeSectorFlowShareUrl(origin, period);
  };

  const handleShareCard = async () => {
    if (import.meta.env.SSR || cardStatus === 'busy' || rows.length === 0) return;
    if (cardTimerRef.current) window.clearTimeout(cardTimerRef.current);
    setCardStatus('busy');
    try {
      const [{ renderSectorFlowCardPngDataUrl }, { shareImageOrDownload }] = await Promise.all([
        import('../../lib/share/sector-flow-card-canvas.js'),
        import('../../lib/share/web-share.js'),
      ]);
      const dataUrl = await renderSectorFlowCardPngDataUrl({
        period,
        dateRangeDisplay,
        upCount,
        downCount,
        rows,
      });
      const shareUrl = resolveShareUrl();
      const outcome = await shareImageOrDownload({
        dataUrl,
        filename: `round-sector-flow-${period}.png`,
        title: `라운드 미국 섹터 자금 흐름 (${FLOW_PERIOD_LABELS[period]})`,
        url: shareUrl,
      });
      if (outcome === 'cancelled' || outcome === 'failed') {
        setCardStatus('idle');
        return;
      }
      trackHomeSectorShare({
        period,
        leaderTicker,
        method: outcome === 'native_share_image' ? 'native_share_image' : 'download_png',
      });
      setCardStatus('done');
      cardTimerRef.current = window.setTimeout(() => setCardStatus('idle'), 2400);
    } catch {
      setCardStatus('error');
      cardTimerRef.current = window.setTimeout(() => setCardStatus('idle'), 2400);
    }
  };

  const handleCopyLink = async () => {
    if (import.meta.env.SSR) return;
    try {
      const { shareTextOrCopy } = await import('../../lib/share/web-share.js');
      const shareUrl = resolveShareUrl();
      const outcome = await shareTextOrCopy({
        title: `라운드 미국 섹터 자금 흐름 (${FLOW_PERIOD_LABELS[period]})`,
        text: `미국 섹터 자금 흐름 (${FLOW_PERIOD_LABELS[period]})`,
        url: shareUrl,
        clipboardText: shareUrl,
        fallbackMethod: 'copy_link',
      });
      if (outcome === 'cancelled' || outcome === 'failed') return;
      trackHomeSectorShare({
        period,
        leaderTicker,
        method: outcome === 'native_share' ? 'native_share' : 'copy_link',
      });
      setLinkStatus(outcome === 'native_share' ? 'shared' : 'copied');
      if (linkTimerRef.current) window.clearTimeout(linkTimerRef.current);
      linkTimerRef.current = window.setTimeout(() => setLinkStatus('idle'), 2000);
    } catch {
      // Ignore transient share runtime errors
    }
  };

  return (
    <div
      data-testid="sector-flow-share-bar"
      className="flex items-center justify-between gap-2 border-b border-[var(--border-hairline)] py-3.5 text-xs"
    >
      <span className="text-[11.5px] font-medium text-[var(--ink-muted)]">오늘 흐름 공유</span>
      <div className="flex items-center gap-3">
        <button
          type="button"
          data-testid="sector-flow-share-card-btn"
          data-card-status={cardStatus}
          disabled={cardStatus === 'busy' || rows.length === 0}
          onClick={handleShareCard}
          className="cursor-pointer font-semibold text-[var(--accent-ink)] underline decoration-[var(--accent-border)] underline-offset-4 transition-colors duration-150 hover:decoration-current disabled:cursor-not-allowed disabled:opacity-45"
        >
          {cardStatus === 'busy'
            ? '카드 생성 중'
            : cardStatus === 'done'
              ? '저장됨'
              : cardStatus === 'error'
                ? '저장 실패'
                : '흐름 카드 공유'}
        </button>
        <button
          type="button"
          data-testid="sector-flow-share-link-btn"
          onClick={handleCopyLink}
          className="cursor-pointer font-semibold text-[var(--ink-secondary)] transition-colors duration-150 hover:text-[var(--ink-primary)]"
        >
          {linkStatus === 'copied'
            ? '복사됨'
            : linkStatus === 'shared'
              ? '공유됨'
              : '링크 복사'}
        </button>
      </div>
    </div>
  );
}
