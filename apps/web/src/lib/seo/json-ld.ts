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

function normalizeOrigin(rawOrigin: string): string {
  const trimmed = rawOrigin.trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/\s]+$/i.test(trimmed)) return trimmed;
  try {
    return new URL(trimmed).origin;
  } catch {
    return 'https://roundfolio.net';
  }
}

function toAbsoluteUrl(siteOrigin: string, rawPathOrUrl: string): string {
  const origin = normalizeOrigin(siteOrigin);
  const trimmed = rawPathOrUrl.trim();
  if (!trimmed || trimmed === '/') return `${origin}/`;
  if (trimmed.startsWith('//')) return `${origin}/`;
  if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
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
  const trimmed = (rawImageUrl ?? '').trim();
  if (!trimmed || trimmed === '/' || trimmed.startsWith('//')) return fallback;
  if (trimmed.startsWith('/')) return `${origin}${trimmed}`;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.href;
    }
  } catch {
    // Reject relative non-slash or malformed schemes cleanly
  }
  return fallback;
}

function buildOrganizationLogo(origin: string): Record<string, unknown> {
  return {
    '@type': 'ImageObject',
    url: `${origin}/icons/icon-512.png`,
    width: 512,
    height: 512,
  };
}

export function buildBreadcrumbListNode(
  siteOrigin: string,
  items: readonly BreadcrumbItem[],
): Record<string, unknown> {
  const origin = normalizeOrigin(siteOrigin);
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: toAbsoluteUrl(origin, item.path),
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
      {
        '@type': 'Organization',
        '@id': orgId,
        name: params.brandName,
        url: `${origin}/`,
        logo: buildOrganizationLogo(origin),
      },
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
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const brandName = params.brandName || '라운드';
  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'WebApplication',
      name: params.name,
      description: params.description,
      url: toAbsoluteUrl(origin, params.canonicalUrl),
      applicationCategory: 'FinanceApplication',
      operatingSystem: 'Web',
      inLanguage: 'ko-KR',
      isAccessibleForFree: true,
      dateModified: params.dateModified,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'KRW',
      },
      publisher: {
        '@type': 'Organization',
        name: brandName,
        url: `${origin}/`,
        logo: buildOrganizationLogo(origin),
      },
    },
  ];

  if (params.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: params.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  if (params.breadcrumbs.length >= 2) {
    graph.push(buildBreadcrumbListNode(origin, params.breadcrumbs));
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export function buildInvestorLifeJsonLd(params: {
  siteOrigin: string;
  canonicalUrl: string;
  name: string;
  description: string;
  dateModified: string;
  faqs: readonly FaqJsonLdItem[];
  breadcrumbs: readonly BreadcrumbItem[];
  brandName?: string;
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const resolvedUrl = toAbsoluteUrl(origin, params.canonicalUrl);
  const brandName = params.brandName || '라운드';
  const publisher = {
    '@type': 'Organization',
    name: brandName,
    url: `${origin}/`,
    logo: buildOrganizationLogo(origin),
  };
  const freeOffer = {
    '@type': 'Offer',
    price: '0',
    priceCurrency: 'KRW',
  };
  const ogImage = {
    '@type': 'ImageObject',
    url: `${origin}/og/investor-life.png`,
    width: 1200,
    height: 630,
  };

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
      inLanguage: 'ko-KR',
      isAccessibleForFree: true,
      dateModified: params.dateModified,
      offers: freeOffer,
      publisher,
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
      dateModified: params.dateModified,
      offers: freeOffer,
      publisher,
    },
  ];

  if (params.faqs.length > 0) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: params.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    });
  }

  if (params.breadcrumbs.length >= 2) {
    graph.push(buildBreadcrumbListNode(origin, params.breadcrumbs));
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
  const resolvedUrl = toAbsoluteUrl(origin, params.url);
  const graph: Array<Record<string, unknown>> = [
    {
      '@type': 'CollectionPage',
      name: params.name,
      description: params.description,
      url: resolvedUrl,
      inLanguage: 'ko-KR',
    },
  ];

  if (params.items && params.items.length > 0) {
    graph.push({
      '@type': 'ItemList',
      itemListElement: params.items.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        url: toAbsoluteUrl(origin, item.path),
        ...(item.description ? { description: item.description } : {}),
      })),
    });
  }

  if (params.breadcrumbs.length >= 2) {
    graph.push(buildBreadcrumbListNode(origin, params.breadcrumbs));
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
  breadcrumbs: readonly BreadcrumbItem[];
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const resolvedArticleUrl = toAbsoluteUrl(origin, params.articleUrl);
  const resolvedImageUrl = resolveArticleImageUrl(origin, params.imageUrl);
  const isInternalOg = resolvedImageUrl.startsWith(`${origin}/og/`);

  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: params.headline,
    description: params.description,
    ...(params.datePublished ? { datePublished: params.datePublished } : {}),
    ...(params.dateModified ? { dateModified: params.dateModified } : {}),
    inLanguage: 'ko-KR',
    author: {
      '@type': 'Organization',
      name: params.brandName,
      url: `${origin}/about`,
    },
    publisher: {
      '@type': 'Organization',
      name: params.brandName,
      url: `${origin}/`,
      logo: buildOrganizationLogo(origin),
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': resolvedArticleUrl,
      ...(params.breadcrumbs.length >= 2
        ? { breadcrumb: buildBreadcrumbListNode(origin, params.breadcrumbs) }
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
    ...(typeof params.wordCount === 'number' && params.wordCount > 0
      ? { wordCount: Math.round(params.wordCount) }
      : {}),
  };
}

export function buildWebPageJsonLd(params: {
  siteOrigin: string;
  pageType: 'AboutPage' | 'WebPage';
  url: string;
  name: string;
  description: string;
  breadcrumbs: readonly BreadcrumbItem[];
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const graph: Array<Record<string, unknown>> = [
    {
      '@type': params.pageType,
      name: params.name,
      description: params.description,
      url: toAbsoluteUrl(origin, params.url),
      inLanguage: 'ko-KR',
    },
  ];
  if (params.breadcrumbs.length >= 2) {
    graph.push(buildBreadcrumbListNode(origin, params.breadcrumbs));
  }
  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}
