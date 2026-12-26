import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BRIEFING_SHARE_ENGAGE_CLICK_SELECTOR,
  initBriefingShareBar,
} from '../src/lib/article-reading-ux.js';
import { computeChallengeOutcome } from '../src/components/investor-life/InvestorLifeChallengeComparison.tsx';
import { createBirthPreview } from '../src/lib/investor-life/birth-preview.js';
import { SECTOR_FLOW_SPECS, type SectorFlowSnapshot } from '../src/lib/sector-flow.js';
import { selectContextualHubsForBriefing } from '../src/lib/seo/internal-links.js';
import { stripEditorialMarkdown } from '../src/lib/share/briefing-card-canvas.js';
import {
  ALL_STATIC_OG_ASSET_PATHS,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  resolveHomeSectorOgImage,
  resolveOpenGraphMeta,
  resolveResearchSectorOgImage,
  resolveToolGradeOgImage,
  resolveToolOgImage,
} from '../src/lib/share/og-meta.js';
import { resolveBriefingHubDeepLink } from '../src/lib/tools/tool-deeplink-presets.js';
import {
  buildBriefingShareUrl,
  buildHomeSectorFlowShareUrl,
  buildInvestorLifeChallengeUrl,
  buildTaxSavingAccountsShareUrl,
  buildUsStockTaxShareUrl,
} from '../src/lib/share/share-codec.js';
import { clampShareInt, cleanShareOrigin } from '../src/lib/share/share-codec-core.js';
import {
  buildHomeSectorFlowOgMeta,
  buildInvestorLifeChallengeOgMeta,
  buildTaxSavingAccountsShareOgMeta,
  buildUsStockTaxShareOgMeta,
  parseBriefingShareRef,
  parseHomeSectorFlowShare,
  parseInvestorLifeChallenge,
  parseTaxSavingAccountsShare,
  parseUsStockTaxShare,
} from '../src/lib/share/share-og.js';
import {
  dataUrlToPngBlob,
  drawRoundedRect,
  setFittedCanvasFont,
  shareImageOrDownload,
  shareTextOrCopy,
  wrapCanvasTextLines,
} from '../src/lib/share/web-share.js';
import { renderSectorFlowCardPngDataUrl } from '../src/lib/share/sector-flow-card-canvas.js';
import { buildKakaoShareText } from '../src/lib/tools/share-card-canvas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const KRW_AMOUNT_PATTERN = /\d[\d,]*\s*(?:억\s*\d[\d,]*\s*만\s*원|억\s*원|만\s*원|만원|억원|원)/;

