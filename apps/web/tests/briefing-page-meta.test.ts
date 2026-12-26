import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  resolveBriefingPageMeta,
  resolveLatestPostPublishFollowupDate,
  type BriefingPageMetaBriefing,
} from '../src/lib/seo/briefing-page-meta.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_ORIGIN = 'https://roundfolio.net';
const DEFAULT_TEXTS: Record<string, string> = {
  'brand.name': '라운드',
  'research.title': '리서치',
  'tools.title': '투자 계산기',
};

function makeBriefing(overrides: Partial<BriefingPageMetaBriefing> = {}): BriefingPageMetaBriefing {
  return {
    id: 'briefing-test-1',
    slug: 'us-stock-tax-year-end-2026-sell-deadline-t1',
    title: '2026 미국주식 양도세 매도 마감, 12월 30일 오전 지나면 내년 세금',
    summary: '미국주식 T+1 결제일 기준 2026년 귀속 양도소득세 매도 마감과 손익통산 체크포인트를 정리했다.',
    excerpt: '',
    bodyMarkdown: [
      '## 2026년 미국주식 양도세 귀속 기준은 언제까지 매도해야 하나요?',
      '',
      '미국 주식은 거래일 다음 영업일에 결제가 끝나는 T+1 제도를 따르므로 2026년 연말 미국 정규장 마감 시각 전 체결분까지 2026년 양도소득으로 잡힌다.',
      '',
      '## 손실 종목과 수익 종목은 같은 해에 팔아야 상계되나요?',
      '',
      '해외주식 양도소득세는 매년 1월 1일부터 12월 31일까지 결제 완료된 실현 손익을 합산해 250만 원 기본공제 초과분에 22%를 부과하므로 같은 해 결제 기준을 맞춰야 한다.',
    ].join('\n'),
    coverImageUrl: '',
    sectorCode: 'other',
    editorialTrack: 'tools_faq',
    marketScope: 'US_KR',
    publishedAt: '2026-12-20T09:00:00Z',
    updatedAt: '2026-12-21T09:00:00Z',
    secondOrderImpact: '연말 매도 일정과 손익통산 순서에 따라 내년 5월 세금이 크게 달라진다.',
    readableCharCount: 1850,
    sourceName: '국세청',
    companies: [],
    followupLogs: [],
    followupBriefings: [],
    ...overrides,
  };
}

