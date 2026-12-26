import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as jsonLdEditorial from '../src/lib/seo/json-ld-editorial.js';
import * as jsonLdBarrel from '../src/lib/seo/json-ld.js';
import type {
  ArticleJsonLdParams as EditorialArticleParams,
  BreadcrumbItem as EditorialBreadcrumbItem,
  FaqJsonLdItem as EditorialFaqItem,
  ToolsFaqKeywordInput as EditorialKeywordInput,
} from '../src/lib/seo/json-ld-editorial.js';
import type {
  ArticleJsonLdParams as BarrelArticleParams,
  BreadcrumbItem as BarrelBreadcrumbItem,
  FaqJsonLdItem as BarrelFaqItem,
  ToolsFaqKeywordInput as BarrelKeywordInput,
} from '../src/lib/seo/json-ld.js';
import * as dividendTaxSavingCalcs from '../src/lib/scenarios/dividend-and-tax-saving-calculations.js';
import * as calculationsBarrel from '../src/lib/scenarios/calculations.js';
import type {
  IsaMaturity300mTransferResult as DirectIsaTransferResult,
  Pension600Irp300RefundResult as DirectPensionResult,
  ProductiveIsaAllocationResult as DirectProductiveIsaResult,
  UsStockLossHarvestRebuyResult as DirectTlhResult,
  UsStockSpouseGift30mResult as DirectSpouseGiftResult,
} from '../src/lib/scenarios/dividend-and-tax-saving-calculations.js';
import type {
  IsaMaturity300mTransferResult as BarrelIsaTransferResult,
  Pension600Irp300RefundResult as BarrelPensionResult,
  ProductiveIsaAllocationResult as BarrelProductiveIsaResult,
  UsStockLossHarvestRebuyResult as BarrelTlhResult,
  UsStockSpouseGift30mResult as BarrelSpouseGiftResult,
} from '../src/lib/scenarios/calculations.js';

const WEB_SRC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');

function countFileLines(relPath: string): number {
  const src = fs.readFileSync(path.join(WEB_SRC_DIR, relPath), 'utf8');
  return src.replace(/\r?\n$/, '').split(/\r?\n/).length;
}

