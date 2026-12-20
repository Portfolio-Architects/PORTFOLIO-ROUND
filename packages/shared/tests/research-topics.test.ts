import { describe, expect, it } from 'vitest';
import {
  getResearchTopicDefinition,
  getResearchTopicForSector,
  getResearchTopicIdForSector,
  isResearchTopicId,
  RESEARCH_TOPIC_IDS,
  RESEARCH_TOPICS,
  resolveSiteTexts,
  SECTOR_CODES,
} from '../src/index.js';

describe('Research topics taxonomy and defaults', () => {
  it('maps every sector code (including other -> guide) to exactly one of the 5 public topics with zero overlap', () => {
    expect(RESEARCH_TOPIC_IDS).toEqual(['economy', 'tech', 'industry', 'consumer', 'guide']);
    expect(RESEARCH_TOPICS).toHaveLength(5);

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
      expect(seen.has(code)).toBe(true);
    }

    expect(getResearchTopicIdForSector('other')).toBe('guide');
    expect(getResearchTopicForSector('other')?.label).toBe('절세·자산관리');
    expect(isResearchTopicId('invalid')).toBe(false);
  });

  it('provides default nav and page copy for /research via resolveSiteTexts', () => {
    const resolved = resolveSiteTexts();
    expect(resolved['nav.tab_research']).toBe('리서치');
    expect(resolved['research.title']).toBe('리서치');
    expect(resolved['research.description']).toContain('주제');
    expect(resolved['research.empty_state']).toContain('리서치');
  });
});
