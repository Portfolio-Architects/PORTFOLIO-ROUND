export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface CollectionListItem {
  name: string;
  path: string;
  description?: string;
}

export interface FaqJsonLdItem {
  question: string;
  answer: string;
}

const CONTROL_CHAR_RE = /[\p{Cc}]/u;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c|00)/i;
const MAX_JSON_LD_URL_LENGTH = 2048;
const MAX_VALID_DATE_MS = Date.UTC(2100, 0, 1);

function normalizeJsonLdDate(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed) || LONE_SURROGATE_RE.test(trimmed)) return undefined;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_VALID_DATE_MS) return undefined;
  return trimmed;
}

function hasUnsafeRelativePath(value: string): boolean {
  const pathnamePart = value.split(/[?#]/, 1)[0] ?? '';
  return (
    value.length > MAX_JSON_LD_URL_LENGTH ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /(?:^|\/)\.\.(?:\/|$)/.test(pathnamePart) ||
    ENCODED_TRAVERSAL_RE.test(pathnamePart) ||
    LONE_SURROGATE_RE.test(value) ||
    /[<>"']/.test(value)
  );
}

function normalizeOrigin(rawOrigin: string): string {
  if (typeof rawOrigin !== 'string') return 'https://roundfolio.net';
  const trimmed = rawOrigin.trim().replace(/\/+$/, '');
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed) || /\s/.test(trimmed) || LONE_SURROGATE_RE.test(trimmed)) {
    return 'https://roundfolio.net';
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.username &&
      !parsed.password &&
      parsed.origin &&
      parsed.origin !== 'null'
    ) {
      return parsed.origin;
    }
  } catch {
    // Fall back safely below
  }
  return 'https://roundfolio.net';
}

function toAbsoluteUrl(siteOrigin: string, rawPathOrUrl: string): string {
  const origin = normalizeOrigin(siteOrigin);
  const trimmed = typeof rawPathOrUrl === 'string' ? rawPathOrUrl.trim() : '';
  if (
    !trimmed ||
    trimmed === '/' ||
    CONTROL_CHAR_RE.test(trimmed) ||
    /\s/.test(trimmed) ||
    hasUnsafeRelativePath(trimmed)
  ) {
    return `${origin}/`;
  }
  if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        !parsed.username &&
        !parsed.password
      ) {
        return parsed.href;
      }
    } catch {
      // Fall back safely below
    }
    return `${origin}/`;
  }
  return `${origin}/${trimmed.replace(/^\/+/, '')}`;
}

