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

const isStr = (v: unknown): v is string => typeof v === 'string';
const isManifestValid = (url: string, count: number): boolean =>
  count > 0 && url.startsWith('/') && !url.includes('__INVESTOR_LIFE_');

export function hasExternalEventCopyManifest(): boolean {
  return isManifestValid(EVENT_COPY_ASSET_URL, EVENT_COPY_EXPECTED_COUNT);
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
    return parsed.length === expectedCount && parsed.every(isStr)
      ? (parsed as readonly string[])
      : null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const rec = parsed as Record<string, unknown>;
  if (rec.v !== 1 || !isStr(rec.k) || !isStr(rec.d) || rec.k.length !== rec.d.length) return null;

  const direct = new Map<string, string>();
  for (let i = 0; i < rec.k.length; i += 1) direct.set(rec.k[i]!, rec.d[i]!);
  if (direct.size !== rec.k.length) return null;

  if (rec.wk !== undefined || rec.w !== undefined) {
    if (!isStr(rec.wk) || !Array.isArray(rec.w) || rec.wk.length !== rec.w.length || !rec.w.every(isStr)) {
      return null;
    }
    for (let i = 0; i < rec.wk.length; i += 1) {
      const ch = rec.wk[i]!;
      if (direct.has(ch)) return null;
      direct.set(ch, rec.w[i]!);
    }
  }

  let pfx = '';
  let alpha = '';
  let d2 = '';
  if (rec.p !== undefined || rec.a !== undefined || rec.d2 !== undefined) {
    if (!isStr(rec.p) || !isStr(rec.a) || !isStr(rec.d2) || !rec.a.length || rec.d2.length > rec.p.length * rec.a.length) {
      return null;
    }
    for (let i = 0; i < rec.p.length; i += 1) {
      const ch = rec.p[i]!;
      if (direct.has(ch) || rec.p.indexOf(ch, i + 1) >= 0) return null;
    }
    for (let i = 0; i < rec.a.length; i += 1) {
      if (rec.a.indexOf(rec.a[i]!, i + 1) >= 0) return null;
    }
    pfx = rec.p;
    alpha = rec.a;
    d2 = rec.d2;
  }

  if (rec.s !== undefined && (!isStr(rec.s) || rec.s.length !== 1)) return null;
  const rawList = isStr(rec.t)
    ? rec.t.split(isStr(rec.s) ? rec.s : '\n')
    : Array.isArray(rec.t) && rec.t.every(isStr)
      ? (rec.t as string[])
      : null;
  if (!rawList || rawList.length !== expectedCount) return null;

  const decoded: string[] = [];
  for (const item of rawList) {
    let out = '';
    for (let i = 0; i < item.length; i += 1) {
      const ch = item[i]!;
      const pi = pfx ? pfx.indexOf(ch) : -1;
      if (pi >= 0) {
        const si = i + 1 < item.length ? alpha.indexOf(item[++i]!) : -1;
        const ch2 = si >= 0 ? d2[pi * alpha.length + si] : undefined;
        if (ch2 === undefined) return null;
        out += ch2;
      } else {
        out += direct.get(ch) ?? ch;
      }
    }
    decoded.push(out);
  }
  return decoded;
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
  if (!isManifestValid(url, expectedCount)) return;
  if (loadedTable && loadedTable.length === expectedCount) return;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    try {
      if (typeof fetch !== 'function') {
        throw new Error('Fetch API is unavailable for loading Investor-Life event copy');
      }
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Failed to load Investor-Life event copy (${res.status})`);
      const decoded = decodeEventCopyPayload(await res.json(), expectedCount);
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
  if (!isStr(value)) {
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
  return [next, (count: number) => Array.from({ length: count }, next)];
}
