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
import { ENDING_BY_ID, INVESTOR_LIFE_ENDINGS } from '../src/lib/investor-life/endings.js';
import {
  ALL_LIFE_EVENTS,
  createInitialLifeState,
  resolveChoiceLabel,
  resolveEventDescription,
  resolveEventTitle,
  startPlayingLife,
} from '../src/lib/investor-life/engine.js';
import { getAllHistoricalYears, resolveMarketYear } from '../src/lib/investor-life/market-timeline.js';
import { resolveInvestorLifeHospitality } from '../src/lib/investor-life/red-day-hospitality.js';
import { INVESTOR_LIFE_BASELINE_DISTRIBUTIONS } from '../src/lib/investor-life/stats.js';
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
  '부각',
  '심화',
  '협상력 제고',
  '수급 상황',
  '보려고 한다',
  '할 생각이다',
  '결국',
  '요컨대',
  '정리하자면',
  '무엇보다',
  '사실상',
  '나란히 놓고 보면',
  '단단히',
  '너무',
  '이유가 바로 드러난다',
  '남는 장사',
  '뽑아내다',
  '표정은 다르다',
  '갈아치웠다',
  '희비가 엇갈린다',
  '배팅',
];

const DECORATIVE_PUNCTUATION = /[—:·'‘’]/;

describe('인생 시뮬레이션 Tier 2 가이드·28개 결말·190+ 이벤트 문체(AGENTS.md) 및 기준선 검증', () => {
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

  it('AGENTS.md 금지 표현·장식 기호·원시 ** / == 노출이 가이드·28개 결말·전체 이벤트 풀에서 0건이다', () => {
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
    const headings = [...renderedPart1.toc, ...renderedPart2.toc];
    expect(headings.length).toBeGreaterThanOrEqual(4);
    for (const h of headings) {
      expect(h.text).not.toMatch(DECORATIVE_PUNCTUATION);
    }

    for (const ending of INVESTOR_LIFE_ENDINGS) {
      expect(ending.title, `Ending ${ending.id} title`).not.toMatch(DECORATIVE_PUNCTUATION);
      expect(ending.unlockHint, `Ending ${ending.id} hint`).not.toMatch(DECORATIVE_PUNCTUATION);
      expect(`${ending.title} ${ending.summary} ${ending.narrative}`).not.toMatch(/[SABCD]등급/);
    }

    const sampleState = startPlayingLife(createInitialLifeState(2026));
    const sampleYears = [1982, 1993, 2006, 2014, 2024];
    const eventTexts: string[] = [];
    for (const yr of sampleYears) {
      const yrMarket = resolveMarketYear(yr, 'sideways', 2026 + yr).market;
      const yrState = { ...sampleState, year: yr, currentMarket: yrMarket };
      for (const ev of ALL_LIFE_EVENTS) {
        const title = resolveEventTitle(ev, yrState, yrMarket);
        expect(title, `Event ${ev.id} (${yr}) title`).not.toMatch(DECORATIVE_PUNCTUATION);
        const desc = resolveEventDescription(ev, yrState, yrMarket);
        eventTexts.push(title, desc);
        for (const ch of ev.choices) {
          const label = resolveChoiceLabel(ch, yrState, yrMarket);
          expect(label, `Choice ${ev.id}.${ch.id} (${yr}) label`).not.toMatch(
            DECORATIVE_PUNCTUATION,
          );
          if (ch.unlockLabel) {
            expect(ch.unlockLabel, `Choice ${ev.id}.${ch.id} unlockLabel`).not.toMatch(
              DECORATIVE_PUNCTUATION,
            );
          }
          eventTexts.push(label, ch.detail);
          const eff = typeof ch.effect === 'function' ? ch.effect(yrState, yrMarket) : ch.effect;
          if (eff.outcomeText) eventTexts.push(eff.outcomeText);
          if (eff.milestoneTag) {
            expect(eff.milestoneTag, `Milestone ${ev.id}.${ch.id} (${yr})`).not.toMatch(
              DECORATIVE_PUNCTUATION,
            );
            eventTexts.push(eff.milestoneTag);
          }
        }
      }
    }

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
      INVESTOR_LIFE_ARCHIVE_GUIDE.description,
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
      ...eventTexts,
    ].join('\n');

    for (const phrase of FORBIDDEN_AI_PHRASES) {
      expect(allText, `Forbidden phrase detected: ${phrase}`).not.toContain(phrase);
    }
  });

  it('5개 출발 분위별 기준선 결말 분포가 각각 합 100이고 유효한 결말 ID만 참조한다', () => {
    for (const tier of BIRTH_TIER_IDS) {
      const dist = INVESTOR_LIFE_BASELINE_DISTRIBUTIONS[tier];
      const entries = Object.entries(dist);
      expect(entries.length).toBeGreaterThanOrEqual(6);
      const sum = entries.reduce((acc, [, pct]) => acc + (pct ?? 0), 0);
      expect(sum, `Tier ${tier} baseline sum`).toBe(100);
      for (const [endingId] of entries) {
        expect(endingId in ENDING_BY_ID, `Valid ending ${endingId}`).toBe(true);
      }
    }
  });
});
