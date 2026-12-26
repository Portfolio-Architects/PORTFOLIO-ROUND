import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BASIC_DEDUCTION_PER_DEPENDENT_KRW,
  UNIVERSITY_TUITION_CAP_KRW,
} from '../src/lib/tools/dependent-1m-check.js';
import {
  DOMESTIC_WITHHOLDING_TOTAL_RATE,
  FINANCIAL_INCOME_THRESHOLD_KRW,
  NHIS_FINANCIAL_CLIFF_KRW,
  NHIS_RATE_2026,
} from '../src/lib/tools/dividend-tax.js';
import {
  EXISTING_ISA_GENERAL_TAX_FREE_KRW,
  EXISTING_ISA_LOW_INCOME_TAX_FREE_KRW,
  PRODUCTIVE_ISA_LIFETIME_CAP_KRW,
  YOUTH_ISA_DEDUCTION_MAX_KRW,
  YOUTH_ISA_SALARY_CAP_KRW,
} from '../src/lib/tools/productive-isa.js';
import {
  ISA_ANNUAL_LIMIT_KRW,
  ISA_EXCESS_TAX_RATE,
  PENSION_CREDIT_ANNUAL_LIMIT_KRW,
  SALARY_BRACKET_RULES,
} from '../src/lib/tools/tax-saving-accounts.js';
import { US_ETF_INDEX_SPECS } from '../src/lib/tools/us-etf-real-cost.js';
import {
  DEPENDENT_INCOME_LIMIT_KRW,
  US_STOCK_BASIC_DEDUCTION_KRW,
  US_STOCK_TAX_RATE,
} from '../src/lib/tools/us-stock-tax.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../../..');
const CARDS_DIR = path.join(ROOT_DIR, 'editorial', 'growth-reports', 'threads', 'cards');

const EVERGREEN_SLUGS = [
  '01-us-stock-tax-250m',
  '02-tax-saving-accounts-900m',
  '03-dividend-tax-nhis-cliff',
  '04-us-etf-real-cost-5',
  '05-productive-isa-2027',
  '06-dependent-1m-trap',
] as const;

const DEADLINE_SLUGS = [
  'deadline-us-stock-tax',
  'deadline-pension-irp',
  'deadline-dependent-1m',
  'deadline-dividend-20m',
] as const;

const JAN_SLUGS = [
  'jan-yearend-dependent-1m',
  'jan-isa-pension-reset',
  'jan-us-stock-may-filing',
  'jan-us-etf-cost-switch',
] as const;

const Q1_SLUGS = [
  'q1-may-filing-20m',
  'q1-salary-80m-combo',
  'q1-parents-senior-100m',
  'q1-dividend-25m-isa',
] as const;

const EXPECTED_SLUGS = [...EVERGREEN_SLUGS, ...DEADLINE_SLUGS, ...JAN_SLUGS, ...Q1_SLUGS] as const;

interface ThreadsCardSpec {
  readonly slug: string;
  readonly toolPath: string;
  readonly title: string;
  readonly subtitle: string;
  readonly headers: readonly string[];
  readonly columnWidths: readonly number[];
  readonly highlightRowIndex: number;
  readonly rows: readonly (readonly string[])[];
  readonly takeaways: readonly string[];
  readonly source: string;
}

interface SpecsModule {
  EVERGREEN_THREADS_CARD_SLUGS: readonly string[];
  DEADLINE_THREADS_CARD_SLUGS: readonly string[];
  JAN_THREADS_CARD_SLUGS: readonly string[];
  Q1_THREADS_CARD_SLUGS: readonly string[];
  EXPECTED_THREADS_CARD_SLUGS: readonly string[];
  THREADS_CARD_SPECS: readonly ThreadsCardSpec[];
}

