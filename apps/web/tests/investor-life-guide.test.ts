import { describe, expect, it } from 'vitest';
import { countReadableChars, hasMarkdownTableOrChart } from '@second-order/shared';
import { INVESTOR_LIFE_ARCHIVE_GUIDE } from '../src/data/investor-life/archive-guide.js';
import {
  BIRTH_TIER_IDS,
  BIRTH_TIER_META,
  COHORT_LIST,
  REGION_LIST,
  TRAIT_LIST,
} from '../src/lib/investor-life/birth.js';
import { INVESTOR_LIFE_ENDINGS } from '../src/lib/investor-life/endings.js';
import { ALL_LIFE_EVENTS } from '../src/lib/investor-life/engine.js';
import { getAllHistoricalYears } from '../src/lib/investor-life/market-timeline.js';
import {
  auditEndingsWritingCompliance,
  auditEventWritingCompliance,
  DECORATIVE_PUNCTUATION,
  FORBIDDEN_AI_PHRASES,
  GRADE_RANK_PATTERN,
} from '../src/lib/investor-life/quality-rules.js';
import { resolveInvestorLifeHospitality } from '../src/lib/investor-life/red-day-hospitality.js';
import { INVESTOR_LIFE_OPEN_BASELINES } from '../src/lib/investor-life/stats.js';
import { LIFE_AXIS_IDS, WEALTH_BAND_IDS } from '../src/lib/investor-life/era-context.js';
import { renderSafeMarkdown } from '../src/lib/markdown.js';

