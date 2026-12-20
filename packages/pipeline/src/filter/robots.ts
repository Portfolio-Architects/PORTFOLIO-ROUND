import { isSafePublicHttpUrl, sanitizeHeaderToken, sliceUtf16Safe } from './url-safety.js';

export interface RobotsRule {
  type: 'allow' | 'disallow';
  pattern: string;
}

export interface ParsedRobots {
  groups: Map<string, RobotsRule[]>;
}

export async function readResponseTextBounded(res: Response, maxBytes: number): Promise<string> {
  if (!res) return '';
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    await res.body?.cancel().catch(() => {});
    return '';
  }
  const limit = Math.floor(maxBytes);
  if (!res.body || typeof res.body.getReader !== 'function') {
    const text = await res.text();
    return sliceUtf16Safe(text, limit);
  }
  if (res.body.locked) {
    return '';
  }
  let reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  const decoder = new TextDecoder('utf-8');
  let received = 0;
  let result = '';
  let truncated = false;
  try {
    reader = res.body.getReader();
    while (received < limit) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const remaining = limit - received;
      if (value.byteLength < remaining) {
        result += decoder.decode(value, { stream: true });
        received += value.byteLength;
      } else if (value.byteLength === remaining) {
        result += decoder.decode(value, { stream: true });
        received += remaining;
        truncated = true;
        break;
      } else {
        result += decoder.decode(value.subarray(0, remaining), { stream: true });
        received += remaining;
        truncated = true;
        break;
      }
    }
    if (truncated) {
      await reader.cancel().catch(() => {});
    }
    result += decoder.decode();
  } finally {
    reader?.releaseLock();
  }
  return result;
}

const MAX_ROBOTS_PATTERN_LENGTH = 512;
const MAX_ROBOTS_TXT_BYTES = 512 * 1024;
const MAX_ROBOTS_CACHE_ORIGINS = 512;

/**
 * Deterministic linear/two-pointer wildcard matcher (immune to ReDoS catastrophic backtracking).
 * Supports `*` wildcards and optional `$` end-of-path anchor per RFC 9309.
 */
function matchesRobotsPattern(pathWithQuery: string, rawPattern: string): boolean {
  if (!rawPattern || rawPattern.length > MAX_ROBOTS_PATTERN_LENGTH) return false;
  const anchoredEnd = rawPattern.endsWith('$');
  const core = (anchoredEnd ? rawPattern.slice(0, -1) : rawPattern).replace(/\*+/g, '*');

  let pIdx = 0;
  let sIdx = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (sIdx < pathWithQuery.length) {
    if (pIdx < core.length && core[pIdx] === '*') {
      starIdx = pIdx;
      matchIdx = sIdx;
      pIdx += 1;
    } else if (pIdx < core.length && core[pIdx] === pathWithQuery[sIdx]) {
      pIdx += 1;
      sIdx += 1;
    } else if (starIdx !== -1) {
      pIdx = starIdx + 1;
      matchIdx += 1;
      sIdx = matchIdx;
    } else {
      break;
    }
    if (!anchoredEnd && pIdx === core.length) {
      return true;
    }
  }

  while (pIdx < core.length && core[pIdx] === '*') {
    pIdx += 1;
  }

  if (anchoredEnd) {
    return pIdx === core.length && sIdx === pathWithQuery.length;
  }
  return pIdx === core.length;
}

