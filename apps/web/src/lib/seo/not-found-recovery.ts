import {
  isSectorCode,
  resolveEditorialTrack,
  type EditorialTrack,
  type SectorCode,
} from '@second-order/shared';
import type { DbClient } from '../db.js';
import {
  getInteractiveHubCard,
  type InteractiveHubCard,
  type InteractiveHubId,
} from './internal-links.js';

export interface RecoveryBriefingCandidate {
  slug: string;
  title: string;
  summary?: string;
  sectorCode: SectorCode;
  editorialTrack?: EditorialTrack;
  publishedAt: string;
  isPinned?: boolean;
}

export interface NotFoundRecoveryResult {
  matchedByTopic: boolean;
  briefings: RecoveryBriefingCandidate[];
  recommendedHub: InteractiveHubCard | null;
}

interface RecoveryAliasRule {
  tokens: readonly string[];
  preferredSectors?: readonly SectorCode[];
  preferredTrack?: EditorialTrack;
  koreanHints?: readonly string[];
  hubId?: InteractiveHubId;
}

const STOP_TOKENS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'into',
  'over',
  'vs',
  'or',
  'of',
  'to',
  'in',
  'on',
  '2024',
  '2025',
  '2026',
  '2027',
  'gap',
  'race',
  'guide',
  'comparison',
  'briefings',
  'tools',
  'companies',
  'research',
  'columns',
  'korea',
  'kr',
  'us',
]);

const RECOVERY_ALIAS_RULES: readonly RecoveryAliasRule[] = [
  {
    tokens: [
      'tsmc',
      'asml',
      'foundry',
      'euv',
      'samsung',
      'semiconductor',
      'chip',
      'nvidia',
      'nvda',
      'hbm',
      'ai',
      'capex',
      'neocloud',
      'mlcc',
      'semco',
      'apple',
      '반도체',
      '파운드리',
      '엔비디아',
      '삼성전자',
      '삼성전기',
    ],
    preferredSectors: ['semiconductor_ai', 'materials_industrial'],
    preferredTrack: 'industry',
    koreanHints: ['엔비디아', '반도체', 'AI', '빅테크', '삼성전기', 'MLCC'],
  },
  {
    tokens: [
      'power',
      'grid',
      'transformer',
      'vertiv',
      'vernova',
      'electric',
      'energy',
      'datacenter',
      '전력',
      '변압기',
    ],
    preferredSectors: ['power_energy', 'semiconductor_ai', 'materials_industrial'],
    preferredTrack: 'industry',
    koreanHints: ['빅테크', 'AI', '공사', '엔비디아', '삼성전기'],
  },
  {
    tokens: [
      'ev',
      'lges',
      'ess',
      'hyundai',
      'toyota',
      'hybrid',
      'battery',
      'auto',
      'jpy',
      'krw',
      'travel',
      '현대차',
      '토요타',
      '배터리',
      '전기차',
      '엔화',
    ],
    preferredSectors: ['mobility_battery', 'macro_shift', 'materials_industrial'],
    preferredTrack: 'industry',
    koreanHints: ['현대차', '엔화', '여행', '삼성전기'],
  },
  {
    tokens: [
      'defense',
      'backlog',
      'navy',
      'mro',
      'hanwha',
      'shipbuilding',
      'lilly',
      'novo',
      'nordisk',
      'glp1',
      'bio',
      'pharma',
      'oral',
      'pill',
      '방산',
      '조선',
      '비만',
    ],
    preferredSectors: [
      'defense_shipbuilding',
      'bio_health',
      'materials_industrial',
      'semiconductor_ai',
      'macro_shift',
    ],
    preferredTrack: 'industry',
    koreanHints: ['삼성전기', '엔비디아', '빅테크', '현대차'],
  },
  {
    tokens: [
      'dependent',
      '1m',
      'minor',
      '부양가족',
      '인적공제',
      '연말정산',
      '자녀세액공제',
    ],
    preferredTrack: 'tools_faq',
    hubId: 'dependent-1m-check',
    koreanHints: ['부양가족', '연말정산', '100만', '자녀', '인적공제', '양도세'],
  },
  {
    tokens: [
      'etf',
      'expense',
      'ratio',
      'ter',
      'sp500',
      'nasdaq',
      'nasdaq100',
      'tiger',
      'kodex',
      'ace',
      'rise',
      'sol',
      '실부담',
      '실부담비용',
      '총보수',
    ],
    preferredTrack: 'tools_faq',
    hubId: 'us-etf-real-cost',
    koreanHints: ['실부담', 'ETF', 'S&P500', '나스닥100', '총보수'],
  },
  {
    tokens: [
      'productive',
      '생산적금융',
      '청년형',
      '국민성장형',
      '국민성장펀드',
      '중복가입',
    ],
    preferredTrack: 'tools_faq',
    hubId: 'productive-isa',
    koreanHints: ['생산적금융', 'ISA', '중개형', '청년형', '비과세'],
  },
  {
    tokens: [
      'tax',
      'cgt',
      'fifo',
      'hometax',
      'gift',
      'spouse',
      'sell',
      'deadline',
      'stock',
      '양도세',
      '양도소득세',
      '증여',
      '홈택스',
    ],
    preferredTrack: 'tools_faq',
    hubId: 'us-stock-tax',
    koreanHints: ['양도세', '양도소득세', '해외주식', '미국주식', '증여', '부양가족'],
  },
  {
    tokens: [
      'isa',
      'irp',
      'pension',
      'severance',
      'credit',
      'savings',
      '연금',
      '연금저축',
      '퇴직금',
    ],
    preferredTrack: 'tools_faq',
    hubId: 'tax-saving-accounts',
    koreanHints: ['연금저축', '연금계좌', 'IRP', 'ISA', '퇴직금', '외국납부세액', 'ETF'],
  },
  {
    tokens: ['dividend', 'health', 'insurance', 'nhis', '배당', '건보료', '피부양자', '금융소득'],
    preferredTrack: 'tools_faq',
    hubId: 'dividend-tax',
    koreanHints: ['배당', '건강보험료', '건보료', '피부양자', '금융소득'],
  },
  {
    tokens: [
      'retirement',
      'trinity',
      'household',
      'net',
      'worth',
      'living',
      'cost',
      'national',
      'life',
      '은퇴',
      '순자산',
      '국민연금',
      '생활비',
    ],
    preferredTrack: 'tools_faq',
    hubId: 'investor-life',
    koreanHints: ['은퇴', '국민연금', '순자산', '생활비', '4%'],
  },
];

