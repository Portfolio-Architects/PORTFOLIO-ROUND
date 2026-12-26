import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEPENDENT_1M_EXPIRE_ISO,
  DEPENDENT_1M_FILING_CUTOFF_ISO,
  DEPENDENT_1M_SIMPLIFICATION_CUTOFF_ISO,
  DEPENDENT_1M_SIMPLIFICATION_EXPIRE_ISO,
  DIVIDEND_TAX_CUTOFF_ISO,
  DIVIDEND_TAX_EXPIRE_ISO,
  getYearEndDeadlineItem,
  getYearEndDeadlineState,
  TAX_SAVING_ACCOUNTS_CUTOFF_ISO,
  TAX_SAVING_ACCOUNTS_EXPIRE_ISO,
  US_STOCK_TAX_CUTOFF_ISO,
  type YearEndDeadlineItem,
} from '../src/lib/tools/yearend-deadline.js';

const FORBIDDEN_AI_PHRASES = [
  '공식이 깨졌다',
  '신호탄',
  '판도가 바뀌었다',
  '게임의 룰이 달라졌다',
  '촉발',
  '역설적',
  '부각',
  '심화',
  '짚어본다',
  '살펴본다',
  '알아본다',
] as const;

const FORBIDDEN_UNVERIFIED_BROKER_SPECS = [
  '09:50',
  '17:00',
  '23:30',
  '토스',
  '카카오페이',
  '키움',
  '미래에셋',
] as const;