interface GeneratorModule {
  CARD_RATIOS: Record<'4:3' | '4:5', { width: number; height: number; suffix: string }>;
  CARD_WATERMARK: string;
  OUTPUT_DIR: string;
  escapeHtml: (value: unknown) => string;
  getCardFilename: (slug: string, ratioKey: string) => string;
  parseCliArgs: (argv: string[]) => { ratio: string; only: string | null };
  selectCardSpecs: (specs: readonly ThreadsCardSpec[], only: string | null) => readonly ThreadsCardSpec[];
  renderCardHtml: (spec: ThreadsCardSpec, ratioKey: string) => string;
}

async function loadModules(): Promise<{ specsMod: SpecsModule; genMod: GeneratorModule }> {
  const [specsMod, genMod] = (await Promise.all([
    import('../../../scripts/threads-card-specs.mjs'),
    import('../../../scripts/generate-threads-cards.mjs'),
  ])) as [SpecsModule, GeneratorModule];
  return { specsMod, genMod };
}

const FORBIDDEN_AI_CLICHES = [
  '촉발',
  '역설적',
  '부각',
  '심화',
  '협상력 제고',
  '수급 상황',
  '희비가 엇갈린다',
  '표정은 다르다',
  '최저치를 갈아치웠다',
  '공식이 깨졌다',
  '신호탄',
  '판도가 바뀌었다',
  '게임의 룰',
  '결국',
  '요컨대',
  '정리하자면',
  '무엇보다',
  '짚어본다',
  '살펴본다',
  '알아본다',
  '진짜 다른 점',
  '정말 중요한',
] as const;

