import {
  buildOrganizationNode,
  normalizeJsonLdDate,
  normalizeOrigin,
  resolveArticleImageUrl,
  resolveSafeExternalUrl,
  sanitizeJsonLdStringList,
  sanitizeJsonLdText,
  stripUrlFragment,
  toAbsoluteUrl,
} from './json-ld-utils.js';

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
  '/tools/us-etf-real-cost': {
    imagePath: '/og/tools-us-etf-real-cost.png',
    featureList: [
      '금융투자협회 전자공시 기준 S&P500, 나스닥100, 미국배당다우존스 실부담비용률 비교',
      'TIGER, KODEX, ACE, RISE, SOL 운용사별 표면 총보수 대비 숨은 비용 배수 계산',
      '월 적립금과 투자 기간별 누적 수수료 드래그 격차 산출',
      '미국 직투, 중개형 ISA, 연금저축 15년 세후 실수령액 비교',
    ],
  },
  '/tools/productive-isa': {
    imagePath: '/og/tools-productive-isa.png',
    featureList: [
      '2027년 시행 생산적금융 ISA와 기존 중개형 ISA 2계좌 중복 배분 계산',
      '만 15~34세 청년형 납입액 10% 소득공제와 한계세율별 환급액 산출',
      '병역 기간 최대 6년 차감과 직전 3개년 금융소득종합과세 자격 판정',
      '미국 ETF 비중과 국내 자산 비중에 따른 2계좌 투트랙 세후 잔고 비교',
    ],
  },
  '/tools/dependent-1m-check': {
    imagePath: '/og/tools-dependent-1m-check.png',
    featureList: [
      '해외주식 양도공제 250만 원 차감 전 순매매차익 기준 부양가족 100만 원 판정',
      '부모 한계세율 구간별 기본공제 150만 원과 자녀세액공제 손실 계산',
      '연말 손익통산으로 인적공제를 지키는 데 필요한 최소 손실 매도액 역산',
      '탈락해도 유지되는 의료비와 대학생 등록금 예외 세액공제 한도 확인',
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
