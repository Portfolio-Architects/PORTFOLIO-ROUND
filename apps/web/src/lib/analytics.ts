import { GA4_IGNORE_STORAGE_KEY, isValidGa4MeasurementId } from '@second-order/shared';

export const GA4_IGNORE_QUERY_PARAM = 'ga_ignore';

const GA4_IGNORE_EDGE_PUNCT_RE = /^[\s`'"<>()[\]{}]+|[\s`'"<>()[\]{}.,;!?]+$/g;

export function normalizeGaIgnoreValue(raw: string | null | undefined): 'opt_out' | 'opt_in' | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(GA4_IGNORE_EDGE_PUNCT_RE, '').toLowerCase();
  if (cleaned === '1' || cleaned === 'true') return 'opt_out';
  if (cleaned === '0' || cleaned === 'false') return 'opt_in';
  return null;
}

const IPV4_LOOPBACK_RE =
  /^127\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)\.(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;

export function isNonProductionAnalyticsHost(hostname: string): boolean {
  if (typeof hostname !== 'string') return true;
  const normalized = hostname
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');
  return (
    !normalized ||
    normalized === 'localhost' ||
    normalized === '0.0.0.0' ||
    normalized === '::' ||
    normalized === '::1' ||
    IPV4_LOOPBACK_RE.test(normalized) ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.pages.dev')
  );
}

const THREADS_SOURCE_RE =
  /^(?:(?:[a-z0-9-]+\.)*threads\.(?:net|com)$|threads(?:[_-]|$)|ig_text_post[a-z0-9_-]*$|barcelona$)/i;
const THREADS_HOST_RE = /(?:^|\.)threads\.(?:net|com)$/i;
const LANDING_SOURCE_EVENT_RE =
  /^(?:tool_(?:first_interact|option_select|next_click|briefing_click|ranking_submit)|share)$/;

export function resolveAnalyticsLandingSource(
  search: string | null | undefined,
  referrer?: string | null,
): 'threads' | null {
  if (typeof search === 'string' && search.trim()) {
    try {
      const sp = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
      for (const key of ['utm_source', 'ref', 'src']) {
        const val = (sp.get(key) ?? '').trim();
        if (val && THREADS_SOURCE_RE.test(val)) return 'threads';
      }
    } catch {
      // Ignore malformed query string
    }
  }
  if (typeof referrer === 'string' && referrer.trim()) {
    try {
      if (THREADS_HOST_RE.test(new URL(referrer.trim()).hostname)) return 'threads';
    } catch {
      // Ignore malformed referrer
    }
  }
  return null;
}

/**
 * Builds a cache-safe inline <head> bootstrap script for Google Analytics 4.
 *
 * Because public HTML responses are edge-cached on Cloudflare, all self-visit
 * exclusions run client-side before injecting `gtag/js`:
 * - Skips localhost, loopback, and `*.pages.dev` preview domains.
 * - Skips automated browser sessions (`navigator.webdriver === true`).
 * - Supports `?ga_ignore=1` (persist opt-out in localStorage) and `?ga_ignore=0`
 *   (re-enable) while stripping the toggle param from the address bar.
 * - Honors the same `localStorage` flag automatically set when the owner unlocks
 *   the inline editor on a device.
 * - Captures Threads landing source before client `replaceState` runs, enriches
 *   tool engagement events with `landing_source: "threads"`, and guarantees a
 *   deduplicated one-time `tool_first_interact` when `tool_option_select` fires first.
 */
export function buildGa4InlineBootstrapScript(rawMeasurementId: string | undefined | null): string | null {
  const id = typeof rawMeasurementId === 'string' ? rawMeasurementId.trim() : '';
  if (!isValidGa4MeasurementId(id)) {
    return null;
  }

  return [
    '(function(){',
    `var id=${JSON.stringify(id)};`,
    `var key=${JSON.stringify(GA4_IGNORE_STORAGE_KEY)};`,
    `var param=${JSON.stringify(GA4_IGNORE_QUERY_PARAM)};`,
    'try{',
    'var h=(window.location.hostname||"").toLowerCase().replace(/^\\[|\\]$/g,"").replace(/\\.+$/,"");',
    'if(!h||h==="localhost"||h==="0.0.0.0"||h==="::"||h==="::1"||/^127\\.(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)$/.test(h)||h.endsWith(".localhost")||h.endsWith(".pages.dev")){',
    'window["ga-disable-"+id]=true;return;',
    '}',
    'if(window.navigator&&window.navigator.webdriver===true){',
    'window["ga-disable-"+id]=true;return;',
    '}',
    'var ignored=false;',
    'var forceEnable=false;',
    'var ls="";',
    'try{',
    'var u=new URL(window.location.href);',
    `for(var i=0,pk=["utm_source","ref","src"];i<3;i++){if(${THREADS_SOURCE_RE.toString()}.test((u.searchParams.get(pk[i])||"").trim())){ls="threads";break;}}`,
    'if(!ls&&document&&document.referrer){try{if(/(?:^|\\.)threads\\.(?:net|com)$/i.test(new URL(document.referrer).hostname)){ls="threads";}}catch(e){}}',
    'var rawQ=u.searchParams.get(param);',
    'var q=(rawQ||"").trim().replace(/^[\\s`\'"\\x3c\\x3e()[\\]{}]+|[\\s`\'"\\x3c\\x3e()[\\]{}.,;!?]+$/g,"").toLowerCase();',
    'if(q==="1"||q==="true"){',
    'ignored=true;',
    'try{window.localStorage.setItem(key,"1");}catch(e){}',
    'u.searchParams.delete(param);',
    'if(window.history&&typeof window.history.replaceState==="function"){window.history.replaceState(null,"",u.pathname+(u.search||"")+(u.hash||""));}',
    '}else if(q==="0"||q==="false"){',
    'forceEnable=true;',
    'try{window.localStorage.removeItem(key);}catch(e){}',
    'u.searchParams.delete(param);',
    'if(window.history&&typeof window.history.replaceState==="function"){window.history.replaceState(null,"",u.pathname+(u.search||"")+(u.hash||""));}',
    '}',
    '}catch(e){}',
    'if(!ignored&&!forceEnable){try{ignored=window.localStorage.getItem(key)==="1";}catch(e){}}',
    'if(ignored){window["ga-disable-"+id]=true;return;}',
    'window.dataLayer=window.dataLayer||[];',
    'var tfi=false;',
    'function pa(){window.dataLayer.push(arguments);}',
    'function gtag(){',
    'if(arguments[0]==="event"){',
    'var ev=arguments[1],p=arguments[2];',
    'if(ev==="tool_first_interact"){tfi=true;}',
    'else if(ev==="tool_option_select"&&!tfi&&p&&typeof p==="object"&&p.tool_id){',
    'tfi=true;var fp={tool_id:p.tool_id,trigger:p.option_group||"preset"};if(ls){fp.landing_source=ls;}pa("event","tool_first_interact",fp);',
    '}',
    `if(ls&&p&&typeof p==="object"&&!p.landing_source&&${LANDING_SOURCE_EVENT_RE.toString()}.test(ev)){`,
    'var cp={landing_source:ls};for(var k in p){if(Object.prototype.hasOwnProperty.call(p,k)){cp[k]=p[k];}}pa("event",ev,cp);return;',
    '}',
    '}',
    'window.dataLayer.push(arguments);',
    '}',
    'window.gtag=gtag;',
    'gtag("js",new Date());',
    'gtag("config",id);',
    'var s=document.createElement("script");',
    's.async=true;',
    's.src="https://www.googletagmanager.com/gtag/js?id="+id;',
    '(document.head||document.documentElement).appendChild(s);',
    '}catch(e){}',
    '})();',
  ].join('');
}
