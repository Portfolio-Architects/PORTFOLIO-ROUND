import { describe, expect, it } from 'vitest';
import {
  EDITORIAL_TRACKS,
  getResearchTopicDefinition,
  getResearchTopicForSector,
  getResearchTopicIdForSector,
  INDUSTRY_RESEARCH_TOPICS,
  isEditorialTrack,
  isLegacyGuideTopicParam,
  isResearchTopicId,
  RESEARCH_TOPIC_IDS,
  RESEARCH_TOPICS,
  resolveEditorialTrack,
  resolveSiteTexts,
  SECTOR_CODES,
} from '../src/index.js';

describe('Research topics taxonomy, editorial tracks, and defaults', () => {
  it('maps the 8 market sector codes to exactly one of the 4 industry topics with zero overlap and excludes other (moved to /tools FAQ)', () => {
    expect(RESEARCH_TOPIC_IDS).toEqual(['economy', 'tech', 'industry', 'consumer']);
    expect(RESEARCH_TOPICS).toHaveLength(4);
    expect(INDUSTRY_RESEARCH_TOPICS).toHaveLength(4);

    const seen = new Set<string>();
    for (const topic of RESEARCH_TOPICS) {
      expect(isResearchTopicId(topic.id)).toBe(true);
      expect(getResearchTopicDefinition(topic.id)?.label).toBe(topic.label);
      expect(topic.label.trim().length).toBeGreaterThan(0);
      expect(topic.description.trim().length).toBeGreaterThan(0);

      for (const code of topic.sectorCodes) {
        expect(seen.has(code)).toBe(false);
        seen.add(code);
        expect(getResearchTopicIdForSector(code)).toBe(topic.id);
        expect(getResearchTopicForSector(code)?.id).toBe(topic.id);
      }
    }

    for (const code of SECTOR_CODES) {
      if (code === 'other') {
        expect(seen.has(code)).toBe(false);
      } else {
        expect(seen.has(code)).toBe(true);
      }
    }

    expect(getResearchTopicIdForSector('other')).toBeNull();
    expect(getResearchTopicForSector('other')).toBeNull();
    expect(isResearchTopicId('guide')).toBe(false);
    expect(isLegacyGuideTopicParam('guide')).toBe(true);
    expect(isLegacyGuideTopicParam('GUIDE')).toBe(true);
    expect(isLegacyGuideTopicParam('tech')).toBe(false);
    expect(isResearchTopicId('invalid')).toBe(false);
  });

  it('resolves editorialTrack with explicit column precedence over sectorCode fallback', () => {
    expect(EDITORIAL_TRACKS).toEqual(['perspective', 'industry', 'tools_faq']);
    expect(isEditorialTrack('perspective')).toBe(true);
    expect(isEditorialTrack('industry')).toBe(true);
    expect(isEditorialTrack('tools_faq')).toBe(true);
    expect(isEditorialTrack('unknown')).toBe(false);

    // Explicit track strictly overrides sectorCode === 'other'
    expect(resolveEditorialTrack('perspective', 'other')).toBe('perspective');
    expect(resolveEditorialTrack('industry', 'other')).toBe('industry');
    expect(resolveEditorialTrack('tools_faq', 'macro_shift')).toBe('tools_faq');
    // Fallback when track is missing/invalid
    expect(resolveEditorialTrack(null, 'other')).toBe('tools_faq');
    expect(resolveEditorialTrack(undefined, 'semiconductor_ai')).toBe('industry');
  });

  it('provides default nav and page copy for /research via resolveSiteTexts', () => {
    const resolved = resolveSiteTexts();
    expect(resolved['nav.tab_research']).toBe('리서치');
    expect(resolved['research.title']).toBe('리서치');
    expect(resolved['research.description']).toContain('라운드의 시선');
    expect(resolved['research.empty_state']).toContain('리서치');
  });
});
