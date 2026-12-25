import type { APIRoute } from 'astro';
import {
  extractExcerpt,
  isFeatureEnabled,
  resolveEditorialTrack,
  type EditorialTrack,
  type SectorCode,
} from '@second-order/shared';
import {
  DEPENDENT_1M_CHECK_CARD_META,
  DIVIDEND_TAX_CARD_META,
  INVESTOR_LIFE_CARD_META,
  PRODUCTIVE_ISA_CARD_META,
  TAX_SAVING_ACCOUNTS_CARD_META,
  US_ETF_REAL_COST_CARD_META,
  US_STOCK_TAX_CARD_META,
} from '../data/tools/tool-card-meta.js';
import {
  getDbFromLocals,
  loadSiteContext,
  resolveSiteOrigin,
  setNoStoreHeaders,
  setPublicCacheHeaders,
} from '../lib/db.js';
import { listPublishedScenarios } from '../lib/scenarios/catalog.js';

const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const LONE_SURROGATE_GLOBAL_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

interface LlmsBriefingRow {
  slug: string;
  title: string | null;
  summary: string | null;
  second_order_impact: string | null;
  surface_news: string | null;
  sector_code: string | null;
  editorial_track: string | null;
  published_at: string | null;
}

function isValidFeedSlug(slug: string): boolean {
  return (
    slug.length > 0 &&
    slug !== '.' &&
    slug !== '..' &&
    !/[\p{Cc}/\\]/u.test(slug) &&
    !LONE_SURROGATE_RE.test(slug)
  );
}

