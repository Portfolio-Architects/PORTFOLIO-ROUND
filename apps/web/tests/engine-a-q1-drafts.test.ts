import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  IngestEditorialDraftRequestSchema,
  type IngestEditorialDraftRequest,
} from '@second-order/shared';
import { validateEditorialDraft } from '../../../scripts/growth-rsi/draft-validator.js';
import { ingestEditorialDraftIntoD1 } from '../src/lib/editorial-draft-ingest.js';
import {
  evaluateEngineAAutoPublishGate,
  isApprovedOfficialSourceUrl,
  type ExistingPublishedBriefingRef,
} from '../src/lib/engine-a-publish-gate.js';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';
import { fetchBriefingBySlug, fetchPublishedBriefingBySlug } from '../src/lib/queries/details.js';
import { classifyToolFaqBucket, type ToolFaqBucketId } from '../src/lib/seo/internal-links.js';
import {
  BASIC_DEDUCTION_PER_DEPENDENT_KRW,
  calculateDependent1mCheck,
  UNIVERSITY_TUITION_CAP_KRW,
} from '../src/lib/tools/dependent-1m-check.js';
import {
  calculateDividendTax,
  calculateProgressiveIncomeTax,
  DOMESTIC_WITHHOLDING_NATIONAL_RATE,
  EFFECTIVE_NHIS_RATE_2026,
  LTC_RATIO_OF_NHIS_2026,
  NHIS_RATE_2026,
  US_DIVIDEND_WITHHOLDING_RATE,
} from '../src/lib/tools/dividend-tax.js';
import { calculateProductiveIsa } from '../src/lib/tools/productive-isa.js';
import { simulateTaxSavingAccounts } from '../src/lib/tools/tax-saving-accounts.js';
import { calculateUsEtfRealCost, US_ETF_INDEX_SPECS } from '../src/lib/tools/us-etf-real-cost.js';
import { calculateSimpleUsStockTax } from '../src/lib/tools/us-stock-tax.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');
const DRAFTS_DIR = path.join(REPO_ROOT, 'editorial', 'growth-reports', 'drafts');
const AS_OF_NOW = '2026-12-26';

interface Q1DraftSpec {
  slug: string;
  filename: string;
  expectedMarketScope: 'KR' | 'US_KR';
  expectedCanonicalKey: string;
  expectedPrimaryHub: string;
  expectedFaqBucket: ToolFaqBucketId;
  requiredLinks: readonly string[];
  requireVerificationDeck?: boolean;
}

