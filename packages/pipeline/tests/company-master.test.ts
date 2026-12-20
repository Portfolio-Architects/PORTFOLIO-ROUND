import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  CompanyResolver,
  normalizeCompanyLookupKey,
} from '../src/master/resolver.js';
import {
  extractFirstXmlFromZip,
  mergeCompanyMasterLists,
  parseOpenDartCorpCodeZip,
  parseSecTickersExchangeJson,
} from '../src/master/sync-companies.js';

function createTestZip(fileName: string, content: string, useDeflate = true): Buffer {
  const nameBuf = Buffer.from(fileName, 'utf8');
  const rawBuf = Buffer.from(content, 'utf8');
  const compBuf = useDeflate ? zlib.deflateRawSync(rawBuf) : rawBuf;
  const method = useDeflate ? 8 : 0;

  // Local file header (30 bytes + name)
  const local = Buffer.alloc(30 + nameBuf.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6);
  local.writeUInt16LE(method, 8);
  local.writeUInt32LE(0, 14); // crc (ignored by our reader)
  local.writeUInt32LE(compBuf.length, 18);
  local.writeUInt32LE(rawBuf.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  local.writeUInt16LE(0, 28);
  nameBuf.copy(local, 30);

  // Central directory header (46 bytes + name)
  const cd = Buffer.alloc(46 + nameBuf.length);
  cd.writeUInt32LE(0x02014b50, 0);
  cd.writeUInt16LE(20, 4);
  cd.writeUInt16LE(20, 6);
  cd.writeUInt16LE(0, 8);
  cd.writeUInt16LE(method, 10);
  cd.writeUInt32LE(0, 16);
  cd.writeUInt32LE(compBuf.length, 20);
  cd.writeUInt32LE(rawBuf.length, 24);
  cd.writeUInt16LE(nameBuf.length, 28);
  cd.writeUInt16LE(0, 30);
  cd.writeUInt16LE(0, 32);
  cd.writeUInt32LE(0, 42); // local header offset
  nameBuf.copy(cd, 46);

  const cdOffset = local.length + compBuf.length;

  // EOCD (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cd.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([local, compBuf, cd, eocd]);
}

describe('company master sync & resolver', () => {
  it('parses SEC company_tickers_exchange.json with proper TradingView prefixes', () => {
    const parsed = parseSecTickersExchangeJson({
      fields: ['cik', 'name', 'ticker', 'exchange'],
      data: [
        [1571996, 'Dell Technologies Inc.', 'DELL', 'NYSE'],
        [723125, 'MICRON TECHNOLOGY INC', 'MU', 'Nasdaq'],
        [1045810, 'NVIDIA CORP', 'NVDA', 'Nasdaq'],
        [9999999, 'OTC Penny Corp', 'OTCP', 'OTC'],
        [8888888, 'No Exchange LLC', 'NONE', null],
      ],
    });

    expect(parsed).toHaveLength(3);
    expect(parsed.find((c) => c.ticker === 'DELL')?.tvSymbol).toBe('NYSE:DELL');
    expect(parsed.find((c) => c.ticker === 'MU')?.tvSymbol).toBe('NASDAQ:MU');
    expect(parsed.find((c) => c.ticker === 'NVDA')?.tvSymbol).toBe('NASDAQ:NVDA');
  });

  it('extracts and parses deflated OpenDART corpCode.xml ZIP preserving leading zeros', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <result>
        <list><corp_code>00126380</corp_code><corp_name>삼성전자</corp_name><corp_eng_name>Samsung Electronics</corp_eng_name><stock_code>005930</stock_code></list>
        <list><corp_code>00164779</corp_code><corp_name>SK하이닉스</corp_name><corp_eng_name>SK hynix</corp_eng_name><stock_code>000660</stock_code></list>
        <list><corp_code>00999999</corp_code><corp_name>비상장법인</corp_name><stock_code> </stock_code></list>
      </result>`;
    const zip = createTestZip('CORPCODE.xml', xml, true);
    expect(extractFirstXmlFromZip(zip)).toContain('005930');

    const parsed = parseOpenDartCorpCodeZip(zip);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({
      id: 'kr-005930',
      market: 'KR',
      ticker: '005930',
      tvSymbol: 'KRX:005930',
      nameKo: '삼성전자',
    });
    expect(parsed[1]?.tvSymbol).toBe('KRX:000660');
  });

  it('resolves tickers, Korean names, English names, and common aliases accurately', () => {
    const resolver = CompanyResolver.createDefault();

    expect(resolver.resolveAny('삼전')?.tvSymbol).toBe('KRX:005930');
    expect(resolver.resolveAny('하이닉스')?.tvSymbol).toBe('KRX:000660');
    expect(resolver.resolveAny('삼성중공업')?.tvSymbol).toBe('KRX:010140');
    expect(resolver.resolveListedStock({ market: 'KR', ticker: '010140' })?.nameKo).toBe('삼성중공업');
    expect(resolver.resolveAny('KRX:005930')?.nameKo).toBe('삼성전자');
    expect(resolver.resolveAny('NASDAQ:MU')?.nameKo).toBe('마이크론 테크놀로지');
    expect(resolver.resolveAny('델')?.tvSymbol).toBe('NYSE:DELL');
    expect(resolver.resolveAny('무라타')?.tvSymbol).toBe('TSE:6981');
    expect(resolver.resolveListedStock({ market: 'GLOBAL', ticker: '6981.T', nameKo: '무라타 제작소' })?.tvSymbol).toBe('TSE:6981');
    expect(resolver.resolveListedStock({ ticker: 'TSE:8035' })?.nameKo).toBe('도쿄일렉트론');
    // US NYSE/NASDAQ ADR takes precedence over home-exchange ticker when available
    expect(resolver.resolveAny('토요타')?.tvSymbol).toBe('NYSE:TM');
    expect(resolver.resolveListedStock({ ticker: 'TSE:7203' })?.tvSymbol).toBe('NYSE:TM');
    expect(resolver.resolveListedStock({ market: 'GLOBAL', ticker: '7203.T' })?.tvSymbol).toBe('NYSE:TM');
    expect(resolver.resolveListedStock({ ticker: 'TWSE:2330' })?.tvSymbol).toBe('NYSE:TSM');
    expect(normalizeCompanyLookupKey('(주)삼성전자')).toBe('삼성전자');
  });

  it('keeps contextual entities separate with null ticker/tvSymbol and blocks hallucinated tickers', () => {
    const resolver = CompanyResolver.createDefault();
    const openai = resolver.resolveContextualEntity({ nameKo: '오픈AI' });
    expect(openai).not.toBeNull();
    expect(openai?.entityType).toBe('contextual_entity');
    expect(openai?.ticker).toBeNull();
    expect(openai?.tvSymbol).toBeNull();

    // OpenAI must NOT pass resolveListedStock
    expect(resolver.resolveListedStock({ nameKo: 'OpenAI' })).toBeNull();
    // Hallucinated ticker must NEVER resolve even if nameKo resembles a real company
    expect(
      resolver.resolveListedStock({ market: 'US', ticker: 'FAKE99', nameKo: '마이크론' }),
    ).toBeNull();
  });

  it('normalizes US class-share tickers (BRK-B -> NYSE:BRK.B) without duplicate IDs', () => {
    const parsed = parseSecTickersExchangeJson({
      fields: ['cik', 'name', 'ticker', 'exchange'],
      data: [
        [1067983, 'BERKSHIRE HATHAWAY INC', 'BRK-B', 'NYSE'],
        [1067983, 'BERKSHIRE HATHAWAY INC', 'BRK.B', 'NYSE'],
      ],
    });
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      id: 'us-brk-b',
      ticker: 'BRK.B',
      tvSymbol: 'NYSE:BRK.B',
    });

    const resolver = new CompanyResolver(parsed);
    expect(resolver.resolveListedStock({ market: 'US', ticker: 'BRK-B' })?.tvSymbol).toBe('NYSE:BRK.B');
    expect(resolver.resolveListedStock({ market: 'US', ticker: 'NYSE:BRK.B' })?.id).toBe('us-brk-b');
  });

  it('merges synced SEC/OpenDART records with curated Korean names and contextual entities', () => {
    const sec = parseSecTickersExchangeJson({
      fields: ['cik', 'name', 'ticker', 'exchange'],
      data: [[723125, 'MICRON TECHNOLOGY INC', 'MU', 'Nasdaq']],
    });
    const merged = mergeCompanyMasterLists([sec]);
    const mu = merged.find((c) => c.id === 'us-mu');
    expect(mu?.nameKo).toBe('마이크론 테크놀로지');
    expect(mu?.aliases).toContain('마이크론');
    expect(merged.some((c) => c.id === 'ctx-openai' && c.ticker === null)).toBe(true);
  });
});
