import {
  trackShareEngage,
  trackShareLanding,
  trackToolFirstInteract,
  trackToolOptionSelect,
  type AnalyticsToolId,
  type ShareSurface,
  type ToolInteractTrigger,
} from '../analytics-events.js';
import { bindToolOutboundClickTracking } from '../../components/tools/ToolSharedUi.js';
import { runPrivacyCopyFromButton, runQuickShareFromButton } from './quick-share-runner.js';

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

export function applyQ1SyncRegions(root: HTMLElement, incomingDoc: Document): number {
  let updated = 0;
  for (const cur of root.querySelectorAll<HTMLElement>('[data-q1-sync]')) {
    const key = cur.dataset.q1Sync;
    const next = key ? incomingDoc.querySelector<HTMLElement>(`[data-q1-sync="${CSS.escape(key)}"]`) : null;
    if (next) {
      cur.replaceWith(document.importNode(next, true));
      updated += 1;
    }
  }
  return updated;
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
    const mirror = form.querySelector<HTMLInputElement>(`input[data-q1-mirror="${CSS.escape(field)}"]`);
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

  let trackedFirst = false;
  let timer = 0;
  let activeCtrl: AbortController | null = null;

  if (hasShared && surface) trackShareLanding({ surface, shareKind: 'scorecard', sharedRefId: 'shared_condition' });
  if (toolId) bindToolOutboundClickTracking(toolId);

  const recordFirst = (trigger: ToolInteractTrigger) => {
    if (trackedFirst || !toolId) return;
    trackedFirst = true;
    trackToolFirstInteract(toolId, trigger, hasShared ? { fromShare: true } : undefined);
    if (hasShared && surface) trackShareEngage({ surface, shareKind: 'scorecard', action: trigger });
  };

  const syncFromServer = async (targetPath: string, syncInputs = false) => {
    activeCtrl?.abort();
    const ctrl = new AbortController();
    activeCtrl = ctrl;
    try {
      const res = await fetch(targetPath, { credentials: 'same-origin', headers: { 'X-Requested-With': 'round-q1-sync' }, signal: ctrl.signal });
      if (!res.ok) return;
      const html = await res.text();
      if (ctrl.signal.aborted) return;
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
      window.history.replaceState(null, '', targetPath);
    } catch {
      // Native form submit remains available on transient errors
    }
  };

  const scheduleSync = (ms: number) => {
    window.clearTimeout(timer);
    const run = () => {
      const qs = serializeQ1FormParams(form).toString();
      void syncFromServer(qs ? `${basePath}?${qs}` : basePath, false);
    };
    if (ms <= 0) run();
    else timer = window.setTimeout(run, ms);
  };

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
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
      const mirror = form.querySelector<HTMLInputElement>(`input[data-q1-mirror="${CSS.escape(t.name)}"]`);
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
      void syncFromServer(basePath, true);
      return;
    }
    const setBtn = el?.closest<HTMLButtonElement>('[data-q1-set]');
    if (setBtn && form.contains(setBtn)) {
      recordFirst((setBtn.dataset.q1Trigger as ToolInteractTrigger | undefined) ?? 'mode_switch');
      if (toolId && setBtn.dataset.q1TrackGroup && setBtn.dataset.q1TrackValue) {
        trackToolOptionSelect({ toolId, optionGroup: setBtn.dataset.q1TrackGroup, optionValue: setBtn.dataset.q1TrackValue });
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
