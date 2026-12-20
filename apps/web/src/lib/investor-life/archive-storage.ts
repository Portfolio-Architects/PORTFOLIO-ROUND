import { resolveStoredAvatarFromState } from './avatar-birth-core.js';
import { isBirthTierId } from './birth.js';
import { resolveCountryId } from './diorama-country.js';
import { classifyWealthBand, getAdaptiveCityLabel, LIFE_AXIS_LABELS } from './era-birth-helpers.js';
import { LEGACY_V1_ENDING_TITLES } from './legacy-v1-ending-titles.js';
import type {
  AvatarCustomization,
  BirthTierId,
  CareerId,
  CountryId,
  EndingId,
  LifeAxisId,
  LifeEndReason,
  LifeSimState,
  WealthBandId,
} from './types.js';

export const ARCHIVE_STORAGE_KEY_V2 = 'round-investor-life-archive-v2';
export const LEGACY_CODEX_STORAGE_KEY_V1 = 'round-investor-life-codex-v1';
export const MAX_ARCHIVE_ENTRIES = 200;
export const RECENT_OPENINGS_STORAGE_KEY = 'round-il-recent-openings';
export const MAX_RECENT_OPENINGS = 9;

export interface LifeArchiveRecord {
  id: string;
  runSignature: string;
  savedAt: string;
  seed: number;
  countryId?: CountryId;
  characterName?: string;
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
  avatar?: AvatarCustomization;
  finalCareer?: CareerId;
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
  removeItem?(key: string): void;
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
  if (/startup|solo_business|self_employed/.test(endingId)) return 'entrepreneur_builder';
  if (/family|suburb/.test(endingId)) return 'family_warmth';
  if (/home|reconstruction|landlord|yeonkkeul/.test(endingId)) return 'home_roots';
  if (/fire|compound|stock|contrarian|tenbagger|dividend/.test(endingId)) return 'compound_investor';
  if (/crash|imf|phoenix|debt_recovery|bankrupt/.test(endingId)) return 'crisis_survivor';
  if (/career|executive|second_act|freelance/.test(endingId)) return 'career_craft';
  if (/minimal|rural|nomad/.test(endingId)) return 'minimal_freedom';
  return 'ordinary_steady';
}

