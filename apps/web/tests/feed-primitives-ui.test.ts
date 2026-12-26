import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  CompanyInlineLink,
  directionDotVar,
  FeedCoverThumb,
  FeedDateReadingMeta,
  FeedParentBriefingRow,
  FeedSourceLink,
  formatKoreanDate,
  GroupedCompanyList,
  isValidInlineAdConfig,
  useSearchSyncBridge,
} from '../src/components/FeedCompanyLinks.js';
import type { FeedCompanyChip } from '../src/lib/feed-filter.js';

function stripHtmlTags(html: string): string {
  return html.replace(/<[^>]+>/g, '');
}

function makeListedChip(
  id: string,
  nameKo: string,
  ticker: string,
  impactDirection?: 'benefit' | 'pressure' | 'watch',
  market: 'KR' | 'US' | 'GLOBAL' = 'US',
): FeedCompanyChip {
  return {
    id,
    entityType: 'listed_stock',
    market,
    ticker,
    tvSymbol: market === 'KR' ? `KRX:${ticker}` : `NASDAQ:${ticker}`,
    nameKo,
    nameEn: nameKo,
    impactDirection,
  };
}

function makeContextualChip(
  id: string,
  nameKo: string,
  impactDirection?: 'benefit' | 'pressure' | 'watch',
): FeedCompanyChip {
  return {
    id,
    entityType: 'contextual_entity',
    market: 'GLOBAL',
    ticker: null,
    tvSymbol: null,
    nameKo,
    nameEn: nameKo,
    impactDirection,
  };
}