describe('Static OG PNG asset integrity (48 pre-rendered 1200x630 PNGs)', () => {
  it('contains all 48 static OG PNG files on disk with valid PNG signatures and 1200x630 IHDR dimensions', async () => {
    expect(ALL_STATIC_OG_ASSET_PATHS).toHaveLength(48);

    for (const assetPath of ALL_STATIC_OG_ASSET_PATHS) {
      const fullPath = path.join(PUBLIC_DIR, assetPath.replace(/^\/+/, ''));
      const buf = await fs.readFile(fullPath);
      expect(buf.length, `${assetPath} should be non-empty`).toBeGreaterThan(1000);
      expect(buf.subarray(0, 8).toString('hex'), `${assetPath} PNG magic`).toBe(
        '89504e470d0a1a0a',
      );
      expect(buf.readUInt32BE(16), `${assetPath} width`).toBe(OG_IMAGE_WIDTH);
      expect(buf.readUInt32BE(20), `${assetPath} height`).toBe(OG_IMAGE_HEIGHT);
    }
  });

  it('maps every SECTOR_FLOW_SPECS ETF ticker and all 6 calculators + scenarios to existing static OG assets', () => {
    for (const spec of SECTOR_FLOW_SPECS) {
      const ogPath = resolveHomeSectorOgImage(spec.ticker);
      expect(ALL_STATIC_OG_ASSET_PATHS).toContain(ogPath);
    }
    expect(resolveHomeSectorOgImage('UNKNOWN')).toBe('/og/home.png');
    expect(resolveHomeSectorOgImage(null)).toBe('/og/home.png');

    for (const [tool, expected] of [
      ['/tools/us-stock-tax', '/og/tools-us-stock-tax.png'],
      ['/tools/tax-saving-accounts', '/og/tools-tax-saving-accounts.png'],
      ['/tools/dividend-tax', '/og/tools-dividend-tax.png'],
      ['/tools/us-etf-real-cost', '/og/tools-us-etf-real-cost.png'],
      ['/tools/productive-isa', '/og/tools-productive-isa.png'],
      ['/tools/dependent-1m-check', '/og/tools-dependent-1m-check.png'],
      ['/tools/scenarios', '/og/tools.png'],
    ] as const) {
      const resolved = resolveToolOgImage(tool);
      expect(resolved, tool).toBe(expected);
      expect(ALL_STATIC_OG_ASSET_PATHS, tool).toContain(resolved);
    }
  });

  it('resolves dedicated calculator OG cards for tools_faq briefings across all 6 calculators while leaving custom covers and Engine B sector OGs untouched', async () => {
    const toolsFaqCases = [
      {
        slug: 'pension-isa-us-dividend-foreign-tax-credit-2026',
        title: '연금저축 ISA 미국 배당 ETF 외국납부세액공제 비교',
        expectedOg: '/og/tools-tax-saving-accounts.png',
      },
      {
        slug: 'us-stock-tax-year-end-2026-sell-deadline-t1',
        title: '2026 미국주식 양도세 매도 마감 T+1 결제',
        expectedOg: '/og/tools-us-stock-tax.png',
      },
      {
        slug: 'korea-listed-us-etf-real-expense-ratio-comparison',
        title: '국내상장 미국 S&P500 ETF 실부담비용률 비교',
        expectedOg: '/og/tools-us-etf-real-cost.png',
      },
      {
        slug: 'us-stock-dividend-vs-capital-gain-health-insurance',
        title: '미국주식 배당 vs 양도차익 건보료 피부양자 비교',
        expectedOg: '/og/tools-dividend-tax.png',
      },
      {
        slug: 'us-stock-dependent-1m-deduction-minor-gift',
        title: '자녀 해외주식 수익 150만 원 부양가족 100만 원 탈락',
        expectedOg: '/og/tools-dependent-1m-check.png',
      },
      {
        slug: 'productive-finance-isa-vs-brokerage-isa-2027',
        title: '2027 생산적금융 ISA와 중개형 ISA 중복 배분',
        expectedOg: '/og/tools-productive-isa.png',
      },
      {
        // Curated investor-life retirement guide falls through cleanly to its paired /tools/ calculator OG
        slug: 'korea-household-net-worth-2026-mean-vs-median',
        title: '2026년 가계금융복지조사 순자산 평균과 중위값',
        expectedOg: '/og/tools-tax-saving-accounts.png',
      },
    ] as const;

    for (const tc of toolsFaqCases) {
      const hubs = selectContextualHubsForBriefing(
        {
          slug: tc.slug,
          title: tc.title,
          summary: tc.title,
          sectorCode: 'other',
          marketScope: 'US_KR',
          publishedAt: '2026-12-20T09:00:00Z',
        },
        2,
      );
      const matchedToolPath =
        hubs
          .map((hub) => resolveBriefingHubDeepLink(tc.slug, hub).href.split(/[?#]/, 1)[0] ?? '')
          .find((p) => p.startsWith('/tools/')) ?? '';
      const resolvedOg = resolveToolOgImage(matchedToolPath);
      expect(resolvedOg, tc.slug).toBe(tc.expectedOg);
      expect(resolvedOg, tc.slug).not.toBe('/og/research-other.png');
      expect(ALL_STATIC_OG_ASSET_PATHS, tc.slug).toContain(resolvedOg);
    }

    // Engine B sector tracks & custom hero/cover images remain 100% preserved
    expect(resolveResearchSectorOgImage('semiconductor_ai', null)).toBe('/og/research-semiconductor_ai.png');
    expect(resolveResearchSectorOgImage('other', '/images/custom-tax-hero.png')).toBe('/images/custom-tax-hero.png');

    const slugPageSrc = await fs.readFile(
      path.resolve(__dirname, '../src/pages/briefings/[slug].astro'),
      'utf8',
    );
    expect(slugPageSrc).toContain("import { resolveBriefingPageMeta } from '../../lib/seo/briefing-page-meta.js';");
    expect(slugPageSrc).toContain('resolveBriefingPageMeta({');

    const pageMetaSrc = await fs.readFile(
      path.resolve(__dirname, '../src/lib/seo/briefing-page-meta.ts'),
      'utf8',
    );
    expect(pageMetaSrc).toContain('isToolsFaqTrack && !safeCoverImageUrl');
    expect(pageMetaSrc).toContain('resolveToolOgImage(matchedToolsFaqHub?.path)');
    expect(pageMetaSrc).toContain('resolveResearchSectorOgImage(briefing.sectorCode, briefing.coverImageUrl)');
  });
});

describe('resolveOpenGraphMeta SEO vs SNS scraper separation', () => {
  it('keeps canonical clean while allowing og:url to retain share params and always outputs absolute og:image', () => {
    const resolved = resolveOpenGraphMeta({
      siteOrigin: 'https://roundfolio.net/',
      canonicalPath: '/tools/us-stock-tax?sh=1&g=S',
      pageTitle: '해외주식 양도소득세 계산기 | 라운드',
      pageDescription: '기본 설명',
      ogTitle: '해외주식 양도세 방어 S등급 · 세금 100% 방어 | 라운드',
      ogUrl: 'https://roundfolio.net/tools/us-stock-tax?sh=1&g=S&d=100&st=tlh_split&tp=10',
      ogImage: '/og/tools/us-stock-tax-s.png',
    });

    expect(resolved.canonicalUrl).toBe('https://roundfolio.net/tools/us-stock-tax');
    expect(resolved.ogUrl).toBe(
      'https://roundfolio.net/tools/us-stock-tax?sh=1&g=S&d=100&st=tlh_split&tp=10',
    );
    expect(resolved.ogImage).toBe('https://roundfolio.net/og/tools/us-stock-tax-s.png');
    expect(resolved.ogImageType).toBe('image/png');
    expect(resolved.ogImageWidth).toBe(1200);
    expect(resolved.ogImageHeight).toBe(630);
    expect(resolved.ogImageAlt).toContain('S등급');
  });

  it('rejects javascript:/data:/protocol-relative image and URL schemes and falls back safely', () => {
    for (const badImage of [
      'javascript:alert(1)',
      'data:image/svg+xml,<svg/>',
      '//evil.com/x.png',
      '/\\evil.com/x.png',
      '\\evil.com/x.png',
      'https://roundfolio.net/og/home.png\r\nX-Injected: 1',
      'not-a-url',
    ]) {
      const resolved = resolveOpenGraphMeta({
        siteOrigin: 'ftp://evil.com',
        canonicalPath: '/\\evil.com/path',
        pageTitle: '라운드',
        pageDescription: '설명',
        ogUrl: '/\\evil.com/share',
        ogImage: badImage,
      });
      expect(resolved.canonicalUrl).toBe('https://roundfolio.net/');
      expect(resolved.ogUrl).toBe('https://roundfolio.net/');
      expect(resolved.ogImage).toBe('https://roundfolio.net/og/home.png');
    }

    // cleanShareOrigin rejects non-HTTP(S) origins inside share URL builders
    expect(buildBriefingShareUrl('javascript:alert(1)', 'sample-slug')).toBe(
      'https://roundfolio.net/briefings/sample-slug?sh=1',
    );
    expect(buildHomeSectorFlowShareUrl('//evil.com', '1w')).toBe(
      'https://roundfolio.net/?sh=1&fp=1w',
    );
    expect(resolveResearchSectorOgImage('semiconductor_ai', '/\\evil.com/cover.png')).toBe(
      '/og/research-semiconductor_ai.png',
    );

    expect(resolveResearchSectorOgImage('semiconductor_ai', 'https://cdn.example.com/cover.jpg')).toBe(
      'https://cdn.example.com/cover.jpg',
    );
    expect(resolveResearchSectorOgImage('semiconductor_ai', '//evil.com/cover.png')).toBe(
      '/og/research-semiconductor_ai.png',
    );
    expect(resolveResearchSectorOgImage('semiconductor_ai', null)).toBe(
      '/og/research-semiconductor_ai.png',
    );
    expect(resolveResearchSectorOgImage('invalid_sector', '')).toBe('/og/research.png');
    expect(resolveToolGradeOgImage('us-stock-tax', 'S')).toBe('/og/tools/us-stock-tax-s.png');
    expect(resolveToolGradeOgImage('tax-saving-accounts', null)).toBe(
      '/og/tools-tax-saving-accounts.png',
    );
  });
});

describe('Stateless share URL codecs & strict validation', () => {
  it('roundtrips /investor-life challenge URLs including >2^31 uint32 seeds and rejects invalid/XSS inputs', () => {
    const url = buildInvestorLifeChallengeUrl('https://roundfolio.net', {
      kind: 'investor_life',
      seed: 3_500_000_001,
      lifeAxis: 'compound_investor',
      wealthBand: 'over_10eok',
      finalAge: 84,
      finalNetWorthMan: 185_000,
      topPercentile: 8,
      endReason: 'natural_passing',
    });
    const parsed = parseInvestorLifeChallenge(new URL(url).searchParams);
    expect(parsed).toEqual({
      kind: 'investor_life',
      seed: 3_500_000_001,
      lifeAxis: 'compound_investor',
      wealthBand: 'over_10eok',
      finalAge: 84,
      finalNetWorthMan: 185_000,
      topPercentile: 8,
      endReason: 'natural_passing',
    });

    const og = buildInvestorLifeChallengeOgMeta(
      'https://roundfolio.net',
      parsed!,
      createBirthPreview(parsed!.seed),
    );
    expect(og.ogImage).toBe('/og/life/compound_investor.png');
    expect(og.ogTitle).toContain('장기 복리 투자');
    expect(og.ogDescription).toContain('18억 5,000만 원');

    // Negative net worth is valid for debt endings; -0 normalizes to +0
    const debtParsed = parseInvestorLifeChallenge(
      new URLSearchParams('seed=42&la=crisis_survivor&wb=debt&fa=62&nw=-4500&tp=95'),
    );
    expect(debtParsed?.finalNetWorthMan).toBe(-4500);
    const zeroParsed = parseInvestorLifeChallenge(
      new URLSearchParams('seed=42&la=ordinary_steady&wb=debt&fa=62&nw=-0&tp=50'),
    );
    expect(Object.is(zeroParsed?.finalNetWorthMan, 0)).toBe(true);

    // Bankruptcy endReason roundtrips cleanly via er=bankruptcy and renders honest OG copy
    const bankruptUrl = buildInvestorLifeChallengeUrl('https://roundfolio.net', {
      kind: 'investor_life',
      seed: 123456,
      lifeAxis: 'crisis_survivor',
      wealthBand: 'debt',
      finalAge: 42,
      finalNetWorthMan: -6200,
      topPercentile: 99,
      endReason: 'bankruptcy',
    });
    const bankruptParsed = parseInvestorLifeChallenge(new URL(bankruptUrl).searchParams);
    expect(bankruptParsed?.endReason).toBe('bankruptcy');
    expect(bankruptParsed?.finalNetWorthMan).toBe(-6200);
    const bankruptOg = buildInvestorLifeChallengeOgMeta(
      'https://roundfolio.net',
      bankruptParsed!,
      createBirthPreview(bankruptParsed!.seed),
    );
    expect(bankruptOg.ogDescription).toContain('42세');

    // Reject missing params, XSS, out-of-range, non-integers, unknown enum
    const invalidQueries = [
      'seed=42',
      'seed=0&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10',
      'seed=42&la=<script>&wb=over_10eok&fa=84&nw=1000&tp=10',
      'seed=42&la=compound_investor&wb=unknown&fa=84&nw=1000&tp=10',
      'seed=42&la=compound_investor&wb=over_10eok&fa=200&nw=1000&tp=10',
      'seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=999999999&tp=10',
      'seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=100',
      'seed=42.5&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10',
      'seed=42&la=compound_investor&wb=over_10eok&fa=84&nw=1000&tp=10&er=hacked',
    ];
    for (const q of invalidQueries) {
      expect(parseInvestorLifeChallenge(new URLSearchParams(q)), q).toBeNull();
    }

    expect(computeChallengeOutcome(50_000, 40_000)).toBe('win');
    expect(computeChallengeOutcome(40_000, 40_000)).toBe('tie');
    expect(computeChallengeOutcome(30_000, 40_000)).toBe('loss');
  });

  it('enforces zero KRW principal/amount exposure in US stock tax URL, OG meta, and privacy-safe share text', () => {
    const shareUrl = buildUsStockTaxShareUrl('https://roundfolio.net', {
      grade: 'S',
      defenseRatePct: 100,
      strategyCode: 'tlh_split',
      topPercentile: 10,
    });
    const parsed = parseUsStockTaxShare(new URL(shareUrl).searchParams);
    expect(parsed).toEqual({
      kind: 'us_stock_tax',
      grade: 'S',
      defenseRatePct: 100,
      strategyCode: 'tlh_split',
      topPercentile: 10,
    });

    const og = buildUsStockTaxShareOgMeta('https://roundfolio.net', parsed!);
    expect(og.ogImage).toBe('/og/tools/us-stock-tax-s.png');

    const shareText = buildKakaoShareText({
      toolTitle: '해외주식 양도소득세 계산기',
      grade: 'S',
      headlineLabel: '세금 방어율',
      headlineValue: '100%',
      strategyLabel: '손익통산 + 2년 분할',
      topPercentile: 10,
      rankingModeLabel: '세법 시나리오 기준',
      metrics: [],
      shareUrl,
    });

    for (const payload of [shareUrl, og.ogTitle, og.ogDescription, shareText]) {
      expect(payload).not.toMatch(KRW_AMOUNT_PATTERN);
    }

    for (const bad of [
      'g=S&d=100&st=tlh_split', // missing sh=1
      'sh=1&g=X&d=100&st=tlh_split',
      'sh=1&g=S&d=101&st=tlh_split',
      'sh=1&g=S&d=100&st=invalid',
      'sh=1&g=S&d=100&st=tlh_split&tp=0',
    ]) {
      expect(parseUsStockTaxShare(new URLSearchParams(bad)), bad).toBeNull();
    }
  });

  it('enforces zero KRW principal/amount exposure in Tax-Saving Accounts URL, OG meta, and privacy-safe share text', () => {
    const shareUrl = buildTaxSavingAccountsShareUrl('https://roundfolio.net', {
      grade: 'S',
      strategyCode: 'combo_optimal',
      vsDirectPct: 24,
      horizonYears: 15,
      presetId: 'us_dividend',
      topPercentile: 12,
    });
    const parsed = parseTaxSavingAccountsShare(new URL(shareUrl).searchParams);
    expect(parsed).toEqual({
      kind: 'tax_saving_accounts',
      grade: 'S',
      strategyCode: 'combo_optimal',
      vsDirectPct: 24,
      horizonYears: 15,
      presetId: 'us_dividend',
      topPercentile: 12,
    });

    const og = buildTaxSavingAccountsShareOgMeta('https://roundfolio.net', parsed!);
    expect(og.ogImage).toBe('/og/tools/tax-saving-accounts-s.png');
    expect(og.ogTitle).toContain('+24%');

    const shareText = buildKakaoShareText({
      toolTitle: '연금저축 ISA 비교 계산기',
      grade: 'S',
      headlineLabel: '직투 대비 세후 우위',
      headlineValue: '+24%',
      strategyLabel: '연금·ISA 절세 조합',
      topPercentile: 12,
      rankingModeLabel: '세법 시나리오 기준',
      metrics: [],
      shareUrl,
    });

    for (const payload of [shareUrl, og.ogTitle, og.ogDescription, shareText]) {
      expect(payload).not.toMatch(KRW_AMOUNT_PATTERN);
    }

    for (const bad of [
      'g=S&st=combo_optimal&adv=24&y=15',
      'sh=1&g=S&st=combo_optimal&adv=-120&y=15',
      'sh=1&g=S&st=combo_optimal&adv=24&y=2',
      'sh=1&g=S&st=combo_optimal&adv=24&y=15&pr=bad_preset',
    ]) {
      expect(parseTaxSavingAccountsShare(new URLSearchParams(bad)), bad).toBeNull();
    }
  });

  it('parses briefing share ref, home sector flow share URLs, and builds dynamic home sector OG metadata', () => {
    const bUrl = buildBriefingShareUrl('https://roundfolio.net', 'sample-slug');
    expect(bUrl).toBe('https://roundfolio.net/briefings/sample-slug?sh=1');
    expect(parseBriefingShareRef(new URL(bUrl).searchParams)).toEqual({
      kind: 'briefing',
      shared: true,
    });
    expect(parseBriefingShareRef(new URLSearchParams('sh=0'))).toBeNull();

    const hUrl = buildHomeSectorFlowShareUrl('https://roundfolio.net', '1w');
    expect(hUrl).toBe('https://roundfolio.net/?sh=1&fp=1w');
    expect(parseHomeSectorFlowShare(new URL(hUrl).searchParams)).toEqual({
      kind: 'home_sector_flow',
      period: '1w',
    });
    expect(parseHomeSectorFlowShare(new URLSearchParams('sh=1'))).toEqual({
      kind: 'home_sector_flow',
      period: '1d',
    });
    expect(parseHomeSectorFlowShare(new URLSearchParams('sh=1&fp=99y'))).toBeNull();

    const mockSnapshot: SectorFlowSnapshot = {
      items: [
        {
          ticker: 'XLK',
          label: '기술·반도체',
          colorHex: '#2B5CE6',
          sectorCode: 'semiconductor_ai',
          price: 230,
          priceDisplay: '$230.00',
          asOf: '2026-12-10',
          periods: {
            '1d': {
              returnPct: 2.15,
              returnDisplay: '+2.15%',
              direction: 'up',
              dollarVolume: 2e9,
              dollarVolumeDisplay: '$2.0B',
              sharePct: 28.4,
            },
            '1w': {
              returnPct: 4.5,
              returnDisplay: '+4.50%',
              direction: 'up',
              dollarVolume: 9e9,
              dollarVolumeDisplay: '$9.0B',
              sharePct: 27.1,
            },
            '1m': {
              returnPct: 6.2,
              returnDisplay: '+6.20%',
              direction: 'up',
              dollarVolume: 35e9,
              dollarVolumeDisplay: '$35.0B',
              sharePct: 26.8,
            },
          },
        },
        {
          ticker: 'XLE',
          label: '에너지',
          colorHex: '#C87D18',
          sectorCode: 'power_energy',
          price: 92,
          priceDisplay: '$92.00',
          asOf: '2026-12-10',
          periods: {
            '1d': {
              returnPct: -1.35,
              returnDisplay: '-1.35%',
              direction: 'down',
              dollarVolume: 1e9,
              dollarVolumeDisplay: '$1.0B',
              sharePct: 12.1,
            },
            '1w': {
              returnPct: -2.1,
              returnDisplay: '-2.10%',
              direction: 'down',
              dollarVolume: 4e9,
              dollarVolumeDisplay: '$4.0B',
              sharePct: 11.4,
            },
            '1m': {
              returnPct: -0.9,
              returnDisplay: '-0.90%',
              direction: 'down',
              dollarVolume: 18e9,
              dollarVolumeDisplay: '$18.0B',
              sharePct: 11.9,
            },
          },
        },
      ],
      summary: {
        '1d': {
          totalDollarVolume: 3e9,
          totalDollarVolumeDisplay: '$3.0B',
          avgReturnPct: 0.4,
          avgReturnDisplay: '+0.40%',
          direction: 'up',
          upCount: 1,
          downCount: 1,
          flatCount: 0,
          leaderTicker: 'XLK',
          dateRangeDisplay: '12.10',
        },
        '1w': {
          totalDollarVolume: 13e9,
          totalDollarVolumeDisplay: '$13.0B',
          avgReturnPct: 1.2,
          avgReturnDisplay: '+1.20%',
          direction: 'up',
          upCount: 1,
          downCount: 1,
          flatCount: 0,
          leaderTicker: 'XLK',
          dateRangeDisplay: '12.04~12.10',
        },
        '1m': {
          totalDollarVolume: 53e9,
          totalDollarVolumeDisplay: '$53.0B',
          avgReturnPct: 2.6,
          avgReturnDisplay: '+2.60%',
          direction: 'up',
          upCount: 1,
          downCount: 1,
          flatCount: 0,
          leaderTicker: 'XLK',
          dateRangeDisplay: '11.12~12.10',
        },
      },
      fetchedAt: '2026-12-10T22:00:00Z',
      stale: false,
    };

    const og1w = buildHomeSectorFlowOgMeta(
      'https://roundfolio.net',
      mockSnapshot,
      '1w',
      true,
      '기본 설명',
    );
    expect(og1w.ogImage).toBe('/og/home-sector-xlk.png');
    expect(og1w.ogTitle).toContain('최근 5일 미국 섹터 자금 흐름');
    expect(og1w.ogTitle).toContain('기술·반도체 +4.50%');
    expect(og1w.ogDescription).toContain('12.04~12.10 기준');
    expect(og1w.ogUrl).toBe('https://roundfolio.net/?sh=1&fp=1w');

    const ogFallback = buildHomeSectorFlowOgMeta(
      'https://roundfolio.net',
      null,
      '1d',
      false,
      '기본 설명',
    );
    expect(ogFallback.ogImage).toBe('/og/home.png');
    expect(ogFallback.ogUrl).toBe('https://roundfolio.net/');

    // All-down market day must never label a negative return as "상승 1위"
    const allDownSnapshot: SectorFlowSnapshot = {
      ...mockSnapshot,
      items: mockSnapshot.items.map((item, idx) => ({
        ...item,
        periods: {
          ...item.periods,
          '1d': {
            ...item.periods['1d'],
            returnPct: idx === 0 ? -0.45 : -3.2,
            returnDisplay: idx === 0 ? '-0.45%' : '-3.20%',
            direction: 'down' as const,
          },
        },
      })),
      summary: {
        ...mockSnapshot.summary,
        '1d': { ...mockSnapshot.summary['1d'], upCount: 0, downCount: 2 },
      },
    };
    const ogAllDown = buildHomeSectorFlowOgMeta(
      'https://roundfolio.net',
      allDownSnapshot,
      '1d',
      true,
      '기본 설명',
    );
    expect(ogAllDown.ogTitle).toContain('상대 강세');
    expect(ogAllDown.ogDescription).not.toContain('상승 1위');
    expect(ogAllDown.ogDescription).toContain('낙폭 최소 기술·반도체 -0.45%');
    expect(ogAllDown.ogDescription).toContain('하락 1위 에너지 -3.20%');

    // All-up market day must never label a positive return as "하락 1위"
    const allUpSnapshot: SectorFlowSnapshot = {
      ...mockSnapshot,
      items: mockSnapshot.items.map((item, idx) => ({
        ...item,
        periods: {
          ...item.periods,
          '1d': {
            ...item.periods['1d'],
            returnPct: idx === 0 ? 2.4 : 0.35,
            returnDisplay: idx === 0 ? '+2.40%' : '+0.35%',
            direction: 'up' as const,
          },
        },
      })),
      summary: {
        ...mockSnapshot.summary,
        '1d': { ...mockSnapshot.summary['1d'], upCount: 2, downCount: 0 },
      },
    };
    const ogAllUp = buildHomeSectorFlowOgMeta(
      'https://roundfolio.net',
      allUpSnapshot,
      '1d',
      false,
      '기본 설명',
    );
    expect(ogAllUp.ogDescription).toContain('상승 1위 기술·반도체 +2.40%');
    expect(ogAllUp.ogDescription).not.toContain('하락 1위');
  });

  it('strips markdown formatting while preserving Korean range tildes and technical underscores', () => {
    expect(
      stripEditorialMarkdown(
        '==**핵심 결론**==은 향후 **2~3개 분기** 동안 10~15% 상승, ~~구형~~ _강조_ [TSMC](https://roundfolio.net) `HBM_3E` 수급이다.',
      ),
    ).toBe('핵심 결론은 향후 2~3개 분기 동안 10~15% 상승, 구형 강조 TSMC HBM_3E 수급이다.');
  });

  it('wraps unbroken overlong tokens within maxWidth without right-edge overflow', () => {
    const measure = (s: string) => s.length * 10;
    const lines = wrapCanvasTextLines(measure, '반도체인공지능데이터센터밸류체인확장테스트문자열', 100, 2);
    expect(lines).toHaveLength(2);
    for (const line of lines) {
      expect(measure(line)).toBeLessThanOrEqual(100);
    }
    expect(lines[1]!.endsWith('…')).toBe(true);
  });
});

describe('Web Share API helper fallback and AbortError cancellation guard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns cancelled on AbortError without triggering fallback copy or false analytics', async () => {
    const abortErr = Object.assign(new Error('User cancelled'), { name: 'AbortError' });
    vi.stubGlobal('navigator', {
      share: vi.fn().mockRejectedValue(abortErr),
      canShare: vi.fn().mockReturnValue(true),
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    vi.stubGlobal('File', class MockFile {
      constructor(public parts: unknown[], public name: string, public opts: unknown) {}
    });

    const textRes = await shareTextOrCopy({
      title: '라운드',
      text: '테스트',
      url: 'https://roundfolio.net/?sh=1',
      forceNative: true,
    });
    expect(textRes).toBe('cancelled');

    const pngTiny =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const imgRes = await shareImageOrDownload({
      dataUrl: pngTiny,
      filename: 'test.png',
      title: '라운드',
      forceNative: true,
    });
    expect(imgRes).toBe('cancelled');
  });

  it('uses native share when available and falls back to clipboard when unavailable', async () => {
    const shareFn = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      share: shareFn,
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    const nativeRes = await shareTextOrCopy({
      title: '라운드',
      text: '공유 문구 https://roundfolio.net/?sh=1',
      url: 'https://roundfolio.net/?sh=1',
      forceNative: true,
    });
    expect(nativeRes).toBe('native_share');
    expect(shareFn).toHaveBeenCalledTimes(1);
    expect(shareFn).toHaveBeenCalledWith({
      title: '라운드',
      text: '공유 문구',
      url: 'https://roundfolio.net/?sh=1',
    });

    const nativeShareTextNoUrl = buildKakaoShareText(
      {
        toolTitle: '연금저축 ISA 비교 계산기',
        grade: 'S',
        headlineLabel: '직투 대비 세후 우위',
        headlineValue: '+24%',
        strategyLabel: '연금·ISA 절세 조합',
        topPercentile: 12,
        rankingModeLabel: '세법 시나리오 기준',
        metrics: [],
        shareUrl: 'https://roundfolio.net/tools/tax-saving-accounts?sh=1',
      },
      { includeUrl: false },
    );
    expect(nativeShareTextNoUrl).not.toContain('https://roundfolio.net');

    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      clipboard: { writeText },
    });
    const copyRes = await shareTextOrCopy({
      title: '라운드',
      text: '공유 문구',
      url: 'https://roundfolio.net/?sh=1',
      clipboardText: 'https://roundfolio.net/?sh=1',
      fallbackMethod: 'copy_link',
    });
    expect(copyRes).toBe('copy_link');
    expect(writeText).toHaveBeenCalledWith('https://roundfolio.net/?sh=1');
  });
});

interface MockAnchorSpec {
  tagName?: string;
  classes?: string[];
  attrs?: Record<string, string>;
}

function matchesSimpleClause(spec: MockAnchorSpec, clause: string): boolean {
  const tag = (spec.tagName ?? 'a').toLowerCase();
  const tagMatch = clause.match(/^[a-z]+/i);
  if (tagMatch && tagMatch[0].toLowerCase() !== tag) return false;

  for (const classMatch of clause.matchAll(/\.([a-z0-9_-]+)/gi)) {
    if (!(spec.classes ?? []).includes(classMatch[1]!)) return false;
  }

  for (const attrMatch of clause.matchAll(/\[([a-z0-9_-]+)(?:(\^?)=["']([^"']*)["'])?\]/gi)) {
    const [, name, op, expected] = attrMatch;
    const actual = spec.attrs?.[name!];
    if (actual === undefined) return false;
    if (op === '^' && !actual.startsWith(expected ?? '')) return false;
    if (op === '' && expected !== undefined && actual !== expected) return false;
  }

  return true;
}

function setupBriefingShareBarHarness(options: {
  rawPayload?: string;
  fromSharedLink?: boolean;
  selectionText?: string;
  scrollHeight?: number;
  innerHeight?: number;
}) {
  const gtagCalls: Array<unknown[]> = [];
  const winListeners = new Map<string, Set<EventListener>>();
  const docListeners = new Map<string, Set<EventListener>>();

  const add = (map: Map<string, Set<EventListener>>, type: string, fn: EventListener) => {
    let set = map.get(type);
    if (!set) {
      set = new Set();
      map.set(type, set);
    }
    set.add(fn);
  };
  const remove = (map: Map<string, Set<EventListener>>, type: string, fn: EventListener) => {
    map.get(type)?.delete(fn);
  };

  const payloadStr =
    options.rawPayload ??
    JSON.stringify({
      slug: 'sample-note',
      sectorCode: 'semiconductor_ai',
      sectorLabel: '반도체·AI',
      title: '샘플 노트',
      publishedDate: '2026.12.11',
      takeaway: '요약',
      checkpoints: [],
      companies: [],
      shareUrl: 'https://roundfolio.net/briefings/sample-note?sh=1',
      fromSharedLink: options.fromSharedLink ?? true,
    });

  const barEl = {
    dataset: { briefingSharePayload: payloadStr } as Record<string, string>,
    querySelector: () => null,
  };

  const winObj: Record<string, unknown> = {
    location: { hostname: 'roundfolio.net' },
    navigator: { webdriver: false },
    localStorage: { getItem: () => null },
    gtag: (...args: unknown[]) => gtagCalls.push(args),
    innerHeight: options.innerHeight ?? 800,
    scrollY: 0,
    getSelection: () => ({ toString: () => options.selectionText ?? '' }),
    addEventListener: (type: string, fn: EventListener) => add(winListeners, type, fn),
    removeEventListener: (type: string, fn: EventListener) => remove(winListeners, type, fn),
  };

  const docObj = {
    documentElement: { scrollHeight: options.scrollHeight ?? 2000 },
    querySelector: (selector: string) =>
      selector === '[data-briefing-share-payload]' ? barEl : null,
    addEventListener: (type: string, fn: EventListener) => add(docListeners, type, fn),
    removeEventListener: (type: string, fn: EventListener) => remove(docListeners, type, fn),
  };

  vi.stubGlobal('window', winObj);
  vi.stubGlobal('document', docObj);

  const dispatchClick = (
    spec: MockAnchorSpec | null,
    opts?: { defaultPrevented?: boolean; wrapAsTextNode?: boolean },
  ) => {
    const elementTarget = spec
      ? {
          closest(selector: string) {
            const clauses = selector.split(',').map((c) => c.trim()).filter(Boolean);
            const matched = clauses.some((clause) => matchesSimpleClause(spec, clause));
            if (!matched) return null;
            return {
              classList: {
                contains: (cls: string) => (spec.classes ?? []).includes(cls),
              },
            };
          },
        }
      : null;

    const target =
      opts?.wrapAsTextNode && elementTarget ? { parentElement: elementTarget } : elementTarget;

    for (const fn of Array.from(docListeners.get('click') ?? [])) {
      fn({ target, defaultPrevented: opts?.defaultPrevented ?? false } as unknown as Event);
    }
  };

  const dispatchScroll = (scrollY: number) => {
    winObj.scrollY = scrollY;
    for (const fn of Array.from(winListeners.get('scroll') ?? [])) {
      fn({} as Event);
    }
  };

  return { gtagCalls, winListeners, docListeners, dispatchClick, dispatchScroll };
}

describe('initBriefingShareBar shared-landing engagement tracking', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('tracks open_content share_engage for inline company, company detail, tool, investor-life, and briefing links', () => {
    expect(BRIEFING_SHARE_ENGAGE_CLICK_SELECTOR).toContain('a.company-inline-link');
    expect(BRIEFING_SHARE_ENGAGE_CLICK_SELECTOR).toContain('a[href^="/companies/"]');
    expect(BRIEFING_SHARE_ENGAGE_CLICK_SELECTOR).toContain('a[href^="/tools"]');
    expect(BRIEFING_SHARE_ENGAGE_CLICK_SELECTOR).toContain('a[href^="/investor-life"]');

    const engagingTargets: Array<{ label: string; spec: MockAnchorSpec }> = [
      { label: 'inline company link', spec: { classes: ['company-inline-link'], attrs: { href: '/companies/nasdaq/NVDA' } } },
      { label: 'company detail link', spec: { attrs: { href: '/companies/krx/005930' } } },
      { label: 'tools hub link', spec: { attrs: { href: '/tools' } } },
      { label: 'tax calculator link', spec: { attrs: { href: '/tools/us-stock-tax' } } },
      { label: 'investor-life link', spec: { attrs: { href: '/investor-life' } } },
      { label: 'company chip', spec: { attrs: { 'data-detail-company-chip': 'listed_stock', href: '/?q=NVDA' } } },
      { label: 'related briefing', spec: { attrs: { href: '/briefings/other-note' } } },
      { label: 'research topic link', spec: { attrs: { 'data-testid': 'detail-research-topic-link', href: '/research?topic=ai' } } },
    ];

    for (const { label, spec } of engagingTargets) {
      const h = setupBriefingShareBarHarness({ fromSharedLink: true });
      initBriefingShareBar();

      // Non-matching click must not trigger engage
      h.dispatchClick({ attrs: { href: '#section-1' } });
      expect(h.gtagCalls, `${label}: landing only before matching click`).toEqual([
        ['event', 'share_landing', { surface: 'briefing', share_kind: 'summary', shared_ref_id: 'sample-note' }],
      ]);

      h.dispatchClick(spec);
      // Duplicate click & scroll after engage must be ignored because listeners were removed
      h.dispatchClick(spec);
      h.dispatchScroll(1200);

      expect(h.gtagCalls, `${label}: exactly one share_engage`).toEqual([
        ['event', 'share_landing', { surface: 'briefing', share_kind: 'summary', shared_ref_id: 'sample-note' }],
        [
          'event',
          'share_engage',
          { surface: 'briefing', share_kind: 'summary', action: 'open_content', transport_type: 'beacon' },
        ],
      ]);
      expect(h.docListeners.get('click')?.size ?? 0).toBe(0);
      expect(h.winListeners.get('scroll')?.size ?? 0).toBe(0);
    }
  });

  it('ignores text-selection drag on a.company-inline-link, tracks read_mid scroll once, and handles non-shared/malformed payloads', () => {
    const dragHarness = setupBriefingShareBarHarness({
      fromSharedLink: true,
      selectionText: '삼성전자',
    });
    initBriefingShareBar();
    dragHarness.dispatchClick({
      classes: ['company-inline-link'],
      attrs: { href: '/companies/krx/005930' },
    });
    expect(dragHarness.gtagCalls).toHaveLength(1); // Only share_landing

    // Scrolling >= 50% fires read_mid once and detaches listeners
    dragHarness.dispatchScroll(650);
    dragHarness.dispatchClick({ attrs: { href: '/tools' } });
    expect(dragHarness.gtagCalls).toEqual([
      ['event', 'share_landing', { surface: 'briefing', share_kind: 'summary', shared_ref_id: 'sample-note' }],
      ['event', 'share_engage', { surface: 'briefing', share_kind: 'summary', action: 'read_mid' }],
    ]);

    const nonShared = setupBriefingShareBarHarness({ fromSharedLink: false });
    initBriefingShareBar();
    nonShared.dispatchClick({ attrs: { href: '/tools' } });
    expect(nonShared.gtagCalls).toEqual([]);

    const malformed = setupBriefingShareBarHarness({ rawPayload: '{bad-json' });
    expect(() => initBriefingShareBar()).not.toThrow();
    expect(malformed.gtagCalls).toEqual([]);

    // Text-node targets (lacking .closest) resolve via parentElement, and defaultPrevented clicks are ignored
    const edgeHarness = setupBriefingShareBarHarness({ fromSharedLink: true });
    initBriefingShareBar();
    edgeHarness.dispatchClick(
      { attrs: { href: '/tools/us-stock-tax' } },
      { defaultPrevented: true },
    );
    expect(edgeHarness.gtagCalls).toHaveLength(1);
    expect(() =>
      edgeHarness.dispatchClick(
        { classes: ['company-inline-link'], attrs: { href: '/companies/us/NVDA' } },
        { wrapAsTextNode: true },
      ),
    ).not.toThrow();
    expect(edgeHarness.gtagCalls).toEqual([
      ['event', 'share_landing', { surface: 'briefing', share_kind: 'summary', shared_ref_id: 'sample-note' }],
      [
        'event',
        'share_engage',
        { surface: 'briefing', share_kind: 'summary', action: 'open_content', transport_type: 'beacon' },
      ],
    ]);
  });

  it('rejects whitespace/malformed cover URLs in resolveResearchSectorOgImage & resolveOpenGraphMeta (RSI Cycle 30)', () => {
    expect(resolveResearchSectorOgImage('semiconductor_ai', 'https://bad url.example/a.png')).toBe(
      '/og/research-semiconductor_ai.png',
    );
    expect(resolveResearchSectorOgImage('semiconductor_ai', 'https://')).toBe(
      '/og/research-semiconductor_ai.png',
    );
    const meta = resolveOpenGraphMeta({
      siteOrigin: 'https://roundfolio.net',
      canonicalPath: '/bad path?x=1',
      pageTitle: '테스트',
      pageDescription: '설명',
      ogImage: '/og/bad image.png',
    });
    expect(meta.canonicalUrl).toBe('https://roundfolio.net/');
    expect(meta.ogImage).toBe('https://roundfolio.net/og/home.png');
  });

  it('guards canvas share helpers against non-PNG URLs, infinite font shrink loops, invalid bounds, and NaN/overflow sector rows (RSI Cycle 53)', async () => {
    expect(() => dataUrlToPngBlob('data:text/html;base64,PGgxPkhpPC9oMT4=')).toThrow(
      /Invalid PNG data URL/,
    );
    expect(() => dataUrlToPngBlob('not-a-data-url')).toThrow(/Invalid PNG data URL/);

    const measure = (s: string) => s.length * 10;
    expect(wrapCanvasTextLines(measure, '테스트 문장', 0, 2)).toEqual([]);
    expect(wrapCanvasTextLines(measure, '테스트 문장', Number.NaN, 2)).toEqual([]);
    expect(wrapCanvasTextLines(measure, '테스트 문장', 100, Number.NaN)).toEqual([]);

    const fillTexts: string[] = [];
    const lineTos: Array<[number, number]> = [];
    const mockCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      measureText: (t: string) => ({ width: t.length * 12 }),
      fillRect: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      beginPath: () => {},
      closePath: () => {},
      arc: () => {},
      moveTo: () => {},
      lineTo: (x: number, y: number) => {
        lineTos.push([x, y]);
      },
      quadraticCurveTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: (t: string) => {
        fillTexts.push(t);
      },
    } as unknown as CanvasRenderingContext2D;

    // Must not hang when step <= 0 or NaN, and must clamp negative radius in drawRoundedRect
    expect(setFittedCanvasFont(mockCtx, '매우 긴 텍스트입니다', 700, 32, 16, 'sans-serif', 40, 0)).toBe(16);
    expect(setFittedCanvasFont(mockCtx, '매우 긴 텍스트입니다', 700, 32, 16, 'sans-serif', 40, -2)).toBe(16);
    expect(setFittedCanvasFont(mockCtx, '테스트', 700, Number.NaN, 16, 'sans-serif', 100, Number.NaN)).toBe(16);
    expect(() => drawRoundedRect(mockCtx, 0, 0, 100, 40, -10)).not.toThrow();

    vi.stubGlobal('document', {
      fonts: { ready: Promise.resolve() },
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => mockCtx,
        toDataURL: () => 'data:image/png;base64,AA==',
      }),
    });

    // 11 rows (exceeding 9 visible rows) + NaN metrics must not paint "NaN%" or draw zero-axis into footer (y >= 972)
    const rows = Array.from({ length: 11 }, (_, i) => ({
      ticker: `X${i}`,
      label: `섹터${i}`,
      returnPct: i === 0 ? Number.NaN : i - 5,
      returnDisplay: i === 0 ? '0.00%' : `${i - 5}.00%`,
      direction: (i > 5 ? 'up' : i < 5 ? 'down' : 'flat') as 'up' | 'down' | 'flat',
      sharePct: i === 0 ? Number.NaN : 9.1,
    }));
    const url = await renderSectorFlowCardPngDataUrl({
      period: 'invalid' as '1d',
      upCount: 5,
      downCount: 5,
      rows,
    });
    expect(url).toBe('data:image/png;base64,AA==');
    expect(fillTexts.some((t) => t.includes('NaN'))).toBe(false);
    expect(fillTexts.some((t) => t.includes('거래 비중 0.0%'))).toBe(true);
    // Zero-axis lineTo Y at x=526 for 9 visible rows = 310 + 9*68 - 18 = 904, strictly above footer rule at 972
    const zeroAxisYs = lineTos.filter(([x]) => x === 526).map(([, y]) => y);
    expect(zeroAxisYs[0]).toBe(904);
    expect(Math.max(...zeroAxisYs)).toBe(904);
  });

  it('hardens OG/share credential URLs, path traversal, #hash MIME detection, invalid period OG fallback, and surrogate-safe Canvas wrapping (RSI Cycle 69)', () => {
    expect(buildBriefingShareUrl('https://user:pass@evil.example', '  sample-slug  ')).toBe(
      'https://roundfolio.net/briefings/sample-slug?sh=1',
    );
    expect(buildBriefingShareUrl('https://roundfolio.net', '   ')).toBe(
      'https://roundfolio.net/research',
    );

    const og = resolveOpenGraphMeta({
      siteOrigin: 'https://user:secret@roundfolio.net',
      canonicalPath: '/og/../secret',
      pageTitle: '테스트',
      pageDescription: '설명',
      ogUrl: 'https://user:secret@evil.example/x',
      ogImage: 'https://roundfolio.net/og/home.png#v2',
    });
    expect(og.canonicalUrl).toBe('https://roundfolio.net/');
    expect(og.ogUrl).toBe('https://roundfolio.net/');
    expect(og.ogImageType).toBe('image/png');

    const badTraversalOg = resolveOpenGraphMeta({
      siteOrigin: 'https://roundfolio.net',
      canonicalPath: '/research',
      pageTitle: '테스트',
      pageDescription: '설명',
      ogImage: '/og/../secret.png',
    });
    expect(badTraversalOg.ogImage).toBe('https://roundfolio.net/og/home.png');
    expect(
      resolveResearchSectorOgImage('semiconductor_ai', 'https://user:pass@cdn.example/a.png'),
    ).toBe('/og/research-semiconductor_ai.png');

    // Invalid period passed to buildHomeSectorFlowOgMeta falls back cleanly to 1d
    const invalidPeriodOg = buildHomeSectorFlowOgMeta(
      'https://roundfolio.net',
      {
        items: [
          {
            ticker: 'XLK',
            label: '기술·반도체',
            colorHex: '#2B5CE6',
            sectorCode: 'semiconductor_ai',
            price: 230,
            priceDisplay: '$230.00',
            asOf: '2026-12-10',
            periods: {
              '1d': {
                returnPct: 1.5,
                returnDisplay: '+1.50%',
                direction: 'up',
                dollarVolume: 2e9,
                dollarVolumeDisplay: '$2.0B',
                sharePct: 28.4,
              },
              '1w': {
                returnPct: 2.0,
                returnDisplay: '+2.00%',
                direction: 'up',
                dollarVolume: 9e9,
                dollarVolumeDisplay: '$9.0B',
                sharePct: 27.1,
              },
              '1m': {
                returnPct: 3.0,
                returnDisplay: '+3.00%',
                direction: 'up',
                dollarVolume: 35e9,
                dollarVolumeDisplay: '$35.0B',
                sharePct: 26.8,
              },
            },
          },
        ],
        summary: {
          '1d': {
            totalDollarVolume: 2e9,
            totalDollarVolumeDisplay: '$2.0B',
            avgReturnPct: 1.5,
            avgReturnDisplay: '+1.50%',
            direction: 'up',
            upCount: 1,
            downCount: 0,
            flatCount: 0,
            leaderTicker: 'XLK',
            dateRangeDisplay: '12.10',
          },
          '1w': {
            totalDollarVolume: 9e9,
            totalDollarVolumeDisplay: '$9.0B',
            avgReturnPct: 2.0,
            avgReturnDisplay: '+2.00%',
            direction: 'up',
            upCount: 1,
            downCount: 0,
            flatCount: 0,
            leaderTicker: 'XLK',
            dateRangeDisplay: '12.04~12.10',
          },
          '1m': {
            totalDollarVolume: 35e9,
            totalDollarVolumeDisplay: '$35.0B',
            avgReturnPct: 3.0,
            avgReturnDisplay: '+3.00%',
            direction: 'up',
            upCount: 1,
            downCount: 0,
            flatCount: 0,
            leaderTicker: 'XLK',
            dateRangeDisplay: '11.12~12.10',
          },
        },
        fetchedAt: '2026-12-10T22:00:00Z',
        stale: false,
      },
      'bad_period' as '1d',
      true,
      '기본 설명',
    );
    expect(invalidPeriodOg.ogTitle).toContain('오늘 미국 섹터 자금 흐름');
    expect(invalidPeriodOg.ogTitle).toContain('+1.50%');

    // Surrogate-safe ellipsis truncation in wrapCanvasTextLines never leaves an unpaired surrogate
    const emojiLines = wrapCanvasTextLines((s) => s.length * 10, '데이터 📊📊📊📊📊📊📊📊📊📊', 50, 1);
    expect(emojiLines).toHaveLength(1);
    expect(emojiLines[0]!.isWellFormed()).toBe(true);
    expect(emojiLines[0]!.endsWith('…')).toBe(true);

    // RSI Cycle 79: OG resolvers reject root-only paths, query/hash traversal, and percent-encoded traversal
    for (const badOgImage of [
      '/',
      '/?v=1',
      '/og/..?x=1',
      '/og/..#frag',
      '/og/%2e%2e/secret.png',
      '/og/a%2fb.png',
      '/og/a%5cb.png',
      '/og/a%00.png',
      `/og/${'a'.repeat(2100)}.png`,
    ]) {
      expect(resolveResearchSectorOgImage('macro_shift', badOgImage), badOgImage).toBe(
        '/og/research-macro_shift.png',
      );
      const meta = resolveOpenGraphMeta({
        siteOrigin: 'https://roundfolio.net',
        canonicalPath: '/research',
        pageTitle: '라운드',
        pageDescription: '설명',
        ogUrl: '/research/%2e%2e/admin',
        ogImage: badOgImage,
      });
      expect(meta.ogImage, badOgImage).toBe('https://roundfolio.net/og/home.png');
      expect(meta.ogUrl).toBe('https://roundfolio.net/research');
    }
  });

  it('hardens OG meta sanitization, case-insensitive HTTPS covers, clamped share text parity, and deterministic sector tie-breaking (RSI Cycle 89)', () => {
    // Case-insensitive HTTPS scheme and non-string guards
    expect(resolveResearchSectorOgImage('semiconductor_ai', 'HTTPS://cdn.example.com/hero.png')).toBe(
      'https://cdn.example.com/hero.png',
    );
    expect(resolveHomeSectorOgImage(123 as unknown as string)).toBe('/og/home.png');
    expect(resolveToolGradeOgImage('us-stock-tax', 99 as unknown as 'S')).toBe(
      '/og/tools-us-stock-tax.png',
    );

    const sanitizedMeta = resolveOpenGraphMeta({
      siteOrigin: 'https://roundfolio.net /bad',
      canonicalPath: 123 as unknown as string,
      pageTitle: '라운드\r\n헤드라인\u0000',
      pageDescription: '설명\t줄바꿈\n테스트',
      ogType: 'bogus' as 'website',
      ogImageAlt: '이미지\n대체\u0007텍스트',
    });
    expect(sanitizedMeta.canonicalUrl).toBe('https://roundfolio.net/');
    expect(sanitizedMeta.ogType).toBe('website');
    expect(sanitizedMeta.ogTitle).toBe('라운드 헤드라인');
    expect(sanitizedMeta.ogDescription).toBe('설명 줄바꿈 테스트');
    expect(sanitizedMeta.ogImageAlt).toBe('이미지 대체 텍스트');

    // Invalid lifeAxis must never leak into ogImage path traversal
    const poisonedChallengeOg = buildInvestorLifeChallengeOgMeta(
      'https://roundfolio.net',
      {
        kind: 'investor_life',
        seed: 42,
        lifeAxis: '../home' as 'ordinary_steady',
        wealthBand: '3_to_6eok',
        finalAge: 999,
        finalNetWorthMan: Number.NaN,
        topPercentile: 500,
      },
      createBirthPreview(42),
    );
    expect(poisonedChallengeOg.ogImage).toBe('/og/life/ordinary_steady.png');
    expect(poisonedChallengeOg.ogTitle).toContain('150세');
    expect(poisonedChallengeOg.ogDescription).toContain('상위 99%');
    expect(poisonedChallengeOg.ogUrl).toContain('la=ordinary_steady');

    // Numeric consistency between clamped ogUrl and ogTitle/ogDescription
    const clampedTaxOg = buildUsStockTaxShareOgMeta('https://roundfolio.net', {
      kind: 'us_stock_tax',
      grade: 'Z' as 'S',
      defenseRatePct: Number.NaN,
      strategyCode: 'unknown' as 'none',
      topPercentile: 250,
    });
    expect(clampedTaxOg.ogImage).toBe('/og/tools/us-stock-tax-c.png');
    expect(clampedTaxOg.ogTitle).toContain('C등급 · 세금 0% 방어');
    expect(clampedTaxOg.ogDescription).toContain('상위 99%');
    expect(clampedTaxOg.ogUrl).toContain('g=C&d=0&st=none&tp=99');

    const clampedAccountsOg = buildTaxSavingAccountsShareOgMeta('https://roundfolio.net', {
      kind: 'tax_saving_accounts',
      grade: 'Z' as 'S',
      strategyCode: 'unknown' as 'combo_optimal',
      vsDirectPct: 999,
      horizonYears: 1,
      topPercentile: -5,
    });
    expect(clampedAccountsOg.ogImage).toBe('/og/tools/tax-saving-accounts-c.png');
    expect(clampedAccountsOg.ogTitle).toContain('+500%');
    expect(clampedAccountsOg.ogDescription).toContain('3년 기준 · 상위 1%');

    // Deterministic ticker tie-breaking for both bestUp and worstDown regardless of input order
    const makeItem = (ticker: string, label: string, pct: number) => ({
      ticker,
      label,
      colorHex: '#2B5CE6',
      sectorCode: 'semiconductor_ai' as const,
      price: 100,
      priceDisplay: '$100.00',
      asOf: '2026-12-10',
      periods: {
        '1d': {
          returnPct: pct,
          returnDisplay: `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`,
          direction: (pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat') as 'up' | 'down' | 'flat',
          dollarVolume: 1e9,
          dollarVolumeDisplay: '$1.0B',
          sharePct: 25,
        },
        '1w': {
          returnPct: pct,
          returnDisplay: `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`,
          direction: (pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat') as 'up' | 'down' | 'flat',
          dollarVolume: 5e9,
          dollarVolumeDisplay: '$5.0B',
          sharePct: 25,
        },
        '1m': {
          returnPct: pct,
          returnDisplay: `${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%`,
          direction: (pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat') as 'up' | 'down' | 'flat',
          dollarVolume: 20e9,
          dollarVolumeDisplay: '$20.0B',
          sharePct: 25,
        },
      },
    });

    const tiedItemsForward = [
      makeItem('XLK', '기술·반도체', 2.0),
      makeItem('XLF', '금융', 2.0),
      makeItem('XLE', '에너지', -1.5),
      makeItem('XLB', '소재', -1.5),
    ];
    const tiedSummary = {
      '1d': {
        totalDollarVolume: 4e9,
        totalDollarVolumeDisplay: '$4.0B',
        avgReturnPct: 0.25,
        avgReturnDisplay: '+0.25%',
        direction: 'up' as const,
        upCount: 2,
        downCount: 2,
        flatCount: 0,
        leaderTicker: 'XLF',
        dateRangeDisplay: '12.10',
      },
      '1w': {
        totalDollarVolume: 20e9,
        totalDollarVolumeDisplay: '$20.0B',
        avgReturnPct: 0.25,
        avgReturnDisplay: '+0.25%',
        direction: 'up' as const,
        upCount: 2,
        downCount: 2,
        flatCount: 0,
        leaderTicker: 'XLF',
        dateRangeDisplay: '12.04~12.10',
      },
      '1m': {
        totalDollarVolume: 80e9,
        totalDollarVolumeDisplay: '$80.0B',
        avgReturnPct: 0.25,
        avgReturnDisplay: '+0.25%',
        direction: 'up' as const,
        upCount: 2,
        downCount: 2,
        flatCount: 0,
        leaderTicker: 'XLF',
        dateRangeDisplay: '11.12~12.10',
      },
    };
    const ogA = buildHomeSectorFlowOgMeta(
      'https://roundfolio.net',
      { items: tiedItemsForward, summary: tiedSummary, fetchedAt: '2026-12-10T22:00:00Z', stale: false },
      '1d',
      false,
      '기본 설명',
    );
    const ogB = buildHomeSectorFlowOgMeta(
      'https://roundfolio.net',
      {
        items: [...tiedItemsForward].reverse(),
        summary: tiedSummary,
        fetchedAt: '2026-12-10T22:00:00Z',
        stale: false,
      },
      '1d',
      false,
      '기본 설명',
    );
    expect(ogA).toEqual(ogB);
    expect(ogA.ogImage).toBe('/og/home-sector-xlf.png');
    expect(ogA.ogDescription).toContain('상승 1위 금융 +2.00%');
    expect(ogA.ogDescription).toContain('하락 1위 소재 -1.50%');
  });

  it('hardens generate-og-assets escaping, CLI --only parsing, and WCAG AA contrast across all 44 cards (Cycle 101)', async () => {
    const ogMod = (await import('../../../scripts/generate-og-assets.mjs')) as {
      escapeHtml: (text: unknown) => string;
      getContrastRatio: (fgHex: string, bgHex?: string) => number;
      ensureAccessibleTextHex: (hex: string, bgHex?: string) => string;
      buildAllCardSpecs: () => Array<{
        relPath: string;
        section: string;
        headerMeta: string;
        eyebrow: string;
        titleHtml: string;
        subtitle: string;
        accentHex: string;
        visualHtml: string;
        footerLeft: string;
        domain: string;
      }>;
      renderHtml: (card: Record<string, unknown>) => string;
      parseOnlyArg: (argv: string[]) => string | null;
    };

    expect(ogMod.escapeHtml(`<div title="a'b">&`)).toBe('&lt;div title=&quot;a&#39;b&quot;&gt;&amp;');
    expect(ogMod.escapeHtml(null)).toBe('');
    expect(ogMod.escapeHtml(undefined)).toBe('');

    expect(ogMod.parseOnlyArg([])).toBeNull();
    expect(ogMod.parseOnlyArg(['--only', 'home.png'])).toBe('home.png');
    expect(ogMod.parseOnlyArg(['--only=tools.png'])).toBe('tools.png');
    expect(ogMod.parseOnlyArg(['--only', 'life\\ordinary_steady.png'])).toBe('life/ordinary_steady.png');
    expect(() => ogMod.parseOnlyArg(['--only'])).toThrow(/Missing value/);
    expect(() => ogMod.parseOnlyArg(['--only', '--verbose'])).toThrow(/Missing value/);
    expect(() => ogMod.parseOnlyArg(['--only='])).toThrow(/Missing value/);
    expect(() => ogMod.parseOnlyArg(['--only=home.png\0'])).toThrow(/Missing value/);

    // Cycle 119: canonical #RRGGBB normalization, NaN minContrast guard, and nullish card rejection
    const ensureHexExt = ogMod.ensureAccessibleTextHex as (
      hex: unknown,
      bgHex?: string,
      minContrast?: number,
    ) => string;
    expect(ensureHexExt('d96b4f')).toBe('#B84D33');
    expect(ensureHexExt('#2B5CE6', undefined, Number.NaN)).toBe('#2B5CE6');
    expect(() => ensureHexExt(null)).toThrow(/Invalid hex color/);
    expect(() => ogMod.renderHtml(null as unknown as Record<string, unknown>)).toThrow(/Invalid OG card/);

    const cards = ogMod.buildAllCardSpecs();
    expect(cards).toHaveLength(ALL_STATIC_OG_ASSET_PATHS.length);
    const specPaths = cards.map((c) => `/og/${c.relPath}`).sort();
    expect(specPaths).toEqual([...ALL_STATIC_OG_ASSET_PATHS].sort());

    for (const card of cards) {
      const accessibleTextHex = ogMod.ensureAccessibleTextHex(card.accentHex);
      expect(ogMod.getContrastRatio(accessibleTextHex), card.relPath).toBeGreaterThanOrEqual(4.5);
      const html = ogMod.renderHtml(card);
      expect(html).toContain('<!doctype html>');
      expect(html).toContain(`--accent-text: ${accessibleTextHex};`);
    }

    // Cycle 105: share-codec-core non-string, -0, inverted bounds, and traversal slug guards
    expect(cleanShareOrigin(null as unknown as string)).toBe('https://roundfolio.net');
    expect(Object.is(clampShareInt(-0, -99, 500), 0)).toBe(true);
    expect(clampShareInt(50, 100, 10)).toBe(50);
    expect(buildBriefingShareUrl('https://roundfolio.net', '../evil')).toBe(
      'https://roundfolio.net/research',
    );
    expect(buildBriefingShareUrl('https://roundfolio.net', 'a/b')).toBe(
      'https://roundfolio.net/research',
    );
    expect(buildBriefingShareUrl('https://roundfolio.net', null as unknown as string)).toBe(
      'https://roundfolio.net/research',
    );

    // Cycle 110: lone UTF-16 surrogates, nullish OG/share parsers, and canvas/share guards
    expect(cleanShareOrigin('https://roundfolio.net/\uD800')).toBe('https://roundfolio.net');
    expect(buildBriefingShareUrl('https://roundfolio.net', 'bad\uD800slug')).toBe(
      'https://roundfolio.net/research',
    );
    expect(
      buildInvestorLifeChallengeUrl(
        'https://roundfolio.net',
        null as unknown as Parameters<typeof buildInvestorLifeChallengeUrl>[1],
      ),
    ).toBe('https://roundfolio.net/investor-life');
    const ogSurrogate = resolveOpenGraphMeta({
      siteOrigin: 'https://roundfolio.net/\uDC00',
      canonicalPath: '/briefings/\uD800bad',
      pageTitle: '제목\uD800테스트',
      pageDescription: '설명\uDC00본문',
      ogImage: '/og/bad\uD800.png',
    });
    expect(ogSurrogate.canonicalUrl).toBe('https://roundfolio.net/');
    expect(ogSurrogate.ogImage).toBe('https://roundfolio.net/og/home.png');
    expect(ogSurrogate.ogTitle).toBe('제목테스트');
    expect(ogSurrogate.ogDescription).toBe('설명본문');
    expect(resolveOpenGraphMeta(null as unknown as Parameters<typeof resolveOpenGraphMeta>[0]).canonicalUrl).toBe(
      'https://roundfolio.net/',
    );
    expect(resolveResearchSectorOgImage('semiconductor_ai', '/og/bad\uD800.png')).toBe(
      '/og/research-semiconductor_ai.png',
    );
    expect(parseInvestorLifeChallenge(null as unknown as URLSearchParams)).toBeNull();
    expect(parseUsStockTaxShare(null as unknown as URLSearchParams)).toBeNull();
    expect(parseTaxSavingAccountsShare(null as unknown as URLSearchParams)).toBeNull();
    expect(parseBriefingShareRef(null as unknown as URLSearchParams)).toBeNull();
    expect(parseHomeSectorFlowShare(null as unknown as URLSearchParams)).toBeNull();
    expect(() => dataUrlToPngBlob(null as unknown as string)).toThrow('Invalid PNG data URL.');
    expect(wrapCanvasTextLines((s) => s.length * 10, null as unknown as string, 100, 2)).toEqual([]);
    const mockCtx = {
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      quadraticCurveTo: vi.fn(),
      closePath: vi.fn(),
      measureText: vi.fn(() => ({ width: 20 })),
      font: '',
    } as unknown as CanvasRenderingContext2D;
    drawRoundedRect(mockCtx, 0, 0, Number.NaN, 100, 8);
    expect(mockCtx.beginPath).not.toHaveBeenCalled();
    expect(setFittedCanvasFont(mockCtx, null as unknown as string, 600, 24, 12, 'sans-serif', 100)).toBe(24);

    // Cycle 111: stripEditorialMarkdown non-string guard and sector-flow canvas deterministic tie-break + non-negative sharePct
    expect(stripEditorialMarkdown(null as unknown as string)).toBe('');
    const drawnCanvasTexts: string[] = [];
    const canvasCtx = {
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      lineCap: 'butt',
      textAlign: 'left',
      textBaseline: 'alphabetic',
      measureText: (t: string) => ({ width: t.length * 10 }),
      fillRect: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      scale: () => {},
      beginPath: () => {},
      closePath: () => {},
      arc: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      stroke: () => {},
      fill: () => {},
      fillText: (t: string) => drawnCanvasTexts.push(t),
    } as unknown as CanvasRenderingContext2D;
    vi.stubGlobal('document', {
      fonts: { ready: Promise.resolve() },
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => canvasCtx,
        toDataURL: () => 'data:image/png;base64,AA==',
      }),
    });
    try {
      await renderSectorFlowCardPngDataUrl({
        period: '1d',
        upCount: 1,
        downCount: 2,
        rows: [
          { ticker: 'XLE', label: '에너지', returnPct: -2.0, returnDisplay: '-2.00%', direction: 'down', sharePct: -0.01 },
          { ticker: 'XLB', label: '소재', returnPct: -2.0, returnDisplay: '-2.00%', direction: 'down', sharePct: 12.3 },
        ],
      });
      expect(drawnCanvasTexts).toContain('소재');
      expect(drawnCanvasTexts).toContain('XLB  -2.00%');
      expect(drawnCanvasTexts).not.toContain('거래 비중 -0.0%');
      expect(drawnCanvasTexts).toContain('거래 비중 0.0%');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
