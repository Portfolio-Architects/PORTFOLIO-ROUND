/**
 * Runtime loader and lookup table for static Investor-Life event narrative prose
 * extracted into a content-hashed JSON asset (`/_astro/event-copy.<hash>.json`)
 * during production browser builds.
 *
 * In dev mode, Vitest, and Node CLI simulations, the placeholders below remain
 * unreplaced (`hasExternalEventCopyManifest() === false`), so `ensureEventCopyLoaded()`
 * is a zero-fetch no-op and TypeScript event modules use their inline strings directly.
 */

const EVENT_COPY_ASSET_URL_PLACEHOLDER = '__INVESTOR_LIFE_EVENT_COPY_URL__';
const EVENT_COPY_ASSET_URL: string = EVENT_COPY_ASSET_URL_PLACEHOLDER;
const EVENT_COPY_EXPECTED_COUNT: number = /* __INVESTOR_LIFE_EVENT_COPY_COUNT__ */ 0;

let loadedTable: readonly string[] | null = null;
let loadPromise: Promise<void> | null = null;

export function hasExternalEventCopyManifest(): boolean {
  return (
    EVENT_COPY_EXPECTED_COUNT > 0 &&
    EVENT_COPY_ASSET_URL.startsWith('/') &&
    !EVENT_COPY_ASSET_URL.includes('__INVESTOR_LIFE_')
  );
}

export function getEventCopyManifestMeta(): { url: string; expectedCount: number } {
  return {
    url: EVENT_COPY_ASSET_URL,
    expectedCount: EVENT_COPY_EXPECTED_COUNT,
  };
}

export function hasLoadedEventCopyTable(): boolean {
  return loadedTable !== null;
}

export function registerEventCopyTable(table: readonly string[]): void {
  loadedTable = table;
}

export function resetEventCopyTableForTests(): void {
  loadedTable = null;
  loadPromise = null;
}

export function decodeEventCopyPayload(
  parsed: unknown,
  expectedCount: number,
): readonly string[] | null {
  if (Array.isArray(parsed)) {
    return parsed.length === expectedCount && parsed.every((entry) => typeof entry === 'string')
      ? (parsed as readonly string[])
      : null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const rec = parsed as Record<string, unknown>;
  if (
    rec.v !== 1 ||
    typeof rec.k !== 'string' ||
    typeof rec.d !== 'string' ||
    rec.k.length !== rec.d.length
  ) {
    return null;
  }
  const decodeMap = new Map<number, string>();
  for (let i = 0; i < rec.k.length; i += 1) {
    decodeMap.set(rec.k.charCodeAt(i), rec.d[i]!);
  }
  if (decodeMap.size !== rec.k.length) return null;

  const decodeStr = (encoded: string): string => {
    let out = '';
    for (let i = 0; i < encoded.length; i += 1) {
      const mapped = decodeMap.get(encoded.charCodeAt(i));
      out += mapped !== undefined ? mapped : encoded[i]!;
    }
    return out;
  };

  if (typeof rec.t === 'string') {
    const parts = rec.t.split('\n');
    return parts.length === expectedCount ? parts.map(decodeStr) : null;
  }
  if (
    Array.isArray(rec.t) &&
    rec.t.length === expectedCount &&
    rec.t.every((entry) => typeof entry === 'string')
  ) {
    return (rec.t as string[]).map(decodeStr);
  }
  return null;
}

/**
 * Fetches and validates the external content-hashed event copy JSON table before
 * production event-pack modules evaluate. Throws on network/validation failure
 * and clears the in-flight promise so subsequent user retries recover cleanly.
 */
export async function ensureEventCopyLoaded(
  options: { urlOverride?: string; expectedCountOverride?: number } = {},
): Promise<void> {
  const url = options.urlOverride ?? EVENT_COPY_ASSET_URL;
  const expectedCount = options.expectedCountOverride ?? EVENT_COPY_EXPECTED_COUNT;
  const hasManifest =
    expectedCount > 0 && url.startsWith('/') && !url.includes('__INVESTOR_LIFE_');

  if (!hasManifest) return;
  if (loadedTable && loadedTable.length === expectedCount) return;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      if (typeof fetch !== 'function') {
        throw new Error('Fetch API is unavailable for loading Investor-Life event copy');
      }
      const res = await fetch(url, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`Failed to load Investor-Life event copy (${res.status})`);
      }
      const parsed: unknown = await res.json();
      const decoded = decodeEventCopyPayload(parsed, expectedCount);
      if (!decoded) {
        throw new Error(
          `Invalid Investor-Life event copy payload (expected ${expectedCount} strings)`,
        );
      }
      loadedTable = decoded;
    } catch (err) {
      loadPromise = null;
      throw err;
    }
  })();

  return loadPromise;
}

export function __ilText(index: number): string {
  const value = loadedTable?.[index];
  if (typeof value !== 'string') {
    throw new Error(`Investor-Life event copy entry #${index} requested before copy table loaded`);
  }
  return value;
}

/**
 * Sequential table cursor bound to a contiguous module slice in the external copy table.
 * Eliminates high-entropy per-call integer literals in compiled event packs while preserving
 * exact deterministic runtime lookups.
 */
export function __ilCursor(
  startIndex: number,
): readonly [() => string, (count: number) => readonly string[]] {
  let cursor = startIndex;
  const next = (): string => __ilText(cursor++);
  const take = (count: number): readonly string[] => {
    const out: string[] = [];
    for (let i = 0; i < count; i += 1) {
      out.push(__ilText(cursor++));
    }
    return out;
  };
  return [next, take];
}