const Q1_ENGINE_A_DRAFTS: readonly Q1DraftSpec[] = [
  {
    slug: 'isa-maturity-pension-transfer-300m-tax-credit-2026',
    filename: 'isa-maturity-pension-transfer-300m-tax-credit-2026.json',
    expectedMarketScope: 'KR',
    expectedCanonicalKey: 'isa-maturity-pension-transfer-300m-2026',
    expectedPrimaryHub: '/tools/tax-saving-accounts',
    expectedFaqBucket: 'tax-saving-accounts',
    requiredLinks: [
      '/tools/tax-saving-accounts',
      '/tools/productive-isa',
      '/tools/us-etf-real-cost',
    ],
  },
  {
    slug: 'us-stock-tax-loss-harvesting-rebuy-250m-rule',
    filename: 'us-stock-tax-loss-harvesting-rebuy-250m-rule.json',
    expectedMarketScope: 'US_KR',
    expectedCanonicalKey: 'us-stock-tax-loss-harvesting-rebuy-250m',
    expectedPrimaryHub: '/tools/us-stock-tax',
    expectedFaqBucket: 'us-stock-tax',
    requiredLinks: [
      '/tools/us-stock-tax',
      '/tools/dependent-1m-check',
      '/tools/scenarios/us-stock-tax-gain-10m',
      '/tools/scenarios/us-stock-tax-fifo-vs-moving-average',
    ],
  },
  {
    slug: 'korea-listed-us-etf-vs-direct-us-stock-tax-breakeven',
    filename: 'korea-listed-us-etf-vs-direct-us-stock-tax-breakeven.json',
    expectedMarketScope: 'US_KR',
    expectedCanonicalKey: 'korea-listed-us-etf-vs-direct-us-stock-tax-breakeven',
    expectedPrimaryHub: '/tools/us-etf-real-cost',
    expectedFaqBucket: 'tax-saving-accounts',
    requiredLinks: [
      '/tools/us-etf-real-cost',
      '/tools/us-stock-tax',
      '/tools/tax-saving-accounts',
      '/tools/scenarios/us-etf-sp500-real-cost-5-providers',
    ],
    requireVerificationDeck: true,
  },
  {
    slug: 'employee-dividend-20m-nhis-extra-premium-isa-split',
    filename: 'employee-dividend-20m-nhis-extra-premium-isa-split.json',
    expectedMarketScope: 'KR',
    expectedCanonicalKey: 'employee-dividend-20m-nhis-extra-premium-isa-split',
    expectedPrimaryHub: '/tools/dividend-tax',
    expectedFaqBucket: 'dividend-retirement',
    requiredLinks: [
      '/tools/dividend-tax',
      '/tools/productive-isa',
      '/tools/scenarios/dividend-tax-22m-employee-comprehensive',
      '/tools/scenarios/productive-isa-us-etf-investor-split',
    ],
    requireVerificationDeck: true,
  },
  {
    slug: 'isa-3year-lockup-principal-withdrawal-maturity-guide',
    filename: 'isa-3year-lockup-principal-withdrawal-maturity-guide.json',
    expectedMarketScope: 'KR',
    expectedCanonicalKey: 'isa-3year-lockup-principal-withdrawal-maturity',
    expectedPrimaryHub: '/tools/tax-saving-accounts',
    expectedFaqBucket: 'tax-saving-accounts',
    requiredLinks: [
      '/tools/tax-saving-accounts',
      '/tools/productive-isa',
      '/tools/us-etf-real-cost',
      '/tools/scenarios/productive-isa-youth-dual-account',
    ],
    requireVerificationDeck: true,
  },
  {
    slug: 'year-end-tax-dependent-1m-mistake-amended-return-guide',
    filename: 'year-end-tax-dependent-1m-mistake-amended-return-guide.json',
    expectedMarketScope: 'KR',
    expectedCanonicalKey: 'year-end-tax-dependent-1m-mistake-amended-return',
    expectedPrimaryHub: '/tools/dependent-1m-check',
    expectedFaqBucket: 'us-stock-tax',
    requiredLinks: [
      '/tools/dependent-1m-check',
      '/tools/us-stock-tax',
      '/tools/scenarios/dependent-1m-child-180m-trap',
    ],
    requireVerificationDeck: true,
  },
  {
    slug: 'us-dividend-15pct-withholding-foreign-tax-credit-may-filing',
    filename: 'us-dividend-15pct-withholding-foreign-tax-credit-may-filing.json',
    expectedMarketScope: 'US_KR',
    expectedCanonicalKey: 'us-dividend-15pct-withholding-foreign-tax-credit-may',
    expectedPrimaryHub: '/tools/dividend-tax',
    expectedFaqBucket: 'dividend-retirement',
    requiredLinks: [
      '/tools/dividend-tax',
      '/tools/us-etf-real-cost',
      '/tools/scenarios/dividend-tax-22m-employee-comprehensive',
    ],
    requireVerificationDeck: true,
  },
];

