import { isResearchTopicId, type ResearchTopicId } from '@second-order/shared';

export interface ArchivedBriefingRedirect {
  readonly slug: string;
  readonly destination: string;
  readonly topicId: ResearchTopicId;
  readonly reason: string;
}

const CONTROL_CHAR_RE = /\p{Cc}/u;
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function buildArchivedRedirect(
  slug: string,
  topicId: ResearchTopicId,
  reason: string,
): ArchivedBriefingRedirect {
  return Object.freeze({ slug, destination: `/research?topic=${topicId}`, topicId, reason });
}

function isSafeResearchTopicDestination(destination: string, topicId: ResearchTopicId): boolean {
  return (
    isResearchTopicId(topicId) &&
    destination.startsWith('/research?topic=') &&
    !destination.startsWith('//') &&
    destination === `/research?topic=${topicId}`
  );
}

/**
 * Permanent 301 redirects for archived Engine B briefing slugs retaining organic impressions.
 * Evaluated only when no published briefing row exists for an anonymous visitor.
 */
export const ARCHIVED_BRIEFING_REDIRECTS: readonly ArchivedBriefingRedirect[] = Object.freeze([
  buildArchivedRedirect(
    'tsmc-asml-samsung-foundry-high-na-euv-gap',
    'tech',
    'Archived foundry High-NA EUV briefing routed to tech shelf',
  ),
  buildArchivedRedirect(
    'eli-lilly-vs-novo-nordisk-glp1-oral-pill-race',
    'consumer',
    'Archived GLP-1 bio/health briefing routed to consumer shelf',
  ),
  buildArchivedRedirect(
    'ai-power-grid-transformer-hd-hyundai-ge-vernova-vertiv',
    'industry',
    'Archived AI power-grid transformer briefing routed to industry shelf',
  ),
  buildArchivedRedirect(
    'korea-defense-backlog-us-navy-mro-comparison',
    'industry',
    'Archived Korea defense & US Navy MRO briefing routed to industry shelf',
  ),
  buildArchivedRedirect(
    'ev-slowdown-lges-ess-hyundai-toyota-hybrid',
    'industry',
    'Archived EV/ESS & hybrid briefing routed to industry shelf',
  ),
]);

const REDIRECT_BY_SLUG = new Map<string, ArchivedBriefingRedirect>(
  ARCHIVED_BRIEFING_REDIRECTS.filter((entry) =>
    isSafeResearchTopicDestination(entry.destination, entry.topicId),
  ).map((entry) => [entry.slug, entry]),
);

const REDIRECT_SLUGS: readonly string[] = Object.freeze(
  ARCHIVED_BRIEFING_REDIRECTS.map((entry) => entry.slug),
);

function normalizeBriefingSlug(rawSlug: string): string | null {
  if (typeof rawSlug !== 'string') return null;
  if (CONTROL_CHAR_RE.test(rawSlug) || LONE_SURROGATE_RE.test(rawSlug)) return null;
  const normalized = rawSlug.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  return !normalized || normalized.includes('/') ? null : normalized;
}

export function getArchivedBriefingRedirectSlugs(): readonly string[] {
  return REDIRECT_SLUGS;
}

export function resolveArchivedBriefingRedirect(rawSlug: string): ArchivedBriefingRedirect | null {
  const normalized = normalizeBriefingSlug(rawSlug);
  if (!normalized) return null;
  const match = REDIRECT_BY_SLUG.get(normalized);
  return match && isSafeResearchTopicDestination(match.destination, match.topicId) ? match : null;
}
