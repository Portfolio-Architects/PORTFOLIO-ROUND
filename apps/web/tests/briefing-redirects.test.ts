import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { RESEARCH_TOPIC_IDS, type ResearchTopicId } from '@second-order/shared';
import {
  ARCHIVED_BRIEFING_REDIRECTS,
  getArchivedBriefingRedirectSlugs,
  resolveArchivedBriefingRedirect,
} from '../src/lib/seo/briefing-redirects.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const VALID_TOPIC_SET = new Set<ResearchTopicId>(RESEARCH_TOPIC_IDS);

const EXPECTED_REDIRECT_MAP: ReadonlyArray<readonly [string, ResearchTopicId]> = [
  ['tsmc-asml-samsung-foundry-high-na-euv-gap', 'tech'],
  ['eli-lilly-vs-novo-nordisk-glp1-oral-pill-race', 'consumer'],
  ['ai-power-grid-transformer-hd-hyundai-ge-vernova-vertiv', 'industry'],
  ['korea-defense-backlog-us-navy-mro-comparison', 'industry'],
  ['ev-slowdown-lges-ess-hyundai-toyota-hybrid', 'industry'],
];

describe('Archived briefing 301 redirect catalog and resolver', () => {
  it('resolves all 5 archived GSC slugs to valid same-origin /research?topic= shelves', () => {
    expect(ARCHIVED_BRIEFING_REDIRECTS).toHaveLength(5);
    expect(getArchivedBriefingRedirectSlugs()).toEqual(
      EXPECTED_REDIRECT_MAP.map(([slug]) => slug),
    );

    for (const [slug, expectedTopicId] of EXPECTED_REDIRECT_MAP) {
      const resolved = resolveArchivedBriefingRedirect(slug);
      expect(resolved).not.toBeNull();
      expect(resolved?.slug).toBe(slug);
      expect(resolved?.topicId).toBe(expectedTopicId);
      expect(VALID_TOPIC_SET.has(resolved!.topicId)).toBe(true);
      expect(resolved?.destination).toBe(`/research?topic=${expectedTopicId}`);
      expect(resolved?.destination.startsWith('/research?topic=')).toBe(true);
      expect(resolved?.destination.startsWith('//')).toBe(false);
      expect(resolved?.reason.trim().length).toBeGreaterThan(0);
    }

    for (const entry of ARCHIVED_BRIEFING_REDIRECTS) {
      expect(VALID_TOPIC_SET.has(entry.topicId)).toBe(true);
      expect(entry.destination).toBe(`/research?topic=${entry.topicId}`);
      expect(entry.destination.startsWith('/research?topic=')).toBe(true);
      expect(entry.destination).not.toMatch(/^https?:\/\//i);
      expect(entry.destination.startsWith('//')).toBe(false);
    }
  });

  it('normalizes case, whitespace, and leading/trailing slashes when matching slugs', () => {
    const upperAndSlashed = resolveArchivedBriefingRedirect(
      '  ///TSMC-ASML-Samsung-Foundry-High-NA-EUV-Gap///  ',
    );
    expect(upperAndSlashed?.destination).toBe('/research?topic=tech');
    expect(upperAndSlashed?.topicId).toBe('tech');

    const leadingSlash = resolveArchivedBriefingRedirect(
      '/Eli-Lilly-Vs-Novo-Nordisk-GLP1-Oral-Pill-Race',
    );
    expect(leadingSlash?.destination).toBe('/research?topic=consumer');

    const trailingSlash = resolveArchivedBriefingRedirect(
      'ev-slowdown-lges-ess-hyundai-toyota-hybrid/',
    );
    expect(trailingSlash?.destination).toBe('/research?topic=industry');
  });

  it('rejects empty, unknown, traversal, protocol, control-char, and surrogate inputs', () => {
    const rejectedInputs = [
      '',
      '   ',
      '/',
      '///',
      'unknown-briefing-slug',
      'samsung-electro-mechanics-apple-mlcc',
      '../tsmc-asml-samsung-foundry-high-na-euv-gap',
      'briefings/tsmc-asml-samsung-foundry-high-na-euv-gap',
      'tsmc-asml-samsung-foundry-high-na-euv-gap/extra',
      'https://evil.example/tsmc-asml-samsung-foundry-high-na-euv-gap',
      '//evil.example/research?topic=tech',
      'tsmc-asml-samsung-foundry-high-na-euv-gap?next=https://evil.example',
      'tsmc-asml-samsung-foundry-high-na-euv-gap#fragment',
      'tsmc-asml-samsung-foundry-high-na-euv-gap\r\nLocation: https://evil.example',
      'tsmc-asml-samsung-foundry-high-na-euv-gap\u0000',
      'tsmc-asml-samsung-foundry-high-na-euv-gap\uD800',
      '__proto__',
      'constructor',
      'toString',
    ];

    for (const input of rejectedInputs) {
      expect(resolveArchivedBriefingRedirect(input)).toBeNull();
    }
  });

  it('enforces the static contract on /briefings/[slug].astro and stays within 800-line budget', () => {
    const slugPagePath = path.resolve(__dirname, '../src/pages/briefings/[slug].astro');
    const src = fs.readFileSync(slugPagePath, 'utf-8');
    const lineCount = src.split(/\r?\n/).length;

    expect(lineCount).toBeLessThanOrEqual(800);
    expect(src).toContain(
      "import { resolveArchivedBriefingRedirect } from '../../lib/seo/briefing-redirects.js';",
    );

    const notFoundBlockStart = src.indexOf('if (!briefing) {');
    const status404Index = src.indexOf('Astro.response.status = 404;', notFoundBlockStart);
    expect(notFoundBlockStart).toBeGreaterThan(-1);
    expect(status404Index).toBeGreaterThan(notFoundBlockStart);

    const pre404Block = src.slice(notFoundBlockStart, status404Index);
    expect(pre404Block).toContain('!editorAuth.authenticated');
    expect(pre404Block).toContain('resolveArchivedBriefingRedirect(slug)');
    expect(pre404Block).toContain('status: 301');
    expect(pre404Block).toContain('Location: archivedRedirect.destination');
    expect(pre404Block).toContain("'Cache-Control': 'public, max-age=300, s-maxage=3600'");
  });
});
