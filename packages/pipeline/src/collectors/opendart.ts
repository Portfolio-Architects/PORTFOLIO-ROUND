import type { CollectorInputItem, CollectorOutput } from './types.js';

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

function parseDartIsoDate(rceptDt?: string): string {
  if (!rceptDt || !/^\d{8}$/.test(rceptDt)) return new Date().toISOString();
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
  const apiKey = options.apiKey ?? process.env.OPENDART_API_KEY ?? '';
  if (!apiKey) {
    return {
      items: [],
      errors: ['OpenDART skipped: OPENDART_API_KEY not configured'],
    };
  }

  const fetchFn = options.fetchFn ?? fetch;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const lookbackDays = options.lookbackDays ?? 2;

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
      return { items: [], errors: [`OpenDART HTTP ${res.status}`] };
    }
    const payload = (await res.json()) as OpenDartListResponse;
    if (payload.status === '013') {
      // 013 = no data found for range
      return { items: [], errors: [] };
    }
    if (payload.status !== '000' || !Array.isArray(payload.list)) {
      return {
        items: [],
        errors: [`OpenDART API error (${payload.status ?? 'unknown'}): ${payload.message ?? ''}`],
      };
    }

    const items: CollectorInputItem[] = [];
    for (const row of payload.list) {
      const stockCode = (row.stock_code ?? '').trim();
      const reportNm = (row.report_nm ?? '').trim();
      const corpName = (row.corp_name ?? '').trim();
      const rceptNo = (row.rcept_no ?? '').trim();
      if (!/^\d{6}$/.test(stockCode) || !reportNm || !corpName || !rceptNo) continue;

      const isHighSignal = HIGH_SIGNAL_REPORT_KEYWORDS.some((kw) => reportNm.includes(kw));
      if (!isHighSignal) continue;

      items.push({
        sourceType: 'opendart',
        sourceName: 'OpenDART 공시',
        url: `https://dart.fss.or.kr/dsaf001/main.do?rcpNo=${rceptNo}`,
        title: `[공시] ${corpName}(${stockCode}) — ${reportNm}`,
        snippet: `상장사 ${corpName}(KRX:${stockCode}) 공식 공시: ${reportNm}. 제출인: ${row.flr_nm ?? corpName}.`,
        publishedAt: parseDartIsoDate(row.rcept_dt),
      });
    }

    return { items, errors: [] };
  } catch (err) {
    return {
      items: [],
      errors: [`OpenDART failed: ${(err as Error).message}`],
    };
  }
}
