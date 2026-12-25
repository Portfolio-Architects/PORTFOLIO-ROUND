import { describe, expect, it } from 'vitest';
import { countReadableChars, hasMarkdownTableOrChart } from '@second-order/shared';
import { US_STOCK_TAX_GUIDE } from '../src/data/tools/us-stock-tax-guide.js';
import { TAX_SAVING_ACCOUNTS_GUIDE } from '../src/data/tools/tax-saving-accounts-guide.js';
import { DIVIDEND_TAX_GUIDE } from '../src/data/tools/dividend-tax-guide.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';

const FORBIDDEN_AI_PHRASES = [
  '공식이 깨졌다',
  '신호탄',
  '판도가 바뀌었다',
  '게임의 룰이 달라졌다',
  '계산이 달라졌다',
  '이야기가 달라진다',
  '짚어본다',
  '살펴본다',
  '알아본다',
  '촉발',
  '역설적',
  '협상력 제고',
  '수급 상황',
  '보려고 한다',
  '할 생각이다',
  '요컨대',
  '정리하자면',
  '무엇보다',
  '사실상',
  '남는 장사',
  '뽑아내다',
];

const ALL_GUIDES = [
  { id: 'us-stock-tax', guide: US_STOCK_TAX_GUIDE },
  { id: 'tax-saving-accounts', guide: TAX_SAVING_ACCOUNTS_GUIDE },
  { id: 'dividend-tax', guide: DIVIDEND_TAX_GUIDE },
];

describe('Phase 4: 계산기 내장 실전 가이드 3편 품질·분량·문체·마크다운 검증', () => {
  for (const { id, guide } of ALL_GUIDES) {
    it(`${id} 가이드는 마크다운 기호 제외 1,500자 이상이며 비교표와 FAQ 6건을 포함한다`, () => {
      const charCount = countReadableChars(guide.fullMarkdown);
      expect(charCount).toBeGreaterThanOrEqual(1500);
      expect(charCount).toBeLessThanOrEqual(3200);
      expect(hasMarkdownTableOrChart(guide.fullMarkdown).hasTable).toBe(true);
      expect(guide.faqs).toHaveLength(6);
      for (const faq of guide.faqs) {
        expect(faq.question.length).toBeGreaterThan(10);
        expect(faq.question).not.toMatch(/[—:·'‘’]/);
        expect(faq.answer.length).toBeGreaterThan(30);
      }
    });

    it(`${id} 가이드는 AGENTS.md 금지 표현·소제목 장식 기호 및 원시 ** / == 노출이 0건이다`, () => {
      // Check rendered HTML has zero raw ** or ==
      const renderedPart1 = renderSafeMarkdown(guide.part1Markdown);
      const renderedPart2 = renderSafeMarkdown(guide.part2Markdown);
      const renderedFull = renderSafeMarkdown(guide.fullMarkdown);

      for (const html of [renderedPart1.html, renderedPart2.html, renderedFull.html]) {
        expect(html).not.toContain('**');
        expect(html).not.toContain('==');
        expect(html).toContain('<strong>');
        expect(html).toContain('<u><strong>');
      }

      // Page title, seoTitle and headings must NOT contain decorative punctuation (—, :, ·, single-quote emphasis)
      expect(guide.title).not.toMatch(/[—:·'‘’]/);
      expect(guide.seoTitle).not.toMatch(/[—:·'‘’]/);
      expect(guide.seoTitle.length).toBeGreaterThanOrEqual(15);
      expect(guide.seoTitle.length).toBeLessThanOrEqual(65);
      expect(guide.seoDescription.length).toBeGreaterThanOrEqual(70);
      expect(guide.seoDescription.length).toBeLessThanOrEqual(155);
      expect(guide.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      const headings = [...renderedPart1.toc, ...renderedPart2.toc];
      expect(headings.length).toBeGreaterThanOrEqual(4);
      for (const h of headings) {
        expect(h.text).not.toMatch(/[—:·'‘’]/);
      }

      // Check zero forbidden AI phrases across SEO meta, body and FAQs
      const allText = [
        guide.title,
        guide.seoTitle,
        guide.subtitle,
        guide.seoDescription,
        guide.fullMarkdown,
        ...guide.faqs.map((f) => `${f.question} ${f.answer}`),
      ].join('\n');
      for (const phrase of FORBIDDEN_AI_PHRASES) {
        expect(allText).not.toContain(phrase);
      }

      if (id === 'tax-saving-accounts') {
        expect(guide.title).toBe('연금저축 ISA 비교 계산기');
        expect(guide.fullMarkdown).toContain('2026년 7월');
        expect(renderedFull.html).toContain('href="/tools/dividend-tax"');
        expect(renderedFull.html).toContain('href="/tools/us-stock-tax"');
        expect(renderedFull.html).toContain(
          'href="/briefings/pension-isa-us-dividend-foreign-tax-credit-2026"',
        );
      }

      if (id === 'us-stock-tax') {
        expect(renderedPart2.html).toContain('data-editorial-chart="stacked-bar"');
        expect(renderedPart2.html).toContain('새 매수가 리셋');
        expect(renderedPart2.html).toContain('세금 0원');
        expect(renderedFull.html).toContain('href="/tools/dividend-tax"');
        expect(renderedFull.html).toContain(
          'href="/briefings/us-stock-tax-year-end-2026-sell-deadline-t1"',
        );
      }

      if (id === 'dividend-tax') {
        expect(guide.title).toBe('배당소득세 건보료 계산기');
        expect(renderedPart2.html).toContain('data-editorial-chart="bar"');
        expect(guide.fullMarkdown).toContain('7.19%');
        expect(guide.fullMarkdown).toContain('13.14%');
      }
    });
  }
});
