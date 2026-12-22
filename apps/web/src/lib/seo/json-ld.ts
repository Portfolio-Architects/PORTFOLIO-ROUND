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
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const brandName = params.brandName || '라운드';
  const safeDateModified = normalizeJsonLdDate(params.dateModified);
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
  const publisher = buildOrganizationNode({ origin, brandName });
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

  const safeDateModified = normalizeJsonLdDate(params.dateModified);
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
      ...(safeDateModified ? { dateModified: safeDateModified } : {}),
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
      ...(safeDateModified ? { dateModified: safeDateModified } : {}),
      offers: freeOffer,
      publisher,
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

  const safeItems: readonly CollectionListItem[] = Array.isArray(params.items)
    ? params.items.filter((item): item is CollectionListItem => Boolean(item))
    : [];
  const safeBreadcrumbs: readonly BreadcrumbItem[] = Array.isArray(params.breadcrumbs)
    ? params.breadcrumbs.filter((item): item is BreadcrumbItem => Boolean(item))
    : [];

  if (safeItems.length > 0) {
    graph.push({
      '@type': 'ItemList',
      itemListElement: safeItems.map((item, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: item.name,
        url: toAbsoluteUrl(origin, item.path),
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
  breadcrumbs: readonly BreadcrumbItem[];
}): Record<string, unknown> {
  const origin = normalizeOrigin(params.siteOrigin);
  const aboutUrl = `${origin}/about`;
  const resolvedArticleUrl = toAbsoluteUrl(origin, params.articleUrl);
  const resolvedImageUrl = resolveArticleImageUrl(origin, params.imageUrl);
  const isInternalOg = resolvedImageUrl.startsWith(`${origin}/og/`);
  const safeDatePublished = normalizeJsonLdDate(params.datePublished);
  const safeDateModified = normalizeJsonLdDate(params.dateModified);
  const safeSourceUrl = resolveSafeExternalUrl(params.sourceUrl);
  const safeSourceName = sanitizeJsonLdText(params.sourceName, 200);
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