describe('Editorial JSON-LD module extraction & backward-compatible re-export parity', () => {
  it('re-exports every moved editorial JSON-LD builder with strict reference identity', () => {
    expect(jsonLdBarrel.buildArticleJsonLd).toBe(jsonLdEditorial.buildArticleJsonLd);
    expect(jsonLdBarrel.buildBreadcrumbListNode).toBe(jsonLdEditorial.buildBreadcrumbListNode);
    expect(jsonLdBarrel.buildFaqPageNode).toBe(jsonLdEditorial.buildFaqPageNode);
    expect(jsonLdBarrel.buildFaqPageJsonLd).toBe(jsonLdEditorial.buildFaqPageJsonLd);
    expect(jsonLdBarrel.extractEditorialFaqItemsFromMarkdown).toBe(
      jsonLdEditorial.extractEditorialFaqItemsFromMarkdown,
    );
    expect(jsonLdBarrel.buildToolsFaqArticleKeywords).toBe(
      jsonLdEditorial.buildToolsFaqArticleKeywords,
    );

    // Compile-time bidirectional type parity checks
    const sampleBreadcrumb: EditorialBreadcrumbItem = { name: '홈', path: '/' };
    const barrelBreadcrumb: BarrelBreadcrumbItem = sampleBreadcrumb;
    const sampleFaq: EditorialFaqItem = { question: '질문', answer: '답변' };
    const barrelFaq: BarrelFaqItem = sampleFaq;
    const sampleKwInput: EditorialKeywordInput = { briefingTitle: '연금저축 ISA 비교' };
    const barrelKwInput: BarrelKeywordInput = sampleKwInput;
    const sampleArticleParams: EditorialArticleParams = {
      siteOrigin: 'https://roundfolio.net',
      articleUrl: '/briefings/sample',
      headline: '샘플',
      description: '설명',
      brandName: '라운드',
      breadcrumbs: [barrelBreadcrumb],
    };
    const barrelArticleParams: BarrelArticleParams = sampleArticleParams;
    expect(barrelFaq.question).toBe('질문');
    expect(barrelKwInput.briefingTitle).toBe('연금저축 ISA 비교');
    expect(barrelArticleParams.headline).toBe('샘플');
  });

  it('builds Article JSON-LD for both internal OG and external images while stripping fragments and invalid fields', () => {
    const internalArticle = jsonLdEditorial.buildArticleJsonLd({
      siteOrigin: 'https://roundfolio.net/',
      articleUrl: '/briefings/tax-guide#section-1',
      headline: '2026 미국주식 양도세 정리',
      description: '연말 손익통산 핵심 요약',
      datePublished: '2026-12-20T09:00:00Z',
      dateModified: '2026-12-25T09:00:00Z',
      brandName: '라운드',
      imageUrl: '/og/tools-us-stock-tax.png',
      articleSection: '계산기 FAQ',
      wordCount: 1842.6,
      sourceUrl: 'https://www.nts.go.kr/nts/main.do',
      sourceName: '국세청',
      keywords: ['양도소득세', '손익통산', '양도소득세'],
      aboutNames: ['국세청', '홈택스'],
      breadcrumbs: [
        { name: '홈', path: '/' },
        { name: '계산기 FAQ', path: '/tools#tools-faq' },
        { name: '2026 미국주식 양도세 정리', path: '/briefings/tax-guide#top' },
      ],
    });

    expect(internalArticle['@type']).toBe('Article');
    expect(internalArticle.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://roundfolio.net/og/tools-us-stock-tax.png',
      width: 1200,
      height: 630,
    });
    expect(internalArticle.wordCount).toBe(1843);
    expect(internalArticle.keywords).toBe('양도소득세, 손익통산');
    expect(internalArticle.about).toEqual([
      { '@type': 'Thing', name: '국세청' },
      { '@type': 'Thing', name: '홈택스' },
    ]);
    expect(internalArticle.citation).toEqual({
      '@type': 'CreativeWork',
      name: '국세청',
      url: 'https://www.nts.go.kr/nts/main.do',
    });
    const mainEntity = internalArticle.mainEntityOfPage as {
      '@id': string;
      breadcrumb: { itemListElement: Array<{ item: string }> };
    };
    expect(mainEntity['@id']).toBe('https://roundfolio.net/briefings/tax-guide');
    expect(mainEntity.breadcrumb.itemListElement[1]?.item).toBe('https://roundfolio.net/tools');
    expect(mainEntity.breadcrumb.itemListElement[2]?.item).toBe('https://roundfolio.net/briefings/tax-guide');

    const externalArticle = jsonLdEditorial.buildArticleJsonLd({
      siteOrigin: 'https://roundfolio.net',
      articleUrl: '/briefings/external-img',
      headline: '외부 이미지 기사',
      description: '설명',
      brandName: '라운드',
      imageUrl: 'https://cdn.example.com/hero.jpg',
      sourceUrl: 'javascript:alert(1)',
      wordCount: -10,
      breadcrumbs: [{ name: '홈', path: '/' }],
    });
    expect(externalArticle.image).toEqual({
      '@type': 'ImageObject',
      url: 'https://cdn.example.com/hero.jpg',
    });
    expect(externalArticle.citation).toBeUndefined();
    expect(externalArticle.wordCount).toBeUndefined();
    expect((externalArticle.mainEntityOfPage as Record<string, unknown>).breadcrumb).toBeUndefined();
  });

  it('extracts clean visible editorial FAQ items from markdown and enforces threshold/cap rules', () => {
    const markdown = [
      '# 최상위 제목은 제외되나요?',
      '',
      '```md',
      '## 코드블록 안의 질문은 무시해야 하나요?',
      '이 본문은 코드 펜스 안에 있어서 절대 FAQ로 추출되면 안 되는 충분히 긴 텍스트입니다.',
      '```',
      '',
      '## 배당소득세 15.4% 원천징수 이후 종합과세 기준은 얼마인가요?',
      '',
      '국내외 이자와 배당을 합친 **금융소득**이 연간 ==**2,000만 원**==을 초과하면 초과분이 다른 종합소득과 합산되어 누진세율(최대 49.5%)과 건보료 추가 부과 대상이 됩니다.',
      '',
      '| 구분 | 세율 |',
      '| --- | --- |',
      '| 분리과세 | 15.4% |',
      '',
      '### ISA 계좌를 3년 만기 뒤 연금저축으로 옮기면 얼마나 유리할까',
      '',
      '만기 자금을 60일 이내에 [연금계좌](/tools/tax-saving-accounts)로 이체하면 이체액의 10%(최대 300만 원)가 추가 세액공제 한도로 열려 최대 49만 5,000원을 더 돌려받습니다.',
      '',
      '## 일반 서술형 소제목은 FAQ 제외',
      '',
      '질문 형태가 아닌 일반 소제목 아래의 충분히 긴 문단은 FAQ 항목으로 추출되지 않아야 합니다.',
    ].join('\n');

    const items = jsonLdEditorial.extractEditorialFaqItemsFromMarkdown(markdown);
    expect(items).toHaveLength(2);
    expect(items[0]?.question).toBe('배당소득세 15.4% 원천징수 이후 종합과세 기준은 얼마인가요?');
    expect(items[0]?.answer).not.toContain('**');
    expect(items[0]?.answer).not.toContain('==');
    expect(items[0]?.answer).not.toContain('분리과세');
    expect(items[1]?.question).toBe('ISA 계좌를 3년 만기 뒤 연금저축으로 옮기면 얼마나 유리할까');
    expect(items[1]?.answer).toContain('연금계좌');
    expect(items[1]?.answer).not.toContain('/tools/tax-saving-accounts');

    expect(jsonLdEditorial.buildFaqPageJsonLd(items.slice(0, 1), 2)).toBeNull();
    const faqLd = jsonLdEditorial.buildFaqPageJsonLd(items, 2);
    expect(faqLd?.['@type']).toBe('FAQPage');
    expect((faqLd?.mainEntity as Array<Record<string, unknown>>)).toHaveLength(2);

    const faqNode = jsonLdEditorial.buildFaqPageNode(items);
    expect(faqNode['@type']).toBe('FAQPage');
    expect((faqNode.mainEntity as Array<{ name: string }>)[0]?.name).toBe(items[0]?.question);
  });

  it('builds deduplicated tools_faq keywords with ASCII word boundaries and pure-number filtering', () => {
    const keywords = jsonLdEditorial.buildToolsFaqArticleKeywords({
      articleSection: '계산기 FAQ',
      briefingTitle: 'VISA 카드 결제와 연금저축 IRP 세액공제 900만 원 비교',
      briefingSummary: '중개형 ISA 만기 전환과 S&P500 실부담비용률을 함께 점검했다.',
      primaryToolTitle: '연금저축 ISA 비교 계산기',
      secondaryToolTitle: '국내상장 미국 ETF 실부담비용 계산기',
      hubKeywords: ['900만 원', '15%', '연금저축', 'ISA'],
      scenarioLabels: ['연금저축 600 + IRP 300'],
    });

    expect(keywords.length).toBeLessThanOrEqual(12);
    expect(keywords).toContain('연금저축 ISA 비교 계산기');
    expect(keywords).toContain('연금저축');
    expect(keywords).toContain('IRP');
    expect(keywords).toContain('ISA');
    expect(keywords).toContain('S&P500');
    expect(keywords).not.toContain('900만 원');
    expect(keywords).not.toContain('15%');

    // VISA alone must NOT trigger ASCII-bounded "ISA"
    const visaOnly = jsonLdEditorial.buildToolsFaqArticleKeywords({
      briefingTitle: 'VISA 결제 수수료 비교',
      briefingSummary: '해외 카드 수수료 안내',
    });
    expect(visaOnly).not.toContain('ISA');
  });
});

