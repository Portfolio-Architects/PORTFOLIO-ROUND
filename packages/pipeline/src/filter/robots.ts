export interface RobotsRule {
  type: 'allow' | 'disallow';
  pattern: string;
}

export interface ParsedRobots {
  groups: Map<string, RobotsRule[]>;
}

function escapeRegex(str: string): string {
  return str.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
}

function matchesRobotsPattern(pathWithQuery: string, pattern: string): boolean {
  if (!pattern) return false;
  const anchoredEnd = pattern.endsWith('$');
  const core = anchoredEnd ? pattern.slice(0, -1) : pattern;
  const regexBody = core.split('*').map(escapeRegex).join('.*');
  const regex = new RegExp(`^${regexBody}${anchoredEnd ? '$' : ''}`);
  return regex.test(pathWithQuery);
}

export function parseRobotsTxt(content: string): ParsedRobots {
  const groups = new Map<string, RobotsRule[]>();
  let currentAgents: string[] = [];
  let sawRuleInCurrentGroup = false;

  for (const rawLine of content.split(/\r?\n/)) {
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
  const lowerBot = botName.toLowerCase().split('/')[0]?.trim() ?? '';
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
    this.userAgent =
      options.userAgent ?? 'SecondOrderRadarBot/1.0 (+https://secondorderradar.example/bot)';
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

    const origin = parsedUrl.origin;
    let cached = this.cache.get(origin);
    if (!cached) {
      try {
        const res = await this.fetchFn(`${origin}/robots.txt`, {
          headers: { 'User-Agent': this.userAgent },
          signal: AbortSignal.timeout(5_000),
        });
        if (res.status === 404 || res.status === 410) {
          cached = 'allow_all';
        } else if (!res.ok) {
          // Conservative compliance: fail closed on 403/5xx
          cached = 'deny_all';
        } else {
          const text = await res.text();
          cached = parseRobotsTxt(text);
        }
      } catch {
        cached = 'deny_all';
      }
      this.cache.set(origin, cached);
    }

    if (cached === 'allow_all') return true;
    if (cached === 'deny_all') return false;

    const pathWithQuery = `${parsedUrl.pathname}${parsedUrl.search}`;
    return isPathAllowedByRobots(cached, pathWithQuery, this.botName);
  }
}
