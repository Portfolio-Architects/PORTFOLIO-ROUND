import type { AnalyticsToolId } from '../analytics-events.js';
import type { ShareCardPayload } from './share-card-canvas.js';
import { shareQ1TextOrCopy, trackQ1ToolShare } from './q1-share-dom.js';

export type QuickShareKind = 'link' | 'summary' | 'png';

const BTN_FALLBACK: Readonly<Record<QuickShareKind, string>> = {
  link: '조건 링크 복사',
  summary: '결과 요약 복사',
  png: '결과 카드 저장(PNG)',
};

function flashBtn(btn: HTMLButtonElement, label: string, kind: QuickShareKind, ms = 2200): void {
  const prev = Number(btn.dataset.q1TimerId ?? '0');
  if (prev) window.clearTimeout(prev);
  btn.textContent = label;
  btn.dataset.q1TimerId = String(window.setTimeout(() => {
    btn.textContent = BTN_FALLBACK[kind];
    delete btn.dataset.q1TimerId;
  }, ms));
}

export async function runQuickShareFromButton(
  bar: HTMLElement | null,
  btn: HTMLButtonElement,
  kind: QuickShareKind,
): Promise<void> {
  if (!bar || (import.meta.env.SSR && import.meta.env.PROD)) return;
  const toolId = bar.dataset.toolId as AnalyticsToolId | undefined;
  let cardPayload: ShareCardPayload | null;
  try {
    cardPayload = bar.dataset.cardPayload ? (JSON.parse(bar.dataset.cardPayload) as ShareCardPayload) : null;
  } catch {
    cardPayload = null;
  }
  if (!toolId || !cardPayload) return;

  const conditionUrl = bar.dataset.shareUrl ?? window.location.href;
  const summaryText = bar.dataset.shareSummary ?? '';
  const summaryTitle = bar.dataset.shareTitle ?? document.title;
  const pngFilename = bar.dataset.pngFilename ?? 'round-result.png';
  const strategyCode = bar.dataset.strategyCode ?? 'condition_share';
  const statusEl = bar.querySelector<HTMLElement>('[data-q1-live-status="1"]');
  const announce = (msg: string) => {
    if (statusEl && msg) statusEl.textContent = statusEl.textContent === msg ? `${msg}\u00A0` : msg;
  };

  if (kind === 'png') {
    if (btn.dataset.pngStatus === 'saving') return;
    btn.dataset.pngStatus = 'saving';
    btn.textContent = '카드 생성 중…';
    try {
      const [{ renderResultCardPngDataUrl }, { shareImageOrDownload }] = await Promise.all([
        import('./share-card-canvas.js'),
        import('../share/web-share.js'),
      ]);
      const dataUrl = await renderResultCardPngDataUrl(cardPayload);
      const outcome = await shareImageOrDownload({ dataUrl, filename: pngFilename, title: summaryTitle, url: conditionUrl });
      if (outcome === 'cancelled' || outcome === 'failed') {
        btn.dataset.pngStatus = 'idle';
        btn.textContent = BTN_FALLBACK.png;
        if (outcome === 'failed') announce('결과 카드 저장에 실패했습니다.');
        return;
      }
      btn.dataset.pngStatus = 'saved';
      flashBtn(btn, '카드 저장됨', 'png', 2500);
      announce('결과 카드 PNG를 저장했습니다.');
      trackQ1ToolShare({
        toolId,
        method: outcome === 'native_share_image' ? 'native_share_image' : 'download_png',
        grade: cardPayload.grade,
        strategyCode,
        hasChallengeLink: true,
      });
    } catch {
      btn.dataset.pngStatus = 'error';
      flashBtn(btn, '저장 실패', 'png', 2500);
      announce('결과 카드 저장에 실패했습니다.');
    }
    return;
  }

  const isLink = kind === 'link';
  try {
    const outcome = await shareQ1TextOrCopy({
      title: summaryTitle,
      text: isLink ? summaryTitle : summaryText.replace(conditionUrl, '').trim(),
      url: conditionUrl,
      clipboardText: isLink ? conditionUrl : summaryText,
      fallbackMethod: isLink ? 'copy_link' : 'copy_text',
    });
    if (outcome === 'cancelled') return;
    if (outcome === 'failed') {
      flashBtn(btn, '복사 실패', kind);
      announce(isLink ? '조건 링크 복사에 실패했습니다.' : '결과 요약 복사에 실패했습니다.');
      return;
    }
    const isNative = outcome === 'native_share';
    flashBtn(btn, isNative ? '공유 완료' : isLink ? '링크 복사됨' : '요약 복사됨', kind);
    announce(
      isLink
        ? isNative ? '조건 링크를 공유했습니다.' : '조건 링크를 복사했습니다.'
        : isNative ? '결과 요약을 공유했습니다.' : '결과 요약을 복사했습니다.',
    );
    trackQ1ToolShare({
      toolId,
      method: isNative ? 'native_share' : isLink ? 'copy_link' : 'copy_text',
      grade: cardPayload.grade,
      strategyCode,
      hasChallengeLink: true,
    });
  } catch {
    flashBtn(btn, '복사 실패', kind);
    announce(isLink ? '조건 링크 복사에 실패했습니다.' : '결과 요약 복사에 실패했습니다.');
  }
}

export async function runPrivacyCopyFromButton(btn: HTMLButtonElement): Promise<void> {
  if (import.meta.env.SSR && import.meta.env.PROD) return;
  const url = btn.dataset.q1CopyUrl ?? window.location.href;
  const clipboardText = btn.dataset.q1CopyText ?? '';
  const title = btn.dataset.q1CopyTitle ?? document.title;
  const fallback = btn.dataset.q1CopyFallback ?? '금액 숨긴 요약 복사';
  const prev = Number(btn.dataset.q1TimerId ?? '0');
  if (prev) window.clearTimeout(prev);
  const flash = (label: string) => {
    btn.textContent = label;
    btn.dataset.q1TimerId = String(window.setTimeout(() => {
      btn.textContent = fallback;
      delete btn.dataset.q1TimerId;
    }, 2200));
  };
  try {
    const outcome = await shareQ1TextOrCopy({
      title,
      text: clipboardText.replace(url, '').trim(),
      url,
      clipboardText,
      fallbackMethod: 'copy_text',
    });
    if (outcome === 'cancelled') return;
    flash(outcome === 'failed' ? '복사 실패' : outcome === 'native_share' ? '공유 완료' : '금액 숨긴 요약 복사됨');
  } catch {
    flash('복사 실패');
  }
}
