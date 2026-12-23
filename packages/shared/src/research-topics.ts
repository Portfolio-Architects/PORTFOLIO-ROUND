import type { SectorCode } from './sectors.js';

export const RESEARCH_TOPIC_IDS = ['economy', 'tech', 'industry', 'consumer'] as const;

export type ResearchTopicId = (typeof RESEARCH_TOPIC_IDS)[number];

export interface ResearchTopicDefinition {
  id: ResearchTopicId;
  label: string;
  description: string;
  colorHex: string;
  sectorCodes: readonly SectorCode[];
}

/**
 * 4 everyday-friendly market/industry research shelves mapped deterministically from the
 * 8 market sector codes (`other` / `tools_faq` guides now live under `/tools#tools-faq`).
 */
export const INDUSTRY_RESEARCH_TOPICS: readonly ResearchTopicDefinition[] = [
  {
    id: 'economy',
    label: '경제·환율',
    description: '금리, 환율, 물가, 거시 자산',
    colorHex: '#8C5A3C',
    sectorCodes: ['macro_shift'],
  },
  {
    id: 'tech',
    label: 'AI·반도체',
    description: '빅테크, 반도체, 부품 공급망',
    colorHex: '#2B5CE6',
    sectorCodes: ['semiconductor_ai'],
  },
  {
    id: 'industry',
    label: '산업·에너지',
    description: '전력, 자동차, 배터리, 방산',
    colorHex: '#C87D18',
    sectorCodes: [
      'power_energy',
      'defense_shipbuilding',
      'mobility_battery',
      'materials_industrial',
    ],
  },
  {
    id: 'consumer',
    label: '소비·바이오',
    description: '여행, 플랫폼, 헬스케어',
    colorHex: '#1E8A7A',
    sectorCodes: ['consumer_platform', 'bio_health'],
  },
] as const;

/** Alias kept for backward compatibility across consumers. */
export const RESEARCH_TOPICS: readonly ResearchTopicDefinition[] = INDUSTRY_RESEARCH_TOPICS;

const TOPIC_BY_ID = new Map<ResearchTopicId, ResearchTopicDefinition>(
  INDUSTRY_RESEARCH_TOPICS.map((topic) => [topic.id, topic]),
);

const TOPIC_BY_SECTOR = new Map<SectorCode, ResearchTopicDefinition>();
for (const topic of INDUSTRY_RESEARCH_TOPICS) {
  for (const code of topic.sectorCodes) {
    TOPIC_BY_SECTOR.set(code, topic);
  }
}

export function isResearchTopicId(value: unknown): value is ResearchTopicId {
  return typeof value === 'string' && TOPIC_BY_ID.has(value as ResearchTopicId);
}

export function isLegacyGuideTopicParam(value: unknown): boolean {
  return typeof value === 'string' && value.trim().toLowerCase() === 'guide';
}

export function getResearchTopicDefinition(
  id: ResearchTopicId,
): ResearchTopicDefinition | undefined {
  return TOPIC_BY_ID.get(id);
}

export function getResearchTopicForSector(
  sectorCode: SectorCode,
): ResearchTopicDefinition | null {
  return TOPIC_BY_SECTOR.get(sectorCode) ?? null;
}

export function getResearchTopicIdForSector(sectorCode: SectorCode): ResearchTopicId | null {
  return TOPIC_BY_SECTOR.get(sectorCode)?.id ?? null;
}
