export const SECTOR_CODES = [
  'semiconductor_ai',
  'power_energy',
  'bio_health',
  'defense_shipbuilding',
  'mobility_battery',
  'consumer_platform',
  'materials_industrial',
  'macro_shift',
  'other',
] as const;

export type SectorCode = (typeof SECTOR_CODES)[number];

export interface SectorDefinition {
  code: SectorCode;
  defaultLabel: string;
  colorHex: string;
  sortOrder: number;
}

export interface SectorRecord extends SectorDefinition {
  customLabel: string | null;
  displayLabel: string;
}

/**
 * 9개 고정 섹터 정의와 시그니처 팔레트 (거시·금융 축 포함).
 * 화면 표시명(customLabel)은 관리자 CMS에서 자유롭게 변경 가능하지만,
 * 코드와 시그니처 색상은 데이터 일관성과 도넛 아이덴티티를 위해 고정한다.
 */
export const DEFAULT_SECTORS: readonly SectorDefinition[] = [
  {
    code: 'semiconductor_ai',
    defaultLabel: '반도체·AI',
    colorHex: '#2B5CE6', // Cobalt Ink
    sortOrder: 1,
  },
  {
    code: 'power_energy',
    defaultLabel: '전력·에너지',
    colorHex: '#C87D18', // Ochre Amber
    sortOrder: 2,
  },
  {
    code: 'bio_health',
    defaultLabel: '바이오·헬스',
    colorHex: '#1E8A7A', // Deep Teal
    sortOrder: 3,
  },
  {
    code: 'defense_shipbuilding',
    defaultLabel: '방산·조선',
    colorHex: '#475569', // Steel Slate
    sortOrder: 4,
  },
  {
    code: 'mobility_battery',
    defaultLabel: '모빌리티·배터리',
    colorHex: '#2A8C58', // Forest Green
    sortOrder: 5,
  },
  {
    code: 'consumer_platform',
    defaultLabel: '소비·플랫폼',
    colorHex: '#C95248', // Coral Terracotta
    sortOrder: 6,
  },
  {
    code: 'materials_industrial',
    defaultLabel: '소재·산업재',
    colorHex: '#6B58B8', // Muted Indigo
    sortOrder: 7,
  },
  {
    code: 'macro_shift',
    defaultLabel: '거시·금융',
    colorHex: '#8C5A3C', // Warm Umber
    sortOrder: 8,
  },
  {
    code: 'other',
    defaultLabel: '절세·자산관리',
    colorHex: '#8A94A6', // Cool Gray
    sortOrder: 9,
  },
] as const;

const SECTOR_MAP = new Map<SectorCode, SectorDefinition>(
  DEFAULT_SECTORS.map((s) => [s.code, s]),
);

export function isSectorCode(value: unknown): value is SectorCode {
  return typeof value === 'string' && SECTOR_MAP.has(value as SectorCode);
}

export function getSectorDefinition(code: SectorCode): SectorDefinition {
  const found = SECTOR_MAP.get(code);
  if (!found) {
    return SECTOR_MAP.get('other')!;
  }
  return found;
}

export function resolveSectors(
  dbRows: Array<{
    code: string;
    default_label?: string;
    custom_label?: string | null;
    color_hex?: string;
    sort_order?: number;
  }> = [],
): SectorRecord[] {
  const safeRows = Array.isArray(dbRows) ? dbRows : [];
  const rowMap = new Map<string, (typeof safeRows)[number]>();
  for (const r of safeRows) {
    if (r && typeof r.code === 'string') {
      rowMap.set(r.code, r);
    }
  }
  return DEFAULT_SECTORS.map((def) => {
    const row = rowMap.get(def.code);
    const custom = typeof row?.custom_label === 'string' ? row.custom_label.trim() || null : null;
    return {
      code: def.code,
      defaultLabel: def.defaultLabel,
      customLabel: custom,
      displayLabel: custom ?? def.defaultLabel,
      colorHex: def.colorHex,
      sortOrder: def.sortOrder,
    };
  });
}