function resolveArticleImageUrl(origin: string, rawImageUrl?: string): string {
  const fallback = `${origin}/og/research.png`;
  const trimmed = typeof rawImageUrl === 'string' ? rawImageUrl.trim() : '';
  if (
    !trimmed ||
    trimmed.length > MAX_JSON_LD_URL_LENGTH ||
    trimmed === '/' ||
    CONTROL_CHAR_RE.test(trimmed) ||
    /\s/.test(trimmed) ||
    hasUnsafeRelativePath(trimmed)
  ) {
    return fallback;
  }
  if (trimmed.startsWith('/')) {
    const pathnamePart = trimmed.split(/[?#]/, 1)[0] ?? '';
    if (pathnamePart === '/') return fallback;
    return `${origin}${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.href;
    }
  } catch {
    // Reject relative non-slash or malformed schemes cleanly
  }
  return fallback;
}

/**
 * Serializes a JSON-LD object safely for inline `<script type="application/ld+json">` embedding.
 * Escapes `<`, `>`, `&`, and Unicode line/paragraph separators (U+2028/U+2029) so untrusted
 * editorial titles or descriptions can never break out of `<script>` tags or HTML comments.
 */
export function serializeSafeJsonLd(jsonLd: Record<string, unknown>): string {
  return (JSON.stringify(jsonLd) ?? '{}')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildOrganizationLogo(origin: string): Record<string, unknown> {
  return {
    '@type': 'ImageObject',
    url: `${origin}/icons/icon-512.png`,
    width: 512,
    height: 512,
  };
}

function sanitizeJsonLdText(raw?: string, maxLength = 300): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed) || LONE_SURROGATE_RE.test(trimmed)) {
    return undefined;
  }
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength).trim() : trimmed;
}

function sanitizeJsonLdEmail(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > 254 ||
    CONTROL_CHAR_RE.test(trimmed) ||
    LONE_SURROGATE_RE.test(trimmed) ||
    /\s/.test(trimmed)
  ) {
    return undefined;
  }
  const parts = trimmed.split('@');
  if (parts.length !== 2) return undefined;
  const [local, domain] = parts as [string, string];
  if (!local || local.length > 64 || !domain || domain.length > 253) return undefined;
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) return undefined;
  if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+$/.test(local)) return undefined;
  const labels = domain.split('.');
  if (labels.length < 2) return undefined;
  for (const label of labels) {
    if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label)) return undefined;
  }
  const tld = labels[labels.length - 1] ?? '';
  if (!/^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{2,59})$/i.test(tld)) return undefined;
  return trimmed;
}

function resolveSafeExternalUrl(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_JSON_LD_URL_LENGTH ||
    CONTROL_CHAR_RE.test(trimmed) ||
    /\s/.test(trimmed) ||
    LONE_SURROGATE_RE.test(trimmed) ||
    /[<>"']/.test(trimmed)
  ) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
      parsed.hostname &&
      !parsed.username &&
      !parsed.password
    ) {
      return parsed.href;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function buildOrganizationNode(params: {
  origin: string;
  brandName: string;
  description?: string;
  contactEmail?: string;
}): Record<string, unknown> {
  const { origin, brandName } = params;
  const aboutUrl = `${origin}/about`;
  const safeDescription = sanitizeJsonLdText(params.description, 400);
  const safeEmail = sanitizeJsonLdEmail(params.contactEmail);
  return {
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: brandName,
    url: `${origin}/`,
    ...(safeDescription ? { description: safeDescription } : {}),
    logo: buildOrganizationLogo(origin),
    publishingPrinciples: aboutUrl,
    correctionsPolicy: aboutUrl,
    ...(safeEmail
      ? {
          contactPoint: {
            '@type': 'ContactPoint',
            contactType: 'editorial',
            email: safeEmail,
            url: aboutUrl,
            availableLanguage: ['Korean'],
          },
        }
      : {}),
  };
}

function stripUrlFragment(url: string): string {
  const hashIdx = url.indexOf('#');
  return hashIdx >= 0 ? url.slice(0, hashIdx) : url;
}

function sanitizeJsonLdStringList(
  rawList: readonly string[] | undefined,
  maxItems = 12,
  maxLen = 80,
): string[] {
  if (!Array.isArray(rawList)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of rawList) {
    const clean = sanitizeJsonLdText(entry, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

const DEFAULT_TOOL_JSON_LD_META: Record<
  string,
  { imagePath: string; featureList: readonly string[] }
> = {
  '/tools/us-stock-tax': {
    imagePath: '/og/tools-us-stock-tax.png',
    featureList: [
      '연간 250만 원 기본공제와 22% 양도세 계산',
      '계좌 내 손익통산과 연말연초 분할 매도 시뮬레이션',
      '부양가족 100만 원 맞춤 매도 수량 역산',
      '배우자 증여 6억 원 한도와 1년 보유 절세 비교',
    ],
  },
  '/tools/tax-saving-accounts': {
    imagePath: '/og/tools-tax-saving-accounts.png',
    featureList: [
      '총급여 5,000만 원과 5,500만 원 구간별 세액공제 계산',
      '연금저축, IRP, 중개형 ISA, 미국 직투 장기 세후 실수령액 비교',
      'ISA 3년 풍차돌리기와 만기 연금 이전 추가 공제 반영',
      '2026년 7월 연금계좌 외국납부세액 크레딧 상계 반영',
    ],
  },
  '/tools/dividend-tax': {
    imagePath: '/og/tools-dividend-tax.png',
    featureList: [
      '금융소득 2,000만 원 초과 종합소득세 비교과세 계산',
      '국내 배당가산율 10%와 미국 배당 외국납부세액공제 반영',
      '2026년 고배당기업 배당소득 분리과세 특례 유불리 비교',
      '2026년 건보료율 7.19% 기준 직장·지역·피부양자 탈락 판정',
    ],
  },
};

const DEFAULT_BROWSER_REQUIREMENTS = 'JavaScript 지원 최신 웹 브라우저';

export function buildBreadcrumbListNode(
  siteOrigin: string,
  items: readonly BreadcrumbItem[],
): Record<string, unknown> {
  const origin = normalizeOrigin(siteOrigin);
  const safeItems: readonly BreadcrumbItem[] = Array.isArray(items)
    ? items.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];
  return {
    '@type': 'BreadcrumbList',
    itemListElement: safeItems.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: typeof item.name === 'string' ? item.name : '',
      item: stripUrlFragment(toAbsoluteUrl(origin, item.path)),
    })),
  };
}

export function buildBreadcrumbJsonLd(
  siteOrigin: string,
  items: readonly BreadcrumbItem[],
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    ...buildBreadcrumbListNode(siteOrigin, items),
  };
}

export function buildHomeJsonLd(params: {
  siteOrigin: string;
  brandName: string;
  description: string;
  contactEmail?: string;
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const orgId = `${origin}/#organization`;
  const webSiteId = `${origin}/#website`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': webSiteId,
        name: params.brandName,
        url: `${origin}/`,
        description: params.description,
        inLanguage: 'ko-KR',
        publisher: { '@id': orgId },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${origin}/research?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
      },
      buildOrganizationNode({
        origin,
        brandName: params.brandName,
        description: params.description,
        contactEmail: params.contactEmail,
      }),
    ],
  };
}

