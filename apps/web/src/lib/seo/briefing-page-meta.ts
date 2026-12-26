import {
  getResearchTopicForSector,
  type EditorialTrack,
  type MarketScope,
  type ResearchTopicDefinition,
  type SectorCode,
} from '@second-order/shared';
import { getScenarioBySlug, getScenarioCategoryMeta } from '../scenarios/catalog.js';
import { resolveResearchSectorOgImage, resolveToolOgImage } from '../share/og-meta.js';
import { buildBriefingShareUrl } from '../share/share-codec-core.js';
import { resolveBriefingHubDeepLink } from '../tools/tool-deeplink-presets.js';
import { selectRecommendedScenariosForBriefing } from './internal-link-hubs.js';
import {
  buildSerpMetaDescription, selectContextualHubsForBriefing,
  type InteractiveHubCard, type InteractiveHubId,
} from './internal-links.js';
import {
  buildArticleJsonLd, buildFaqPageJsonLd, buildToolsFaqArticleKeywords,
  extractEditorialFaqItemsFromMarkdown, serializeSafeJsonLd,
  type BreadcrumbItem, type FaqJsonLdItem,
} from './json-ld.js';

export interface BriefingPageMetaBriefing {
  id: string; slug: string; title: string; summary: string; excerpt: string;
  bodyMarkdown: string; coverImageUrl: string; sectorCode: SectorCode;
  editorialTrack?: EditorialTrack; marketScope: MarketScope; publishedAt: string;
  updatedAt: string; secondOrderImpact: string; readableCharCount: number; sourceName: string;
  companies: ReadonlyArray<{ nameKo: string }>;
  followupLogs?: ReadonlyArray<{ date: string; tag: string }>;
  followupBriefings?: ReadonlyArray<{ publishedAt: string }>;
}

export type BriefingPrimaryPresetHub = {
  id: InteractiveHubId; title: string; href: string; presetSummary: string;
};
export type MatchedToolsFaqHub = { title: string; path: string };

export interface ResolveBriefingPageMetaInput {
  briefing: BriefingPageMetaBriefing | null;
  siteOrigin: string;
  requestPathname: string;
  texts: Readonly<Record<string, string | undefined>>;
  sector?: { displayLabel?: string | null } | null;
  isDraft: boolean;
  safeSourceUrl: string | null;
  safeCoverImageUrl: string | null;
  latestPostPublishFollowupDate?: string | null;
}

export interface ResolvedBriefingPageMeta {
  editorialTrack: EditorialTrack; isPerspectiveTrack: boolean; isToolsFaqTrack: boolean;
  researchTopic: ResearchTopicDefinition | null; headerCategoryLabel: string;
  researchTopicHref: string; activeNavTab: 'tools' | 'research'; publishedDateOnly: string;
  latestPostPublishFollowupDate: string | null; canonicalPath: string; articleUrl: string;
  briefingShareUrl: string; contextualHubs: InteractiveHubCard[];
  primaryPresetHub: BriefingPrimaryPresetHub | null; matchedToolsFaqHub: MatchedToolsFaqHub | null;
  briefingOgImage: string; briefingOgDescription: string; briefingSerpDescription: string;
  articleBreadcrumbs: BreadcrumbItem[]; articleSectionLabel: string; effectiveDateModified: string;
  articleAboutNames: string[]; articleKeywords: string[];
  articleJsonLd: Record<string, unknown> | null; editorialFaqItems: FaqJsonLdItem[];
  faqJsonLd: Record<string, unknown> | null; safeJsonLd: string | null;
}

export function resolveLatestPostPublishFollowupDate(
  briefing: Pick<BriefingPageMetaBriefing, 'publishedAt' | 'followupLogs' | 'followupBriefings'> | null,
): string | null {
  if (!briefing) return null;
  const publishedDateOnly = briefing.publishedAt.slice(0, 10);
  let latest: string | null = null;
  for (const entry of briefing.followupLogs ?? []) {
    const isInitialRecord = entry.tag.trim() === '초기 기록';
    const entryDate = entry.date.slice(0, 10);
    if (isInitialRecord && entryDate <= publishedDateOnly) continue;
    if (entryDate > publishedDateOnly || !isInitialRecord) {
      if (!latest || entryDate > latest) latest = entryDate;
    }
  }
  for (const linkedFollowup of briefing.followupBriefings ?? []) {
    const fDate = linkedFollowup.publishedAt.slice(0, 10);
    if (fDate && (!latest || fDate > latest)) latest = fDate;
  }
  return latest;
}

