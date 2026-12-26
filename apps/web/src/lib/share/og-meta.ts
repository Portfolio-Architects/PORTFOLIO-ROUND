import type { SectorCode } from '@second-order/shared';
import type { LifeAxisId } from '../investor-life/types.js';
import type { ToolGrade } from '../tools/us-stock-tax.js';

export const DEFAULT_OG_IMAGE_PATH = '/og/home.png';
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

export const HOME_SECTOR_OG_TICKERS = [
  'xlk',
  'xlv',
  'xlf',
  'xle',
  'xli',
  'xly',
  'xlu',
  'xlc',
  'xlb',
] as const;

export type HomeSectorOgTicker = (typeof HOME_SECTOR_OG_TICKERS)[number];

export const RESEARCH_SECTOR_OG_CODES: readonly SectorCode[] = [
  'semiconductor_ai',
  'power_energy',
  'bio_health',
  'defense_shipbuilding',
  'mobility_battery',
  'consumer_platform',
  'materials_industrial',
  'macro_shift',
  'other',
] as const;

export const LIFE_AXIS_OG_IDS: readonly LifeAxisId[] = [
  'ordinary_steady',
  'family_warmth',
  'home_roots',
  'career_craft',
  'compound_investor',
  'entrepreneur_builder',
  'crisis_survivor',
  'minimal_freedom',
  'late_care_giver',
  'bio_longevity',
] as const;

export const TOOL_GRADE_OG_KEYS = ['s', 'a', 'b', 'c', 'd'] as const;

export const ALL_STATIC_OG_ASSET_PATHS: readonly string[] = [
  '/og/home.png',
  '/og/investor-life.png',
  '/og/tools.png',
  '/og/tools-us-stock-tax.png',
  '/og/tools-tax-saving-accounts.png',
  '/og/tools-dividend-tax.png',
  '/og/tools-us-etf-real-cost.png',
  '/og/tools-productive-isa.png',
  '/og/tools-dependent-1m-check.png',
  '/og/research.png',
  ...HOME_SECTOR_OG_TICKERS.map((t) => `/og/home-sector-${t}.png`),
  ...LIFE_AXIS_OG_IDS.map((axis) => `/og/life/${axis}.png`),
  ...TOOL_GRADE_OG_KEYS.map((g) => `/og/tools/us-stock-tax-${g}.png`),
  ...TOOL_GRADE_OG_KEYS.map((g) => `/og/tools/tax-saving-accounts-${g}.png`),
  ...RESEARCH_SECTOR_OG_CODES.map((code) => `/og/research-${code}.png`),
];

export function resolveHomeSectorOgImage(ticker: string | null | undefined): string {
  const norm = typeof ticker === 'string' ? ticker.trim().toLowerCase() : '';
  if ((HOME_SECTOR_OG_TICKERS as readonly string[]).includes(norm)) {
    return `/og/home-sector-${norm}.png`;
  }
  return DEFAULT_OG_IMAGE_PATH;
}

const OG_CONTROL_CHAR_RE = /[\p{Cc}]/u;
const OG_LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const OG_LONE_SURROGATE_GLOBAL_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const OG_ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c|00)/i;
const MAX_OG_URL_LENGTH = 2048;

function sanitizeOgMetaText(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(OG_LONE_SURROGATE_GLOBAL_RE, '')
    .replace(/[\p{Cc}]+/gu, ' ')
    .trim();
}

