import type {
  AnalyticsToolId,
  ShareMethod,
  ShareSurface,
  ToolInteractTrigger,
} from '../analytics-events.js';
import type { ToolGrade } from './us-stock-tax.js';

export const Q1_SYNC_PARAM = '_q1sync';
export const Q1_SYNC_HEADER = 'round-q1-sync';

const GA4_IGNORE_KEY = 'round-ga-ignore';
const VALID_GA4_EVENT_RE = /^[a-z][a-z0-9_]{0,39}$/;

const TOOL_PATH_TO_ID: Readonly<Record<string, AnalyticsToolId>> = {
  '/tools/us-stock-tax': 'us-stock-tax',
  '/tools/tax-saving-accounts': 'tax-saving-accounts',
  '/tools/dividend-tax': 'dividend-tax',
  '/tools/us-etf-real-cost': 'us-etf-real-cost',
  '/tools/productive-isa': 'productive-isa',
  '/tools/dependent-1m-check': 'dependent-1m-check',
};

const VALID_TOOL_IDS = new Set<AnalyticsToolId>(Object.values(TOOL_PATH_TO_ID));

export type Q1TextShareOutcome = 'native_share' | 'copy_text' | 'copy_link' | 'cancelled' | 'failed';

export function escapeCssAttrValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, '\\$&');
}

function isLocalOrPreviewHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  return (
    !normalized ||
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.pages.dev')
  );
}

function sanitizeHrefPath(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      return new URL(trimmed).pathname || '/';
    } catch {
      return '';
    }
  }
  const qIdx = trimmed.indexOf('?');
  return (qIdx >= 0 ? trimmed.slice(0, qIdx) : trimmed).trim();
}

export function dispatchQ1Ga4Event(
  eventName: string,
  params?: Record<string, string | number | boolean | null | undefined>,
): boolean {
  if (typeof window === 'undefined' || !VALID_GA4_EVENT_RE.test(eventName)) return false;
  try {
    const hostname = window.location?.hostname ?? '';
    if (isLocalOrPreviewHost(hostname)) return false;
    if (window.navigator?.webdriver === true) return false;
    try {
      if (window.localStorage.getItem(GA4_IGNORE_KEY) === '1') return false;
    } catch {
      // Ignore storage access errors in restricted browsers
    }
    if (typeof window.gtag !== 'function') return false;

    const cleaned: Record<string, string | number> = {};
    let count = 0;
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value === undefined || value === null) continue;
        if (typeof value === 'boolean') {
          cleaned[key] = value ? 1 : 0;
          count += 1;
        } else if (typeof value === 'number') {
          if (!Number.isFinite(value)) continue;
          cleaned[key] = value === 0 ? 0 : value;
          count += 1;
        } else if (typeof value === 'string') {
          const trimmed = value.trim();
          if (!trimmed) continue;
          let clipped = trimmed.slice(0, 100);
          if (
            clipped.length > 0 &&
            clipped.charCodeAt(clipped.length - 1) >= 0xd800 &&
            clipped.charCodeAt(clipped.length - 1) <= 0xdbff
          ) {
            clipped = clipped.slice(0, -1);
          }
          if (!clipped) continue;
          cleaned[key] = clipped;
          count += 1;
        }
      }
    }
    if (count > 0) window.gtag('event', eventName, cleaned);
    else window.gtag('event', eventName);
    return true;
  } catch {
    return false;
  }
}

export function trackQ1ShareLanding(params: {
  surface: ShareSurface;
  shareKind: string;
  sharedRefId?: string;
}): boolean {
  return dispatchQ1Ga4Event('share_landing', {
    surface: params.surface,
    share_kind: params.shareKind,
    shared_ref_id: params.sharedRefId,
  });
}

export function trackQ1ShareEngage(params: {
  surface: ShareSurface;
  shareKind: string;
  action: string;
}): boolean {
  return dispatchQ1Ga4Event('share_engage', {
    surface: params.surface,
    share_kind: params.shareKind,
    action: params.action,
  });
}

export function trackQ1FirstInteract(
  toolId: AnalyticsToolId,
  trigger: ToolInteractTrigger,
  options?: { fromShare?: boolean },
): boolean {
  return dispatchQ1Ga4Event('tool_first_interact', {
    tool_id: toolId,
    trigger,
    from_share: options?.fromShare,
  });
}