const FORBIDDEN_TITLE_ENDINGS = /(?:구조|의미|정리|현황|배경|전망)$/;
const DECORATIVE_TITLE_PUNCTUATION = /[—:·]/;
const SINGLE_QUOTE_EMPHASIS = /'[^']{1,24}'/;
const URL_IN_COPY_PATTERN = /(?:https?:\/\/|roundfolio\.net|www\.)/i;
const PERSONAL_HANDLE_PATTERN = /(?:^|[\s(])@[a-z0-9_.]{2,}/i;
const UNVERIFIED_BROKER_MINUTES_RE = /(?:(?:0?9|1[567]):[0-5]\d|오전\s*9시\s*(?:30|40|50)분|오후\s*[45]시\s*(?:30|50)분)/;

describe('Threads infographic card specs (AGENTS.md + privacy + live calculator parity)', () => {
  it('defines all 18 specs (6 evergreen + 4 deadline + 4 jan + 4 q1) matching exact slugs and balanced table structure', async () => {
    const { specsMod } = await loadModules();
    expect(specsMod.EVERGREEN_THREADS_CARD_SLUGS).toEqual([...EVERGREEN_SLUGS]);
    expect(specsMod.DEADLINE_THREADS_CARD_SLUGS).toEqual([...DEADLINE_SLUGS]);
    expect(specsMod.JAN_THREADS_CARD_SLUGS).toEqual([...JAN_SLUGS]);
    expect(specsMod.Q1_THREADS_CARD_SLUGS).toEqual([...Q1_SLUGS]);
    expect(specsMod.EXPECTED_THREADS_CARD_SLUGS).toEqual([...EXPECTED_SLUGS]);
    expect(specsMod.THREADS_CARD_SPECS).toHaveLength(18);
    expect(specsMod.THREADS_CARD_SPECS.map((s) => s.slug)).toEqual([...EXPECTED_SLUGS]);

    for (const spec of specsMod.THREADS_CARD_SPECS) {
      expect(spec.toolPath.startsWith('/tools/'), spec.slug).toBe(true);
      expect(spec.headers.length, spec.slug).toBe(4);
      expect(spec.columnWidths.length, spec.slug).toBe(spec.headers.length);
      expect(
        spec.columnWidths.reduce((sum, w) => sum + w, 0),
        `${spec.slug} columnWidths sum`,
      ).toBe(100);
      expect(spec.rows.length, spec.slug).toBeGreaterThanOrEqual(4);
      expect(spec.highlightRowIndex, spec.slug).toBeGreaterThanOrEqual(0);
      expect(spec.highlightRowIndex, spec.slug).toBeLessThan(spec.rows.length);
      for (const row of spec.rows) {
        expect(row.length, `${spec.slug} row col count`).toBe(spec.headers.length);
        for (const cell of row) {
          expect(cell.trim().length, `${spec.slug} non-empty cell`).toBeGreaterThan(0);
        }
      }
      expect(spec.takeaways.length, `${spec.slug} takeaways`).toBe(2);
      expect(spec.source.trim().length, `${spec.slug} source`).toBeGreaterThan(8);
    }
  });

  it('enforces AGENTS.md Korean writing rules, zero raw markdown, zero unverified broker minutes, and strict privacy', async () => {
    const { specsMod } = await loadModules();

    for (const spec of specsMod.THREADS_CARD_SPECS) {
      for (const field of [spec.title, spec.subtitle, ...spec.headers]) {
        expect(DECORATIVE_TITLE_PUNCTUATION.test(field), `${spec.slug} no —/:/· in "${field}"`).toBe(
          false,
        );
        expect(SINGLE_QUOTE_EMPHASIS.test(field), `${spec.slug} no single-quote emphasis in "${field}"`).toBe(
          false,
        );
      }

      expect(FORBIDDEN_TITLE_ENDINGS.test(spec.title), `${spec.slug} title ending`).toBe(false);
      expect(URL_IN_COPY_PATTERN.test(spec.title), `${spec.slug} no URL in title`).toBe(false);
      expect(URL_IN_COPY_PATTERN.test(spec.subtitle), `${spec.slug} no URL in subtitle`).toBe(false);

      const allText = [
        spec.title,
        spec.subtitle,
        ...spec.headers,
        ...spec.rows.flat(),
        ...spec.takeaways,
        spec.source,
      ].join('\n');

      expect(allText.includes('**'), `${spec.slug} zero raw markdown **`).toBe(false);
      expect(PERSONAL_HANDLE_PATTERN.test(allText), `${spec.slug} zero personal @handles`).toBe(
        false,
      );
      expect(
        /(?:threads\.(?:net|com)\/@|instagram\.com\/|x\.com\/)/i.test(allText),
        `${spec.slug} zero personal social profile URLs`,
      ).toBe(false);
      if (
        spec.slug.startsWith('deadline-') ||
        spec.slug.startsWith('jan-') ||
        spec.slug.startsWith('q1-')
      ) {
        expect(
          UNVERIFIED_BROKER_MINUTES_RE.test(allText),
          `${spec.slug} zero hardcoded unverified broker cutoff minutes`,
        ).toBe(false);
      }

      for (const cliche of FORBIDDEN_AI_CLICHES) {
        expect(allText.includes(cliche), `${spec.slug} must not contain "${cliche}"`).toBe(false);
      }
    }
  });

  it('keeps tax thresholds and ETF real cost numbers 100% aligned with apps/web/src/lib/tools/', async () => {
    const { specsMod } = await loadModules();
    const bySlug = new Map(specsMod.THREADS_CARD_SPECS.map((s) => [s.slug, s]));

    // 1. US Stock Tax (250만원 deduction, 22% rate)
    expect(US_STOCK_BASIC_DEDUCTION_KRW).toBe(2_500_000);
    expect(US_STOCK_TAX_RATE).toBe(0.22);
    const c1 = JSON.stringify(bySlug.get('01-us-stock-tax-250m'));
    expect(c1).toContain('250만 원');
    expect(c1).toContain('22%');
    expect(c1).toContain('55만 원');
    expect(c1).toContain('165만 원');

    // 2. Tax Saving Accounts (900만 pension cap, 16.5%/13.2%, ISA 2,000만)
    expect(PENSION_CREDIT_ANNUAL_LIMIT_KRW).toBe(9_000_000);
    expect(ISA_ANNUAL_LIMIT_KRW).toBe(20_000_000);
    expect(ISA_EXCESS_TAX_RATE).toBe(0.099);
    expect(SALARY_BRACKET_RULES.under_50m.pensionCreditRate).toBe(0.165);
    expect(SALARY_BRACKET_RULES.over_55m.pensionCreditRate).toBe(0.132);
    const c2 = JSON.stringify(bySlug.get('02-tax-saving-accounts-900m'));
    expect(c2).toContain('600만 원');
    expect(c2).toContain('900만 원');
    expect(c2).toContain('16.5%');
    expect(c2).toContain('13.2%');
    expect(c2).toContain('148.5만 원');
    expect(c2).toContain('2,000만 원');

    // 3. Dividend Tax & NHIS Cliff (1,000만 / 2,000만 / 15.4% / 7.19%)
    expect(NHIS_FINANCIAL_CLIFF_KRW).toBe(10_000_000);
    expect(FINANCIAL_INCOME_THRESHOLD_KRW).toBe(20_000_000);
    expect(DOMESTIC_WITHHOLDING_TOTAL_RATE).toBe(0.154);
    expect(NHIS_RATE_2026).toBe(0.0719);
    const c3 = JSON.stringify(bySlug.get('03-dividend-tax-nhis-cliff'));
    expect(c3).toContain('15.4%');
    expect(c3).toContain('1,000만');
    expect(c3).toContain('2,000만');
    expect(c3).toContain('7.19%');

    // 4. US ETF Real Cost (live KOFIA figures from us-etf-real-cost.ts)
    const aceSp500 = US_ETF_INDEX_SPECS.sp500.products.find((p) => p.providerId === 'ace');
    const tigerSp500 = US_ETF_INDEX_SPECS.sp500.products.find((p) => p.providerId === 'tiger');
    const kodexSp500 = US_ETF_INDEX_SPECS.sp500.products.find((p) => p.providerId === 'kodex');
    const aceNasdaq = US_ETF_INDEX_SPECS.nasdaq100.products.find((p) => p.providerId === 'ace');
    expect(aceSp500?.surfaceTerPct).toBe(0.0047);
    expect(aceSp500?.realCostPct).toBe(0.085);
    expect(tigerSp500?.realCostPct).toBe(0.095);
    expect(kodexSp500?.realCostPct).toBe(0.108);
    expect(aceNasdaq?.realCostPct).toBe(0.127);
    expect(US_ETF_INDEX_SPECS.sp500.directTerPct).toBe(0.03);
    expect(US_ETF_INDEX_SPECS.nasdaq100.directTerPct).toBe(0.2);
    const c4 = JSON.stringify(bySlug.get('04-us-etf-real-cost-5'));
    expect(c4).toContain('0.0047%');
    expect(c4).toContain('0.085%');
    expect(c4).toContain('0.095%');
    expect(c4).toContain('0.108%');
    expect(c4).toContain('0.127%');
    expect(c4).toContain('VOO');
    expect(c4).toContain('QQQ');

    // 5. ISA & 2027 Productive Finance ISA
    expect(EXISTING_ISA_GENERAL_TAX_FREE_KRW).toBe(2_000_000);
    expect(EXISTING_ISA_LOW_INCOME_TAX_FREE_KRW).toBe(4_000_000);
    expect(PRODUCTIVE_ISA_LIFETIME_CAP_KRW).toBe(200_000_000);
    expect(YOUTH_ISA_SALARY_CAP_KRW).toBe(75_000_000);
    expect(YOUTH_ISA_DEDUCTION_MAX_KRW).toBe(2_000_000);
    const c5 = JSON.stringify(bySlug.get('05-productive-isa-2027'));
    expect(c5).toContain('200만 비과세');
    expect(c5).toContain('400만 비과세');
    expect(c5).toContain('9.9%');
    expect(c5).toContain('15.4%');
    expect(c5).toContain('7,500만');

    // 6. Dependent 1M Trap
    expect(DEPENDENT_INCOME_LIMIT_KRW).toBe(1_000_000);
    expect(BASIC_DEDUCTION_PER_DEPENDENT_KRW).toBe(1_500_000);
    expect(UNIVERSITY_TUITION_CAP_KRW).toBe(9_000_000);
    const c6 = JSON.stringify(bySlug.get('06-dependent-1m-trap'));
    expect(c6).toContain('100만 원');
    expect(c6).toContain('500만');
    expect(c6).toContain('150만');
    expect(c6).toContain('900만');

    // 7~10. Year-End Deadline Cards (4 specs)
    const d1 = JSON.stringify(bySlug.get('deadline-us-stock-tax'));
    expect(d1).toContain('12월 30일 오전 6시');
    expect(d1).toContain('500만');
    expect(d1).toContain('250만');
    expect(d1).toContain('55만');
    expect(d1).toContain('0원');
    expect(d1).toContain('애프터마켓');
    expect(d1).toContain('증권사 공지');

    const d2 = JSON.stringify(bySlug.get('deadline-pension-irp'));
    expect(d2).toContain('12월 31일');
    expect(d2).toContain('600만');
    expect(d2).toContain('900만');
    expect(d2).toContain('5,500만');
    expect(d2).toContain('16.5%');
    expect(d2).toContain('148.5만');
    expect(d2).toContain('13.2%');
    expect(d2).toContain('118.8만');

    const d3 = JSON.stringify(bySlug.get('deadline-dependent-1m'));
    expect(d3).toContain('100만 원');
    expect(d3).toContain('150만');
    expect(d3).toContain('250만');
    expect(d3).toContain('64.6만');
    expect(d3).toContain('900만');

    const d4 = JSON.stringify(bySlug.get('deadline-dividend-20m'));
    expect(d4).toContain('2,000만');
    expect(d4).toContain('1,000만');
    expect(d4).toContain('8.13%');
    expect(d4).toContain('7.19%');
    expect(d4).toContain('ISA');
    expect(d4).toContain('9.9%');
    expect(d4).toContain('배당락');

    // 11~14. January 2027 New-Year Reset / 연말정산 간소화 Cards (4 specs)
    const j1 = JSON.stringify(bySlug.get('jan-yearend-dependent-1m'));
    expect(j1).toContain('1월 15일');
    expect(j1).toContain('100만 원');
    expect(j1).toContain('150만');
    expect(j1).toContain('64.6만');
    expect(j1).toContain('900만');

    const j2 = JSON.stringify(bySlug.get('jan-isa-pension-reset'));
    expect(j2).toContain('600만 원');
    expect(j2).toContain('900만 원');
    expect(j2).toContain('2,000만 원');
    expect(j2).toContain('16.5%');
    expect(j2).toContain('148.5만');
    expect(j2).toContain('13.2%');
    expect(j2).toContain('118.8만');

    const j3 = JSON.stringify(bySlug.get('jan-us-stock-may-filing'));
    expect(j3).toContain('250만 원');
    expect(j3).toContain('22%');
    expect(j3).toContain('55만 원');
    expect(j3).toContain('165만 원');
    expect(j3).toContain('605만 원');
    expect(j3).toContain('5월 31일');

    const j4 = JSON.stringify(bySlug.get('jan-us-etf-cost-switch'));
    expect(j4).toContain('0.085%');
    expect(j4).toContain('0.095%');
    expect(j4).toContain('0.108%');
    expect(j4).toContain('0.127%');
    expect(j4).toContain('0.185%');
    expect(j4).toContain('15.4%');

    // 15~18. Q1 2027 Scenario Pack Cards (4 specs matching Cycle 8 live scenarios)
    const q1 = JSON.stringify(bySlug.get('q1-may-filing-20m'));
    expect(q1).toContain('385만 원');
    expect(q1).toContain('77만 원');
    expect(q1).toContain('426만 410원');
    expect(q1).toContain('492만 9,155원');
    expect(q1).toContain('0.022%');

    const q2 = JSON.stringify(bySlug.get('q1-salary-80m-combo'));
    expect(q2).toContain('8,000만 원');
    expect(q2).toContain('13.2%');
    expect(q2).toContain('118만 8,000원');
    expect(q2).toContain('5억 5,555만 원');
    expect(q2).toContain('6,655만 원');

    const q3 = JSON.stringify(bySlug.get('q1-parents-senior-100m'));
    expect(q3).toContain('만 70세');
    expect(q3).toContain('150만');
    expect(q3).toContain('100만');
    expect(q3).toContain('250만 원');
    expect(q3).toContain('66만 원');
    expect(q3).toContain('52만 8,000원');

    const q4 = JSON.stringify(bySlug.get('q1-dividend-25m-isa'));
    expect(q4).toContain('2,500만 원');
    expect(q4).toContain('1,200만 원');
    expect(q4).toContain('430만 2,562원');
    expect(q4).toContain('294만 원');
    expect(q4).toContain('136만 2,562원');
  });
});

describe('Threads card generator CLI helpers and HTML template', () => {
  it('parses --ratio and --only CLI flags, selects slug groups cleanly, and rejects malformed values', async () => {
    const { specsMod, genMod } = await loadModules();
    expect(genMod.parseCliArgs([])).toEqual({ ratio: 'all', only: null });
    expect(genMod.parseCliArgs(['--ratio', '4:3'])).toEqual({ ratio: '4:3', only: null });
    expect(genMod.parseCliArgs(['--ratio=4:5', '--only=01-us-stock-tax-250m'])).toEqual({
      ratio: '4:5',
      only: '01-us-stock-tax-250m',
    });
    expect(genMod.parseCliArgs(['--only', 'deadline'])).toEqual({
      ratio: 'all',
      only: 'deadline',
    });
    expect(genMod.parseCliArgs(['--only', 'jan'])).toEqual({
      ratio: 'all',
      only: 'jan',
    });
    expect(genMod.parseCliArgs(['--only', 'q1'])).toEqual({
      ratio: 'all',
      only: 'q1',
    });
    expect(() => genMod.parseCliArgs(['--ratio', '16:9'])).toThrow(/Invalid --ratio/);
    expect(() => genMod.parseCliArgs(['--ratio'])).toThrow(/Missing value/);
    expect(() => genMod.parseCliArgs(['--only'])).toThrow(/Missing value/);
    expect(() => genMod.parseCliArgs(['--unknown'])).toThrow(/Unknown CLI argument/);

    expect(genMod.selectCardSpecs(specsMod.THREADS_CARD_SPECS, null)).toHaveLength(18);
    expect(genMod.selectCardSpecs(specsMod.THREADS_CARD_SPECS, 'deadline').map((s) => s.slug)).toEqual([
      ...DEADLINE_SLUGS,
    ]);
    expect(genMod.selectCardSpecs(specsMod.THREADS_CARD_SPECS, 'jan').map((s) => s.slug)).toEqual([
      ...JAN_SLUGS,
    ]);
    expect(genMod.selectCardSpecs(specsMod.THREADS_CARD_SPECS, 'q1').map((s) => s.slug)).toEqual([
      ...Q1_SLUGS,
    ]);
    expect(genMod.selectCardSpecs(specsMod.THREADS_CARD_SPECS, 'evergreen').map((s) => s.slug)).toEqual([
      ...EVERGREEN_SLUGS,
    ]);
    expect(
      genMod
        .selectCardSpecs(specsMod.THREADS_CARD_SPECS, 'deadline-us-stock-tax,q1-may-filing-20m')
        .map((s) => s.slug),
    ).toEqual(['deadline-us-stock-tax', 'q1-may-filing-20m']);
  });

  it('renders warm-stone editorial HTML cleanly for all 18 specs in both 4:3 and 4:5 ratios', async () => {
    const { specsMod, genMod } = await loadModules();

    for (const spec of specsMod.THREADS_CARD_SPECS) {
      const html43 = genMod.renderCardHtml(spec, '4:3');
      const html45 = genMod.renderCardHtml(spec, '4:5');

      for (const html of [html43, html45]) {
        expect(html, spec.slug).toContain('#F7F5EE');
        expect(html, spec.slug).toContain('#1F1D1A');
        expect(html, spec.slug).toContain('#EFECE3');
        expect(html, spec.slug).toContain('#FDF1EE');
        expect(html, spec.slug).toContain('#D9553B');
        expect(html, spec.slug).toContain('roundfolio.net');
        expect(html, spec.slug).toContain('Noto Sans CJK KR');
        expect(html, spec.slug).not.toContain('backdrop-blur');
        expect(html, spec.slug).not.toContain('border-l-[3px]');
        expect(html, spec.slug).not.toContain('**');
        expect(PERSONAL_HANDLE_PATTERN.test(html), spec.slug).toBe(false);
      }

      expect(html43, spec.slug).toContain('width: 1200px');
      expect(html43, spec.slug).toContain('height: 900px');
      expect(html43, spec.slug).not.toContain('<div class="takeaway-strip">');

      expect(html45, spec.slug).toContain('width: 1080px');
      expect(html45, spec.slug).toContain('height: 1350px');
      expect(html45, spec.slug).toContain('<div class="takeaway-strip">');
      expect(html45, spec.slug).toContain(genMod.escapeHtml(spec.takeaways[0]!));
    }

    expect(genMod.escapeHtml(`<script>"a&b'</script>`)).toBe(
      '&lt;script&gt;&quot;a&amp;b&#39;&lt;/script&gt;',
    );
  });
});

describe('Generated Threads infographic PNG assets on disk', () => {
  it('validates all 12 evergreen PNG files and validates deadline (8), jan (8), and q1 (8) PNG files once rendered', async () => {
    const { genMod } = await loadModules();
    const verifyPng = async (filename: string, width: number, height: number): Promise<void> => {
      const fullPath = path.join(CARDS_DIR, filename);
      const buf = await fs.readFile(fullPath);

      expect(buf.length, `${filename} file size > 15 KB`).toBeGreaterThan(15 * 1024);
      expect(buf.subarray(0, 8).toString('hex'), `${filename} PNG magic bytes`).toBe(
        '89504e470d0a1a0a',
      );
      expect(buf.subarray(12, 16).toString('ascii'), `${filename} IHDR chunk`).toBe('IHDR');
      expect(buf.readUInt32BE(16), `${filename} width`).toBe(width);
      expect(buf.readUInt32BE(20), `${filename} height`).toBe(height);
    };
    const buildFiles = (slugs: readonly string[]) =>
      slugs.flatMap((slug) => [
        { filename: genMod.getCardFilename(slug, '4:3'), width: 1200, height: 900 },
        { filename: genMod.getCardFilename(slug, '4:5'), width: 1080, height: 1350 },
      ]);

    const evergreenFiles = buildFiles(EVERGREEN_SLUGS);
    expect(evergreenFiles).toHaveLength(12);
    for (const f of evergreenFiles) {
      await verifyPng(f.filename, f.width, f.height);
    }

    const dirFiles = await fs.readdir(CARDS_DIR);
    for (const [prefix, slugs] of [
      ['deadline-', DEADLINE_SLUGS],
      ['jan-', JAN_SLUGS],
      ['q1-', Q1_SLUGS],
    ] as const) {
      const files = buildFiles(slugs);
      expect(files).toHaveLength(8);
      if (dirFiles.some((f) => f.startsWith(prefix) && f.endsWith('.png'))) {
        for (const f of files) {
          await verifyPng(f.filename, f.width, f.height);
        }
      }
    }
  });
});
