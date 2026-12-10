import { isBirthTierId } from './birth.js';
import { classifyWealthBand, getAdaptiveCityLabel, LIFE_AXIS_LABELS } from './era-context.js';
import { LEGACY_V1_ENDING_TITLES } from './legacy-v1-ending-titles.js';
import type {
  BirthTierId,
  EndingId,
  LifeAxisId,
  LifeEndReason,
  LifeSimState,
  WealthBandId,
} from './types.js';

export const ARCHIVE_STORAGE_KEY_V2 = 'round-investor-life-archive-v2';
export const LEGACY_CODEX_STORAGE_KEY_V1 = 'round-investor-life-codex-v1';
export const MAX_ARCHIVE_ENTRIES = 200;

export interface LifeArchiveRecord {
  id: string;
  runSignature: string;
  savedAt: string;
  seed: number;
  birthYear: number;
  finalYear: number;
  birthCityName: string;
  birthTier: BirthTierId;
  cohortLabel: string;
  finalAge: number;
  endReason: LifeEndReason;
  lifespanLabel: string;
  title: string;
  subtitle: string;
  legacyLine: string;
  finalNetWorthMan: number;
  lifeAxis: LifeAxisId;
  lifeAxisLabel: string;
  wealthBand: WealthBandId;
  turnCount: number;
  bioAugmentLevel: number;
  migratedFromV1?: boolean;
}

export interface LifeArchiveStorage {
  version: 2;
  records: LifeArchiveRecord[];
}

interface LegacyCodexEntryV1 {
  count?: number;
  firstUnlockedAt?: string;
  bestNetWorthMan?: number;
}