export function migrateLegacyCodexV1(rawV1: string | null): LifeArchiveRecord[] {
  if (!rawV1) return [];
  try {
    const parsed = JSON.parse(rawV1) as LegacyCodexStorageV1;
    if (!parsed || typeof parsed.unlocked !== 'object' || parsed.unlocked === null || Array.isArray(parsed.unlocked)) {
      return [];
    }
    const records: LifeArchiveRecord[] = [];
    for (const [endingId, entry] of Object.entries(parsed.unlocked)) {
      if (!entry || typeof entry !== 'object') continue;
      const legacyTitle = Object.prototype.hasOwnProperty.call(LEGACY_V1_ENDING_TITLES, endingId)
        ? LEGACY_V1_ENDING_TITLES[endingId as EndingId]
        : undefined;
      const rawNw = Number.isFinite(entry.bestNetWorthMan) ? Math.round(entry.bestNetWorthMan!) : 0;
      const bestNw = rawNw === 0 ? 0 : rawNw;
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
        legacyLine: `이전 버전 기록 (${Number.isFinite(entry.count) && entry.count! > 0 ? Math.round(entry.count!) : 1}회 도달)`,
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
    typeof r.savedAt === 'string' &&
    typeof r.birthCityName === 'string' &&
    typeof r.cohortLabel === 'string' &&
    typeof r.lifespanLabel === 'string' &&
    typeof r.title === 'string' &&
    typeof r.subtitle === 'string' &&
    typeof r.legacyLine === 'string' &&
    typeof r.lifeAxis === 'string' &&
    typeof r.wealthBand === 'string' &&
    typeof r.birthYear === 'number' &&
    Number.isFinite(r.birthYear) &&
    typeof r.finalYear === 'number' &&
    Number.isFinite(r.finalYear) &&
    typeof r.finalAge === 'number' &&
    Number.isFinite(r.finalAge) &&
    typeof r.finalNetWorthMan === 'number' &&
    Number.isFinite(r.finalNetWorthMan) &&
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
      try {
        storage.setItem(ARCHIVE_STORAGE_KEY_V2, JSON.stringify(next));
      } catch {
        // Keep migrated records in memory even if browser storage is full or read-only
      }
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
    const records = Array.isArray(archive?.records) ? archive.records : [];
    storage.setItem(
      ARCHIVE_STORAGE_KEY_V2,
      JSON.stringify({
        version: 2,
        records: records.slice(0, MAX_ARCHIVE_ENTRIES),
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
  if (!state || state.phase !== 'ended' || !state.result) return null;
  const { result, profile } = state;
  const { openEnding } = result;
  const runSignature = `${profile.seed}:${result.finalAge}:${result.endReason}:${openEnding.signature}`;

  return {
    id: `life_${profile.seed}_${result.finalAge}_${openEnding.signature}`,
    runSignature,
    savedAt,
    seed: profile.seed,
    countryId: resolveCountryId(profile.countryId),
    characterName: profile.characterName,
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
    avatar: resolveStoredAvatarFromState(state),
    finalCareer: state.career,
  };
}

export function appendLifeArchiveRecord(
  current: LifeArchiveStorage,
  record: LifeArchiveRecord,
  storageOverride?: StorageLike | null,
): { archive: LifeArchiveStorage; added: boolean } {
  const prevRecords = Array.isArray(current?.records) ? current.records : [];
  if (!record || prevRecords.some((r) => r.runSignature === record.runSignature)) {
    return { archive: current ?? { version: 2, records: prevRecords }, added: false };
  }
  const next: LifeArchiveStorage = {
    version: 2,
    records: [record, ...prevRecords].slice(0, MAX_ARCHIVE_ENTRIES),
  };
  writeLifeArchive(next, storageOverride);
  return { archive: next, added: true };
}

let recentOpeningsMemoryFallback: string[] = [];

export interface RecentOpeningStorageOptions {
  primary?: StorageLike | null;
  fallback?: StorageLike | null;
  memoryFallback?: string[];
}

function parseRecentOpeningIds(raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .slice(0, MAX_RECENT_OPENINGS);
  } catch {
    return null;
  }
}

function getDefaultPrimaryStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function getDefaultFallbackStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Reads recently played Age-0 opening IDs from localStorage (persists across closed tabs),
 * falling back cleanly to sessionStorage and in-memory state when browser storage is restricted.
 */
export function readRecentOpeningIds(options?: RecentOpeningStorageOptions): string[] {
  const memory = options?.memoryFallback ?? recentOpeningsMemoryFallback;
  const primary = options?.primary !== undefined ? options.primary : getDefaultPrimaryStorage();
  const fallback = options?.fallback !== undefined ? options.fallback : getDefaultFallbackStorage();

  if (primary) {
    try {
      const fromPrimary = parseRecentOpeningIds(primary.getItem(RECENT_OPENINGS_STORAGE_KEY));
      if (fromPrimary) {
        if (!options?.memoryFallback) {
          recentOpeningsMemoryFallback = [...fromPrimary];
        }
        return fromPrimary;
      }
    } catch {
      // Fall through to sessionStorage / memory fallback
    }
  }

  if (fallback) {
    try {
      const fromFallback = parseRecentOpeningIds(fallback.getItem(RECENT_OPENINGS_STORAGE_KEY));
      if (fromFallback) {
        if (!options?.memoryFallback) {
          recentOpeningsMemoryFallback = [...fromFallback];
        }
        if (primary) {
          try {
            primary.setItem(RECENT_OPENINGS_STORAGE_KEY, JSON.stringify(fromFallback));
          } catch {
            // Keep fallback/memory only if primary storage is blocked or full
          }
        }
        return fromFallback;
      }
    } catch {
      // Fall through to memory fallback
    }
  }

  return memory.slice(0, MAX_RECENT_OPENINGS);
}

/**
 * Persists recently played Age-0 opening IDs to localStorage with automatic fallback to
 * sessionStorage and in-memory buffer if storage throws (quota/private browsing).
 */
export function writeRecentOpeningIds(
  ids: readonly string[],
  options?: RecentOpeningStorageOptions,
): void {
  const sanitized = (Array.isArray(ids) ? ids : [])
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .slice(0, MAX_RECENT_OPENINGS);
  if (options?.memoryFallback) {
    options.memoryFallback.splice(0, options.memoryFallback.length, ...sanitized);
  } else {
    recentOpeningsMemoryFallback = [...sanitized];
  }

  const serialized = JSON.stringify(sanitized);
  const primary = options?.primary !== undefined ? options.primary : getDefaultPrimaryStorage();
  if (primary) {
    try {
      primary.setItem(RECENT_OPENINGS_STORAGE_KEY, serialized);
      return;
    } catch {
      // Clear any stale entry in primary so subsequent reads see the fresher fallback/memory state
      try {
        primary.removeItem?.(RECENT_OPENINGS_STORAGE_KEY);
      } catch {
        // Ignore storage removal errors
      }
    }
  }

  const fallback = options?.fallback !== undefined ? options.fallback : getDefaultFallbackStorage();
  if (fallback) {
    try {
      fallback.setItem(RECENT_OPENINGS_STORAGE_KEY, serialized);
    } catch {
      // Memory fallback already updated above
    }
  }
}