function tokenizeMissingInput(raw: string): string[] {
  if (typeof raw !== 'string') return [];
  const cleaned = raw.trim().split(/[?#]/)[0] ?? '';
  let decoded = cleaned;
  try {
    decoded = decodeURIComponent(cleaned);
  } catch {
    // Keep raw path segment when percent-encoding is malformed
  }
  const tokens = decoded
    .toLowerCase()
    .split(/[^a-z0-9가-힣]+/)
    .filter((tok) => tok.length >= 2 && !STOP_TOKENS.has(tok));
  return Array.from(new Set(tokens));
}

function compareRecency(a: RecoveryBriefingCandidate, b: RecoveryBriefingCandidate): number {
  const aPin = a.isPinned ? 1 : 0;
  const bPin = b.isPinned ? 1 : 0;
  if (aPin !== bPin) return bPin - aPin;
  const pubCmp = (b.publishedAt || '').localeCompare(a.publishedAt || '');
  return pubCmp !== 0 ? pubCmp : a.slug.localeCompare(b.slug);
}

export function rankRecoveryBriefingsForMissingPath(
  missingPathOrSlug: string,
  candidates: readonly RecoveryBriefingCandidate[],
  limit = 4,
): NotFoundRecoveryResult {
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(8, Math.floor(limit))) : 4;
  const valid = Array.isArray(candidates)
    ? candidates.filter(
        (c) => Boolean(c) && typeof c.slug === 'string' && c.slug.trim().length > 0 && c.title.trim().length > 0,
      )
    : [];
  if (valid.length === 0) {
    return { matchedByTopic: false, briefings: [], recommendedHub: null };
  }

  const tokens = tokenizeMissingInput(missingPathOrSlug);
  if (tokens.length === 0) {
    return {
      matchedByTopic: false,
      briefings: [...valid].sort(compareRecency).slice(0, safeLimit),
      recommendedHub: null,
    };
  }

  const tokenSet = new Set(tokens);
  const matchedRules: Array<{ rule: RecoveryAliasRule; hits: number }> = [];
  for (const rule of RECOVERY_ALIAS_RULES) {
    let hits = 0;
    for (const kw of rule.tokens) {
      if (tokenSet.has(kw)) hits += 1;
    }
    if (hits > 0) matchedRules.push({ rule, hits });
  }
  matchedRules.sort((a, b) => b.hits - a.hits);

  const primaryRule = matchedRules[0]?.rule ?? null;
  const preferredTrack = primaryRule?.preferredTrack ?? null;
  const recommendedHub = primaryRule?.hubId ? getInteractiveHubCard(primaryRule.hubId) : null;

  const scored = valid.map((item) => {
    const slugTokens = new Set(tokenizeMissingInput(item.slug));
    const textLower = `${item.title} ${item.summary ?? ''}`.toLowerCase();
    const track = resolveEditorialTrack(item.editorialTrack, item.sectorCode);
    let score = 0;

    for (const tok of tokens) {
      if (slugTokens.has(tok)) score += 8;
      else if (textLower.includes(tok)) score += 5;
    }

    for (const { rule } of matchedRules) {
      if (rule.preferredSectors) {
        const sectorIdx = rule.preferredSectors.indexOf(item.sectorCode);
        if (sectorIdx === 0) score += 8;
        else if (sectorIdx > 0) score += 6;
      }
      if (rule.koreanHints) {
        for (const hint of rule.koreanHints) {
          if (textLower.includes(hint.toLowerCase())) score += 4;
        }
      }
    }

    if (preferredTrack) {
      if (track === preferredTrack) score += 3;
      else if (preferredTrack === 'industry' && track === 'tools_faq') score -= 8;
      else if (preferredTrack === 'tools_faq' && track === 'industry') score -= 6;
    }

    return { item, track, score };
  });

  scored.sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    return compareRecency(a.item, b.item);
  });

  const bestScore = scored[0]?.score ?? 0;
  if (bestScore < 6) {
    return {
      matchedByTopic: false,
      briefings: [...valid].sort(compareRecency).slice(0, safeLimit),
      recommendedHub,
    };
  }

  return {
    matchedByTopic: true,
    briefings: scored.slice(0, safeLimit).map((entry) => entry.item),
    recommendedHub,
  };
}