function readDraftJson(filename: string): Record<string, unknown> {
  const fullPath = path.join(DRAFTS_DIR, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as Record<string, unknown>;
}

function loadParsedDraft(filename: string): IngestEditorialDraftRequest {
  return IngestEditorialDraftRequestSchema.parse(readDraftJson(filename));
}

function formatMan(krw: number): string {
  const man = Math.round(krw / 10_000);
  if (man >= 10_000) {
    const eok = Math.floor(man / 10_000);
    const rem = man % 10_000;
    return rem > 0 ? `${eok}억 ${rem.toLocaleString('ko-KR')}만 원` : `${eok}억 원`;
  }
  return `${man.toLocaleString('ko-KR')}만 원`;
}

function formatWon(krw: number): string {
  const rounded = Math.round(krw);
  if (rounded === 0) return '0원';
  const man = Math.floor(rounded / 10_000);
  const rem = rounded % 10_000;
  if (man === 0) return `${rem.toLocaleString('ko-KR')}원`;
  if (rem === 0) return `${man.toLocaleString('ko-KR')}만 원`;
  return `${man.toLocaleString('ko-KR')}만 ${rem.toLocaleString('ko-KR')}원`;
}

function loadAllDraftComparisonRefs(): ExistingPublishedBriefingRef[] {
  const files = fs.readdirSync(DRAFTS_DIR).filter((name) => name.endsWith('.json')).sort();
  return files.map((name) => {
    const parsed = loadParsedDraft(name);
    return {
      slug: parsed.slug,
      title: parsed.title,
      bodyMarkdown: parsed.bodyMarkdown,
      canonicalKey: parsed.canonicalKey || null,
    };
  });
}

describe('Q1 Engine A (tools_faq) evergreen draft verification', () => {
  it('parses all Q1 drafts cleanly against IngestEditorialDraftRequestSchema with 1st-party official sources', () => {
    const seenCanonicalKeys = new Set<string>();

    for (const spec of Q1_ENGINE_A_DRAFTS) {
      const raw = readDraftJson(spec.filename);
      const parsed = IngestEditorialDraftRequestSchema.safeParse(raw);
      expect(parsed.success, `${spec.slug}: schema parse failed`).toBe(true);
      if (!parsed.success) continue;

      const data = parsed.data;
      expect(data.slug).toBe(spec.slug);
      expect(data.editorialTrack).toBe('tools_faq');
      expect(data.sectorCode).toBe('other');
      expect(data.marketScope).toBe(spec.expectedMarketScope);
      expect(data.asOfDate).toBe(AS_OF_NOW);
      expect(data.sourcePublishedAt).toBe(AS_OF_NOW);
      expect(data.canonicalKey).toBe(spec.expectedCanonicalKey);
      expect(seenCanonicalKeys.has(data.canonicalKey)).toBe(false);
      seenCanonicalKeys.add(data.canonicalKey);

      expect(isApprovedOfficialSourceUrl(data.sourceUrl)).toBe(true);
      expect(data.officialSources.length).toBeGreaterThanOrEqual(2);
      for (const src of data.officialSources) {
        expect(isApprovedOfficialSourceUrl(src.url), `${spec.slug}: unapproved URL ${src.url}`).toBe(
          true,
        );
      }
      expect(data.checkpoints.length).toBeGreaterThanOrEqual(3);

      // Guard against accidental personal SNS handles anywhere in raw JSON
      const serialized = JSON.stringify(raw);
      expect(serialized).not.toMatch(/(?:threads\.net|instagram\.com|x\.com|twitter\.com)\/@/i);

      if (spec.requireVerificationDeck) {
        expect(data.baseScenario.length).toBeGreaterThanOrEqual(40);
        expect(data.counterScenario.length).toBeGreaterThanOrEqual(40);
        expect(data.biasNote.length).toBeGreaterThanOrEqual(40);
      }
    }
  });

  it('passes validateEditorialDraft with zero style violations, 2+ tables, 1+ chart, and clean markdown links', () => {
    for (const spec of Q1_ENGINE_A_DRAFTS) {
      const raw = readDraftJson(spec.filename);
      const parsed = IngestEditorialDraftRequestSchema.parse(raw);
      const report = validateEditorialDraft(raw);

      expect(report.issues, `${spec.slug}: unexpected validation issues`).toEqual([]);
      expect(report.ok).toBe(true);
      expect(report.highSeverityStyleCount).toBe(0);
      expect(report.stylePenalty).toBe(0);
      expect(report.readableCharCount).toBeGreaterThanOrEqual(2000);
      expect(report.readableCharCount).toBeLessThanOrEqual(2600);
      expect(report.tableCount).toBeGreaterThanOrEqual(2);
      expect(report.chartCount).toBeGreaterThanOrEqual(1);
      expect(report.matchedHubs).toContain(spec.expectedPrimaryHub);

      // Verify contextual links to primary calculator hub & companion hubs/scenarios
      for (const href of spec.requiredLinks) {
        expect(parsed.bodyMarkdown, `${spec.slug}: missing link ${href}`).toContain(`](${href})`);
      }

      // Guard against CommonMark right-flanking hazards: `)**[가-힣]` or `%**[가-힣]`
      expect(parsed.bodyMarkdown).not.toMatch(/[)%](\*\*)[가-힣]/);

      // Confirm safe HTML rendering produces valid SVG/chart output without fallback or raw leaks
      const rendered = renderSafeMarkdown(parsed.bodyMarkdown);
      expect(rendered.html).not.toContain('data-editorial-chart="fallback"');
      expect(rendered.html).toContain('editorial-chart');

      // Confirm deterministic FAQ bucket routing on /tools
      const bucket = classifyToolFaqBucket({
        slug: parsed.slug,
        title: parsed.title,
        summary: parsed.summary,
        bodyMarkdown: parsed.bodyMarkdown,
        sectorCode: parsed.sectorCode,
        editorialTrack: parsed.editorialTrack,
        marketScope: parsed.marketScope,
        publishedAt: AS_OF_NOW,
      });
      expect(bucket).toBe(spec.expectedFaqBucket);
    }
  });

  it('passes evaluateEngineAAutoPublishGate against all existing drafts and seeded published briefings', async () => {
    const db = createSeededTestD1();
    try {
      const seededRows = await db
        .prepare("SELECT slug, title, body_markdown FROM briefings WHERE status = 'published'")
        .all<{ slug: string; title: string; body_markdown: string }>();

      const seededRefs: ExistingPublishedBriefingRef[] = (seededRows.results ?? []).map((row) => ({
        slug: row.slug,
        title: row.title ?? '',
        bodyMarkdown: row.body_markdown ?? '',
        canonicalKey: null,
      }));
      const allDraftRefs = loadAllDraftComparisonRefs();
      const combinedRefs = [...seededRefs, ...allDraftRefs];

      for (const spec of Q1_ENGINE_A_DRAFTS) {
        const draft = loadParsedDraft(spec.filename);
        const gate = evaluateEngineAAutoPublishGate(draft, combinedRefs, {
          nowDate: AS_OF_NOW,
        });

        expect(gate.reasons, `${spec.slug}: gate failed`).toEqual([]);
        expect(gate.ok).toBe(true);
        expect(gate.engineBLocked).toBe(false);
        expect(gate.resolvedTrack).toBe('tools_faq');
        expect(gate.metrics.readableCharCount).toBeGreaterThanOrEqual(1500);
        expect(gate.metrics.hasTable).toBe(true);
        expect(gate.metrics.hasChart).toBe(true);
        expect(gate.metrics.asOfDate).toBe(AS_OF_NOW);
        expect(gate.metrics.verifiedOfficialSources.length).toBeGreaterThanOrEqual(2);
        expect(gate.metrics.maxTitleSimilarity).toBeLessThan(0.55);
        expect(gate.metrics.maxBodySimilarity).toBeLessThan(0.55);
      }
    } finally {
      db.close();
    }
  });

  it('ingests cleanly into an isolated temporary SQLite D1 copy in both draft and Engine A auto-publish modes', async () => {
    const draftDb = createSeededTestD1();
    try {
      for (const spec of Q1_ENGINE_A_DRAFTS) {
        const raw = readDraftJson(spec.filename);
        const result = await ingestEditorialDraftIntoD1(draftDb, raw, { nowDate: AS_OF_NOW });

        expect(result.ok).toBe(true);
        expect(result.action).toBe('inserted');
        expect(result.status).toBe('draft');
        expect(result.slug).toBe(spec.slug);
        expect(result.previewPath).toBe(`/briefings/${spec.slug}`);

        const publicHidden = await fetchPublishedBriefingBySlug(draftDb, spec.slug);
        expect(publicHidden).toBeNull();

        const stored = await fetchBriefingBySlug(draftDb, spec.slug, { includeDraft: true });
        expect(stored).not.toBeNull();
        expect(stored?.status).toBe('draft');
        expect(stored?.editorialTrack).toBe('tools_faq');
        expect(stored?.checkpoints.length).toBeGreaterThanOrEqual(3);
      }
    } finally {
      draftDb.close();
    }

    const publishDb = createSeededTestD1();
    try {
      for (const spec of Q1_ENGINE_A_DRAFTS) {
        const raw = readDraftJson(spec.filename);
        const result = await ingestEditorialDraftIntoD1(
          publishDb,
          { ...raw, autoPublish: true },
          { nowDate: AS_OF_NOW },
        );

        expect(result.gateReasons).toBeUndefined();
        expect(result.ok).toBe(true);
        expect(result.action).toBe('published_engine_a');
        expect(result.status).toBe('published');
        expect(result.publishedAt).toBeTruthy();

        const published = await fetchPublishedBriefingBySlug(publishDb, spec.slug);
        expect(published).not.toBeNull();
        expect(published?.editorialTrack).toBe('tools_faq');
        expect(published?.bodyMarkdown.length).toBeGreaterThanOrEqual(2000);

        const metaRow = await publishDb
          .prepare('SELECT editorial_track, research_pack_json FROM briefings WHERE slug = ? LIMIT 1')
          .bind(spec.slug)
          .first<{ editorial_track: string; research_pack_json: string }>();
        expect(metaRow?.editorial_track).toBe('tools_faq');
        const researchPack = JSON.parse(metaRow?.research_pack_json ?? '{}') as {
          engineA?: { canonicalKey?: string; verifiedOfficialSources?: string[] };
        };
        expect(researchPack.engineA?.canonicalKey).toBe(spec.expectedCanonicalKey);
        expect(researchPack.engineA?.verifiedOfficialSources?.length ?? 0).toBeGreaterThanOrEqual(
          2,
        );
      }
    } finally {
      publishDb.close();
    }
  });
});

