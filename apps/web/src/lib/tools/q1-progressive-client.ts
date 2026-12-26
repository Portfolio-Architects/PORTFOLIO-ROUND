import type {
  AnalyticsToolId,
  ShareSurface,
  ToolInteractTrigger,
} from '../analytics-events.js';
import {
  bindToolOutboundClickTracking,
  dispatchQ1Ga4Event,
  escapeCssAttrValue,
  Q1_SYNC_HEADER,
  Q1_SYNC_PARAM,
  trackQ1ShareEngage,
  trackQ1ShareLanding,
} from './q1-share-dom.js';
import { runPrivacyCopyFromButton, runQuickShareFromButton } from './quick-share-runner.js';

const DIVIDEND_BENCHMARK_KEYS = ['ct', 'cl', 'ld', 'tr', 'br', 'hd'] as const;
const SYNC_ERROR_MESSAGE = '계산 결과를 불러오지 못했습니다. 잠시 후 다시 시도하거나 조건을 다시 선택해 주세요.';
const THREADS_TOKEN_RE = /^threads(?:\.(?:net|com)|[_-]|$)/i;
const THREADS_HOST_RE = /(?:^|\.)threads\.(?:net|com)$/i;
const META_TRACKING_KEY_RE =
  /^(?:logging_media_(?:author_)?id|ranking_info_token|xmt|slof|fbclid|igsh(?:id)?)$/i;

export function stripQ1MetaTrackingSearch(search: string): { search: string; stripped: boolean } {
  if (!search) return { search: '', stripped: false };
  const sp = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  let stripped = false;
  for (const k of [...sp.keys()]) {
    if (META_TRACKING_KEY_RE.test(k)) {
      sp.delete(k);
      stripped = true;
    }
  }
  if (!stripped) return { search, stripped: false };
  const qs = sp.toString();
  return { search: qs ? `?${qs}` : '', stripped: true };
}

export function detectQ1LandingSource(
  search: string,
  referrer = '',
  bannerSource?: string | null,
): 'threads' | undefined {
  if (bannerSource === 'threads') return 'threads';
  const sp = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  for (const key of ['utm_source', 'ref', 'src']) {
    if (THREADS_TOKEN_RE.test((sp.get(key) ?? '').trim())) return 'threads';
  }
  try {
    if (referrer && THREADS_HOST_RE.test(new URL(referrer.trim()).hostname)) return 'threads';
  } catch {
    // Ignore malformed referrer
  }
  return undefined;
}

export function formatRangeTemplate(template: string, rawVal: number): string {
  const num = Number.isFinite(rawVal) ? rawVal : 0;
  return template
    .replace(/\{val1\}/g, num.toFixed(1))
    .replace(/\{inv100\}/g, String(Math.max(0, Math.round(100 - num))))
    .replace(/\{val\}/g, Math.round(num).toLocaleString('ko-KR'));
}

export function parseNumericFieldValue(raw: string, min: number, max: number): number {
  const digits = raw.replace(/[^\d]/g, '');
  const num = digits ? Number(digits) : Number.NaN;
  return Number.isFinite(num) ? Math.min(max, Math.max(min, Math.round(num))) : min > 0 ? min : 0;
}

export function serializeQ1FormParams(form: HTMLFormElement): URLSearchParams {
  const sp = new URLSearchParams();
  for (const el of form.querySelectorAll('input[name], select[name]')) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement) || !el.name) continue;
    sp.set(
      el.name,
      el instanceof HTMLInputElement && el.type === 'checkbox'
        ? (el.checked ? '1' : '0')
        : el instanceof HTMLInputElement && el.dataset.q1Numeric === '1'
          ? String(parseNumericFieldValue(el.value, Number(el.dataset.q1Min ?? '0'), Number(el.dataset.q1Max ?? '1000000')))
          : el.value,
    );
  }
  return sp;
}

export function extractPreservedBenchmarkParams(search: string): Array<readonly [string, string]> {
  const sp = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (sp.get('sh') !== '1') return [];
  const hasAllBenchKeys = DIVIDEND_BENCHMARK_KEYS.every((k) => {
    const val = sp.get(k);
    return val !== null && val.trim().length > 0;
  });
  if (!hasAllBenchKeys) return [];
  const entries: Array<readonly [string, string]> = [['sh', '1']];
  for (const key of DIVIDEND_BENCHMARK_KEYS) {
    entries.push([key, sp.get(key)!]);
  }
  const benchIns = sp.get('b_ins') ?? sp.get('ins');
  if (benchIns === 'employee' || benchIns === 'dependent' || benchIns === 'local') {
    entries.push(['b_ins', benchIns]);
  }
  return entries;
}