export function parseRobotsTxt(content: string): ParsedRobots {
  const groups = new Map<string, RobotsRule[]>();
  if (typeof content !== 'string' || !content) return { groups };
  let currentAgents: string[] = [];
  let sawRuleInCurrentGroup = false;

  for (const rawLine of content.split(/\r\n?|\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;

    const field = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (field === 'user-agent') {
      const agent = value.toLowerCase();
      if (sawRuleInCurrentGroup) {
        currentAgents = [];
        sawRuleInCurrentGroup = false;
      }
      if (agent) {
        currentAgents.push(agent);
        if (!groups.has(agent)) groups.set(agent, []);
      }
    } else if ((field === 'allow' || field === 'disallow') && currentAgents.length > 0) {
      sawRuleInCurrentGroup = true;
      for (const agent of currentAgents) {
        groups.get(agent)!.push({
          type: field,
          pattern: value,
        });
      }
    }
  }

  return { groups };
}

export function isPathAllowedByRobots(
  parsed: ParsedRobots,
  pathWithQuery: string,
  botName = 'secondorderradarbot',
): boolean {
  if (!parsed || !(parsed.groups instanceof Map) || typeof pathWithQuery !== 'string') return false;
  const lowerBot = (typeof botName === 'string' ? botName : '').toLowerCase().split('/')[0]?.trim() ?? '';
  let matchingRules: RobotsRule[] | undefined;
  let bestAgentLen = -1;

  // RFC 9309 §2.2.1: pick the MOST SPECIFIC matching product token (longest exact/prefix match),
  // never letting a short unrelated substring override a specific User-agent block.
  for (const [agent, rules] of parsed.groups.entries()) {
    if (agent === '*') continue;
    const isExactOrPrefix =
      lowerBot === agent ||
      (lowerBot.startsWith(agent) && (lowerBot.length === agent.length || /[-_\s/]/.test(lowerBot[agent.length] ?? '')));
    if (isExactOrPrefix && agent.length > bestAgentLen) {
      bestAgentLen = agent.length;
      matchingRules = rules;
    }
  }
  if (!matchingRules) {
    matchingRules = parsed.groups.get('*');
  }
  if (!matchingRules || matchingRules.length === 0) {
    return true;
  }

  let bestLen = -1;
  let bestDecision: boolean | null = null;

  for (const rule of matchingRules) {
    if (!rule.pattern) {
      // Empty Disallow means allow everything
      continue;
    }
    if (!matchesRobotsPattern(pathWithQuery, rule.pattern)) continue;
    const len = rule.pattern.length;
    if (len > bestLen) {
      bestLen = len;
      bestDecision = rule.type === 'allow';
    } else if (len === bestLen && rule.type === 'allow') {
      // RFC 9309: Allow takes precedence on equal length
      bestDecision = true;
    }
  }

  return bestDecision ?? true;
}

export class RobotsChecker {
  private readonly cache = new Map<string, ParsedRobots | 'allow_all' | 'deny_all'>();
  private readonly fetchFn: typeof fetch;
  private readonly botName: string;
  private readonly userAgent: string;

  constructor(options: { fetchFn?: typeof fetch; botName?: string; userAgent?: string } = {}) {
    this.fetchFn = options.fetchFn ?? fetch;
    this.botName = options.botName ?? 'SecondOrderRadarBot';
    this.userAgent = sanitizeHeaderToken(
      options.userAgent,
      'SecondOrderRadarBot/1.0 (+https://secondorderradar.example/bot)',
    );
  }

  async canFetch(targetUrl: string): Promise<boolean> {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(targetUrl);
    } catch {
      return false;
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return false;
    }
    if (!isSafePublicHttpUrl(targetUrl)) {
      return false;
    }

    const origin = parsedUrl.origin;
    let cached = this.cache.get(origin);
    if (!cached) {
      const MAX_ROBOTS_REDIRECTS = 3;
      let robotsUrl = `${origin}/robots.txt`;
      try {
        let finalRes: Response | null = null;
        for (let hop = 0; hop <= MAX_ROBOTS_REDIRECTS; hop++) {
          if (!isSafePublicHttpUrl(robotsUrl)) {
            finalRes = null;
            break;
          }
          const res = await this.fetchFn(robotsUrl, {
            headers: { 'User-Agent': this.userAgent },
            redirect: 'manual',
            signal: AbortSignal.timeout(5_000),
          });
          if (res.status >= 300 && res.status < 400) {
            await res.body?.cancel().catch(() => undefined);
            const location = res.headers.get('location');
            if (!location || hop === MAX_ROBOTS_REDIRECTS) {
              finalRes = null;
              break;
            }
            robotsUrl = new URL(location, robotsUrl).toString();
            continue;
          }
          finalRes = res;
          break;
        }
        if (!finalRes) {
          cached = 'deny_all';
        } else if (finalRes.status === 404 || finalRes.status === 410) {
          await finalRes.body?.cancel().catch(() => undefined);
          cached = 'allow_all';
        } else if (!finalRes.ok) {
          // Conservative compliance: fail closed on 403/5xx
          await finalRes.body?.cancel().catch(() => undefined);
          cached = 'deny_all';
        } else {
          const text = await readResponseTextBounded(finalRes, MAX_ROBOTS_TXT_BYTES);
          cached = parseRobotsTxt(text);
        }
      } catch {
        cached = 'deny_all';
      }
      if (this.cache.size >= MAX_ROBOTS_CACHE_ORIGINS) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey !== undefined) this.cache.delete(oldestKey);
      }
      this.cache.set(origin, cached);
    }

    if (cached === 'allow_all') return true;
    if (cached === 'deny_all') return false;

    const pathWithQuery = `${parsedUrl.pathname}${parsedUrl.search}`;
    return isPathAllowedByRobots(cached, pathWithQuery, this.botName);
  }
}