describe('FeedCompanyLinks UI primitives declutter & wrapping (Cycle 11 Track 1)', () => {
  it('preserves all public exports from FeedCompanyLinks', () => {
    expect(typeof FeedDateReadingMeta).toBe('function');
    expect(typeof FeedParentBriefingRow).toBe('function');
    expect(typeof GroupedCompanyList).toBe('function');
    expect(typeof FeedCoverThumb).toBe('function');
    expect(typeof FeedSourceLink).toBe('function');
    expect(typeof CompanyInlineLink).toBe('function');
    expect(typeof formatKoreanDate).toBe('function');
    expect(typeof directionDotVar).toBe('function');
    expect(typeof isValidInlineAdConfig).toBe('function');
    expect(typeof useSearchSyncBridge).toBe('function');
  });

  it('renders FeedDateReadingMeta as compact single-line date + N분 with accessible aria-label', () => {
    const html = renderToStaticMarkup(
      createElement(FeedDateReadingMeta, {
        publishedAt: '2026-12-16T00:00:00.000Z',
        readingMinutes: 6,
      }),
    );

    expect(html).toContain('whitespace-nowrap');
    expect(html).toContain('text-[11.5px]');
    expect(html).toContain('text-[var(--ink-muted)]');
    expect(html).toContain('aria-label="읽는 시간 6분"');
    expect(html).toContain('<span class="font-mono-num">6</span>분');
    expect(html).not.toContain('font-mono-num">6분');

    const visibleText = stripHtmlTags(html);
    expect(visibleText).toContain('2026.12.16');
    expect(visibleText).toContain('6분');
    expect(visibleText).not.toContain('읽는 시간');

    const dateOnlyHtml = renderToStaticMarkup(
      createElement(FeedDateReadingMeta, {
        publishedAt: '2026-12-16T00:00:00.000Z',
      }),
    );
    expect(stripHtmlTags(dateOnlyHtml)).toBe('2026.12.16');
    expect(dateOnlyHtml).not.toContain('읽는 시간');
  });

  it('renders FeedParentBriefingRow as one quiet muted truncated line with ↳ 후속 and full title in DOM/title', () => {
    const longTitle = '빅테크 4사 중 3곳 현금흐름 마이너스, 엔비디아 AI 칩 수요는 버틸까';
    const feedHtml = renderToStaticMarkup(
      createElement(FeedParentBriefingRow, {
        parent: { slug: 'bigtech-fcf-nvidia-demand', title: longTitle },
        dataAttr: 'feed',
      }),
    );

    expect(feedHtml).toContain('data-feed-parent-link="bigtech-fcf-nvidia-demand"');
    expect(feedHtml).not.toContain('data-research-parent-link=');
    expect(feedHtml).toContain('flex min-w-0 items-center gap-1.5 text-[11.5px] leading-[1.4] text-[var(--ink-muted)]');
    expect(feedHtml).toContain('<span aria-hidden="true" class="shrink-0 text-[var(--border-ink)]">↳</span>');
    expect(feedHtml).toContain('<span class="shrink-0 font-medium">후속</span>');
    expect(feedHtml).not.toContain('이전 글');
    expect(feedHtml).toContain('href="/briefings/bigtech-fcf-nvidia-demand"');
    expect(feedHtml).toContain(`title="${longTitle}"`);
    expect(feedHtml).toContain('min-w-0 truncate text-[var(--ink-muted)]');
    expect(feedHtml).toContain('hover:underline hover:underline-offset-4');
    // No heavy resting underline class before hover/focus
    expect(feedHtml).not.toMatch(/class="[^"]*\bunderline\b[^"]*decoration-\[var\(--border-strong\)\]/);
    expect(stripHtmlTags(feedHtml)).toBe(`↳후속${longTitle}`);

    const researchHtml = renderToStaticMarkup(
      createElement(FeedParentBriefingRow, {
        parent: { slug: 'semco-apple-mlcc', title: '삼성전기, 애플 MLCC 단가 인하 요구 거절' },
        dataAttr: 'research',
      }),
    );
    expect(researchHtml).toContain('data-research-parent-link="semco-apple-mlcc"');
    expect(researchHtml).not.toContain('data-feed-parent-link=');
  });

  it('pairs each direction label atomically with its first company and preserves the E2E div > div > chip DOM contract', () => {
    const companies: FeedCompanyChip[] = [
      makeListedChip('c-nvda', '엔비디아', 'NVDA', 'benefit'),
      makeListedChip('c-amd', 'AMD', 'AMD', 'watch'),
      makeListedChip('c-intc', '인텔', 'INTC', 'watch'),
      makeListedChip('c-avgo', '브로드컴', 'AVGO', 'watch'),
      makeListedChip('c-qcom', '퀄컴', 'QCOM', 'watch'),
      makeListedChip('c-mu', '마이크론', 'MU', 'watch'),
      makeListedChip('c-arm', 'ARM', 'ARM', 'watch'),
      makeContextualChip('c-openai', 'OpenAI', 'pressure'),
      makeContextualChip('c-doc', '미국 상무부'),
    ];

    const html = renderToStaticMarkup(
      createElement(GroupedCompanyList, {
        companies,
        enableCompanyPages: true,
        compact: true,
        hiddenCount: 2,
      }),
    );

    // Outer container carries data-company-list="1" and wraps direct child <div> groups
    expect(html).toMatch(/^<div data-company-list="1" class="flex flex-wrap items-baseline/);
    const groupDivs = Array.from(
      html.matchAll(/<div class="inline-flex flex-wrap items-baseline gap-x-1 gap-y-0\.5">([\s\S]*?)<\/div>/g),
      (m) => m[1] ?? '',
    );
    expect(groupDivs).toHaveLength(4); // 수혜, 부담, 관찰, 관련

    // Each group div contains ZERO nested <div> tags so chip.closest('div').parentElement === div[data-company-list="1"]
    for (const groupBody of groupDivs) {
      expect(groupBody).not.toContain('<div');
      expect(groupBody).toContain('data-company-chip=');
      // Label + first company live inside one atomic whitespace-nowrap span
      expect(groupBody).toMatch(
        /^<span class="inline-flex shrink-0 items-baseline whitespace-nowrap"><span[^>]*>(?:수혜|부담|관찰|관련)<\/span><(?:a|span)[^>]*data-company-chip="(?:listed_stock|contextual_entity)"/,
      );
    }

    // Single-item group (수혜: 엔비디아) has no trailing comma
    expect(groupDivs[0]).toContain('수혜');
    expect(groupDivs[0]).toContain('엔비디아');
    expect(groupDivs[0]).not.toContain('>,</span>');

    // Multi-item group (관찰: 6 companies) locks '관찰' + 'AMD' + ',' together and leaves no trailing comma on last item
    const watchGroup = groupDivs[2] ?? '';
    expect(watchGroup).toMatch(
      /^<span class="inline-flex shrink-0 items-baseline whitespace-nowrap"><span[^>]*>관찰<\/span><a[^>]*>AMD<\/a><span aria-hidden="true" class="text-\[var\(--ink-muted\)\]">,<\/span><\/span>/,
    );
    expect(watchGroup).toContain('인텔');
    expect(watchGroup).toContain('ARM');
    expect(watchGroup).toMatch(/ARM<\/a><\/span>$/);

    // Compact mode omits visual (비상장) on contextual entities while keeping data-company-chip and title
    expect(html).not.toContain('(비상장)');
    expect(html).toContain('data-company-chip="contextual_entity" title="비상장 참고 주체입니다"');
    expect(html).toContain('OpenAI');
    expect(html).toContain('미국 상무부');

    // Softened hairline underline on listed stocks and +N hidden indicator
    expect(html).toContain('decoration-[var(--border-hairline)]');
    expect(html).toContain('hover:decoration-[var(--accent-ink)]');
    expect(html).not.toContain('decoration-[var(--border-strong)]');
    expect(html).toContain('+2');
    expect(html).not.toContain('rounded-2xl');
  });

  it('keeps mt-3.5 and (비상장) in non-compact mode and returns empty output for empty company arrays', () => {
    const unlisted = makeContextualChip('c-anthropic', '앤트로픽', 'watch');
    const fullHtml = renderToStaticMarkup(
      createElement(GroupedCompanyList, {
        companies: [unlisted],
        enableCompanyPages: false,
        fallbackPath: '/research',
      }),
    );
    expect(fullHtml).toContain('data-company-list="1" class="mt-3.5');
    expect(fullHtml).toContain('(비상장)');
    expect(fullHtml).toContain('data-company-chip="contextual_entity"');

    const compactSingle = renderToStaticMarkup(
      createElement(CompanyInlineLink, {
        chip: unlisted,
        enableCompanyPages: false,
        compact: true,
      }),
    );
    expect(compactSingle).not.toContain('(비상장)');
    expect(compactSingle).toContain('title="비상장 참고 주체입니다"');

    const emptyHtml = renderToStaticMarkup(
      createElement(GroupedCompanyList, {
        companies: [],
        enableCompanyPages: true,
      }),
    );
    expect(emptyHtml).toBe('');
  });
});