interface LegacyCodexStorageV1 {
  unlocked?: Record<string, LegacyCodexEntryV1>;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getBrowserStorage(storageOverride?: StorageLike | null): StorageLike | null {
  if (storageOverride !== undefined) return storageOverride;
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function mapLegacyEndingToAxis(endingId: string): LifeAxisId {
  if (endingId.includes('startup') || endingId.includes('solo_business') || endingId.includes('self_employed')) {
    return 'entrepreneur_builder';
  }
  if (endingId.includes('family') || endingId.includes('suburb')) return 'family_warmth';
  if (endingId.includes('home') || endingId.includes('reconstruction') || endingId.includes('landlord') || endingId.includes('yeonkkeul')) {
    return 'home_roots';
  }
  if (endingId.includes('fire') || endingId.includes('compound') || endingId.includes('stock') || endingId.includes('contrarian') || endingId.includes('tenbagger') || endingId.includes('dividend')) {
    return 'compound_investor';
  }
  if (endingId.includes('crash') || endingId.includes('imf') || endingId.includes('phoenix') || endingId.includes('debt_recovery') || endingId.includes('bankrupt')) {
    return 'crisis_survivor';
  }
  if (endingId.includes('career') || endingId.includes('executive') || endingId.includes('second_act') || endingId.includes('freelance')) {
    return 'career_craft';
  }
  if (endingId.includes('minimal') || endingId.includes('rural') || endingId.includes('nomad')) {
    return 'minimal_freedom';
  }
  return 'ordinary_steady';
}

export function migrateLegacyCodexV1(rawV1: string | null): LifeArchiveRecord[] {
  if (!rawV1) return [];
  try {
    const parsed = JSON.parse(rawV1) as LegacyCodexStorageV1;
    if (!parsed || typeof parsed.unlocked !== 'object' || parsed.unlocked === null) {
      return [];
    }
    const records: LifeArchiveRecord[] = [];
    for (const [endingId, entry] of Object.entries(parsed.unlocked)) {
      if (!entry || typeof entry !== 'object') continue;
      const legacyTitle = LEGACY_V1_ENDING_TITLES[endingId as EndingId];
      const bestNw = Number.isFinite(entry.bestNetWorthMan) ? Math.round(entry.bestNetWorthMan!) : 0;
      const lifeAxis = mapLegacyEndingToAxis(endingId);
      const wealthBand = classifyWealthBand(bestNw);
      records.push({
        id: `v1_${endingId}`,
        runSignature: `v1_migrated:${endingId}`,
        savedAt: typeof entry.firstUnlockedAt === 'string' ? entry.firstUnlockedAt : new Date().toISOString(),
        seed: 0,
        birthYear: 1985,
        finalYear: 2045,
        birthCityName: '이전 버전 기록',
        birthTier: 'middle',
        cohortLabel: '이전 버전 아카이브',
        finalAge: 60,
        endReason: 'retirement_60',
        lifespanLabel: '60세 은퇴 정산',
        title: legacyTitle ?? endingId,
        subtitle: '이전 버전에서 발견한 인생 기록입니다.',
        legacyLine: `이전 버전 기록 (${Math.max(1, Number(entry.count) || 1)}회 도달)`,
        finalNetWorthMan: bestNw,
        lifeAxis,
        lifeAxisLabel: LIFE_AXIS_LABELS[lifeAxis],
        wealthBand,
        turnCount: 50,
        bioAugmentLevel: 0,
        migratedFromV1: true,
      });
    }
    return records.slice(0, MAX_ARCHIVE_ENTRIES);
  } catch {
    return [];
  }
}

function isValidArchiveRecord(value: unknown): value is LifeArchiveRecord {
  if (!value || typeof value !== 'object') return false;
  const r = value as Partial<LifeArchiveRecord>;
  return (
    typeof r.id === 'string' &&
    typeof r.runSignature === 'string' &&
    typeof r.title === 'string' &&
    typeof r.birthYear === 'number' &&
    typeof r.finalYear === 'number' &&
    typeof r.finalAge === 'number' &&
    typeof r.finalNetWorthMan === 'number' &&
    isBirthTierId(r.birthTier)
  );
}

export function readLifeArchive(storageOverride?: StorageLike | null): LifeArchiveStorage {
  const storage = getBrowserStorage(storageOverride);
  if (!storage) return { version: 2, records: [] };

  try {
    const rawV2 = storage.getItem(ARCHIVE_STORAGE_KEY_V2);
    if (rawV2) {
      const parsed = JSON.parse(rawV2) as LifeArchiveStorage;
      if (parsed && parsed.version === 2 && Array.isArray(parsed.records)) {
        const validRecords = parsed.records
          .filter(isValidArchiveRecord)
          .slice(0, MAX_ARCHIVE_ENTRIES);
        return { version: 2, records: validRecords };
      }
    }

    // Safe one-time migration from v1 codex storage (preserves v1 key untouched)
    const migrated = migrateLegacyCodexV1(storage.getItem(LEGACY_CODEX_STORAGE_KEY_V1));
    const next: LifeArchiveStorage = { version: 2, records: migrated };
    if (migrated.length > 0) {
      storage.setItem(ARCHIVE_STORAGE_KEY_V2, JSON.stringify(next));
    }
    return next;
  } catch {
    return { version: 2, records: [] };
  }
}

export function writeLifeArchive(
  archive: LifeArchiveStorage,
  storageOverride?: StorageLike | null,
): void {
  const storage = getBrowserStorage(storageOverride);
  if (!storage) return;
  try {
    storage.setItem(
      ARCHIVE_STORAGE_KEY_V2,
      JSON.stringify({
        version: 2,
        records: archive.records.slice(0, MAX_ARCHIVE_ENTRIES),
      }),
    );
  } catch {
    // Ignore browser quota errors
  }
}

export function buildArchiveRecordFromState(
  state: LifeSimState,
  savedAt = new Date().toISOString(),
): LifeArchiveRecord | null {
  if (state.phase !== 'ended' || !state.result) return null;
  const { result, profile } = state;
  const { openEnding } = result;
  const runSignature = `${profile.seed}:${result.finalAge}:${result.endReason}:${openEnding.signature}`;

  return {
    id: `life_${profile.seed}_${result.finalAge}_${openEnding.signature}`,
    runSignature,
    savedAt,
    seed: profile.seed,
    birthYear: profile.birthYear,
    finalYear: result.finalYear,
    birthCityName: getAdaptiveCityLabel(profile.birthCityName, profile.birthYear),
    birthTier: profile.birthTier,
    cohortLabel: profile.cohortLabel,
    finalAge: result.finalAge,
    endReason: result.endReason,
    lifespanLabel: openEnding.lifespanLabel,
    title: openEnding.title,
    subtitle: openEnding.subtitle,
    legacyLine: openEnding.legacyLine,
    finalNetWorthMan: result.finalNetWorthMan,
    lifeAxis: openEnding.lifeAxis,
    lifeAxisLabel: openEnding.lifeAxisLabel,
    wealthBand: openEnding.wealthBand,
    turnCount: result.turnCount,
    bioAugmentLevel: result.bioAugmentLevel,
  };
}

export function appendLifeArchiveRecord(
  current: LifeArchiveStorage,
  record: LifeArchiveRecord,
  storageOverride?: StorageLike | null,
): { archive: LifeArchiveStorage; added: boolean } {
  if (current.records.some((r) => r.runSignature === record.runSignature)) {
    return { archive: current, added: false };
  }
  const next: LifeArchiveStorage = {
    version: 2,
    records: [record, ...current.records].slice(0, MAX_ARCHIVE_ENTRIES),
  };
  writeLifeArchive(next, storageOverride);
  return { archive: next, added: true };
}