describe('Dividend & tax-saving calculations extraction & re-export parity', () => {
  it('re-exports every extracted calculation function with strict reference identity and type parity', () => {
    expect(calculationsBarrel.computeProductiveIsaAllocation).toBe(
      dividendTaxSavingCalcs.computeProductiveIsaAllocation,
    );
    expect(calculationsBarrel.computePension600Irp300RefundCase).toBe(
      dividendTaxSavingCalcs.computePension600Irp300RefundCase,
    );
    expect(calculationsBarrel.computeIsaMaturity300mTransferCase).toBe(
      dividendTaxSavingCalcs.computeIsaMaturity300mTransferCase,
    );
    expect(calculationsBarrel.computeUsStockLossHarvestRebuyCase).toBe(
      dividendTaxSavingCalcs.computeUsStockLossHarvestRebuyCase,
    );
    expect(calculationsBarrel.computeUsStockSpouseGift30mCase).toBe(
      dividendTaxSavingCalcs.computeUsStockSpouseGift30mCase,
    );

    const isaRes: DirectProductiveIsaResult = dividendTaxSavingCalcs.computeProductiveIsaAllocation({
      annualInvestKrw: 20_000_000,
      usTargetPct: 60,
      isYouthEligible: true,
      marginalCombinedTaxRatePct: 16.5,
      domesticDividendYieldPct: 4.5,
    });
    const barrelIsaRes: BarrelProductiveIsaResult = isaRes;
    expect(barrelIsaRes.existingIsaUsAllocationKrw).toBe(12_000_000);
    expect(barrelIsaRes.productiveIsaDomesticAllocationKrw).toBe(8_000_000);
    expect(barrelIsaRes.youthIncomeDeductionKrw).toBe(800_000);
    expect(barrelIsaRes.annualIncomeDeductionRefundKrw).toBe(132_000);
    expect(barrelIsaRes.maxYouthIncomeDeductionKrw).toBe(2_000_000);
    expect(barrelIsaRes.productiveIsaDomesticTaxKrw).toBe(0);

    const pensionRes: DirectPensionResult = dividendTaxSavingCalcs.computePension600Irp300RefundCase();
    const barrelPensionRes: BarrelPensionResult = pensionRes;
    expect(barrelPensionRes.fullRefundUnder55mKrw).toBe(1_485_000);
    expect(barrelPensionRes.fullRefundOver55mKrw).toBe(1_188_000);
    expect(barrelPensionRes.over55mEarlyCancelNetPrincipalLossKrw).toBe(297_000);
    expect(barrelPensionRes.simOver55mPension55NetKrw).toBeGreaterThan(
      barrelPensionRes.simOver55mEarlyCancelNetKrw,
    );

    const transferRes: DirectIsaTransferResult =
      dividendTaxSavingCalcs.computeIsaMaturity300mTransferCase();
    const barrelTransferRes: BarrelIsaTransferResult = transferRes;
    expect(barrelTransferRes.additionalCreditBaseKrw).toBe(3_000_000);
    expect(barrelTransferRes.combinedCreditLimitYearKrw).toBe(12_000_000);
    expect(barrelTransferRes.extraRefundUnder55mKrw).toBe(495_000);
    expect(barrelTransferRes.extraRefundOver55mKrw).toBe(396_000);
    expect(barrelTransferRes.transferExtraAdvantageNetKrw).toBeGreaterThan(0);

    const tlhRes: DirectTlhResult = dividendTaxSavingCalcs.computeUsStockLossHarvestRebuyCase();
    const barrelTlhRes: BarrelTlhResult = tlhRes;
    expect(barrelTlhRes.baselineTaxKrw).toBe(550_000);
    expect(barrelTlhRes.harvestedTaxKrw).toBe(0);
    expect(barrelTlhRes.taxSavedKrw).toBe(550_000);
    expect(barrelTlhRes.cutoff2026.taxYear).toBe(2026);

    const giftRes: DirectSpouseGiftResult = dividendTaxSavingCalcs.computeUsStockSpouseGift30mCase();
    const barrelGiftRes: BarrelSpouseGiftResult = giftRes;
    expect(barrelGiftRes.soloSellTaxKrw).toBe(6_050_000);
    expect(barrelGiftRes.afterOneYearGiftTaxKrw).toBe(0);
    expect(barrelGiftRes.afterOneYearTaxSavedKrw).toBe(6_050_000);
    expect(barrelGiftRes.spouseGift10yLimitKrw).toBe(600_000_000);
    expect(barrelGiftRes.overLimitRemainingTaxKrw).toBeGreaterThan(0);
  });
});