function hasUnsafeOgRelativePath(value: string): boolean {
  const pathnamePart = value.split(/[?#]/, 1)[0] ?? '';
  return (
    value.length > MAX_OG_URL_LENGTH ||
    value.startsWith('//') ||
    value.includes('\\') ||
    /(?:^|\/)\.\.(?:\/|$)/.test(pathnamePart) ||
    OG_ENCODED_TRAVERSAL_RE.test(pathnamePart) ||
    OG_LONE_SURROGATE_RE.test(value) ||
    /[<>"']/.test(value)
  );
}

export function resolveResearchSectorOgImage(
  sectorCode: string | null | undefined,
  coverImageUrl?: string | null,
): string {
  const trimmedCover = typeof coverImageUrl === 'string' ? coverImageUrl.trim() : '';
  if (
    trimmedCover &&
    !OG_CONTROL_CHAR_RE.test(trimmedCover) &&
    !/\s/.test(trimmedCover) &&
    !hasUnsafeOgRelativePath(trimmedCover)
  ) {
    if (trimmedCover.startsWith('/')) {
      const pathnamePart = trimmedCover.split(/[?#]/, 1)[0] ?? '';
      if (pathnamePart !== '/') {
        return trimmedCover;
      }
    } else if (/^https?:\/\//i.test(trimmedCover)) {
      try {
        const parsed = new URL(trimmedCover);
        if (
          (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
          parsed.hostname &&
          !parsed.username &&
          !parsed.password
        ) {
          return parsed.href;
        }
      } catch {
        // Fall through to sector fallback
      }
    }
  }
  const norm = typeof sectorCode === 'string' ? sectorCode.trim() : '';
  if ((RESEARCH_SECTOR_OG_CODES as readonly string[]).includes(norm)) {
    return `/og/research-${norm}.png`;
  }
  return '/og/research.png';
}

export function resolveToolOgImage(toolIdOrPath: string | null | undefined): string {
  const norm = typeof toolIdOrPath === 'string'
    ? toolIdOrPath.trim().toLowerCase().replace(/^\/tools\//, '').replace(/\/+$/, '')
    : '';
  if (norm === 'us-stock-tax') return '/og/tools-us-stock-tax.png';
  if (norm === 'tax-saving-accounts') return '/og/tools-tax-saving-accounts.png';
  if (norm === 'dividend-tax') return '/og/tools-dividend-tax.png';
  if (norm === 'us-etf-real-cost') return '/og/tools-us-etf-real-cost.png';
  if (norm === 'productive-isa') return '/og/tools-productive-isa.png';
  if (norm === 'dependent-1m-check') return '/og/tools-dependent-1m-check.png';
  return '/og/tools.png';
}

export function resolveToolGradeOgImage(
  toolId: 'us-stock-tax' | 'tax-saving-accounts',
  grade: ToolGrade | null | undefined,
): string {
  if (typeof grade !== 'string' || !grade) {
    return toolId === 'us-stock-tax'
      ? '/og/tools-us-stock-tax.png'
      : '/og/tools-tax-saving-accounts.png';
  }
  const lower = grade.trim().toLowerCase();
  if ((TOOL_GRADE_OG_KEYS as readonly string[]).includes(lower)) {
    return `/og/tools/${toolId}-${lower}.png`;
  }
  return toolId === 'us-stock-tax'
    ? '/og/tools-us-stock-tax.png'
    : '/og/tools-tax-saving-accounts.png';
}

export interface ResolveOpenGraphInput {
  siteOrigin: string;
  canonicalPath: string;
  pageTitle: string;
  pageDescription: string;
  ogType?: 'website' | 'article';
  ogTitle?: string;
  ogDescription?: string;
  ogUrl?: string;
  ogImage?: string;
  ogImageAlt?: string;
}

export interface ResolvedOpenGraphMeta {
  canonicalUrl: string;
  ogType: 'website' | 'article';
  ogTitle: string;
  ogDescription: string;
  ogUrl: string;
  ogImage: string;
  ogImageType?: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  ogImageAlt: string;
}

function normalizeOrigin(origin: string): string {
  if (typeof origin !== 'string') return 'https://roundfolio.net';
  const trimmed = origin.trim().replace(/\/+$/, '');
  if (!trimmed || OG_CONTROL_CHAR_RE.test(trimmed) || /\s/.test(trimmed) || OG_LONE_SURROGATE_RE.test(trimmed)) {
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

function stripQueryAndHash(rawPath: string): string {
  if (typeof rawPath !== 'string') return '/';
  const noHash = rawPath.split('#')[0] ?? '/';
  const noQuery = noHash.split('?')[0] ?? '/';
  if (
    !noQuery ||
    noQuery === '/' ||
    OG_CONTROL_CHAR_RE.test(noQuery) ||
    /\s/.test(noQuery) ||
    hasUnsafeOgRelativePath(noQuery)
  ) {
    return '/';
  }
  return noQuery.startsWith('/') ? noQuery : `/${noQuery}`;
}

function resolveAbsoluteUrl(
  origin: string,
  raw: string | undefined,
  fallback: string,
  rejectRootPath = false,
): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : '';
  if (
    !trimmed ||
    OG_CONTROL_CHAR_RE.test(trimmed) ||
    /\s/.test(trimmed) ||
    hasUnsafeOgRelativePath(trimmed)
  ) {
    return fallback;
  }
  if (trimmed.startsWith('/')) {
    if (rejectRootPath && (trimmed.split(/[?#]/, 1)[0] ?? '') === '/') {
      return fallback;
    }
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
    // Fall back safely
  }
  return fallback;
}

function detectImageMimeType(url: string): string | undefined {
  const clean = (url.split(/[?#]/)[0] ?? '').toLowerCase();
  if (clean.endsWith('.png')) return 'image/png';
  if (clean.endsWith('.jpg') || clean.endsWith('.jpeg')) return 'image/jpeg';
  if (clean.endsWith('.webp')) return 'image/webp';
  return undefined;
}

export function resolveOpenGraphMeta(input: ResolveOpenGraphInput): ResolvedOpenGraphMeta {
  const safeInput = input ?? ({} as ResolveOpenGraphInput);
  const origin = normalizeOrigin(safeInput.siteOrigin);
  const cleanCanonicalPath = stripQueryAndHash(safeInput.canonicalPath);
  const canonicalUrl = cleanCanonicalPath === '/' ? `${origin}/` : `${origin}${cleanCanonicalPath}`;
  const defaultImageUrl = `${origin}${DEFAULT_OG_IMAGE_PATH}`;

  const ogTitle = sanitizeOgMetaText(safeInput.ogTitle) || sanitizeOgMetaText(safeInput.pageTitle);
  const ogDescription =
    sanitizeOgMetaText(safeInput.ogDescription) || sanitizeOgMetaText(safeInput.pageDescription);
  const ogUrl = resolveAbsoluteUrl(origin, safeInput.ogUrl, canonicalUrl);
  const ogImage = resolveAbsoluteUrl(origin, safeInput.ogImage, defaultImageUrl, true);
  const ogImageAlt = sanitizeOgMetaText(safeInput.ogImageAlt) || ogTitle;
  const ogImageType = detectImageMimeType(ogImage);
  const isInternalStaticOg = ogImage.startsWith(`${origin}/og/`);

  return {
    canonicalUrl,
    ogType: safeInput.ogType === 'article' ? 'article' : 'website',
    ogTitle,
    ogDescription,
    ogUrl,
    ogImage,
    ogImageType,
    ogImageWidth: isInternalStaticOg ? OG_IMAGE_WIDTH : undefined,
    ogImageHeight: isInternalStaticOg ? OG_IMAGE_HEIGHT : undefined,
    ogImageAlt,
  };
}