export function trackQ1OptionSelect(params: {
  toolId: AnalyticsToolId;
  optionGroup: string;
  optionValue: string;
}): boolean {
  return dispatchQ1Ga4Event('tool_option_select', {
    tool_id: params.toolId,
    option_group: params.optionGroup,
    option_value: params.optionValue,
  });
}

export function trackQ1ToolShare(params: {
  toolId: AnalyticsToolId;
  method: ShareMethod;
  grade: ToolGrade;
  strategyCode: string;
  hasChallengeLink?: boolean;
}): boolean {
  return dispatchQ1Ga4Event('share', {
    method: params.method,
    content_type: 'tool_result',
    item_id: params.toolId,
    grade: params.grade,
    strategy_code: params.strategyCode,
    has_challenge_link: params.hasChallengeLink,
  });
}

export function bindToolOutboundClickTracking(toolId: AnalyticsToolId): () => void {
  const onOutboundClick = (ev: MouseEvent) => {
    const targetEl = ev.target as Element | null;
    const nextAnchor = targetEl?.closest<HTMLAnchorElement>(
      'a[data-tool-next-from][data-tool-next-to]',
    );
    if (nextAnchor) {
      const from = nextAnchor.dataset.toolNextFrom;
      const to = nextAnchor.dataset.toolNextTo as AnalyticsToolId | undefined;
      if (from === toolId && to && VALID_TOOL_IDS.has(to)) {
        dispatchQ1Ga4Event('tool_next_click', { from_tool_id: from, to_tool_id: to });
      }
      return;
    }

    const briefingLink = targetEl?.closest<HTMLAnchorElement>('a[data-tool-briefing-target]');
    if (briefingLink) {
      const targetType = briefingLink.getAttribute('data-tool-briefing-target');
      if (targetType === 'faq_briefing' || targetType === 'investor_life' || targetType === 'research') {
        dispatchQ1Ga4Event('tool_briefing_click', {
          tool_id: toolId,
          target_type: targetType,
          target_href: sanitizeHrefPath(briefingLink.getAttribute('href') || ''),
        });
      }
      return;
    }

    const guideAnchor = targetEl?.closest<HTMLAnchorElement>('#tool-guide a[href]');
    if (!guideAnchor) return;
    const href = guideAnchor.getAttribute('href') || '';
    const cleanPath = href.split(/[?#]/)[0] ?? '';
    const linkedTool = TOOL_PATH_TO_ID[cleanPath];
    if (linkedTool && linkedTool !== toolId) {
      dispatchQ1Ga4Event('tool_next_click', { from_tool_id: toolId, to_tool_id: linkedTool });
    } else if (cleanPath.startsWith('/briefings/')) {
      dispatchQ1Ga4Event('tool_briefing_click', {
        tool_id: toolId,
        target_type: 'faq_briefing',
        target_href: sanitizeHrefPath(href),
      });
    } else if (cleanPath === '/investor-life') {
      dispatchQ1Ga4Event('tool_briefing_click', {
        tool_id: toolId,
        target_type: 'investor_life',
        target_href: sanitizeHrefPath(href),
      });
    }
  };
  document.addEventListener('click', onOutboundClick);
  return () => document.removeEventListener('click', onOutboundClick);
}

async function copyTextFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  if (typeof document === 'undefined' || !document.body) return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const legacyExec = Reflect.get(document, 'execCommand');
    const ok =
      typeof legacyExec === 'function' &&
      Boolean((legacyExec as (commandId: string) => boolean).call(document, 'copy'));
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export async function shareQ1TextOrCopy(options: {
  title: string;
  text: string;
  url: string;
  clipboardText?: string;
  fallbackMethod?: 'copy_text' | 'copy_link';
}): Promise<Q1TextShareOutcome> {
  const coarsePointer =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const mobileUa =
    typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const canNative =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    (coarsePointer || mobileUa);

  if (canNative) {
    try {
      const nativeText =
        options.url && options.text.includes(options.url)
          ? options.text.replace(options.url, '').replace(/\s+$/, '').trim()
          : options.text;
      await navigator.share({
        title: options.title,
        ...(nativeText ? { text: nativeText } : {}),
        url: options.url,
      });
      return 'native_share';
    } catch (err) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  const copied = await copyTextFallback(options.clipboardText ?? options.text);
  if (!copied) return 'failed';
  return options.fallbackMethod ?? 'copy_text';
}