export async function fetchRecoveryBriefingsForMissingPath(
  db: DbClient,
  missingPathOrSlug: string,
  limit = 4,
): Promise<NotFoundRecoveryResult> {
  try {
    const res = await db
      .prepare(`
        SELECT slug, title, summary, sector_code, editorial_track, published_at, is_pinned
        FROM briefings
        WHERE status = 'published'
        ORDER BY is_pinned DESC, published_at DESC, slug ASC
        LIMIT 60
      `)
      .all<Record<string, unknown>>();

    const candidates: RecoveryBriefingCandidate[] = (res.results ?? [])
      .map((row) => {
        const rawSector = String(row.sector_code ?? '').trim();
        const sectorCode: SectorCode = isSectorCode(rawSector) ? rawSector : 'other';
        return {
          slug: String(row.slug ?? '').trim(),
          title: String(row.title ?? '').trim(),
          summary: String(row.summary ?? '').trim(),
          sectorCode,
          editorialTrack: resolveEditorialTrack(row.editorial_track, sectorCode),
          publishedAt: String(row.published_at ?? '').slice(0, 10),
          isPinned: Number(row.is_pinned) === 1,
        };
      })
      .filter((item) => item.slug.length > 0 && item.title.length > 0);

    return rankRecoveryBriefingsForMissingPath(missingPathOrSlug, candidates, limit);
  } catch {
    return { matchedByTopic: false, briefings: [], recommendedHub: null };
  }
}