describe('Near-800L de-risking line budgets, acyclicity, and pure-SSR guards', () => {
  it('keeps all 4 SEO and scenario calculation modules within strict line budgets', () => {
    expect(countFileLines('lib/seo/json-ld.ts')).toBeLessThanOrEqual(520);
    expect(countFileLines('lib/seo/json-ld-editorial.ts')).toBeLessThanOrEqual(340);
    expect(countFileLines('lib/scenarios/calculations.ts')).toBeLessThanOrEqual(460);
    expect(countFileLines('lib/scenarios/dividend-and-tax-saving-calculations.ts')).toBeLessThanOrEqual(340);
  });

  it('enforces zero circular imports and zero client-only DOM globals across extracted SSR modules', () => {
    const editorialSrc = fs.readFileSync(path.join(WEB_SRC_DIR, 'lib/seo/json-ld-editorial.ts'), 'utf8');
    const jsonLdSrc = fs.readFileSync(path.join(WEB_SRC_DIR, 'lib/seo/json-ld.ts'), 'utf8');
    const extractedCalcSrc = fs.readFileSync(
      path.join(WEB_SRC_DIR, 'lib/scenarios/dividend-and-tax-saving-calculations.ts'),
      'utf8',
    );
    const calcSrc = fs.readFileSync(path.join(WEB_SRC_DIR, 'lib/scenarios/calculations.ts'), 'utf8');

    expect(editorialSrc).not.toMatch(/from\s+['"]\.\/json-ld(?:\.js)?['"]/);
    expect(extractedCalcSrc).not.toMatch(/from\s+['"]\.\/calculations(?:\.js)?['"]/);

    for (const [label, src] of [
      ['json-ld-editorial.ts', editorialSrc],
      ['json-ld.ts', jsonLdSrc],
      ['dividend-and-tax-saving-calculations.ts', extractedCalcSrc],
      ['calculations.ts', calcSrc],
    ] as const) {
      expect(src, label).not.toMatch(/\b(?:window|document|localStorage|sessionStorage)\./);
    }
  });
});
