import { GA4_IGNORE_STORAGE_KEY, isValidGa4MeasurementId } from '@second-order/shared';

export const GA4_IGNORE_QUERY_PARAM = 'ga_ignore';

export function isNonProductionAnalyticsHost(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  return (
    !normalized ||
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized.endsWith('.localhost') ||
    normalized.endsWith('.pages.dev')
  );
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
 */
export function buildGa4InlineBootstrapScript(rawMeasurementId: string | undefined | null): string | null {
  const id = (rawMeasurementId ?? '').trim();
  if (!isValidGa4MeasurementId(id)) {
    return null;
  }

  return [
    '(function(){',
    `var id=${JSON.stringify(id)};`,
    `var key=${JSON.stringify(GA4_IGNORE_STORAGE_KEY)};`,
    `var param=${JSON.stringify(GA4_IGNORE_QUERY_PARAM)};`,
    'try{',
    'var h=(window.location.hostname||"").toLowerCase().replace(/^\\[|\\]$/g,"");',
    'if(!h||h==="localhost"||h==="127.0.0.1"||h==="::1"||h.endsWith(".localhost")||h.endsWith(".pages.dev")){',
    'window["ga-disable-"+id]=true;return;',
    '}',
    'if(window.navigator&&window.navigator.webdriver===true){',
    'window["ga-disable-"+id]=true;return;',
    '}',
    'try{',
    'var u=new URL(window.location.href);',
    'var q=u.searchParams.get(param);',
    'if(q==="1"||q==="true"){',
    'try{window.localStorage.setItem(key,"1");}catch(e){}',
    'u.searchParams.delete(param);',
    'if(window.history&&typeof window.history.replaceState==="function"){window.history.replaceState(null,"",u.pathname+(u.search||"")+(u.hash||""));}',
    '}else if(q==="0"||q==="false"){',
    'try{window.localStorage.removeItem(key);}catch(e){}',
    'u.searchParams.delete(param);',
    'if(window.history&&typeof window.history.replaceState==="function"){window.history.replaceState(null,"",u.pathname+(u.search||"")+(u.hash||""));}',
    '}',
    '}catch(e){}',
    'var ignored=false;',
    'try{ignored=window.localStorage.getItem(key)==="1";}catch(e){}',
    'if(ignored){window["ga-disable-"+id]=true;return;}',
    'window.dataLayer=window.dataLayer||[];',
    'function gtag(){window.dataLayer.push(arguments);}',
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