export function buildQ1SyncPaths(
  basePath: string,
  formParams?: URLSearchParams | null,
  preservedParams: ReadonlyArray<readonly [string, string]> = [],
): { historyPath: string; fetchPath: string } {
  const cleanParams = new URLSearchParams();
  if (formParams) {
    for (const [k, v] of formParams.entries()) {
      if (k === Q1_SYNC_PARAM || META_TRACKING_KEY_RE.test(k)) continue;
      cleanParams.set(k, v);
    }
  }
  for (const [k, v] of preservedParams) {
    if (k === Q1_SYNC_PARAM || META_TRACKING_KEY_RE.test(k) || cleanParams.has(k)) continue;
    cleanParams.set(k, v);
  }
  const cleanQs = cleanParams.toString();
  const historyPath = cleanQs ? `${basePath}?${cleanQs}` : basePath;

  const fetchParams = new URLSearchParams(cleanParams);
  fetchParams.set(Q1_SYNC_PARAM, '1');
  const fetchPath = `${basePath}?${fetchParams.toString()}`;
  return { historyPath, fetchPath };
}

export function applyQ1SyncRegions(root: HTMLElement, incomingDoc: Document): number {
  let updated = 0;
  for (const cur of root.querySelectorAll<HTMLElement>('[data-q1-sync]')) {
    const key = cur.dataset.q1Sync;
    const next = key
      ? incomingDoc.querySelector<HTMLElement>(`[data-q1-sync="${escapeCssAttrValue(key)}"]`)
      : null;
    if (next) {
      cur.replaceWith(document.importNode(next, true));
      updated += 1;
    }
  }
  return updated;
}

function setQ1SyncBusy(root: HTMLElement, busy: boolean): void {
  const aside = root.querySelector<HTMLElement>('[data-q1-sync="result-aside"]');
  if (busy) {
    root.setAttribute('aria-busy', 'true');
    if (aside) {
      aside.setAttribute('aria-busy', 'true');
      aside.classList.add('opacity-75');
    }
  } else {
    root.removeAttribute('aria-busy');
    if (aside) {
      aside.removeAttribute('aria-busy');
      aside.classList.remove('opacity-75');
    }
  }
}

function setQ1SyncError(root: HTMLElement, message: string | null): void {
  const errEl = root.querySelector<HTMLElement>('[data-q1-sync-status="1"]');
  if (errEl) {
    if (message) {
      errEl.textContent = message;
      errEl.classList.remove('hidden');
    } else {
      errEl.textContent = '';
      errEl.classList.add('hidden');
    }
    return;
  }
  const fallbackEl = root.querySelector<HTMLElement>('[data-q1-live-status="1"]');
  if (fallbackEl && message) {
    fallbackEl.textContent = message;
  }
}

function updateRangeLabel(slider: HTMLInputElement): void {
  const tpl = slider.dataset.q1LabelTemplate;
  const labelEl = tpl
    ? slider.closest<HTMLElement>('[data-q1-range-wrap="1"]')?.querySelector<HTMLElement>('[data-q1-range-label="1"]')
    : null;
  if (tpl && labelEl) labelEl.textContent = formatRangeTemplate(tpl, Number(slider.value));
}

function updateLayout(form: HTMLFormElement): void {
  for (const el of form.querySelectorAll<HTMLElement>('[data-q1-show-when-field]')) {
    const ctrl = form.elements.namedItem(el.dataset.q1ShowWhenField || '') as HTMLInputElement | null;
    el.classList.toggle('hidden', !ctrl || ctrl.value !== (el.dataset.q1ShowWhenValue ?? ''));
  }
  for (const el of form.querySelectorAll<HTMLElement>('[data-q1-span-when-not-field]')) {
    const ctrl = form.elements.namedItem(el.dataset.q1SpanWhenNotField || '') as HTMLInputElement | null;
    el.classList.toggle('sm:col-span-2', Boolean(ctrl && ctrl.value !== (el.dataset.q1SpanWhenNotValue ?? '')));
  }
}