function sanitizeMarkdownInline(raw: string | null | undefined, maxChars = 160): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw
    .replace(LONE_SURROGATE_GLOBAL_RE, '')
    .replace(/[\p{Cc}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  return cleaned.length > maxChars ? `${cleaned.slice(0, maxChars - 1).trim()}…` : cleaned;
}

function sanitizeLinkLabel(raw: string | null | undefined): string {
  return sanitizeMarkdownInline(raw, 120).replace(/\[/g, '(').replace(/\]/g, ')');
}

function formatBullet(label: string, url: string, description?: string): string {
  const safeLabel = sanitizeLinkLabel(label) || url;
  const safeDesc = sanitizeMarkdownInline(description, 160);
  return safeDesc ? `- [${safeLabel}](${url}): ${safeDesc}` : `- [${safeLabel}](${url})`;
}

export const GET: APIRoute = async ({ locals, url }) => {
  const siteOrigin = resolveSiteOrigin(locals.runtime?.env?.PUBLIC_SITE_URL, url);

  let brandName: string;
  let enableMap: boolean;
  let enableColumns: boolean;
  let briefingRows: LlmsBriefingRow[];

  try {
    const db = getDbFromLocals(locals);
    const [{ texts }, briefingsRes] = await Promise.all([
      loadSiteContext(db),
      db
        .prepare(`
          SELECT slug, title, summary, second_order_impact, surface_news,
                 sector_code, editorial_track, published_at
          FROM briefings
          WHERE status = 'published'
          ORDER BY published_at DESC, slug ASC
          LIMIT 100
        `)
        .all<LlmsBriefingRow>(),
    ]);
    brandName = sanitizeMarkdownInline(texts['brand.name'], 40) || '라운드';
    enableMap = isFeatureEnabled(texts, 'features.enable_map');
    enableColumns = isFeatureEnabled(texts, 'features.enable_columns_tab');
    briefingRows = briefingsRes.results ?? [];
  } catch (error) {
    console.error('[llms.txt] Failed to build llms.txt:', error);
    const errHeaders = new Headers({
      'Content-Type': 'text/plain; charset=utf-8',
      'Retry-After': '60',
    });
    setNoStoreHeaders(errHeaders);
    return new Response('llms.txt temporarily unavailable', { status: 503, headers: errHeaders });
  }

  const researchBullets: string[] = [];
  const guideBullets: string[] = [];
  const seenSlugs = new Set<string>();

  for (const row of briefingRows) {
    const slug = typeof row.slug === 'string' ? row.slug.trim() : '';
    if (!isValidFeedSlug(slug) || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);

    const sectorCode = (typeof row.sector_code === 'string' ? row.sector_code.trim() : 'other') as SectorCode;
    const rawTrack = typeof row.editorial_track === 'string' ? (row.editorial_track.trim() as EditorialTrack) : undefined;
    const track = resolveEditorialTrack(rawTrack, sectorCode);
    const title = sanitizeLinkLabel(row.title) || slug;
    const desc = extractExcerpt(
      String(row.summary ?? ''),
      '',
      String(row.second_order_impact || row.surface_news || ''),
      150,
    );
    const itemUrl = `${siteOrigin}/briefings/${encodeURIComponent(slug)}`;
    const bullet = formatBullet(title, itemUrl, desc);

    if (track === 'tools_faq') {
      guideBullets.push(bullet);
    } else {
      researchBullets.push(bullet);
    }
  }

  const scenarioBullets = listPublishedScenarios().map((scenario) =>
    formatBullet(scenario.title, `${siteOrigin}${scenario.canonicalPath}`, scenario.summary),
  );

  const lines: string[] = [
    `# ${brandName} (Round)`,
    '',
    '> 2026~2027년 한국 세법 기준 무료 투자 계산기 6종(국내상장 미국 ETF 실부담비용, 2027 생산적금융 ISA, 연말정산 부양가족 100만 판정, 해외주식 양도소득세, 연금저축과 ISA, 배당소득세와 건보료), 상황별 세금 시나리오, 미국 9개 섹터 자금 흐름과 산업 밸류체인 리서치 노트를 제공하는 한국어 투자 정보 사이트입니다.',
    '',
    '## 핵심 서비스와 2026~2027년 투자 계산기',
    formatBullet(
      `${brandName} 홈`,
      `${siteOrigin}/`,
      '주식 절세 계산기 6종 허브와 미국 9개 섹터 자금 흐름 리서치',
    ),
    formatBullet(
      '산업 밸류체인 리서치 노트',
      `${siteOrigin}/research`,
      '반도체와 AI, 환율, 에너지, 소비재 등 산업 변화와 연결 상장사 실적 분석 모음',
    ),
    formatBullet(
      '2026~2027 주식 절세 계산기 모음',
      `${siteOrigin}/tools`,
      'ETF 실부담비용, 생산적금융 ISA, 부양가족 100만 판정, 해외주식 양도세, 연금저축 ISA, 배당 건보료 무료 계산기 허브',
    ),
    formatBullet(
      US_ETF_REAL_COST_CARD_META.title,
      `${siteOrigin}/tools/us-etf-real-cost`,
      US_ETF_REAL_COST_CARD_META.seoDescription,
    ),
    formatBullet(
      PRODUCTIVE_ISA_CARD_META.title,
      `${siteOrigin}/tools/productive-isa`,
      PRODUCTIVE_ISA_CARD_META.seoDescription,
    ),
    formatBullet(
      DEPENDENT_1M_CHECK_CARD_META.title,
      `${siteOrigin}/tools/dependent-1m-check`,
      DEPENDENT_1M_CHECK_CARD_META.seoDescription,
    ),
    formatBullet(
      US_STOCK_TAX_CARD_META.title,
      `${siteOrigin}/tools/us-stock-tax`,
      US_STOCK_TAX_CARD_META.seoDescription,
    ),
    formatBullet(
      TAX_SAVING_ACCOUNTS_CARD_META.title,
      `${siteOrigin}/tools/tax-saving-accounts`,
      TAX_SAVING_ACCOUNTS_CARD_META.seoDescription,
    ),
    formatBullet(
      DIVIDEND_TAX_CARD_META.title,
      `${siteOrigin}/tools/dividend-tax`,
      DIVIDEND_TAX_CARD_META.seoDescription,
    ),
    formatBullet(
      '상황별 세금과 계좌 시나리오',
      `${siteOrigin}/tools/scenarios`,
      '해외주식 양도세 구간, 선입선출과 이동평균, ETF 5사 비용, 생산적금융 ISA, 배당 건보료 경계선 사전 계산 시나리오 모음',
    ),
    formatBullet(
      INVESTOR_LIFE_CARD_META.title,
      `${siteOrigin}/investor-life`,
      INVESTOR_LIFE_CARD_META.seoDescription,
    ),
  ];

  if (scenarioBullets.length > 0) {
    lines.push('', '## 상황별 세금·계좌 시나리오', ...scenarioBullets);
  }

  if (researchBullets.length > 0) {
    lines.push('', '## 리서치 노트 (산업 밸류체인과 종목 분석)', ...researchBullets);
  }

  if (guideBullets.length > 0) {
    lines.push('', '## 절세, 연금, 은퇴 가이드', ...guideBullets);
  }

  lines.push(
    '',
    '## Optional',
    formatBullet('서비스 소개와 편집 원칙', `${siteOrigin}/about`, '출처 검증, 편집 원칙 및 정정 문의 안내'),
    formatBullet('개인정보, 저작권 및 면책 안내', `${siteOrigin}/privacy`, '투자 유의 면책 고지와 개인정보 처리 원칙'),
    formatBullet('RSS 피드', `${siteOrigin}/rss.xml`, '최신 리서치 노트와 절세 가이드 RSS 2.0 피드'),
    formatBullet('사이트맵', `${siteOrigin}/sitemap.xml`, '전체 공개 페이지 및 이미지 사이트맵'),
  );

  if (enableMap) {
    lines.push(formatBullet('기업 연결 지도', `${siteOrigin}/map`, '산업 밸류체인 연결 상장사 맵'));
  }
  if (enableColumns) {
    lines.push(formatBullet('칼럼', `${siteOrigin}/columns`, '라운드 심층 칼럼 아카이브'));
  }

  lines.push('');

  const headers = new Headers({ 'Content-Type': 'text/plain; charset=utf-8' });
  setPublicCacheHeaders(headers, { browserMaxAge: 0, edgeMaxAge: 1800 });
  return new Response(lines.join('\n'), { status: 200, headers });
};