describe('Wave 2 Engine A deterministic calculator parity', () => {
  it('matches live us-etf-real-cost, us-stock-tax, and dividend-tax engines in korea-listed-us-etf-vs-direct-us-stock-tax-breakeven', () => {
    const draft = loadParsedDraft('korea-listed-us-etf-vs-direct-us-stock-tax-breakeven.json');
    const body = draft.bodyMarkdown;

    // 1. KOFIA S&P500 expense parity
    expect(US_ETF_INDEX_SPECS.sp500.directTerPct).toBe(0.03);
    expect(body).toContain('0.03%');
    for (const prod of US_ETF_INDEX_SPECS.sp500.products) {
      expect(body).toContain(`${prod.realCostPct.toFixed(3)}%`);
    }

    // 2. General account breakeven & 2nd reversal at 30M gain
    for (const gain of [2_500_000, 5_000_000, 10_000_000, 20_000_000, 30_000_000]) {
      const directTax = calculateSimpleUsStockTax({
        grossGainKrw: gain,
        harvestableLossKrw: 0,
        enableTlh: false,
        enableTwoYearSplit: false,
        enableSpouseGift: false,
      }).naiveTaxKrw;
      expect(body).toContain(formatWon(directTax));
    }

    const kr30m = calculateDividendTax({
      krDividendKrw: 0,
      usDividendKrw: 0,
      interestKrw: 30_000_000,
      krDividendIsGrossUpEligible: false,
      otherTaxableIncomeKrw: 54_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    expect(body).toContain(formatWon(kr30m.totalTaxKrw));
    expect(body).toContain(formatWon(kr30m.nhisImpact.annualTotalNhisKrw));
    expect(body).toContain(formatWon(kr30m.totalBurdenKrw));

    // 3. 15-year account-level after-tax parity (over_55m & under_50m)
    const over55 = calculateUsEtfRealCost({
      indexId: 'sp500',
      monthlyMan: 50,
      horizonYears: 15,
      salaryBracket: 'over_55m',
      providerId: 'ace',
    });
    const under50 = calculateUsEtfRealCost({
      indexId: 'sp500',
      monthlyMan: 50,
      horizonYears: 15,
      salaryBracket: 'under_50m',
      providerId: 'ace',
    });
    for (const acc of over55.accounts) {
      expect(body).toContain(formatMan(acc.netAfterTaxKrw));
    }
    expect(body).toContain(`+${formatMan(over55.accountAdvantageKrw)}`);
    expect(body).toContain(`${over55.accountVsProviderMultiple}배`);
    expect(body).toContain(formatMan(under50.bestAccount.netAfterTaxKrw));
    expect(body).toContain(`+${formatMan(under50.accountAdvantageKrw)}`);
  });

  it('matches live dividend-tax (2026 NHIS 8.13%) and productive-isa engines in employee-dividend-20m-nhis-extra-premium-isa-split', () => {
    const draft = loadParsedDraft('employee-dividend-20m-nhis-extra-premium-isa-split.json');
    const body = draft.bodyMarkdown;

    // 1. 2026 NHIS rate constants parity
    expect(NHIS_RATE_2026).toBe(0.0719);
    expect(LTC_RATIO_OF_NHIS_2026).toBe(0.1314);
    expect((EFFECTIVE_NHIS_RATE_2026 * 100).toFixed(2)).toBe('8.13');
    expect(body).toContain('7.19%');
    expect(body).toContain('13.14%');
    expect(body).toContain('8.13%');

    // 2. Employee comprehensive tax + NHIS bracket sweep parity
    const cases = [
      { kr: 10_000_000, us: 10_000_000, interest: 0, other: 54_000_000 },
      { kr: 8_000_000, us: 14_000_000, interest: 0, other: 54_000_000 },
      { kr: 12_000_000, us: 10_000_000, interest: 3_000_000, other: 54_000_000 },
      { kr: 15_000_000, us: 12_000_000, interest: 3_000_000, other: 54_000_000 },
      { kr: 20_000_000, us: 15_000_000, interest: 5_000_000, other: 54_000_000 },
      { kr: 15_000_000, us: 12_000_000, interest: 3_000_000, other: 90_000_000 },
    ] as const;

    for (const c of cases) {
      const res = calculateDividendTax({
        krDividendKrw: c.kr,
        usDividendKrw: c.us,
        interestKrw: c.interest,
        krDividendIsGrossUpEligible: true,
        otherTaxableIncomeKrw: c.other,
        nhisStatus: 'employee',
        otherNonSalaryIncomeKrw: 0,
        highPropertyDependent: false,
      });
      expect(body).toContain(formatWon(res.additionalTotalTaxKrw));
      expect(body).toContain(formatWon(res.nhisImpact.annualTotalNhisKrw));
      expect(body).toContain(formatWon(res.totalBurdenKrw));
      expect(body).toContain(`${res.effectiveTotalBurdenPct.toFixed(1)}%`);
    }

    // 3. ISA shelter annual savings & high-dividend separate tax savings parity
    const emp30m54 = calculateDividendTax({
      krDividendKrw: 15_000_000,
      usDividendKrw: 12_000_000,
      interestKrw: 3_000_000,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 54_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    const emp30m90 = calculateDividendTax({
      krDividendKrw: 15_000_000,
      usDividendKrw: 12_000_000,
      interestKrw: 3_000_000,
      krDividendIsGrossUpEligible: true,
      otherTaxableIncomeKrw: 90_000_000,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });
    expect(body).toContain(formatWon(emp30m54.isaEstimatedAnnualSavingsKrw));
    expect(body).toContain(formatWon(emp30m90.isaEstimatedAnnualSavingsKrw));
    expect(body).toContain(formatWon(emp30m54.totalBurdenKrw - emp30m54.isaEstimatedAnnualSavingsKrw));
    expect(body).toContain(formatWon(emp30m90.highDividendComparison.savingsVsComprehensiveKrw));

    // 4. Productive ISA dual-track parity (age 40, salary 80M, annual 30M, 50% US, 4.5% div, 5y)
    const prod = calculateProductiveIsa({
      age: 40,
      salaryMan: 8000,
      militaryYears: 0,
      finTaxSubject: false,
      annualBudgetMan: 3000,
      usEtfSharePct: 50,
      dividendYieldPct: 4.5,
      years: 5,
    });
    expect(body).toContain(formatMan(prod.scenarios.dualTrack.netAfterTaxKrw));
    expect(body).toContain(formatMan(prod.scenarios.existingIsaOnly.netAfterTaxKrw));
    expect(body).toContain(formatMan(prod.scenarios.generalOnly.netAfterTaxKrw));
    expect(body).toContain(`+${formatMan(prod.advantageVsGeneralKrw)}`);
  });

  it('matches live tax-saving-accounts and productive-isa engines in isa-3year-lockup-principal-withdrawal-maturity-guide', () => {
    const draft = loadParsedDraft('isa-3year-lockup-principal-withdrawal-maturity-guide.json');
    const body = draft.bodyMarkdown;

    // 1. 15-year monthly 500k KRW 3-year windmill trajectory parity
    const sim50Over55 = simulateTaxSavingAccounts({
      salaryBracket: 'over_55m',
      monthlyContributionKrw: 500_000,
      horizonYears: 15,
      annualPriceReturnPct: 7.5,
      annualDividendYieldPct: 1.3,
      withdrawalMode: 'pension_55',
      reinvestTaxCredit: true,
      enableIsaToPensionTransfer: true,
      selectedStrategy: 'isa_only',
    });
    const sim50Under50 = simulateTaxSavingAccounts({
      salaryBracket: 'under_50m',
      monthlyContributionKrw: 500_000,
      horizonYears: 15,
      annualPriceReturnPct: 7.5,
      annualDividendYieldPct: 1.3,
      withdrawalMode: 'pension_55',
      reinvestTaxCredit: true,
      enableIsaToPensionTransfer: true,
      selectedStrategy: 'isa_only',
    });

    for (const year of [3, 6, 9, 12, 15]) {
      const isaPt = sim50Over55.strategies.isa_only.yearlyCurve.find((p) => p.year === year)!;
      const dirPt = sim50Over55.strategies.direct_only.yearlyCurve.find((p) => p.year === year)!;
      expect(body).toContain(String(Math.round(isaPt.netAfterTaxKrw / 10_000)));
      expect(body).toContain(String(Math.round(dirPt.netAfterTaxKrw / 10_000)));
    }
    expect(body).toContain(formatMan(sim50Over55.strategies.isa_only.netAfterTaxKrw));
    expect(body).toContain(formatMan(sim50Over55.strategies.direct_only.netAfterTaxKrw));
    expect(body).toContain(formatMan(sim50Over55.strategies.isa_only.vsDirectAdvantageKrw));
    expect(body).toContain(formatMan(sim50Under50.strategies.isa_only.netAfterTaxKrw));

    // 2. 15-year monthly 1M KRW maturity pension transfer boost parity
    const sim100WithTransfer = simulateTaxSavingAccounts({
      salaryBracket: 'over_55m',
      monthlyContributionKrw: 1_000_000,
      horizonYears: 15,
      annualPriceReturnPct: 7.5,
      annualDividendYieldPct: 1.3,
      withdrawalMode: 'pension_55',
      reinvestTaxCredit: true,
      enableIsaToPensionTransfer: true,
      selectedStrategy: 'combo_optimal',
    });
    const sim100NoTransfer = simulateTaxSavingAccounts({
      salaryBracket: 'over_55m',
      monthlyContributionKrw: 1_000_000,
      horizonYears: 15,
      annualPriceReturnPct: 7.5,
      annualDividendYieldPct: 1.3,
      withdrawalMode: 'pension_55',
      reinvestTaxCredit: true,
      enableIsaToPensionTransfer: false,
      selectedStrategy: 'combo_optimal',
    });
    const transferBoost =
      sim100WithTransfer.strategies.combo_optimal.netAfterTaxKrw -
      sim100NoTransfer.strategies.combo_optimal.netAfterTaxKrw;
    expect(body).toContain(formatMan(sim100WithTransfer.strategies.combo_optimal.netAfterTaxKrw));
    expect(body).toContain(formatMan(sim100NoTransfer.strategies.combo_optimal.netAfterTaxKrw));
    expect(body).toContain(formatMan(transferBoost));
    expect(body).toContain(formatMan(sim100WithTransfer.strategies.direct_only.netAfterTaxKrw));
    expect(body).toContain(formatMan(sim100WithTransfer.strategies.combo_optimal.vsDirectAdvantageKrw));

    // 3. Youth Productive ISA dual-track parity (age 30, salary 50M, annual 24M, 60% US, 4.0% div, 5y)
    const prodYouth = calculateProductiveIsa({
      age: 30,
      salaryMan: 5000,
      militaryYears: 0,
      finTaxSubject: false,
      annualBudgetMan: 2400,
      usEtfSharePct: 60,
      dividendYieldPct: 4.0,
      years: 5,
    });
    expect(body).toContain(formatMan(prodYouth.scenarios.dualTrack.netAfterTaxKrw));
    expect(body).toContain(formatMan(prodYouth.scenarios.existingIsaOnly.netAfterTaxKrw));
    expect(body).toContain(formatMan(prodYouth.scenarios.generalOnly.netAfterTaxKrw));
    expect(body).toContain(formatWon(prodYouth.annualYouthTaxSavingKrw));
    expect(body).toContain(formatWon(prodYouth.cumulativeYouthTaxSavingKrw));
    expect(body).toContain(formatMan(prodYouth.advantageVsSingleIsaKrw));
    expect(body).toContain(formatMan(prodYouth.advantageVsGeneralKrw));
  });
});

describe('Wave 3 Engine A deterministic calculator parity', () => {
  const calcDep180 = (
    relation: 'spouse' | 'child',
    childCount: number,
    marginalRatePct: number,
    medicalMan = 200,
    tuitionMan = 0,
  ) =>
    calculateDependent1mCheck({
      relation,
      childCount,
      gainMan: 180,
      lossMan: 0,
      dividendMan: 0,
      otherIncomeMan: 0,
      marginalRatePct,
      medicalMan,
      tuitionMan,
    });

  const calcEmpDiv = (kr: number, us: number, other: number, grossUp = false) =>
    calculateDividendTax({
      krDividendKrw: kr,
      usDividendKrw: us,
      interestKrw: 0,
      krDividendIsGrossUpEligible: grossUp,
      otherTaxableIncomeKrw: other,
      nhisStatus: 'employee',
      otherNonSalaryIncomeKrw: 0,
      highPropertyDependent: false,
    });

  it('matches live dependent-1m-check engine and National Tax Basic Act penalty math in year-end-tax-dependent-1m-mistake-amended-return-guide', () => {
    const body = loadParsedDraft(
      'year-end-tax-dependent-1m-mistake-amended-return-guide.json',
    ).bodyMarkdown;

    expect(BASIC_DEDUCTION_PER_DEPENDENT_KRW).toBe(1_500_000);
    expect(UNIVERSITY_TUITION_CAP_KRW).toBe(9_000_000);

    // 1. Bracket sweep for spouse / child(1) / child(2) at 180M net gain
    for (const rate of [16.5, 26.4, 38.5] as const) {
      expect(body).toContain(formatWon(calcDep180('spouse', 1, rate).totalConfirmedYearEndLossKrw));
      expect(body).toContain(formatWon(calcDep180('child', 1, rate, 200, 700).totalConfirmedYearEndLossKrw));
      expect(body).toContain(formatWon(calcDep180('child', 2, rate, 200, 900).totalConfirmedYearEndLossKrw));
    }

    // 2. Surviving exception credits (medical 200M, university tuition 700M & 900M cap) & 180M CGT saved
    const refChild = calcDep180('child', 1, 26.4, 200, 700);
    const capTuition = calcDep180('child', 1, 26.4, 0, 900);
    for (const krw of [
      refChild.cgtSavedOver1mBandKrw,
      refChild.survivingMedicalMaxCreditKrw,
      refChild.survivingTuitionCreditNationalKrw,
      refChild.survivingTuitionCreditWithLocalKrw,
      capTuition.survivingTuitionCreditNationalKrw,
      capTuition.survivingTuitionCreditWithLocalKrw,
    ]) {
      expect(body).toContain(formatWon(krw));
    }

    // 3. National Tax Basic Act Art. 47-3/47-4/48 amended-return penalty parity (base = 646,000 KRW)
    const baseTax = refChild.totalConfirmedYearEndLossKrw;
    for (const [days, underRate] of [
      [30, 0.01],
      [365, 0.07],
      [730, 0.1],
    ] as const) {
      const totalPenalty = Math.round(baseTax * underRate) + Math.round(baseTax * 0.00022 * days);
      expect(body).toContain(formatWon(totalPenalty));
      expect(body).toContain(formatWon(baseTax + totalPenalty));
    }
    const twoYearPenalty = Math.round(baseTax * 0.1) + Math.round(baseTax * 0.00022 * 730);
    expect(body).toContain(`${((twoYearPenalty / baseTax) * 100).toFixed(1)}%`);
  });

  it('matches live dividend-tax foreign tax credit and 2026 NHIS 8.13% parity in us-dividend-15pct-withholding-foreign-tax-credit-may-filing', () => {
    const body = loadParsedDraft(
      'us-dividend-15pct-withholding-foreign-tax-credit-may-filing.json',
    ).bodyMarkdown;

    expect(US_DIVIDEND_WITHHOLDING_RATE).toBe(0.15);
    expect(DOMESTIC_WITHHOLDING_NATIONAL_RATE).toBe(0.14);
    expect(NHIS_RATE_2026).toBe(0.0719);
    expect(LTC_RATIO_OF_NHIS_2026).toBe(0.1314);
    expect((EFFECTIVE_NHIS_RATE_2026 * 100).toFixed(2)).toBe('8.13');

    // 1. Pure US dividend sweep (20M/25M/30M across 16.5%/26.4%/38.5% employee brackets)
    for (const [us, other] of [
      [20_000_000, 54_000_000],
      [25_000_000, 54_000_000],
      [30_000_000, 28_000_000],
      [30_000_000, 54_000_000],
      [30_000_000, 90_000_000],
    ] as const) {
      const res = calcEmpDiv(0, us, other);
      if (us > 20_000_000) expect(body).toContain(formatWon(res.foreignTaxCreditKrw));
      expect(body).toContain(formatWon(res.additionalTotalTaxKrw));
      expect(body).toContain(formatWon(res.nhisImpact.annualTotalNhisKrw));
      expect(body).toContain(formatWon(res.totalBurdenKrw));
      expect(body).toContain(`${res.effectiveTotalBurdenPct.toFixed(1)}%`);
    }

    // 2. Unused FTC overflow (30M @ 28M) & double-taxation saving from filing FTC (30M @ 54M/90M)
    const us30At28 = calcEmpDiv(0, 30_000_000, 28_000_000);
    expect(body).toContain(formatWon(us30At28.usWithheldTaxKrw - us30At28.foreignTaxCreditKrw));

    for (const otherBase of [54_000_000, 90_000_000] as const) {
      const res = calcEmpDiv(0, 30_000_000, otherBase);
      const krNoFtcNat = res.comparisonCalc1Krw - calculateProgressiveIncomeTax(otherBase);
      const doubleTax = res.usWithheldTaxKrw + krNoFtcNat + Math.round(krNoFtcNat * 0.1);
      expect(body).toContain(formatWon(res.totalTaxKrw));
      expect(body).toContain(formatWon(doubleTax));
      expect(body).toContain(formatWon(doubleTax - res.totalTaxKrw));
    }

    // 3. Mixed 22M scenario link parity (KR 8M + US 14M @ 54M)
    const mixed22 = calcEmpDiv(8_000_000, 14_000_000, 54_000_000, true);
    expect(body).toContain(formatWon(mixed22.foreignTaxCreditKrw));
    expect(body).toContain(formatWon(mixed22.additionalTotalTaxKrw));
  });
});

