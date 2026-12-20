import type { CompanyMarket } from '@second-order/shared';
import type { MasterCompanySeed } from './contextual-seeds.js';
import { CONTEXTUAL_ENTITY_SEEDS, CURATED_LISTED_STOCK_SEEDS } from './contextual-seeds.js';

export function normalizeCompanyLookupKey(raw: string): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFKC')
    .toLowerCase()
    .replace(/\(주\)|주식회사|㈜/g, '')
    .replace(/\b(inc\.?|corp\.?|corporation|co\.?,?\s*ltd\.?|ltd\.?|holdings?|plc|nv|sa|se|class\s+[a-z])\b/gi, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .trim();
}

function normalizeExchangeSymbol(raw: string): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.normalize('NFKC').replace(/\p{Cc}/gu, '').trim().toUpperCase();
  if (cleaned.startsWith('TYO:')) return `TSE:${cleaned.slice(4)}`;
  if (cleaned.startsWith('XETRA:')) return `XETR:${cleaned.slice(6)}`;
  return cleaned;
}

export function normalizeTicker(raw: string): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.normalize('NFKC').replace(/\p{Cc}/gu, '').trim().toUpperCase();
  const afterColon = cleaned.includes(':') ? cleaned.split(':').pop() ?? cleaned : cleaned;
  const withoutExchangeSuffix = afterColon
    .replace(/\.(KS|KQ|T|TW|TWO|HK|SS|SZ|PA|SR|AS|DE|L|CO|SW|TO)$/i, '')
    .trim();
  // Normalize US class-share hyphen to dot (e.g. BRK-B -> BRK.B) for TradingView/SEC parity
  if (/^[A-Z]{1,5}-[A-Z]{1,2}$/.test(withoutExchangeSuffix)) {
    return withoutExchangeSuffix.replace('-', '.');
  }
  return withoutExchangeSuffix;
}

export interface ResolveQuery {
  ticker?: string | null;
  market?: CompanyMarket;
  nameKo?: string;
  nameEn?: string;
}

export class CompanyResolver {
  private readonly byId = new Map<string, MasterCompanySeed>();
  private readonly byMarketTicker = new Map<string, MasterCompanySeed>();
  private readonly byBareTicker = new Map<string, MasterCompanySeed>();
  private readonly byTvSymbol = new Map<string, MasterCompanySeed>();
  private readonly byNameKey = new Map<string, MasterCompanySeed>();
  private readonly list: MasterCompanySeed[] = [];

  constructor(companies: readonly MasterCompanySeed[]) {
    if (Array.isArray(companies)) {
      for (const c of companies) {
        if (c && typeof c === 'object') {
          this.add(c);
        }
      }
    }
  }

  static createDefault(): CompanyResolver {
    return new CompanyResolver([...CURATED_LISTED_STOCK_SEEDS, ...CONTEXTUAL_ENTITY_SEEDS]);
  }

  private add(company: MasterCompanySeed): void {
    this.list.push(company);
    this.byId.set(company.id, company);

    if (company.entityType === 'listed_stock' && company.ticker && company.tvSymbol) {
      const normTicker = normalizeTicker(company.ticker);
      this.byMarketTicker.set(`${company.market}:${normTicker}`, company);
      if (!this.byBareTicker.has(normTicker)) {
        this.byBareTicker.set(normTicker, company);
      }
      this.byTvSymbol.set(normalizeExchangeSymbol(company.tvSymbol), company);

      // Register home-exchange alias tickers so NYSE/NASDAQ ADR takes precedence automatically
      for (const rawAlias of Array.isArray(company.aliasTickers) ? company.aliasTickers : []) {
        const upperAlias = normalizeExchangeSymbol(rawAlias);
        if (upperAlias && !this.byTvSymbol.has(upperAlias)) {
          this.byTvSymbol.set(upperAlias, company);
        }
        const normAlias = normalizeTicker(rawAlias);
        if (normAlias && !this.byBareTicker.has(normAlias)) {
          this.byBareTicker.set(normAlias, company);
        }
      }
    }

    const keys = [
      company.nameKo,
      company.nameEn,
      ...(Array.isArray(company.aliases) ? company.aliases : []),
    ];
    for (const k of keys) {
      const normalized = normalizeCompanyLookupKey(k);
      if ((normalized.length >= 2 || /[\uAC00-\uD7A3]/.test(normalized)) && !this.byNameKey.has(normalized)) {
        this.byNameKey.set(normalized, company);
      }
    }
  }

  getAll(): readonly MasterCompanySeed[] {
    return this.list;
  }

  getById(id: string): MasterCompanySeed | null {
    return this.byId.get(id) ?? null;
  }

  /**
   * Resolves ONLY a verified listed stock (US, KR, or curated GLOBAL exchanges).
   * Rejects fabricated tickers and never promotes a contextual_entity to listed_stock.
   */
  resolveListedStock(query: ResolveQuery): MasterCompanySeed | null {
    if (!query) return null;
    const rawTicker = typeof query.ticker === 'string' ? query.ticker.trim() : '';
    if (rawTicker) {
      const upper = normalizeExchangeSymbol(rawTicker);
      if (this.byTvSymbol.has(upper)) {
        const hit = this.byTvSymbol.get(upper)!;
        return hit.entityType === 'listed_stock' ? hit : null;
      }

      const normTicker = normalizeTicker(rawTicker);
      if (query.market === 'US' || query.market === 'KR' || query.market === 'GLOBAL') {
        const scoped = this.byMarketTicker.get(`${query.market}:${normTicker}`);
        if (scoped && scoped.entityType === 'listed_stock') return scoped;
      }

      const bare = this.byBareTicker.get(normTicker);
      if (bare && bare.entityType === 'listed_stock') {
        return bare;
      }

      // If a ticker was explicitly provided by AI and does NOT match any master ticker,
      // reject immediately to block ticker hallucination!
      return null;
    }

    // Fallback by verified company name only when ticker wasn't hallucinated
    for (const name of [query.nameKo, query.nameEn]) {
      if (!name) continue;
      const hit = this.byNameKey.get(normalizeCompanyLookupKey(name));
      if (hit && hit.entityType === 'listed_stock') {
        return hit;
      }
    }
    return null;
  }

  /**
   * Resolves a contextual entity (unlisted or non-US/KR reference) either from known seeds
   * or safely synthesizes a normalized contextual record (always ticker=null, tvSymbol=null).
   */
  resolveContextualEntity(query: { nameKo: string; nameEn?: string }): MasterCompanySeed | null {
    if (!query || typeof query !== 'object') return null;
    for (const name of [query.nameKo, query.nameEn]) {
      if (!name) continue;
      const hit = this.byNameKey.get(normalizeCompanyLookupKey(name));
      if (hit && hit.entityType === 'contextual_entity') {
        return hit;
      }
    }
    return null;
  }

  /**
   * General search helper across ticker, Korean name, English name, and aliases.
   */
  resolveAny(input: string): MasterCompanySeed | null {
    if (typeof input !== 'string') return null;
    const trimmed = input.trim();
    if (!trimmed) return null;
    const upper = normalizeExchangeSymbol(trimmed);
    if (this.byTvSymbol.has(upper)) return this.byTvSymbol.get(upper)!;
    const normTicker = normalizeTicker(trimmed);
    if (this.byBareTicker.has(normTicker)) return this.byBareTicker.get(normTicker)!;
    const normName = normalizeCompanyLookupKey(trimmed);
    return this.byNameKey.get(normName) ?? null;
  }
}