describe('인생 시뮬레이션 Tier 2 가이드·60개 결말·230+ 이벤트 문체(AGENTS.md) 및 기준선 검증', () => {
  it('Tier 2 가이드가 마크다운 기호 제외 1,500자 이상이며 비교표와 FAQ 4건을 포함한다', () => {
    const charCount = countReadableChars(INVESTOR_LIFE_ARCHIVE_GUIDE.fullMarkdown);
    expect(charCount).toBeGreaterThanOrEqual(1500);
    expect(charCount).toBeLessThanOrEqual(3200);
    expect(hasMarkdownTableOrChart(INVESTOR_LIFE_ARCHIVE_GUIDE.fullMarkdown).hasTable).toBe(true);
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.faqs).toHaveLength(4);

    for (const faq of INVESTOR_LIFE_ARCHIVE_GUIDE.faqs) {
      expect(faq.question.length).toBeGreaterThan(10);
      expect(faq.answer.length).toBeGreaterThan(35);
      expect(faq.question).not.toMatch(DECORATIVE_PUNCTUATION);
    }
  });

  it('AGENTS.md 금지 표현·장식 기호·원시 ** / == 노출이 가이드·60개 결말·전체 이벤트 풀에서 0건이다', () => {
    const renderedPart1 = renderSafeMarkdown(INVESTOR_LIFE_ARCHIVE_GUIDE.part1Markdown);
    const renderedPart2 = renderSafeMarkdown(INVESTOR_LIFE_ARCHIVE_GUIDE.part2Markdown);
    const renderedFull = renderSafeMarkdown(INVESTOR_LIFE_ARCHIVE_GUIDE.fullMarkdown);

    for (const html of [renderedPart1.html, renderedPart2.html, renderedFull.html]) {
      expect(html).not.toContain('**');
      expect(html).not.toContain('==');
      expect(html).toContain('<strong>');
      expect(html).toContain('<u><strong>');
    }

    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.title).not.toMatch(DECORATIVE_PUNCTUATION);
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoTitle).not.toMatch(DECORATIVE_PUNCTUATION);
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoTitle.length).toBeGreaterThanOrEqual(15);
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoTitle.length).toBeLessThanOrEqual(65);
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoDescription.length).toBeGreaterThanOrEqual(70);
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoDescription.length).toBeLessThanOrEqual(155);
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const headings = [...renderedPart1.toc, ...renderedPart2.toc];
    expect(headings.length).toBeGreaterThanOrEqual(4);
    for (const h of headings) {
      expect(h.text).not.toMatch(DECORATIVE_PUNCTUATION);
    }

    for (const ending of INVESTOR_LIFE_ENDINGS) {
      expect(ending.title, `Ending ${ending.id} title`).not.toMatch(DECORATIVE_PUNCTUATION);
      expect(ending.unlockHint, `Ending ${ending.id} hint`).not.toMatch(DECORATIVE_PUNCTUATION);
      expect(`${ending.title} ${ending.summary} ${ending.narrative}`).not.toMatch(
        GRADE_RANK_PATTERN,
      );
    }

    const eventViolations = auditEventWritingCompliance(ALL_LIFE_EVENTS);
    expect(
      eventViolations.map((v) => v.detail),
      'AGENTS.md writing violations in event pool',
    ).toEqual([]);

    const endingViolations = auditEndingsWritingCompliance(INVESTOR_LIFE_ENDINGS);
    expect(
      endingViolations.map((v) => v.detail),
      'AGENTS.md writing violations in 60 endings',
    ).toEqual([]);

    const hospitalityCalm = resolveInvestorLifeHospitality(null);
    const hospitalityRed = resolveInvestorLifeHospitality({
      items: [
        {
          id: 'nasdaq',
          label: '나스닥',
          value: 18000,
          change: -468,
          changePct: -2.6,
          valueDisplay: '18,000',
          changeDisplay: '-2.6%',
          direction: 'down',
          asOf: '2026-12-06',
          source: 'yahoo',
        },
      ],
      fetchedAt: '2026-12-06T00:00:00Z',
      stale: false,
    });

    const allText = [
      INVESTOR_LIFE_ARCHIVE_GUIDE.title,
      INVESTOR_LIFE_ARCHIVE_GUIDE.seoTitle,
      INVESTOR_LIFE_ARCHIVE_GUIDE.subtitle,
      INVESTOR_LIFE_ARCHIVE_GUIDE.description,
      INVESTOR_LIFE_ARCHIVE_GUIDE.seoDescription,
      INVESTOR_LIFE_ARCHIVE_GUIDE.fullMarkdown,
      ...INVESTOR_LIFE_ARCHIVE_GUIDE.faqs.map((f) => `${f.question} ${f.answer}`),
      ...COHORT_LIST.map((c) => `${c.label} ${c.summary}`),
      ...REGION_LIST.map((r) => `${r.label} ${r.summary}`),
      ...BIRTH_TIER_IDS.map((t) => `${BIRTH_TIER_META[t].label} ${BIRTH_TIER_META[t].summary}`),
      ...TRAIT_LIST.map((t) => `${t.label} ${t.summary}`),
      ...getAllHistoricalYears().map((y) => `${y.eraTag} ${y.headline}`),
      ...INVESTOR_LIFE_ENDINGS.map((e) => `${e.title} ${e.summary} ${e.narrative} ${e.unlockHint}`),
      hospitalityCalm.title,
      hospitalityCalm.description,
      hospitalityRed.title,
      hospitalityRed.description,
    ].join('\n');

    for (const phrase of FORBIDDEN_AI_PHRASES) {
      expect(allText, `Forbidden phrase detected: ${phrase}`).not.toContain(phrase);
    }
  });

  it('5개 출발 분위별 기준선 자산 구간·삶의 축 분포가 각각 합 100이고 유효한 키만 참조한다', () => {
    for (const tier of BIRTH_TIER_IDS) {
      const spec = INVESTOR_LIFE_OPEN_BASELINES[tier];
      expect(spec.avgLifespanAge).toBeGreaterThan(65);
      expect(spec.avgLifespanAge).toBeLessThan(100);
      const wealthEntries = Object.entries(spec.wealthBands);
      expect(wealthEntries).toHaveLength(WEALTH_BAND_IDS.length);
      expect(wealthEntries.reduce((acc, [, pct]) => acc + (pct ?? 0), 0), `Tier ${tier} wealth sum`).toBe(100);
      const axisEntries = Object.entries(spec.lifeAxes);
      expect(axisEntries.length).toBeGreaterThanOrEqual(6);
      expect(axisEntries.reduce((acc, [, pct]) => acc + (pct ?? 0), 0), `Tier ${tier} axis sum`).toBe(100);
      for (const [axisId] of axisEntries) {
        expect(LIFE_AXIS_IDS.includes(axisId as (typeof LIFE_AXIS_IDS)[number]), `Valid axis ${axisId}`).toBe(true);
      }
    }
  });

  it('2026년 한국 자산·은퇴 검색 의도 SEO 메타, C1~C4 브리핑 인라인 링크 및 검색 친화적 FAQ 4건을 유지한다', () => {
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoTitle).toContain('투자 인생 시뮬레이션');
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoTitle).toContain('자산 격차');
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoTitle).toContain('은퇴');
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoDescription).toContain('가계금융복지조사');
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoDescription).toContain('순자산');
    expect(INVESTOR_LIFE_ARCHIVE_GUIDE.seoDescription).toContain('은퇴 자금');

    for (const expectedLink of [
      '/briefings/korea-household-net-worth-2026-mean-vs-median',
      '/briefings/korea-retirement-living-cost-354m-pension-gap-2026',
      '/briefings/national-pension-2026-reform-early-vs-deferred-breakeven',
      '/briefings/trinity-4-percent-rule-sequence-risk-cash-bucket',
      '/tools/tax-saving-accounts',
    ]) {
      expect(INVESTOR_LIFE_ARCHIVE_GUIDE.fullMarkdown).toContain(`](${expectedLink})`);
    }

    const faqQuestions = INVESTOR_LIFE_ARCHIVE_GUIDE.faqs.map((f) => f.question).join(' ');
    expect(faqQuestions).toContain('금수저');
    expect(faqQuestions).toContain('평균 순자산');
    expect(faqQuestions).toContain('은퇴');
    expect(faqQuestions).toContain('무료');
  });
});