export function buildToolPageJsonLd(params: {
  siteOrigin: string;
  canonicalUrl: string;
  name: string;
  description: string;
  dateModified: string;
  faqs: readonly FaqJsonLdItem[];
  breadcrumbs: readonly BreadcrumbItem[];
  brandName?: string;
  imageUrl?: string;
  browserRequirements?: string;
  featureList?: readonly string[];
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const brandName = params.brandName || '라운드';
  const safeDateModified = normalizeJsonLdDate(params.dateModified);
  const resolvedUrl = stripUrlFragment(toAbsoluteUrl(origin, params.canonicalUrl));
  let toolPathname: string;
  try {
    toolPathname = new URL(resolvedUrl).pathname.replace(/\/+$/, '');
  } catch {
    toolPathname = '';
  }
  const defaults = DEFAULT_TOOL_JSON_LD_META[toolPathname];
  const resolvedImageUrl = resolveArticleImageUrl(
    origin,
    params.imageUrl ?? defaults?.imagePath ?? '/og/tools.png',
  );
  const isInternalOg = resolvedImageUrl.startsWith(`${origin}/og/`);
  const safeBrowserReqs =
    sanitizeJsonLdText(params.browserRequirements, 120) ?? DEFAULT_BROWSER_REQUIREMENTS;
  const safeFeatureList = sanitizeJsonLdStringList(
    params.featureList ?? defaults?.featureList,
    8,
    120,
  );
  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'WebApplication',
      '@id': `${resolvedUrl}#webapp`,
      name: params.name,
      description: params.description,
      url: resolvedUrl,
      image: isInternalOg
        ? {
            '@type': 'ImageObject',
            url: resolvedImageUrl,
            width: 1200,
            height: 630,
          }
        : {
            '@type': 'ImageObject',
            url: resolvedImageUrl,
          },
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Web',
      browserRequirements: safeBrowserReqs,
      inLanguage: 'ko-KR',
      isAccessibleForFree: true,
      ...(safeFeatureList.length > 0 ? { featureList: safeFeatureList } : {}),
      ...(safeDateModified ? { dateModified: safeDateModified } : {}),
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'KRW',
      },
      publisher: buildOrganizationNode({ origin, brandName }),
    },
  ];

  const safeFaqs: readonly FaqJsonLdItem[] = Array.isArray(params.faqs)
    ? params.faqs.filter((faq): faq is FaqJsonLdItem => Boolean(faq))
    : [];
  const safeBreadcrumbs: readonly BreadcrumbItem[] = Array.isArray(params.breadcrumbs)
    ? params.breadcrumbs.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];

  if (safeFaqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: safeFaqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  if (safeBreadcrumbs.length >= 2) {
    graph.push(buildBreadcrumbListNode(origin, safeBreadcrumbs));
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

const DEFAULT_INVESTOR_LIFE_FEATURE_LIST: readonly string[] = [
  '1900~2026년 한국 세대별, 권역별 출발선 자산 격차 시뮬레이션',
  '2026년 가계금융복지조사 기반 세대별 순자산과 부동산 비중 반영',
  '주식과 부동산, 현금 배분과 60세 은퇴 자금 및 국민연금 의사결정',
  '설치와 로그인 없는 무료 웹 플레이와 같은 출발선 도전장 공유',
];

export function buildInvestorLifeJsonLd(params: {
  siteOrigin: string;
  canonicalUrl: string;
  name: string;
  description: string;
  dateModified: string;
  faqs: readonly FaqJsonLdItem[];
  breadcrumbs: readonly BreadcrumbItem[];
  brandName?: string;
  featureList?: readonly string[];
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const resolvedUrl = stripUrlFragment(toAbsoluteUrl(origin, params.canonicalUrl));
  const brandName = params.brandName || '라운드';
  const orgId = `${origin}/#organization`;
  const publisherNode = buildOrganizationNode({ origin, brandName });
  const freeOffer = { '@type': 'Offer', price: '0', priceCurrency: 'KRW' };
  const ogImage = { '@type': 'ImageObject', url: `${origin}/og/investor-life.png`, width: 1200, height: 630 };
  const safeDateModified = normalizeJsonLdDate(params.dateModified);
  const safeFeatureList = sanitizeJsonLdStringList(
    params.featureList ?? DEFAULT_INVESTOR_LIFE_FEATURE_LIST,
    8,
    120,
  );
  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'WebApplication',
      '@id': `${resolvedUrl}#webapp`,
      name: params.name,
      description: params.description,
      url: resolvedUrl,
      image: ogImage,
      applicationCategory: 'GameApplication',
      operatingSystem: 'Web',
      browserRequirements: DEFAULT_BROWSER_REQUIREMENTS,
      inLanguage: 'ko-KR',
      isAccessibleForFree: true,
      ...(safeFeatureList.length > 0 ? { featureList: safeFeatureList } : {}),
      ...(safeDateModified ? { dateModified: safeDateModified } : {}),
      offers: freeOffer,
      publisher: publisherNode,
    },
    {
      '@type': 'VideoGame',
      '@id': `${resolvedUrl}#videogame`,
      name: params.name,
      description: params.description,
      url: resolvedUrl,
      image: ogImage,
      applicationCategory: 'GameApplication',
      genre: ['인생 시뮬레이션', '텍스트 RPG', '재테크 게임'],
      gamePlatform: 'Web Browser',
      playMode: 'SinglePlayer',
      operatingSystem: 'Web',
      inLanguage: 'ko-KR',
      isAccessibleForFree: true,
      ...(safeDateModified ? { dateModified: safeDateModified } : {}),
      offers: freeOffer,
      publisher: { '@id': orgId },
    },
  ];

  const safeFaqs: readonly FaqJsonLdItem[] = Array.isArray(params.faqs)
    ? params.faqs.filter((faq): faq is FaqJsonLdItem => Boolean(faq))
    : [];
  const safeBreadcrumbs: readonly BreadcrumbItem[] = Array.isArray(params.breadcrumbs)
    ? params.breadcrumbs.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];

  if (safeFaqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: safeFaqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  if (safeBreadcrumbs.length >= 2) {
    graph.push(buildBreadcrumbListNode(origin, safeBreadcrumbs));
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildCollectionPageJsonLd(params: {
  siteOrigin: string;
  url: string;
  name: string;
  description: string;
  breadcrumbs: readonly BreadcrumbItem[];
  items?: readonly CollectionListItem[];
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const resolvedUrl = stripUrlFragment(toAbsoluteUrl(origin, params.url));
  const safeItems: readonly CollectionListItem[] = Array.isArray(params.items)
    ? params.items.filter((item): item is CollectionListItem => Boolean(item))
    : [];
  const safeBreadcrumbs: readonly BreadcrumbItem[] = Array.isArray(params.breadcrumbs)
    ? params.breadcrumbs.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];
  const itemListId = `${resolvedUrl}#itemlist`;
  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'CollectionPage',
      name: params.name,
      description: params.description,
      url: resolvedUrl,
      inLanguage: 'ko-KR',
      ...(safeItems.length > 0 ? { mainEntity: { '@id': itemListId } } : {}),
    },
  ];

  if (safeItems.length > 0) {
    graph.push({
      '@type': 'ItemList',
      '@id': itemListId,
      numberOfItems: safeItems.length,
      itemListElement: safeItems.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        url: stripUrlFragment(toAbsoluteUrl(origin, item.path)),
        ...(item.description ? { description: item.description } : {}),
      })),
    });
  }

  if (safeBreadcrumbs.length >= 2) {
    graph.push(buildBreadcrumbListNode(origin, safeBreadcrumbs));
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildArticleJsonLd(params: {
  siteOrigin: string;
  articleUrl: string;
  headline: string;
  description: string;
  datePublished?: string;
  dateModified?: string;
  brandName: string;
  imageUrl?: string;
  articleSection?: string;
  wordCount?: number;
  sourceUrl?: string;
  sourceName?: string;
  keywords?: readonly string[];
  aboutNames?: readonly string[];
  breadcrumbs: readonly BreadcrumbItem[];
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const aboutUrl = `${origin}/about`;
  const resolvedArticleUrl = stripUrlFragment(toAbsoluteUrl(origin, params.articleUrl));
  const resolvedImageUrl = resolveArticleImageUrl(origin, params.imageUrl);
  const isInternalOg = resolvedImageUrl.startsWith(`${origin}/og/`);
  const safeDatePublished = normalizeJsonLdDate(params.datePublished);
  const safeDateModified = normalizeJsonLdDate(params.dateModified);
  const safeSourceUrl = resolveSafeExternalUrl(params.sourceUrl);
  const safeSourceName = sanitizeJsonLdText(params.sourceName, 200);
  const safeKeywords = sanitizeJsonLdStringList(params.keywords, 12, 80);
  const safeAboutNames = sanitizeJsonLdStringList(params.aboutNames, 10, 80);
  const safeBreadcrumbs: readonly BreadcrumbItem[] = Array.isArray(params.breadcrumbs)
    ? params.breadcrumbs.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: params.headline,
    description: params.description,
    ...(safeDatePublished ? { datePublished: safeDatePublished } : {}),
    ...(safeDateModified ? { dateModified: safeDateModified } : {}),
    inLanguage: 'ko-KR',
    isAccessibleForFree: true,
    publishingPrinciples: aboutUrl,
    correctionsPolicy: aboutUrl,
    author: {
      '@type': 'Organization',
      name: params.brandName,
      url: aboutUrl,
    },
    publisher: buildOrganizationNode({ origin, brandName: params.brandName }),
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': resolvedArticleUrl,
      ...(safeBreadcrumbs.length >= 2
        ? { breadcrumb: buildBreadcrumbListNode(origin, safeBreadcrumbs) }
        : {}),
    },
    image: isInternalOg
      ? {
          '@type': 'ImageObject',
          url: resolvedImageUrl,
          width: 1200,
          height: 630,
        }
      : {
          '@type': 'ImageObject',
          url: resolvedImageUrl,
        },
    ...(params.articleSection ? { articleSection: params.articleSection } : {}),
    ...(safeKeywords.length > 0 ? { keywords: safeKeywords.join(', ') } : {}),
    ...(safeAboutNames.length > 0
      ? {
          about: safeAboutNames.map((name) => ({
            '@type': 'Thing',
            name,
          })),
        }
      : {}),
    ...(typeof params.wordCount === 'number' && Number.isFinite(params.wordCount) && params.wordCount > 0
      ? { wordCount: Math.round(params.wordCount) }
      : {}),
    ...(safeSourceUrl
      ? {
          citation: {
            '@type': 'CreativeWork',
            name: safeSourceName || safeSourceUrl,
            url: safeSourceUrl,
          },
        }
      : {}),
  };
}