function applyFieldMap(form: HTMLFormElement, entries: Iterable<[string, string | boolean]>): void {
  for (const [field, val] of entries) {
    const ctrl = form.elements.namedItem(field) as HTMLInputElement | HTMLSelectElement | null;
    if (!ctrl) continue;
    if (ctrl instanceof HTMLInputElement && ctrl.type === 'checkbox') {
      ctrl.checked = val === true || val === '1' || val === 'true';
    } else if (ctrl instanceof HTMLInputElement && ctrl.dataset.q1Numeric === '1') {
      const num = parseNumericFieldValue(String(val), Number(ctrl.dataset.q1Min ?? '0'), Number(ctrl.dataset.q1Max ?? '1000000'));
      ctrl.value = ctrl.dataset.q1AllowBlank === '1' && num === 0 ? '' : num.toLocaleString('ko-KR');
    } else {
      ctrl.value = String(val);
      if (ctrl instanceof HTMLInputElement && ctrl.type === 'range') updateRangeLabel(ctrl);
    }
    const mirror = form.querySelector<HTMLInputElement>(`input[data-q1-mirror="${escapeCssAttrValue(field)}"]`);
    if (mirror) {
      mirror.value = String(parseNumericFieldValue(String(val), Number(mirror.min || '0'), Number(mirror.max || '100000')));
      updateRangeLabel(mirror);
    }
  }
  updateLayout(form);
}

