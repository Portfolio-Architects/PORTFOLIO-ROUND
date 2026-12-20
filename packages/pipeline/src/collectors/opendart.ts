import { readResponseTextBounded } from '../filter/robots.js';
import { resolvePositiveTimeoutMs } from '../filter/url-safety.js';
import type { CollectorInputItem, CollectorOutput } from './types.js';

const MAX_OPENDART_BYTES = 4 * 1024 * 1024;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function redactDartKey(message: string, apiKey = ''): string {
  if (typeof message !== 'string') return '';
  let out = message.replace(/(crtfc_key=)[^&\s"']+/gi, '$1***');
  if (typeof apiKey === 'string' && apiKey.length >= 6) {
    out = out.split(apiKey).join('***');
    try {
      const encoded = encodeURIComponent(apiKey);
      if (encoded !== apiKey) {
        out = out.split(encoded).join('***');
      }
    } catch {
      // Skip URI encoding on malformed surrogate key
    }
  }
  return out;
}

interface OpenDartListEntry {
  corp_name?: string;
  stock_code?: string;
  report_nm?: string;
  rcept_no?: string;
  rcept_dt?: string;
  flr_nm?: string;
}

interface OpenDartListResponse {
  status?: string;
  message?: string;
  list?: OpenDartListEntry[];
}

const HIGH_SIGNAL_REPORT_KEYWORDS = [
  '단일판매',
  '공급계약',
  '신규시설투자',
  '주요사항보고서',
  '타법인주식',
  '영업양수',
  '시설투자',
  '수주',
  '합작',
  '생산중단',
];

function formatDartDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}${m}${d}`;
}

function parseDartIsoDate(rceptDt?: unknown): string {
  if (typeof rceptDt !== 'string' || !/^\d{8}$/.test(rceptDt)) return new Date().toISOString();
  const y = Number(rceptDt.slice(0, 4));
  const m = Number(rceptDt.slice(4, 6));
  const d = Number(rceptDt.slice(6, 8));
  if (y < 1970 || y > 2100) return new Date().toISOString();
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() + 1 !== m ||
    dt.getUTCDate() !== d
  ) {
    return new Date().toISOString();
  }
  return `${rceptDt.slice(0, 4)}-${rceptDt.slice(4, 6)}-${rceptDt.slice(6, 8)}T00:00:00Z`;
}

export async function collectOpenDartDisclosures(
  options: {
    apiKey?: string;
    fetchFn?: typeof fetch;
    timeoutMs?: number;
    lookbackDays?: number;
  } = {},
): Promise<CollectorOutput> {
  const safeOptions = options && typeof options === 'object' ? options : {};
  const rawKey = safeOptions.apiKey ?? process.env.OPENDART_API_KEY;
  const apiKey = typeof rawKey === 'string' ? rawKey.trim() : '';
  if (!apiKey || /[\s\p{Cc}]/u.test(apiKey) || LONE_SURROGATE_RE.test(apiKey)) {
    return {
      items: [],
      errors: ['OpenDART skipped: OPENDART_API_KEY not configured'],
    };
  }

  const fetchFn = safeOptions.fetchFn ?? fetch;
  const timeoutMs = resolvePositiveTimeoutMs(safeOptions.timeoutMs, 15_000);
  const rawLookback = safeOptions.lookbackDays;
  const lookbackDays =
    typeof rawLookback === 'number' && Number.isFinite(rawLookback) && rawLookback >= 0
      ? Math.min(365, Math.floor(rawLookback))
      : 2;

  const end = new Date();
  const start = new Date(end.getTime() - lookbackDays * 24 * 60 * 60 * 1000);
  const url =
    `https://opendart.fss.or.kr/api/list.json?crtfc_key=${encodeURIComponent(apiKey)}` +
    `&bgn_de=${formatDartDate(start)}&end_de=${formatDartDate(end)}&page_count=100`;

  try {
    const res = await fetchFn(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      await res.body?.cancel().catch(() => undefined);
      return { items: [], errors: [`OpenDART HTTP ${res.status}`] };
    }
    const rawText = await readResponseTextBounded(res, MAX_OPENDART_BYTES);
    const parsedPayload = JSON.parse(rawText) as OpenDartListResponse | null;
    if (!parsedPayload || typeof parsedPayload !== 'object' || Array.isArray(parsedPayload)) {
      return { items: [], errors: ['OpenDART returned malformed payload'] };
    }
    const payload = parsedPayload;
    if (payload.status === '013') {
      // 013 = no data found for range
      return { items: [], errors: [] };
    }
    if (payload.status !== '000' || !Array.isArray(payload.list)) {
      return {
        items: [],
        errors: [
          `OpenDART API error (${payload.status ?? 'unknown'}): ${redactDartKey(typeof payload.message === 'string' ? payload.message : '', apiKey)}`,
        ],
      };
    }

    const items: CollectorInputItem[] = [];
    for (const row of payload.list) {
      if (!row || typeof row !== 'object') continue;
      const stockCode = typeof row.stock_code === 'string' ? row.stock_code.trim() : '';
      const reportNm = typeof row.report_nm === 'string' ? row.report_nm.trim() : '';
      const corpName = typeof row.corp_name === 'string' ? row.corp_name.trim() : '';
      const rceptNo = typeof row.rcept_no === 'string' ? row.rcept_no.trim() : '';
      if (!/^\d{6}$/.test(stockCode) || !reportNm || !corpName || !/^\d{8,24}$/.test(rceptNo)) {
        continue;
      }

      const isHighSignal = HIGH_SIGNAL_REPORT_KEYWORDS.some((kw) => reportNm.includes(kw));
      if (!isHighSignal) continue;

      const flrNm = typeof row.flr_nm === 'string' && row.flr_nm.trim() ? row.flr_nm.trim() : corpName;
      items.push({
        sourceType: 'opendart',
        sourceName: 'OpenDART 공시',
        url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${encodeURIComponent(rceptNo)}`,
        title: `[공시] ${corpName}(${stockCode}) — ${reportNm}`,
        snippet: `상장사 ${corpName}(KRX:${stockCode}) 공식 공시: ${reportNm}. 제출인: ${flrNm}.`,
        publishedAt: parseDartIsoDate(row.rcept_dt),
      });
    }

    return { items, errors: [] };
  } catch (err) {
    return {
      items: [],
      errors: [`OpenDART failed: ${redactDartKey((err as Error)?.message ?? String(err), apiKey)}`],
    };
  }
}