export function buildWebPageJsonLd(params: {
  siteOrigin: string;
  pageType: 'AboutPage' | 'WebPage';
  url: string;
  name: string;
  description: string;
  brandName?: string;
  contactEmail?: string;
  dateModified?: string;
  breadcrumbs: readonly BreadcrumbItem[];
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const safeDateModified = normalizeJsonLdDate(params.dateModified);
  const safeBrandName = sanitizeJsonLdText(params.brandName, 120);
  const orgNode = safeBrandName
    ? buildOrganizationNode({
        origin,
        brandName: safeBrandName,
        description: params.pageType === 'AboutPage' ? params.description : undefined,
        contactEmail: params.contactEmail,
      })
    : undefined;
  const graph: Array<Record<string, unknown>> = [
    {
      '@type': params.pageType,
      name: params.name,
      description: params.description,
      url: toAbsoluteUrl(origin, params.url),
      inLanguage: 'ko-KR',
      ...(safeDateModified ? { dateModified: safeDateModified } : {}),
      ...(orgNode ? { publisher: orgNode } : {}),
      ...(params.pageType === 'AboutPage' && orgNode ? { mainEntity: orgNode } : {}),
    },
  ];
  const safeBreadcrumbs: readonly BreadcrumbItem[] = Array.isArray(params.breadcrumbs)
    ? params.breadcrumbs.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];
  if (safeBreadcrumbs.length >= 2) {
    graph.push(buildBreadcrumbListNode(origin, safeBreadcrumbs));
  }
  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