function assertCleanEditorialItem(item: YearEndDeadlineItem): void {
  expect(item.dDayLabel).toMatch(/^D-(?:\d+|Day)$/);
  expect(item.dDayLabel).not.toMatch(/[가-힣]/);

  const fields = [
    item.title,
    item.hubLabel,
    item.cutoffText,
    item.hubCutoffText,
    item.note,
    item.summaryLine,
  ];
  for (const text of fields) {
    expect(text).not.toMatch(/[—:·'‘’]|\*\*|==/);
    for (const phrase of FORBIDDEN_AI_PHRASES) {
      expect(text).not.toContain(phrase);
    }
    for (const spec of FORBIDDEN_UNVERIFIED_BROKER_SPECS) {
      expect(text).not.toContain(spec);
    }
  }
}

describe('yearend-deadline KST countdown helper', () => {
  it('computes exact KST states across all 2026 year-end and 2027 rollover boundaries', () => {
    const dec26Night = new Date('2026-12-26T20:00:00+09:00');
    const usDec26 = getYearEndDeadlineState('us-stock-tax', dec26Night);
    const accDec26 = getYearEndDeadlineState('tax-saving-accounts', dec26Night);
    const hubDec26 = getYearEndDeadlineState('hub', dec26Night);

    expect(usDec26!.items[0]).toMatchObject({
      id: 'us-stock-tax',
      href: '/tools/us-stock-tax',
      cutoffIso: US_STOCK_TAX_CUTOFF_ISO,
      daysRemaining: 4,
      isDDay: false,
      isUrgent: false,
      dDayLabel: 'D-4',
      cutoffText: '12월 30일 오전 6시 정규장 기준',
    });

    expect(accDec26!.items[0]).toMatchObject({
      id: 'tax-saving-accounts',
      href: '/tools/tax-saving-accounts',
      cutoffIso: TAX_SAVING_ACCOUNTS_CUTOFF_ISO,
      daysRemaining: 5,
      isDDay: false,
      isUrgent: false,
      dDayLabel: 'D-5',
      cutoffText: '12월 31일 입금 기준',
    });

    // Hub stays uncluttered: strictly ONLY us-stock-tax and tax-saving-accounts
    expect(hubDec26!.items.map((item) => item.id)).toEqual([
      'us-stock-tax',
      'tax-saving-accounts',
    ]);
    for (const item of hubDec26!.items) assertCleanEditorialItem(item);

    expect(getYearEndDeadlineItem('us-stock-tax', new Date('2026-12-27T09:00:00+09:00'))?.dDayLabel).toBe('D-3');
    expect(getYearEndDeadlineItem('us-stock-tax', new Date('2026-12-28T09:00:00+09:00'))?.dDayLabel).toBe('D-2');

    const dec29Late = new Date('2026-12-29T23:59:00+09:00');
    expect(getYearEndDeadlineState('us-stock-tax', dec29Late)!.items[0]).toMatchObject({
      daysRemaining: 1,
      isDDay: false,
      isUrgent: true,
      dDayLabel: 'D-1',
      cutoffText: '12월 30일 오전 6시 정규장 기준',
    });
    expect(getYearEndDeadlineState('tax-saving-accounts', dec29Late)!.items[0]).toMatchObject({
      daysRemaining: 2,
      isDDay: false,
      isUrgent: false,
      dDayLabel: 'D-2',
    });

    const dec30BeforeClose = new Date('2026-12-30T05:59:00+09:00');
    const usDec30Before = getYearEndDeadlineState('us-stock-tax', dec30BeforeClose);
    expect(usDec30Before!.items[0]).toMatchObject({
      daysRemaining: 0,
      isDDay: true,
      isUrgent: true,
      dDayLabel: 'D-Day',
      cutoffText: '오늘 오전 6시 마감',
    });
    assertCleanEditorialItem(usDec30Before!.items[0]!);
    expect(getYearEndDeadlineState('hub', dec30BeforeClose)!.items.map((i) => i.id)).toEqual([
      'us-stock-tax',
      'tax-saving-accounts',
    ]);

    const dec30AtClose = new Date('2026-12-30T06:00:00+09:00');
    expect(getYearEndDeadlineItem('us-stock-tax', dec30AtClose)).toBeNull();
    expect(getYearEndDeadlineState('us-stock-tax', dec30AtClose)).toBeNull();
    expect(getYearEndDeadlineState('tax-saving-accounts', dec30AtClose)!.items[0]).toMatchObject({
      daysRemaining: 1,
      isDDay: false,
      isUrgent: true,
      dDayLabel: 'D-1',
    });
    expect(getYearEndDeadlineState('hub', dec30AtClose)!.items.map((i) => i.id)).toEqual([
      'tax-saving-accounts',
    ]);

    for (const iso of ['2026-12-31T23:59:00+09:00', '2026-12-31T23:59:59+09:00']) {
      const dec31Late = new Date(iso);
      expect(getYearEndDeadlineState('us-stock-tax', dec31Late)).toBeNull();
      const accDec31 = getYearEndDeadlineState('tax-saving-accounts', dec31Late);
      expect(accDec31!.items[0]).toMatchObject({
        daysRemaining: 0,
        isDDay: true,
        isUrgent: true,
        dDayLabel: 'D-Day',
        cutoffText: '오늘 12월 31일 마감',
      });
      assertCleanEditorialItem(accDec31!.items[0]!);
      expect(getYearEndDeadlineState('hub', dec31Late)!.items.map((i) => i.id)).toEqual([
        'tax-saving-accounts',
      ]);
    }

    const jan1Midnight = new Date(TAX_SAVING_ACCOUNTS_EXPIRE_ISO);
    expect(getYearEndDeadlineItem('us-stock-tax', jan1Midnight)).toBeNull();
    expect(getYearEndDeadlineItem('tax-saving-accounts', jan1Midnight)).toBeNull();
    expect(getYearEndDeadlineState('hub', jan1Midnight)).toBeNull();
  });

  it('tracks dependent-1m-check 3-phase Q1 countdown through Jan 31 and hides at Feb 1 KST', () => {
    // Phase 1: strictly before 2026-12-30 06:00 KST -> 2026 연말 100만 원 기준
    const dec26 = getYearEndDeadlineState('dependent-1m-check', new Date('2026-12-26T20:00:00+09:00'));
    expect(dec26!.items[0]).toMatchObject({
      id: 'dependent-1m-check',
      href: '/tools/dependent-1m-check',
      cutoffIso: US_STOCK_TAX_CUTOFF_ISO,
      daysRemaining: 4,
      dDayLabel: 'D-4',
      title: '2026 부양가족 100만 원 기준',
    });
    assertCleanEditorialItem(dec26!.items[0]!);

    const dec30Before = getYearEndDeadlineItem('dependent-1m-check', new Date('2026-12-30T05:59:59+09:00'));
    expect(dec30Before).toMatchObject({
      cutoffIso: US_STOCK_TAX_CUTOFF_ISO,
      daysRemaining: 0,
      isDDay: true,
      isUrgent: true,
      dDayLabel: 'D-Day',
      title: '2026 부양가족 100만 원 기준',
    });
    assertCleanEditorialItem(dec30Before!);

    // Phase 2: 2026-12-30 06:00 KST -> automatic pivot to 1월 15일 연말정산 간소화
    const dec30Pivot = getYearEndDeadlineItem('dependent-1m-check', new Date('2026-12-30T06:00:00+09:00'));
    expect(dec30Pivot).toMatchObject({
      cutoffIso: DEPENDENT_1M_SIMPLIFICATION_CUTOFF_ISO,
      daysRemaining: 16,
      isDDay: false,
      isUrgent: false,
      dDayLabel: 'D-16',
      title: '1월 15일 연말정산 간소화',
    });
    assertCleanEditorialItem(dec30Pivot!);

    const jan14 = getYearEndDeadlineItem('dependent-1m-check', new Date('2027-01-14T23:59:00+09:00'));
    expect(jan14).toMatchObject({
      daysRemaining: 1,
      isDDay: false,
      isUrgent: true,
      dDayLabel: 'D-1',
      title: '1월 15일 연말정산 간소화',
    });

    const jan15 = getYearEndDeadlineItem('dependent-1m-check', new Date('2027-01-15T23:59:59+09:00'));
    expect(jan15).toMatchObject({
      cutoffIso: DEPENDENT_1M_SIMPLIFICATION_CUTOFF_ISO,
      daysRemaining: 0,
      isDDay: true,
      isUrgent: true,
      dDayLabel: 'D-Day',
      title: '1월 15일 연말정산 간소화',
    });
    assertCleanEditorialItem(jan15!);

    // Phase 3: 2027-01-16 00:00 KST ~ 2027-01-31 23:59:59 KST -> 연말정산 제출 전 공제 점검
    const jan16 = getYearEndDeadlineItem('dependent-1m-check', new Date(DEPENDENT_1M_SIMPLIFICATION_EXPIRE_ISO));
    expect(jan16).toMatchObject({
      cutoffIso: DEPENDENT_1M_FILING_CUTOFF_ISO,
      daysRemaining: 15,
      isDDay: false,
      isUrgent: false,
      dDayLabel: 'D-15',
      title: '연말정산 제출 전 공제 점검',
    });
    assertCleanEditorialItem(jan16!);

    const jan31Late = getYearEndDeadlineItem('dependent-1m-check', new Date('2027-01-31T23:59:59+09:00'));
    expect(jan31Late).toMatchObject({
      cutoffIso: DEPENDENT_1M_FILING_CUTOFF_ISO,
      daysRemaining: 0,
      isDDay: true,
      isUrgent: true,
      dDayLabel: 'D-Day',
      title: '연말정산 제출 전 공제 점검',
    });
    assertCleanEditorialItem(jan31Late!);

    // Hub stays null throughout Jan 2027 even while dependent-1m-check is active
    expect(getYearEndDeadlineState('hub', new Date('2027-01-10T12:00:00+09:00'))).toBeNull();

    // Auto-hidden cleanly at 2027-02-01 00:00:00 KST
    const feb1 = new Date(DEPENDENT_1M_EXPIRE_ISO);
    expect(getYearEndDeadlineItem('dependent-1m-check', feb1)).toBeNull();
    expect(getYearEndDeadlineState('dependent-1m-check', feb1)).toBeNull();
  });

  it('tracks dividend-tax 2026 20M KRW cutoff through Dec 31 and hides at Jan 1 KST', () => {
    const dec26 = getYearEndDeadlineState('dividend-tax', new Date('2026-12-26T20:00:00+09:00'));
    expect(dec26!.items[0]).toMatchObject({
      id: 'dividend-tax',
      href: '/tools/dividend-tax',
      cutoffIso: DIVIDEND_TAX_CUTOFF_ISO,
      daysRemaining: 5,
      isDDay: false,
      isUrgent: false,
      dDayLabel: 'D-5',
      title: '2026 금융소득 2,000만 원 기준 마감',
      cutoffText: '12월 31일 배당과 이자 지급 기준',
    });
    assertCleanEditorialItem(dec26!.items[0]!);

    const dec31 = getYearEndDeadlineItem('dividend-tax', new Date('2026-12-31T23:59:59+09:00'));
    expect(dec31).toMatchObject({
      daysRemaining: 0,
      isDDay: true,
      isUrgent: true,
      dDayLabel: 'D-Day',
      title: '2026 금융소득 2,000만 원 기준 마감',
    });
    assertCleanEditorialItem(dec31!);

    const jan1 = new Date(DIVIDEND_TAX_EXPIRE_ISO);
    expect(getYearEndDeadlineItem('dividend-tax', jan1)).toBeNull();
    expect(getYearEndDeadlineState('dividend-tax', jan1)).toBeNull();
  });

  it('evaluates identically from UTC timestamps and safely returns null on invalid Date inputs', () => {
    expect(getYearEndDeadlineItem('us-stock-tax', new Date('2026-12-29T20:59:00Z'))?.dDayLabel).toBe('D-Day');
    expect(getYearEndDeadlineItem('us-stock-tax', new Date('2026-12-29T21:00:00Z'))).toBeNull();
    expect(getYearEndDeadlineItem('tax-saving-accounts', new Date('2026-12-31T14:59:59Z'))?.dDayLabel).toBe('D-Day');
    expect(getYearEndDeadlineItem('dividend-tax', new Date('2026-12-31T14:59:59Z'))?.dDayLabel).toBe('D-Day');
    expect(getYearEndDeadlineItem('dividend-tax', new Date('2026-12-31T15:00:00Z'))).toBeNull();
    expect(getYearEndDeadlineItem('dependent-1m-check', new Date('2027-01-31T14:59:59Z'))?.dDayLabel).toBe('D-Day');
    expect(getYearEndDeadlineItem('dependent-1m-check', new Date('2027-01-31T15:00:00Z'))).toBeNull();
    expect(getYearEndDeadlineState('hub', new Date('2026-12-31T15:00:00Z'))).toBeNull();

    const invalidDate = new Date(Number.NaN);
    expect(getYearEndDeadlineItem('us-stock-tax', invalidDate)).toBeNull();
    expect(getYearEndDeadlineItem('tax-saving-accounts', invalidDate)).toBeNull();
    expect(getYearEndDeadlineItem('dependent-1m-check', invalidDate)).toBeNull();
    expect(getYearEndDeadlineItem('dividend-tax', invalidDate)).toBeNull();
    expect(getYearEndDeadlineState('hub', invalidDate)).toBeNull();
  });
});

describe('ToolYearEndDeadlineStrip pure-SSR component & page wiring', () => {
  const webSrcDir = path.resolve(import.meta.dirname, '../src');
  const stripPath = path.join(webSrcDir, 'components', 'tools', 'ToolYearEndDeadlineStrip.astro');
  const stripSrc = fs.readFileSync(stripPath, 'utf-8');

  it('ships 0 KB client JS and obeys GEMINI.md editorial hairline rules with zero AI slop classes', () => {
    expect(stripSrc).toContain('data-testid="tool-yearend-deadline-strip"');
    expect(stripSrc).toContain('border-y border-[var(--border-hairline)]');
    expect(stripSrc).toContain('data-deadline-compact="1"');
    expect(stripSrc).toContain('data-testid={`yearend-deadline-link-${item.id}`}');
    expect(stripSrc).toContain('<time datetime={');
    expect(stripSrc).toContain('getYearEndDeadlineState(target, now)');

    expect(stripSrc).not.toMatch(/<script\b/i);
    expect(stripSrc).not.toMatch(/\bclient:/);
    expect(stripSrc).not.toContain('backdrop-blur');
    expect(stripSrc).not.toContain('rounded-2xl');
    expect(stripSrc).not.toMatch(/border-l-\[3px\]|border-l-4/);
    expect(stripSrc).not.toMatch(/\bshadow-/);
    expect(stripSrc).not.toMatch(/\brounded-/);
    expect(stripSrc).not.toMatch(/\bbg-/);
    expect(stripSrc).not.toMatch(/\bfont-mono(?!-num)\b/);
  });

  it('wires ToolYearEndDeadlineStrip across hub and all 4 deadline calculators plus FAQ telemetry', () => {
    const hubSrc = fs.readFileSync(path.join(webSrcDir, 'pages', 'tools', 'index.astro'), 'utf-8');
    expect(hubSrc).toContain(
      "import ToolYearEndDeadlineStrip from '../../components/tools/ToolYearEndDeadlineStrip.astro';",
    );
    expect(hubSrc).toContain('<ToolYearEndDeadlineStrip target="hub" />');
    expect(hubSrc.indexOf('<ToolYearEndDeadlineStrip target="hub" />')).toBeLessThan(
      hubSrc.indexOf('aria-label="투자 세금 계산기 목록"'),
    );
    expect(hubSrc).not.toMatch(/<script\b/i);
    expect(hubSrc).not.toMatch(/\bclient:/);
    expect(hubSrc).toContain('setPublicCacheHeaders(Astro.response.headers, { browserMaxAge: 0, edgeMaxAge: 300 });');

    const pages = [
      ['us-stock-tax.astro', 'us-stock-tax', '<UsStockTaxCalculator', false],
      ['tax-saving-accounts.astro', 'tax-saving-accounts', '<TaxSavingAccountsCalculator', false],
      ['dependent-1m-check.astro', 'dependent-1m-check', '<Dependent1mCheckCalculator', true],
      ['dividend-tax.astro', 'dividend-tax', '<DividendTaxCalculator', true],
    ] as const;

    for (const [file, target, calcTag, requireFaqAttrs] of pages) {
      const src = fs.readFileSync(path.join(webSrcDir, 'pages', 'tools', file), 'utf-8');
      expect(src, `${file} import`).toContain(
        "import ToolYearEndDeadlineStrip from '../../components/tools/ToolYearEndDeadlineStrip.astro';",
      );
      const mountTag = `<ToolYearEndDeadlineStrip target="${target}" compact={Boolean(socialLanding)} />`;
      expect(src, `${file} mount`).toContain(mountTag);
      const bannerIdx = src.indexOf('<ToolSocialLandingBanner placement="top" context={socialLanding} />');
      const stripIdx = src.indexOf(mountTag);
      const calcIdx = src.indexOf(calcTag, stripIdx);
      expect(bannerIdx, `${file} preserves ToolSocialLandingBanner`).toBeGreaterThan(-1);
      expect(stripIdx, `${file} mounts deadline strip after social banner`).toBeGreaterThan(bannerIdx);
      expect(calcIdx, `${file} mounts deadline strip before calculator`).toBeGreaterThan(stripIdx);
      expect(src, `${file} SSR cache freshness`).toContain(
        'setPublicCacheHeaders(Astro.response.headers, { browserMaxAge: 0, edgeMaxAge: 300 });',
      );
      expect(src.split(/\r?\n/).length, `${file} line cap`).toBeLessThanOrEqual(400);
      if (requireFaqAttrs) {
        expect(src, `${file} FAQ from attr`).toContain(`data-tool-briefing-from="${target}"`);
        expect(src, `${file} FAQ slug attr`).toContain('data-tool-briefing-slug={item.slug}');
      }
    }
  });
});
