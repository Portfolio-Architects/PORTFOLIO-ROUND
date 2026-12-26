import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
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
    // 1. 2026-12-26 20:00 KST -> both active (D-4 US tax, D-5 pension/IRP/ISA)
    const dec26Night = new Date('2026-12-26T20:00:00+09:00');
    const usDec26 = getYearEndDeadlineState('us-stock-tax', dec26Night);
    const accDec26 = getYearEndDeadlineState('tax-saving-accounts', dec26Night);
    const hubDec26 = getYearEndDeadlineState('hub', dec26Night);

    expect(usDec26).not.toBeNull();
    expect(usDec26!.items).toHaveLength(1);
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

    expect(accDec26).not.toBeNull();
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

    expect(hubDec26).not.toBeNull();
    expect(hubDec26!.items.map((item) => item.id)).toEqual([
      'us-stock-tax',
      'tax-saving-accounts',
    ]);
    for (const item of hubDec26!.items) assertCleanEditorialItem(item);

    // 1b. Intermediate days verify D-3 and D-2 progression cleanly
    expect(getYearEndDeadlineItem('us-stock-tax', new Date('2026-12-27T09:00:00+09:00'))?.dDayLabel).toBe('D-3');
    expect(getYearEndDeadlineItem('us-stock-tax', new Date('2026-12-28T09:00:00+09:00'))?.dDayLabel).toBe('D-2');

    // 2. 2026-12-29 23:59 KST -> US tax D-1 (still Dec 29 in KST, NOT "오늘 오전 6시"), accounts D-2
    const dec29Late = new Date('2026-12-29T23:59:00+09:00');
    const usDec29 = getYearEndDeadlineState('us-stock-tax', dec29Late);
    const accDec29 = getYearEndDeadlineState('tax-saving-accounts', dec29Late);
    const hubDec29 = getYearEndDeadlineState('hub', dec29Late);

    expect(usDec29!.items[0]).toMatchObject({
      daysRemaining: 1,
      isDDay: false,
      isUrgent: true,
      dDayLabel: 'D-1',
      cutoffText: '12월 30일 오전 6시 정규장 기준',
    });
    expect(accDec29!.items[0]).toMatchObject({
      daysRemaining: 2,
      isDDay: false,
      isUrgent: false,
      dDayLabel: 'D-2',
    });
    expect(hubDec29!.items.map((item) => item.id)).toEqual([
      'us-stock-tax',
      'tax-saving-accounts',
    ]);

    // 3. 2026-12-30 05:59 KST -> US tax D-Day (1 minute before regular close), accounts D-1
    const dec30BeforeClose = new Date('2026-12-30T05:59:00+09:00');
    const usDec30Before = getYearEndDeadlineState('us-stock-tax', dec30BeforeClose);
    const accDec30Before = getYearEndDeadlineState('tax-saving-accounts', dec30BeforeClose);
    const hubDec30Before = getYearEndDeadlineState('hub', dec30BeforeClose);

    expect(usDec30Before!.items[0]).toMatchObject({
      daysRemaining: 0,
      isDDay: true,
      isUrgent: true,
      dDayLabel: 'D-Day',
      cutoffText: '오늘 오전 6시 마감',
    });
    assertCleanEditorialItem(usDec30Before!.items[0]!);
    expect(accDec30Before!.items[0]).toMatchObject({
      daysRemaining: 1,
      isDDay: false,
      isUrgent: true,
      dDayLabel: 'D-1',
    });
    expect(hubDec30Before!.items.map((item) => item.id)).toEqual([
      'us-stock-tax',
      'tax-saving-accounts',
    ]);

    // 4. 2026-12-30 06:00 KST -> US tax auto-hidden (null), accounts D-1, hub shows only accounts
    const dec30AtClose = new Date('2026-12-30T06:00:00+09:00');
    expect(getYearEndDeadlineItem('us-stock-tax', dec30AtClose)).toBeNull();
    expect(getYearEndDeadlineState('us-stock-tax', dec30AtClose)).toBeNull();

    const accDec30AtClose = getYearEndDeadlineState('tax-saving-accounts', dec30AtClose);
    const hubDec30AtClose = getYearEndDeadlineState('hub', dec30AtClose);
    expect(accDec30AtClose!.items[0]).toMatchObject({
      daysRemaining: 1,
      isDDay: false,
      isUrgent: true,
      dDayLabel: 'D-1',
    });
    expect(hubDec30AtClose!.items.map((item) => item.id)).toEqual(['tax-saving-accounts']);

    // 5. 2026-12-31 23:59 KST (and 23:59:59 KST) -> US tax null, accounts D-Day, hub shows only accounts
    for (const iso of ['2026-12-31T23:59:00+09:00', '2026-12-31T23:59:59+09:00']) {
      const dec31Late = new Date(iso);
      expect(getYearEndDeadlineState('us-stock-tax', dec31Late)).toBeNull();
      const accDec31 = getYearEndDeadlineState('tax-saving-accounts', dec31Late);
      const hubDec31 = getYearEndDeadlineState('hub', dec31Late);
      expect(accDec31!.items[0]).toMatchObject({
        daysRemaining: 0,
        isDDay: true,
        isUrgent: true,
        dDayLabel: 'D-Day',
        cutoffText: '오늘 12월 31일 마감',
      });
      assertCleanEditorialItem(accDec31!.items[0]!);
      expect(hubDec31!.items.map((item) => item.id)).toEqual(['tax-saving-accounts']);
    }

    // 6. 2027-01-01 00:00 KST -> all targets return null (auto-hidden)
    const jan1Midnight = new Date(TAX_SAVING_ACCOUNTS_EXPIRE_ISO);
    expect(getYearEndDeadlineItem('us-stock-tax', jan1Midnight)).toBeNull();
    expect(getYearEndDeadlineItem('tax-saving-accounts', jan1Midnight)).toBeNull();
    expect(getYearEndDeadlineState('us-stock-tax', jan1Midnight)).toBeNull();
    expect(getYearEndDeadlineState('tax-saving-accounts', jan1Midnight)).toBeNull();
    expect(getYearEndDeadlineState('hub', jan1Midnight)).toBeNull();
  });

  it('evaluates identically from UTC timestamps and safely returns null on invalid Date inputs', () => {
    // 2026-12-29T20:59:00Z === 2026-12-30T05:59:00+09:00
    expect(getYearEndDeadlineItem('us-stock-tax', new Date('2026-12-29T20:59:00Z'))?.dDayLabel).toBe(
      'D-Day',
    );
    // 2026-12-29T21:00:00Z === 2026-12-30T06:00:00+09:00
    expect(getYearEndDeadlineItem('us-stock-tax', new Date('2026-12-29T21:00:00Z'))).toBeNull();
    // 2026-12-31T14:59:59Z === 2026-12-31T23:59:59+09:00
    expect(
      getYearEndDeadlineItem('tax-saving-accounts', new Date('2026-12-31T14:59:59Z'))?.dDayLabel,
    ).toBe('D-Day');
    // 2026-12-31T15:00:00Z === 2027-01-01T00:00:00+09:00
    expect(getYearEndDeadlineState('hub', new Date('2026-12-31T15:00:00Z'))).toBeNull();

    const invalidDate = new Date(Number.NaN);
    expect(getYearEndDeadlineItem('us-stock-tax', invalidDate)).toBeNull();
    expect(getYearEndDeadlineItem('tax-saving-accounts', invalidDate)).toBeNull();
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

    // Zero client JS
    expect(stripSrc).not.toMatch(/<script\b/i);
    expect(stripSrc).not.toMatch(/\bclient:/);

    // Zero AI slop callout box or prohibited classes
    expect(stripSrc).not.toContain('backdrop-blur');
    expect(stripSrc).not.toContain('rounded-2xl');
    expect(stripSrc).not.toMatch(/border-l-\[3px\]|border-l-4/);
    expect(stripSrc).not.toMatch(/\bshadow-/);
    expect(stripSrc).not.toMatch(/\brounded-/);
    expect(stripSrc).not.toMatch(/\bbg-/);
    // Never use bare font-mono (only font-mono-num strictly on ASCII dDayLabel)
    expect(stripSrc).not.toMatch(/\bfont-mono(?!-num)\b/);
  });

  it('wires ToolYearEndDeadlineStrip across /tools, /tools/us-stock-tax, and /tools/tax-saving-accounts cleanly', () => {
    const hubSrc = fs.readFileSync(path.join(webSrcDir, 'pages', 'tools', 'index.astro'), 'utf-8');
    const usTaxSrc = fs.readFileSync(
      path.join(webSrcDir, 'pages', 'tools', 'us-stock-tax.astro'),
      'utf-8',
    );
    const accountsSrc = fs.readFileSync(
      path.join(webSrcDir, 'pages', 'tools', 'tax-saving-accounts.astro'),
      'utf-8',
    );

    // Hub page wiring: pure SSR, right below hub intro above calculator grid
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

    // Calculator pages wiring: compact={Boolean(socialLanding)} right above calculator while preserving ToolSocialLandingBanner
    for (const [label, src, target, calcTag] of [
      ['us-stock-tax.astro', usTaxSrc, 'us-stock-tax', '<UsStockTaxCalculator'],
      ['tax-saving-accounts.astro', accountsSrc, 'tax-saving-accounts', '<TaxSavingAccountsCalculator'],
    ] as const) {
      expect(src, `${label} import`).toContain(
        "import ToolYearEndDeadlineStrip from '../../components/tools/ToolYearEndDeadlineStrip.astro';",
      );
      const mountTag = `<ToolYearEndDeadlineStrip target="${target}" compact={Boolean(socialLanding)} />`;
      expect(src, `${label} mount`).toContain(mountTag);
      const bannerIdx = src.indexOf('<ToolSocialLandingBanner placement="top" context={socialLanding} />');
      const stripIdx = src.indexOf(mountTag);
      const calcIdx = src.indexOf(calcTag);
      expect(bannerIdx, `${label} preserves ToolSocialLandingBanner`).toBeGreaterThan(-1);
      expect(stripIdx, `${label} mounts deadline strip after social banner`).toBeGreaterThan(bannerIdx);
      expect(calcIdx, `${label} mounts deadline strip before calculator`).toBeGreaterThan(stripIdx);
      expect(src, `${label} SSR cache freshness`).toContain(
        'setPublicCacheHeaders(Astro.response.headers, { browserMaxAge: 0, edgeMaxAge: 300 });',
      );
      expect(src.split(/\r?\n/).length, `${label} line cap`).toBeLessThan(700);
    }
  });
});
