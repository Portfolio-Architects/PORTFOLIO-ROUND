const CONTROL_CHAR_RE = /[\p{Cc}]/u;
const LONE_SURROGATE_RE =
  /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const ENCODED_TRAVERSAL_RE = /%(?:2e|2f|5c|00)/i;
const MAX_JSON_LD_URL_LENGTH = 2048;
const MAX_VALID_DATE_MS = Date.UTC(2100, 0, 1);

export function normalizeJsonLdDate(raw?: string): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed) || LONE_SURROGATE_RE.test(trimmed)) return undefined;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > MAX_VALID_DATE_MS) return undefined;
  return trimmed;
}

export function hasUnsafeRelativePath(value: string): boolean {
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

export function normalizeOrigin(rawOrigin: string): string {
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

export function toAbsoluteUrl(siteOrigin: string, rawPathOrUrl: string): string {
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

export function resolveArticleImageUrl(origin: string, rawImageUrl?: string): string {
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

export function buildOrganizationLogo(origin: string): Record<string, unknown> {
  return {
    '@type': 'ImageObject',
    url: `${origin}/icons/icon-512.png`,
    width: 512,
    height: 512,
  };
}

export function sanitizeJsonLdText(raw?: string, maxLength = 300): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed) || LONE_SURROGATE_RE.test(trimmed)) {
    return undefined;
  }
  return trimmed.length > maxLength ? trimmed.slice(0, maxLength).trim() : trimmed;
}

export function sanitizeJsonLdEmail(raw?: string): string | undefined {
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

export function resolveSafeExternalUrl(raw?: string): string | undefined {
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

export function buildOrganizationNode(params: {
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

export function stripUrlFragment(url: string): string {
  const hashIdx = url.indexOf('#');
  return hashIdx >= 0 ? url.slice(0, hashIdx) : url;
}

export function sanitizeJsonLdStringList(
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
