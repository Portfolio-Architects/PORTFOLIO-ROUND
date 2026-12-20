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
import { stripEditorialMarkdown } from '../src/lib/share/briefing-card-canvas.js';
import {
  ALL_STATIC_OG_ASSET_PATHS,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_WIDTH,
  resolveHomeSectorOgImage,
  resolveOpenGraphMeta,
  resolveResearchSectorOgImage,
  resolveToolGradeOgImage,
} from '../src/lib/share/og-meta.js';
import {
  buildBriefingShareUrl,
  buildHomeSectorFlowShareUrl,
  buildInvestorLifeChallengeUrl,
  buildTaxSavingAccountsShareUrl,
  buildUsStockTaxShareUrl,
} from '../src/lib/share/share-codec.js';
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
  shareImageOrDownload,
  shareTextOrCopy,
  wrapCanvasTextLines,
} from '../src/lib/share/web-share.js';
import { buildKakaoShareText } from '../src/lib/tools/share-card-canvas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../public');
const KRW_AMOUNT_PATTERN = /\d[\d,]*\s*(?:억\s*\d[\d,]*\s*만\s*원|억\s*원|만\s*원|만원|억원|원)/;

describe('Static OG PNG asset integrity (44 pre-rendered 1200x630 PNGs)', () => {
  it('contains all 44 static OG PNG files on disk with valid PNG signatures and 1200x630 IHDR dimensions', async () => {
    expect(ALL_STATIC_OG_ASSET_PATHS).toHaveLength(44);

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

  it('maps every SECTOR_FLOW_SPECS ETF ticker to an existing static OG asset', () => {
    for (const spec of SECTOR_FLOW_SPECS) {
      const ogPath = resolveHomeSectorOgImage(spec.ticker);
      expect(ALL_STATIC_OG_ASSET_PATHS).toContain(ogPath);
    }
    expect(resolveHomeSectorOgImage('UNKNOWN')).toBe('/og/home.png');
    expect(resolveHomeSectorOgImage(null)).toBe('/og/home.png');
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
      'not-a-url',
    ]) {
      const resolved = resolveOpenGraphMeta({
        siteOrigin: 'https://roundfolio.net',
        canonicalPath: '//evil.com/path',
        pageTitle: '라운드',
        pageDescription: '설명',
        ogUrl: '//evil.com/share',
        ogImage: badImage,
      });
      expect(resolved.canonicalUrl).toBe('https://roundfolio.net/');
      expect(resolved.ogUrl).toBe('https://roundfolio.net/');
      expect(resolved.ogImage).toBe('https://roundfolio.net/og/home.png');
    }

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
});
