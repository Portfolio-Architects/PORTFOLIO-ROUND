import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { isSafeUrl, renderSafeMarkdown, sanitizeHtmlStrict } from '../src/lib/markdown.js';
import { fetchPublishedColumnBySlug, fetchPublishedColumns } from '../src/lib/queries/columns.js';
import { pruneExpiredDedupRows, rollbackDedupClaims } from '../src/lib/queries/dedup-shared.js';
import { fetchListedCompanyDetail } from '../src/lib/queries/details.js';

describe('Columns archive, reverse company linkage, and XSS-safe Markdown (Task 13)', () => {
  it('filters published columns by sector/query and links bidirectionally to listed companies', async () => {
    const db = createSeededTestD1();
    try {
      const allCols = await fetchPublishedColumns(db);
      expect(allCols).toHaveLength(2);

      const powerCols = await fetchPublishedColumns(db, { sector: 'power_energy' });
      expect(powerCols).toHaveLength(1);
      expect(powerCols[0]?.slug).toBe('reading-ai-capex-through-transformer-lead-times');

      const detail = await fetchPublishedColumnBySlug(
        db,
        'why-margin-pressure-reports-reveal-pricing-power',
      );
      expect(detail).not.toBeNull();
      expect(detail?.companies.some((c) => c.ticker === '005930')).toBe(true);

      // Reverse link check on company detail page
      const samsung = await fetchListedCompanyDetail(db, 'kr', '005930');
      expect(
        samsung?.relatedColumns.some(
          (c) => c.slug === 'why-margin-pressure-reports-reveal-pricing-power',
        ),
      ).toBe(true);

      // Unsafe cover_image_url on columns and source_url on company timeline are sanitized at query layer (RSI Cycle 73)
      await db
        .prepare("UPDATE columns SET cover_image_url = '//evil.example/col.png' WHERE slug = 'why-margin-pressure-reports-reveal-pricing-power'")
        .run();
      await db
        .prepare("UPDATE briefings SET source_url = 'javascript:alert(1)' WHERE id = 'brf-dell-memory-01'")
        .run();
      const sanitizedCol = await fetchPublishedColumnBySlug(
        db,
        'why-margin-pressure-reports-reveal-pricing-power',
      );
      expect(sanitizedCol?.coverImageUrl).toBe('');
      const sanitizedCols = await fetchPublishedColumns(db);
      expect(
        sanitizedCols.find((c) => c.slug === 'why-margin-pressure-reports-reveal-pricing-power')?.coverImageUrl,
      ).toBe('');
      const sanitizedSamsung = await fetchListedCompanyDetail(db, 'kr', '005930');
      const dellItem = sanitizedSamsung?.briefingTimeline.find((b) => b.briefingId === 'brf-dell-memory-01');
      expect(dellItem?.sourceUrl).toBe('');

      // Dedup helpers reject unknown table names and extreme retentionDays without throwing
      await expect(
        rollbackDedupClaims(db, 'briefings' as never, 'k', null, false),
      ).resolves.toBeUndefined();
      await expect(
        pruneExpiredDedupRows(db, 'tool_submission_dedup', Date.now(), 1e15),
      ).resolves.toBeUndefined();
    } finally {
      db.close();
    }
  });

  it('strips malicious script/event-handler/javascript-URL/svg/iframe XSS payloads while generating TOC', () => {
    const maliciousMarkdown = [
      '## 안전한 소제목',
      '',
      '정상 문단입니다. <script>alert("xss")</script>',
      '',
      '<img src="x" onerror="alert(1)" />',
      '',
      '<svg onload="alert(2)"><script>alert(3)</script></svg>',
      '',
      '<iframe src="https://evil.example.com"></iframe>',
      '',
      '[위험 링크](javascript:alert(1))',
      '',
      '<a href="&#x6a;avascript:alert(1)" onclick="steal()">Entity XSS</a>',
      '',
      '[안전 링크](https://www.reuters.com/)',
      '',
      '### 하위 소제목',
      '',
      '![정상 이미지](/api/media/columns/test.png)',
    ].join('\n');

    const { html, toc } = renderSafeMarkdown(maliciousMarkdown);

    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/onerror/i);
    expect(html).not.toMatch(/onload/i);
    expect(html).not.toMatch(/onclick/i);
    expect(html).not.toMatch(/javascript:/i);
    expect(html).not.toMatch(/<svg/i);
    expect(html).not.toMatch(/<iframe/i);
    expect(html).toContain('href="https://www.reuters.com/"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('src="/api/media/columns/test.png"');

    expect(toc).toHaveLength(2);
    expect(toc[0]?.level).toBe(2);
    expect(toc[0]?.text).toBe('안전한 소제목');
    expect(toc[1]?.level).toBe(3);

    // Direct sanitizer check for unquoted attributes, data:text/html, nested tag reconstruction,
    // backslash protocol-relative URLs, uppercase HTTPS, and no double-escaped &amp;
    const direct = sanitizeHtmlStrict(
      '<a href=data:text/html,<script>alert(1)</script> onmouseover=evil()>click</a>',
    );
    expect(direct).not.toContain('data:text/html');
    expect(direct).not.toContain('onmouseover');

    const nested = sanitizeHtmlStrict('<sc<style></style>ript>alert(1)</sc<style></style>ript>');
    expect(nested).not.toMatch(/<script/i);
    expect(nested).not.toContain('alert(1)');

    expect(isSafeUrl('/\\evil.com')).toBe(false);
    expect(isSafeUrl('//evil.com')).toBe(false);

    const upperHttps = sanitizeHtmlStrict('<a href="HTTPS://example.com/a?x=1&amp;y=2">ok</a>');
    expect(upperHttps).toContain('href="HTTPS://example.com/a?x=1&amp;y=2"');
    expect(upperHttps).not.toContain('&amp;amp;');
    expect(upperHttps).toContain('rel="noopener noreferrer"');

    const preAttrHeading = renderSafeMarkdown('<h2 id="legacy">기존 ID 포함 제목</h2>');
    expect(preAttrHeading.toc).toHaveLength(1);
    expect(preAttrHeading.toc[0]?.text).toBe('기존 ID 포함 제목');

    // Credential-embedded phishing URLs must be rejected by isSafeUrl and stripped from sanitized links (RSI Cycle 59)
    expect(isSafeUrl('https://roundfolio.net@evil.example/login')).toBe(false);
    expect(isSafeUrl('https://user:pass@example.com/secret')).toBe(false);
    const credLink = sanitizeHtmlStrict('<a href="https://roundfolio.net@evil.example/p">go</a>');
    expect(credLink).not.toContain('evil.example');

    // Unclosed <script>/<style> blocks are fully stripped, self-closing dangerous tags preserve trailing text,
    // relative traversal/backslash/whitespace URLs are rejected, and headingSlug avoids lone surrogates (RSI Cycle 74)
    expect(sanitizeHtmlStrict('앞<script>alert(1)')).toBe('앞');
    expect(sanitizeHtmlStrict('앞<style>body{display:none}')).toBe('앞');
    expect(sanitizeHtmlStrict('앞<iframe src="https://evil.example" />뒤')).toBe('앞뒤');
    expect(isSafeUrl('/api/media/../secret.png')).toBe(false);
    expect(isSafeUrl('/api/media/bad\\path.png')).toBe(false);
    expect(isSafeUrl('/api/media/bad path.png')).toBe(false);
    expect(isSafeUrl('/api/media/good-image.webp?v=2')).toBe(true);
    const emojiHeading = renderSafeMarkdown(`## ${'a'.repeat(71)}📊`);
    expect(emojiHeading.toc[0]?.id.isWellFormed()).toBe(true);
  });
});