export function initQ1ProgressiveTools(): void {
  const root = document.querySelector<HTMLElement>('[data-q1-tool-root]');
  const form = root?.querySelector<HTMLFormElement>('[data-q1-form="1"]');
  if (!root || !form || root.dataset.q1Bound === '1') return;
  root.dataset.q1Bound = '1';

  const toolId = root.dataset.q1ToolRoot as AnalyticsToolId | undefined;
  const surface = root.dataset.q1Surface as ShareSurface | undefined;
  const hasShared = root.dataset.q1HasShared === '1';
  const basePath = new URL(form.getAttribute('action') || window.location.pathname, window.location.origin).pathname;
  const preservedBenchParams = extractPreservedBenchmarkParams(
    root.dataset.q1BenchQuery || window.location.search,
  );
  const landingSource = detectQ1LandingSource(
    window.location.search,
    document.referrer || '',
    document.querySelector<HTMLElement>('[data-testid="tool-social-landing-banner"]')?.dataset.landingSource,
  );
  if (window.location.search && typeof window.history?.replaceState === 'function') {
    const cleaned = stripQ1MetaTrackingSearch(window.location.search);
    if (cleaned.stripped) {
      window.history.replaceState(null, '', `${window.location.pathname}${cleaned.search}${window.location.hash}`);
    }
  }

  let trackedFirst = false;
  let timer = 0;
  let activeCtrl: AbortController | null = null;

  if (hasShared && surface) trackQ1ShareLanding({ surface, shareKind: 'scorecard', sharedRefId: 'shared_condition' });
  if (toolId) bindToolOutboundClickTracking(toolId);

  const recordFirst = (trigger: ToolInteractTrigger) => {
    if (trackedFirst || !toolId) return;
    trackedFirst = true;
    dispatchQ1Ga4Event('tool_first_interact', {
      tool_id: toolId,
      trigger,
      from_share: hasShared || undefined,
      landing_source: landingSource,
    });
    if (hasShared && surface) trackQ1ShareEngage({ surface, shareKind: 'scorecard', action: trigger });
  };

  const syncFromServer = async (
    params: URLSearchParams | null,
    syncInputs = false,
    keepBench = true,
  ) => {
    activeCtrl?.abort();
    const ctrl = new AbortController();
    activeCtrl = ctrl;
    const { historyPath, fetchPath } = buildQ1SyncPaths(
      basePath,
      params,
      keepBench ? preservedBenchParams : [],
    );
    setQ1SyncBusy(root, true);
    setQ1SyncError(root, null);
    try {
      const res = await fetch(fetchPath, {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': Q1_SYNC_HEADER },
        signal: ctrl.signal,
      });
      if (!res.ok) {
        if (activeCtrl === ctrl) {
          setQ1SyncBusy(root, false);
          setQ1SyncError(root, SYNC_ERROR_MESSAGE);
        }
        return;
      }
      const html = await res.text();
      if (ctrl.signal.aborted || activeCtrl !== ctrl) return;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      applyQ1SyncRegions(root, doc);
      if (syncInputs) {
        const inc = doc.querySelector<HTMLFormElement>('[data-q1-form="1"]');
        if (inc) {
          const pairs: Array<[string, string | boolean]> = [];
          for (const el of inc.querySelectorAll('input[name], select[name]')) {
            if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) {
              pairs.push([el.name, el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el.value]);
            }
          }
          applyFieldMap(form, pairs);
        }
      }
      setQ1SyncBusy(root, false);
      setQ1SyncError(root, null);
      window.history.replaceState(null, '', historyPath);
    } catch {
      if (ctrl.signal.aborted || activeCtrl !== ctrl) return;
      setQ1SyncBusy(root, false);
      setQ1SyncError(root, SYNC_ERROR_MESSAGE);
    }
  };

  const scheduleSync = (ms: number) => {
    window.clearTimeout(timer);
    const run = () => {
      void syncFromServer(serializeQ1FormParams(form), false, true);
    };
    if (ms <= 0) run();
    else timer = window.setTimeout(run, ms);
  };

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    recordFirst('input');
    scheduleSync(0);
  });

  form.addEventListener('input', (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLInputElement)) return;
    if (t.type === 'range') {
      recordFirst('slider');
      updateRangeLabel(t);
      const paired = t.dataset.q1Mirror ? (form.elements.namedItem(t.dataset.q1Mirror) as HTMLInputElement | null) : null;
      if (paired) paired.value = Number(t.value).toLocaleString('ko-KR');
      scheduleSync(130);
    } else if (t.dataset.q1Numeric === '1') {
      recordFirst('input');
      const parsed = parseNumericFieldValue(t.value, Number(t.dataset.q1Min ?? '0'), Number(t.dataset.q1Max ?? '1000000'));
      const mirror = form.querySelector<HTMLInputElement>(`input[data-q1-mirror="${escapeCssAttrValue(t.name)}"]`);
      if (mirror) {
        mirror.value = String(parsed);
        updateRangeLabel(mirror);
      }
      scheduleSync(220);
    }
  });

  form.addEventListener('focusout', (ev) => {
    const t = ev.target;
    if (!(t instanceof HTMLInputElement) || t.dataset.q1Numeric !== '1') return;
    const parsed = parseNumericFieldValue(t.value, Number(t.dataset.q1Min ?? '0'), Number(t.dataset.q1Max ?? '1000000'));
    t.value = t.dataset.q1AllowBlank === '1' && parsed === 0 ? '' : parsed.toLocaleString('ko-KR');
  });

  form.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === 'checkbox')) {
      recordFirst((t.dataset.q1Trigger as ToolInteractTrigger | undefined) ?? (t instanceof HTMLSelectElement ? 'input' : 'strategy_toggle'));
      scheduleSync(0);
    }
  });

  root.addEventListener('click', (ev) => {
    const el = ev.target as Element | null;
    if (el?.closest('[data-q1-reset="1"]')) {
      ev.preventDefault();
      void syncFromServer(null, true, false);
      return;
    }
    const setBtn = el?.closest<HTMLButtonElement>('[data-q1-set]');
    if (setBtn && form.contains(setBtn)) {
      recordFirst((setBtn.dataset.q1Trigger as ToolInteractTrigger | undefined) ?? 'mode_switch');
      if (toolId && setBtn.dataset.q1TrackGroup && setBtn.dataset.q1TrackValue) {
        dispatchQ1Ga4Event('tool_option_select', {
          tool_id: toolId,
          option_group: setBtn.dataset.q1TrackGroup,
          option_value: setBtn.dataset.q1TrackValue,
          landing_source: landingSource,
        });
      }
      try {
        applyFieldMap(form, Object.entries(JSON.parse(setBtn.dataset.q1Set || '{}') as Record<string, string>));
        scheduleSync(0);
      } catch {
        // Ignore malformed preset attribute
      }
      return;
    }
    const shareBtn = el?.closest<HTMLButtonElement>(
      '[data-testid="quick-share-link-btn"], [data-testid="quick-share-summary-btn"], [data-testid="quick-share-png-btn"]',
    );
    if (shareBtn) {
      const tid = shareBtn.dataset.testid;
      void runQuickShareFromButton(
        shareBtn.closest<HTMLElement>('[data-q1-share-bar="1"]'),
        shareBtn,
        tid === 'quick-share-link-btn' ? 'link' : tid === 'quick-share-summary-btn' ? 'summary' : 'png',
      );
      return;
    }
    const copyBtn = el?.closest<HTMLButtonElement>('[data-q1-copy-text]');
    if (copyBtn) void runPrivacyCopyFromButton(copyBtn);
  });
}

if (typeof document !== 'undefined') initQ1ProgressiveTools();