describe('resolveBriefingPageMeta', () => {
  it('resolves dedicated calculator OG fallback, preset hub, breadcrumbs, and enriched keywords for tools_faq', () => {
    const briefing = makeBriefing();
    const meta = resolveBriefingPageMeta({
      briefing,
      siteOrigin: SITE_ORIGIN,
      requestPathname: `/briefings/${briefing.slug}`,
      texts: DEFAULT_TEXTS,
      sector: undefined,
      isDraft: false,
      safeSourceUrl: 'https://www.nts.go.kr',
      safeCoverImageUrl: null,
    });

    expect(meta.isToolsFaqTrack).toBe(true);
    expect(meta.activeNavTab).toBe('tools');
    expect(meta.headerCategoryLabel).toBe('계산기 FAQ');
    expect(meta.articleSectionLabel).toBe('계산기 FAQ');
    expect(meta.researchTopicHref).toBe('/tools#tools-faq');
    expect(meta.primaryPresetHub?.id).toBe('us-stock-tax');
    expect(meta.primaryPresetHub?.href).toContain('/tools/us-stock-tax?');
    expect(meta.matchedToolsFaqHub).toEqual({
      title: '해외주식 양도소득세 계산기',
      path: '/tools/us-stock-tax',
    });
    expect(meta.briefingOgImage).toBe('/og/tools-us-stock-tax.png');
    expect(meta.articleBreadcrumbs).toEqual([
      { name: '홈', path: '/' },
      { name: '투자 계산기', path: '/tools' },
      { name: '계산기 FAQ', path: '/tools#tools-faq' },
      { name: briefing.title, path: `/briefings/${briefing.slug}` },
    ]);
    expect(meta.articleKeywords).toContain('해외주식 양도소득세 계산기');
    expect(meta.articleKeywords.length).toBeGreaterThanOrEqual(4);
    expect(meta.articleKeywords.length).toBeLessThanOrEqual(12);
    expect(meta.articleJsonLd?.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/og/tools-us-stock-tax.png',
      width: 1200,
      height: 630,
    });
  });

  it('falls through to paired /tools/ calculator OG when primaryPresetHub points outside /tools/', () => {
    const briefing = makeBriefing({
      slug: 'korea-household-net-worth-2026-mean-vs-median',
      title: '2026년 가계금융복지조사 순자산 평균과 중위값',
      summary: '대한민국 가구 순자산 평균과 중위값, 연금저축 ISA 노후 준비 격차를 비교했다.',
      bodyMarkdown: '## 순자산 평균과 중위값 차이\n\n가계금융복지조사 기준 상위 자산 편중 때문에 평균이 중위값보다 크게 높다.',
    });
    const meta = resolveBriefingPageMeta({
      briefing,
      siteOrigin: SITE_ORIGIN,
      requestPathname: `/briefings/${briefing.slug}`,
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });

    expect(meta.matchedToolsFaqHub?.path).toBe('/tools/tax-saving-accounts');
    expect(meta.briefingOgImage).toBe('/og/tools-tax-saving-accounts.png');
  });

  it('preserves custom cover image precedence on tools_faq and falls back when cover is unsafe', () => {
    const withCustomCover = resolveBriefingPageMeta({
      briefing: makeBriefing({ coverImageUrl: '/images/custom-tax-hero.png' }),
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/us-stock-tax-year-end-2026-sell-deadline-t1',
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: '/images/custom-tax-hero.png',
    });
    expect(withCustomCover.briefingOgImage).toBe('/images/custom-tax-hero.png');

    const withUnsafeCover = resolveBriefingPageMeta({
      briefing: makeBriefing({ coverImageUrl: 'javascript:alert(1)' }),
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/us-stock-tax-year-end-2026-sell-deadline-t1',
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });
    expect(withUnsafeCover.briefingOgImage).toBe('/og/tools-us-stock-tax.png');
  });

  it('preserves Engine B (industry & perspective) OG images, breadcrumbs, keywords, and suppresses FAQPage', () => {
    const industryBriefing = makeBriefing({
      slug: 'samsung-electro-mlcc-apple-pricing',
      title: '삼성전기, 애플 MLCC 단가 인하 요구 거절',
      summary: 'AI 서버용 고용량 MLCC 수급이 빡빡해지면서 삼성전기의 협상력이 높아졌다.',
      sectorCode: 'semiconductor_ai',
      editorialTrack: 'industry',
      companies: [
        { nameKo: '삼성전기' },
        { nameKo: '애플' },
        { nameKo: '삼성전기' },
      ],
    });
    const industryMeta = resolveBriefingPageMeta({
      briefing: industryBriefing,
      siteOrigin: SITE_ORIGIN,
      requestPathname: `/briefings/${industryBriefing.slug}`,
      texts: DEFAULT_TEXTS,
      sector: { displayLabel: '반도체·AI' },
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });

    expect(industryMeta.isToolsFaqTrack).toBe(false);
    expect(industryMeta.activeNavTab).toBe('research');
    expect(industryMeta.primaryPresetHub).toBeNull();
    expect(industryMeta.matchedToolsFaqHub).toBeNull();
    expect(industryMeta.briefingOgImage).toBe('/og/research-semiconductor_ai.png');
    expect(industryMeta.articleSectionLabel).toBe('반도체·AI');
    expect(industryMeta.articleAboutNames).toEqual(['삼성전기', '애플']);
    expect(industryMeta.articleKeywords).toEqual(['반도체·AI', 'AI·반도체', '삼성전기', '애플']);
    expect(industryMeta.articleBreadcrumbs).toEqual([
      { name: '홈', path: '/' },
      { name: '리서치', path: '/research' },
      { name: 'AI·반도체', path: '/research?topic=tech' },
      { name: industryBriefing.title, path: `/briefings/${industryBriefing.slug}` },
    ]);
    expect(industryMeta.editorialFaqItems).toEqual([]);
    expect(industryMeta.faqJsonLd).toBeNull();
    expect(industryMeta.safeJsonLd).toBeNull();

    const perspectiveBriefing = makeBriefing({
      slug: 'round-perspective-ai-capex',
      title: '빅테크 4사 중 3곳 현금흐름 마이너스, 엔비디아 AI 칩 수요는 버틸까',
      sectorCode: 'semiconductor_ai',
      editorialTrack: 'perspective',
      coverImageUrl: '/images/perspective-hero.png',
    });
    const perspectiveMeta = resolveBriefingPageMeta({
      briefing: perspectiveBriefing,
      siteOrigin: SITE_ORIGIN,
      requestPathname: `/briefings/${perspectiveBriefing.slug}`,
      texts: DEFAULT_TEXTS,
      sector: { displayLabel: '반도체·AI' },
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: '/images/perspective-hero.png',
    });

    expect(perspectiveMeta.isPerspectiveTrack).toBe(true);
    expect(perspectiveMeta.headerCategoryLabel).toBe('라운드의 시선');
    expect(perspectiveMeta.articleSectionLabel).toBe('라운드의 시선');
    expect(perspectiveMeta.briefingOgImage).toBe('/images/perspective-hero.png');
    expect(perspectiveMeta.articleBreadcrumbs).toEqual([
      { name: '홈', path: '/' },
      { name: '리서치', path: '/research' },
      { name: '라운드의 시선', path: '/research#round-perspectives' },
      { name: perspectiveBriefing.title, path: `/briefings/${perspectiveBriefing.slug}` },
    ]);
  });

  it('enforces FAQPage >= 2 item threshold, draft suppression, and XSS-safe serialization', () => {
    const publishedTwoQ = resolveBriefingPageMeta({
      briefing: makeBriefing({
        bodyMarkdown: [
          '## 2026년 S&P500 미국주식 양도세 <script> 기준은 언제까지 매도해야 하나요?',
          '',
          '미국 주식은 T+1 결제일 기준이므로 2026년 12월 마지막 미국 정규장 거래일 전 체결분까지 2026년 양도소득으로 반영된다.',
          '',
          '## 손실 종목과 수익 종목은 같은 해에 팔아야 상계되나요?',
          '',
          '해외주식 양도소득세는 같은 해 결제 완료된 실현 손익을 합산해 기본공제 250만 원 초과분에 22% 세율을 적용한다.',
        ].join('\n'),
      }),
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/us-stock-tax-year-end-2026-sell-deadline-t1',
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });
    expect(publishedTwoQ.editorialFaqItems).toHaveLength(2);
    expect(publishedTwoQ.faqJsonLd?.['@type']).toBe('FAQPage');
    expect(publishedTwoQ.safeJsonLd).not.toBeNull();
    expect(publishedTwoQ.safeJsonLd).not.toContain('<script>');
    expect(publishedTwoQ.safeJsonLd).toContain('S\\u0026P500');

    const publishedOneQ = resolveBriefingPageMeta({
      briefing: makeBriefing({
        bodyMarkdown: [
          '## 2026년 미국주식 양도세 귀속 기준은 언제까지 매도해야 하나요?',
          '',
          '미국 주식은 거래일 다음 영업일에 결제가 끝나는 T+1 제도를 따르므로 연말 정규장 마감 시각 전 체결분까지 당해 연도 소득으로 잡힌다.',
        ].join('\n'),
      }),
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/us-stock-tax-year-end-2026-sell-deadline-t1',
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });
    expect(publishedOneQ.editorialFaqItems).toHaveLength(1);
    expect(publishedOneQ.faqJsonLd).toBeNull();
    expect(publishedOneQ.safeJsonLd).toBeNull();

    const draftTwoQ = resolveBriefingPageMeta({
      briefing: makeBriefing(),
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/us-stock-tax-year-end-2026-sell-deadline-t1',
      texts: DEFAULT_TEXTS,
      isDraft: true,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });
    expect(draftTwoQ.editorialFaqItems).toHaveLength(2);
    expect(draftTwoQ.faqJsonLd).toBeNull();
    expect(draftTwoQ.safeJsonLd).toBeNull();
  });

  it('computes effectiveDateModified from updatedAt, publishedAt, and post-publish followups accurately', () => {
    const withNewerFollowup = makeBriefing({
      publishedAt: '2026-12-10T09:00:00Z',
      updatedAt: '2026-12-12T09:00:00Z',
      followupLogs: [
        { date: '2026-12-10', tag: '초기 기록' },
        { date: '2026-12-18', tag: '숫자 점검' },
      ],
      followupBriefings: [{ publishedAt: '2026-12-24T09:00:00Z' }],
    });
    expect(resolveLatestPostPublishFollowupDate(withNewerFollowup)).toBe('2026-12-24');

    const metaNewer = resolveBriefingPageMeta({
      briefing: withNewerFollowup,
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/test',
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });
    expect(metaNewer.effectiveDateModified).toBe('2026-12-24T00:00:00Z');
    expect(metaNewer.articleJsonLd?.dateModified).toBe('2026-12-24T00:00:00Z');

    const withInitialOnly = makeBriefing({
      publishedAt: '2026-12-10T09:00:00Z',
      updatedAt: '2026-12-22T14:30:00Z',
      followupLogs: [{ date: '2026-12-10', tag: '초기 기록' }],
      followupBriefings: [{ publishedAt: '2026-12-20T09:00:00Z' }],
    });
    expect(resolveLatestPostPublishFollowupDate(withInitialOnly)).toBe('2026-12-20');
    const metaUpdatedWins = resolveBriefingPageMeta({
      briefing: withInitialOnly,
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/test',
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });
    expect(metaUpdatedWins.effectiveDateModified).toBe('2026-12-22T14:30:00Z');

    const onlyInitialLog = makeBriefing({
      publishedAt: '2026-12-10T09:00:00Z',
      updatedAt: '',
      followupLogs: [{ date: '2026-12-10', tag: '초기 기록' }],
    });
    expect(resolveLatestPostPublishFollowupDate(onlyInitialLog)).toBeNull();
    const metaPublishedFallback = resolveBriefingPageMeta({
      briefing: onlyInitialLog,
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/test',
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });
    expect(metaPublishedFallback.effectiveDateModified).toBe('2026-12-10T09:00:00Z');
  });

  it('returns safe fallback defaults when briefing is null (404 path) and enforces file line budgets', () => {
    const missingMeta = resolveBriefingPageMeta({
      briefing: null,
      siteOrigin: SITE_ORIGIN,
      requestPathname: '/briefings/missing-slug',
      texts: DEFAULT_TEXTS,
      isDraft: false,
      safeSourceUrl: null,
      safeCoverImageUrl: null,
    });

    expect(missingMeta.canonicalPath).toBe('/briefings/missing-slug');
    expect(missingMeta.briefingShareUrl).toBe('https://roundfolio.net/research');
    expect(missingMeta.briefingOgImage).toBe('/og/research.png');
    expect(missingMeta.articleJsonLd).toBeNull();
    expect(missingMeta.faqJsonLd).toBeNull();
    expect(missingMeta.safeJsonLd).toBeNull();
    expect(missingMeta.articleBreadcrumbs).toEqual([]);
    expect(missingMeta.articleKeywords).toEqual([]);

    const slugPageLines = fs
      .readFileSync(path.resolve(__dirname, '../src/pages/briefings/[slug].astro'), 'utf8')
      .split(/\r?\n/).length;
    const helperLines = fs
      .readFileSync(path.resolve(__dirname, '../src/lib/seo/briefing-page-meta.ts'), 'utf8')
      .split(/\r?\n/).length;
    expect(slugPageLines).toBeLessThanOrEqual(660);
    expect(helperLines).toBeLessThanOrEqual(260);
  });
});