export function resolveBriefingPageMeta(input: ResolveBriefingPageMetaInput): ResolvedBriefingPageMeta {
  const { briefing, siteOrigin, requestPathname, texts, sector, isDraft, safeSourceUrl, safeCoverImageUrl } = input;
  const editorialTrack: EditorialTrack = briefing?.editorialTrack ?? 'industry';
  const isPerspectiveTrack = editorialTrack === 'perspective';
  const isToolsFaqTrack = editorialTrack === 'tools_faq';
  const researchTopic = briefing ? getResearchTopicForSector(briefing.sectorCode) : null;
  const headerCategoryLabel = isPerspectiveTrack
    ? '라운드의 시선'
    : isToolsFaqTrack ? '계산기 FAQ' : (sector?.displayLabel ?? '');
  const researchTopicHref = isPerspectiveTrack
    ? '/research#round-perspectives'
    : isToolsFaqTrack
      ? '/tools#tools-faq'
      : researchTopic ? `/research?topic=${researchTopic.id}` : '/research';
  const activeNavTab: 'tools' | 'research' = isToolsFaqTrack ? 'tools' : 'research';
  const publishedDateOnly = briefing ? briefing.publishedAt.slice(0, 10) : '';
  const latestPostPublishFollowupDate =
    input.latestPostPublishFollowupDate !== undefined
      ? input.latestPostPublishFollowupDate
      : resolveLatestPostPublishFollowupDate(briefing);

  const canonicalPath = briefing ? `/briefings/${encodeURIComponent(briefing.slug)}` : requestPathname;
  const articleUrl = `${siteOrigin}${canonicalPath}`;
  const briefingShareUrl = briefing ? buildBriefingShareUrl(siteOrigin, briefing.slug) : `${siteOrigin}/research`;
  const briefingLinkCandidate = briefing
    ? {
        id: briefing.id, slug: briefing.slug, title: briefing.title, summary: briefing.summary,
        bodyMarkdown: briefing.bodyMarkdown, sectorCode: briefing.sectorCode,
        marketScope: briefing.marketScope, publishedAt: briefing.publishedAt,
      }
    : null;
  const contextualHubs = briefingLinkCandidate ? selectContextualHubsForBriefing(briefingLinkCandidate, 2) : [];

  let primaryPresetHub: BriefingPrimaryPresetHub | null = null;
  if (briefing && isToolsFaqTrack) {
    for (const hub of contextualHubs) {
      const resolved = resolveBriefingHubDeepLink(briefing.slug, hub);
      if (resolved.presetSummary) {
        primaryPresetHub = { id: hub.id, title: hub.title, href: resolved.href, presetSummary: resolved.presetSummary };
        break;
      }
    }
  }
  let matchedToolsFaqHub: MatchedToolsFaqHub | null = null;
  if (briefing && isToolsFaqTrack) {
    const presetPath = primaryPresetHub?.href.split(/[?#]/, 1)[0] ?? '';
    if (primaryPresetHub && presetPath.startsWith('/tools/')) {
      matchedToolsFaqHub = { title: primaryPresetHub.title, path: presetPath };
    } else {
      for (const hub of contextualHubs) {
        const toolPath = resolveBriefingHubDeepLink(briefing.slug, hub).href.split(/[?#]/, 1)[0] ?? '';
        if (toolPath.startsWith('/tools/')) {
          matchedToolsFaqHub = { title: hub.title, path: toolPath };
          break;
        }
      }
    }
  }

  const briefingOgImage = briefing
    ? isToolsFaqTrack && !safeCoverImageUrl
      ? resolveToolOgImage(matchedToolsFaqHub?.path)
      : resolveResearchSectorOgImage(briefing.sectorCode, briefing.coverImageUrl)
    : '/og/research.png';
  const briefingOgDescription = briefing ? briefing.excerpt || briefing.summary || briefing.secondOrderImpact : '';
  const briefingSerpDescription = briefing ? buildSerpMetaDescription(briefingOgDescription, 105) : '';
  const brandName = texts['brand.name'] || '라운드';
  const articleBreadcrumbs: BreadcrumbItem[] = !briefing
    ? []
    : isToolsFaqTrack
      ? [
          { name: '홈', path: '/' }, { name: texts['tools.title'] || '투자 계산기', path: '/tools' },
          { name: '계산기 FAQ', path: '/tools#tools-faq' }, { name: briefing.title, path: canonicalPath },
        ]
      : isPerspectiveTrack
        ? [
            { name: '홈', path: '/' }, { name: texts['research.title'] || '리서치', path: '/research' },
            { name: '라운드의 시선', path: '/research#round-perspectives' }, { name: briefing.title, path: canonicalPath },
          ]
        : [
            { name: '홈', path: '/' }, { name: texts['research.title'] || '리서치', path: '/research' },
            ...(researchTopic ? [{ name: researchTopic.label, path: researchTopicHref }] : []),
            { name: briefing.title, path: canonicalPath },
          ];
  const articleSectionLabel = isPerspectiveTrack
    ? '라운드의 시선'
    : isToolsFaqTrack ? '계산기 FAQ' : sector?.displayLabel || researchTopic?.label || '리서치';
  const baseDateModified = briefing ? briefing.updatedAt || briefing.publishedAt || '' : '';
  const followupIsoDate = latestPostPublishFollowupDate ? `${latestPostPublishFollowupDate}T00:00:00Z` : '';
  const effectiveDateModified =
    followupIsoDate && (!baseDateModified || followupIsoDate.slice(0, 10) > baseDateModified.slice(0, 10))
      ? followupIsoDate
      : baseDateModified;
  const articleAboutNames = briefing
    ? Array.from(new Set(briefing.companies.map((c) => c.nameKo.trim()).filter(Boolean))).slice(0, 10)
    : [];
  const recommendedScenarios =
    briefingLinkCandidate && isToolsFaqTrack ? selectRecommendedScenariosForBriefing(briefingLinkCandidate, 2) : [];
  const primaryToolTitle = matchedToolsFaqHub?.title ?? contextualHubs[0]?.title;
  const articleKeywords = !briefing
    ? []
    : isToolsFaqTrack
      ? buildToolsFaqArticleKeywords({
          articleSection: articleSectionLabel,
          briefingTitle: briefing.title,
          briefingSummary: briefing.summary || briefing.excerpt,
          primaryToolTitle,
          secondaryToolTitle: contextualHubs.find((hub) => hub.title !== primaryToolTitle)?.title,
          hubKeywords: [
            ...contextualHubs.flatMap((hub) => hub.keywords),
            ...recommendedScenarios.flatMap((rec) => rec.keywords),
          ],
          scenarioLabels: recommendedScenarios.flatMap((rec) => {
            const full = getScenarioBySlug(rec.slug);
            return [full ? getScenarioCategoryMeta(full.category).shortLabel : '', rec.title];
          }),
          aboutNames: articleAboutNames,
        })
      : Array.from(new Set([articleSectionLabel, researchTopic?.label ?? '', ...articleAboutNames].filter(Boolean))).slice(0, 12);
  const articleJsonLd = briefing
    ? buildArticleJsonLd({
        siteOrigin, articleUrl, headline: briefing.title,
        description: briefing.excerpt || briefing.summary || briefing.title,
        datePublished: briefing.publishedAt || undefined,
        dateModified: effectiveDateModified || undefined,
        brandName, imageUrl: briefingOgImage, articleSection: articleSectionLabel,
        keywords: articleKeywords, aboutNames: articleAboutNames, wordCount: briefing.readableCharCount,
        sourceUrl: safeSourceUrl || undefined, sourceName: briefing.sourceName || undefined,
        breadcrumbs: articleBreadcrumbs,
      })
    : null;
  const editorialFaqItems =
    briefing && isToolsFaqTrack ? extractEditorialFaqItemsFromMarkdown(briefing.bodyMarkdown) : [];
  const faqJsonLd = !isDraft && editorialFaqItems.length >= 2 ? buildFaqPageJsonLd(editorialFaqItems) : null;
  const safeJsonLd = faqJsonLd ? serializeSafeJsonLd(faqJsonLd) : null;

  return {
    editorialTrack, isPerspectiveTrack, isToolsFaqTrack, researchTopic, headerCategoryLabel,
    researchTopicHref, activeNavTab, publishedDateOnly, latestPostPublishFollowupDate,
    canonicalPath, articleUrl, briefingShareUrl, contextualHubs, primaryPresetHub,
    matchedToolsFaqHub, briefingOgImage, briefingOgDescription, briefingSerpDescription,
    articleBreadcrumbs, articleSectionLabel, effectiveDateModified, articleAboutNames,
    articleKeywords, articleJsonLd, editorialFaqItems, faqJsonLd, safeJsonLd,
  };
}
