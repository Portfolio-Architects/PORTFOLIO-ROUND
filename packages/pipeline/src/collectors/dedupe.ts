import crypto from 'node:crypto';
import type { CollectorInputItem, RawCollectedItem } from './types.js';

const TRACKING_PARAMS = new Set([
  'fbclid',
  'gclid',
  'dclid',
  'msclkid',
  'mc_cid',
  'mc_eid',
  'ref',
  'ocid',
  'ncid',
  'guccounter',
  'guce_referrer',
  'guce_referrer_sig',
  'mod',
  'src',
  'from',
]);

export function canonicalizeUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  parsed.hash = '';
  parsed.hostname = parsed.hostname.toLowerCase();

  const keptParams: Array<[string, string]> = [];
  for (const [k, v] of parsed.searchParams.entries()) {
    const lower = k.toLowerCase();
    if (lower.startsWith('utm_') || TRACKING_PARAMS.has(lower)) {
      continue;
    }
    keptParams.push([k, v]);
  }
  keptParams.sort(([a], [b]) => a.localeCompare(b));
  parsed.search = '';
  for (const [k, v] of keptParams) {
    parsed.searchParams.append(k, v);
  }

  if (parsed.pathname.length > 1 && parsed.pathname.endsWith('/')) {
    parsed.pathname = parsed.pathname.slice(0, -1);
  }

  return parsed.toString();
}

export function hashUrl(rawUrl: string): string {
  const canonical = canonicalizeUrl(rawUrl);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function normalizeTitleForSimilarity(title: string): string {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getBigrams(str: string): Set<string> {
  const compact = str.replace(/\s+/g, '');
  const set = new Set<string>();
  if (compact.length < 2) {
    if (compact) set.add(compact);
    return set;
  }
  for (let i = 0; i < compact.length - 1; i++) {
    set.add(compact.slice(i, i + 2));
  }
  return set;
}

export function computeTitleSimilarity(titleA: string, titleB: string): number {
  const normA = normalizeTitleForSimilarity(titleA);
  const normB = normalizeTitleForSimilarity(titleB);
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;

  const bigramsA = getBigrams(normA);
  const bigramsB = getBigrams(normB);
  let overlap = 0;
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) overlap++;
  }
  return (2 * overlap) / (bigramsA.size + bigramsB.size);
}

export function deduplicateItems(
  items: readonly CollectorInputItem[],
  existingUrlHashes: ReadonlySet<string> = new Set(),
  similarityThreshold = 0.84,
): { unique: RawCollectedItem[]; duplicateCount: number } {
  const seenHashes = new Set<string>(existingUrlHashes);
  const acceptedTitles: string[] = [];
  const unique: RawCollectedItem[] = [];
  let duplicateCount = 0;

  for (const item of items) {
    let canonicalUrl: string;
    try {
      canonicalUrl = canonicalizeUrl(item.url);
    } catch {
      duplicateCount++;
      continue;
    }

    const urlHash = crypto.createHash('sha256').update(canonicalUrl).digest('hex');
    if (seenHashes.has(urlHash)) {
      duplicateCount++;
      continue;
    }

    const cleanTitle = item.title.trim();
    if (!cleanTitle) {
      duplicateCount++;
      continue;
    }

    const isNearDuplicate = acceptedTitles.some(
      (prev) => computeTitleSimilarity(prev, cleanTitle) >= similarityThreshold,
    );
    if (isNearDuplicate) {
      duplicateCount++;
      continue;
    }

    seenHashes.add(urlHash);
    acceptedTitles.push(cleanTitle);

    unique.push({
      id: `raw-${urlHash.slice(0, 16)}`,
      urlHash,
      sourceType: item.sourceType,
      sourceName: item.sourceName.trim(),
      url: canonicalUrl,
      title: cleanTitle,
      snippet: item.snippet.trim().slice(0, 1500),
      publishedAt: item.publishedAt || new Date().toISOString(),
    });
  }

  return { unique, duplicateCount };
}
