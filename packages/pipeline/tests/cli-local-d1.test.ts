import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AiBriefingOutput } from '@second-order/shared';
import { isDirectCliExecution, loadRootEnv, parseEnvFileContent, resolveWorkspaceRoot } from '../src/env.js';
import {
  findLocalWranglerD1SqlitePath,
  parseCliDbFlag,
  parsePipelineCliFlags,
  readExistingRawUrlHashesFromLocalSqlite,
  saveCompaniesToLocalSqlite,
} from '../src/storage/local-d1.js';
import {
  fetchIngestState,
  pushDraftsToIngestApi,
  saveDraftsToLocalSqlite,
} from '../src/storage/save-drafts.js';
import {
  pushCompaniesToIngestApi,
  runSyncCompaniesCli,
} from '../src/master/sync-companies.js';
import { runCiEntrypoint } from '../src/ci-entry.js';
import { runFourStagePipeline, runPipelineCli } from '../src/run-pipeline.js';
import { CompanyResolver } from '../src/master/resolver.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_MIGRATIONS_DIR = path.resolve(__dirname, '../../../apps/web/migrations');

function createTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

let templateDir = '';
let templateDbPath = '';

beforeAll(() => {
  templateDir = createTempDir('pipeline-d1-template-');
  templateDbPath = path.join(templateDir, 'migrated-template.sqlite');
  const db = new DatabaseSync(templateDbPath);
  try {
    db.exec('PRAGMA synchronous = OFF;');
    db.exec('PRAGMA journal_mode = MEMORY;');
    db.exec('BEGIN;');
    const migrationFiles = fs
      .readdirSync(WEB_MIGRATIONS_DIR)
      .filter((f) => f.endsWith('.sql'))
      .sort();
    for (const file of migrationFiles) {
      db.exec(fs.readFileSync(path.join(WEB_MIGRATIONS_DIR, file), 'utf-8'));
    }
    db.exec('COMMIT;');
  } finally {
    db.close();
  }
});

afterAll(() => {
  if (templateDir) {
    fs.rmSync(templateDir, { recursive: true, force: true });
  }
});

function createMigratedSqliteFile(filePath: string): void {
  fs.copyFileSync(templateDbPath, filePath);
}

describe('Root .env loader (packages/pipeline/src/env.ts)', () => {
  it('resolves the monorepo workspace root accurately', () => {
    const root = resolveWorkspaceRoot();
    expect(fs.existsSync(path.join(root, 'package.json'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'apps', 'web', 'migrations', '0001_initial.sql'))).toBe(true);
  });

  it('parses comments, export prefix (space/tab), quotes with trailing comments, escapes, and CRLF', () => {
    const raw = [
      '\uFEFF# Comment line',
      '',
      'GEMINI_API_KEY=plain-key-123 # trailing comment',
      'export OPENDART_API_KEY="quoted\\nvalue\\"ok\\\\end" # comment after double quotes',
      "FINNHUB_API_KEY='single#literal' # comment after single quotes",
      'export\tTAB_EXPORTED_KEY="keep # inside" # strip outside',
      'EMPTY_DOUBLE=""',
      "EMPTY_SINGLE=''",
      'SEC_USER_AGENT=SecondOrderRadar/1.0 (dev@example.com)',
      'URL_WITH_HASH=https://example.com/page#section',
      '__proto__=polluted',
      'constructor=polluted',
      'prototype=polluted',
      'INVALID KEY=ignored',
    ].join('\r\n');

    const parsed = parseEnvFileContent(raw);
    expect(parsed).toEqual({
      GEMINI_API_KEY: 'plain-key-123',
      OPENDART_API_KEY: 'quoted\nvalue"ok\\end',
      FINNHUB_API_KEY: 'single#literal',
      TAB_EXPORTED_KEY: 'keep # inside',
      EMPTY_DOUBLE: '',
      EMPTY_SINGLE: '',
      SEC_USER_AGENT: 'SecondOrderRadar/1.0 (dev@example.com)',
      URL_WITH_HASH: 'https://example.com/page#section',
    });
    expect(Object.prototype.hasOwnProperty.call(parsed, '__proto__')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsed, 'constructor')).toBe(false);
    expect(Object.prototype.hasOwnProperty.call(parsed, 'prototype')).toBe(false);
  });

  it('loads missing keys from .env while preserving existing process.env overrides', () => {
    const dir = createTempDir('env-loader-');
    try {
      const envPath = path.join(dir, '.env');
      fs.writeFileSync(
        envPath,
        'GEMINI_API_KEY=from-dotenv\nOPENDART_API_KEY=dart-from-dotenv\nFINNHUB_API_KEY=finnhub-from-dotenv\n',
        'utf-8',
      );

      const targetEnv: NodeJS.ProcessEnv = {
        GEMINI_API_KEY: 'ci-secret-override',
      };
      const res = loadRootEnv({ envPath, targetEnv });
      expect(res.loaded).toBe(true);
      expect(res.filePath).toBe(envPath);
      expect(res.keysLoaded).toEqual(['OPENDART_API_KEY', 'FINNHUB_API_KEY']);
      expect(targetEnv.GEMINI_API_KEY).toBe('ci-secret-override');
      expect(targetEnv.OPENDART_API_KEY).toBe('dart-from-dotenv');
      expect(targetEnv.FINNHUB_API_KEY).toBe('finnhub-from-dotenv');

      const missing = loadRootEnv({ envPath: path.join(dir, 'nope.env'), targetEnv });
      expect(missing).toEqual({ loaded: false, filePath: null, keysLoaded: [] });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('Local Wrangler D1 discovery & persistence', () => {
  it('ignores Miniflare metadata.sqlite and discovers the migrated D1 sqlite database', () => {
    const dir = createTempDir('wrangler-d1-');
    try {
      // Simulate Miniflare metadata.sqlite (only has _cf_ALARM)
      const metaDb = new DatabaseSync(path.join(dir, 'metadata.sqlite'));
      metaDb.exec('CREATE TABLE _cf_ALARM (key TEXT PRIMARY KEY);');
      metaDb.close();

      // Before real DB exists -> throws helpful error
      expect(() => findLocalWranglerD1SqlitePath({ d1StateDir: dir, env: {} })).toThrow(
        /npm run db:migrate:local/,
      );

      const realDbPath = path.join(dir, '9ba2b04bf514d9facfd57ed57d849e77.sqlite');
      createMigratedSqliteFile(realDbPath);

      expect(findLocalWranglerD1SqlitePath({ d1StateDir: dir, env: {} })).toBe(realDbPath);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('parses --db and CLI flags strictly, rejecting typos and --db without --local', () => {
    expect(parseCliDbFlag(['--local', '--db', '/tmp/a.sqlite'])).toBe('/tmp/a.sqlite');
    expect(parseCliDbFlag(['--local', '--db=/tmp/b.sqlite'])).toBe('/tmp/b.sqlite');
    expect(parseCliDbFlag(['--local'])).toBeUndefined();
    expect(() => parseCliDbFlag(['--local', '--db'])).toThrow(/Missing file path/);
    expect(() => parseCliDbFlag(['--db='])).toThrow(/Empty file path/);

    expect(parsePipelineCliFlags(['--local', '--db', 'a.sqlite'])).toEqual({
      mode: 'local',
      dryRun: false,
      local: true,
      dbPath: 'a.sqlite',
    });
    expect(parsePipelineCliFlags(['--dry-run'])).toEqual({
      mode: 'dry-run',
      dryRun: true,
      local: false,
      dbPath: undefined,
    });
    expect(() => parsePipelineCliFlags(['--db', 'a.sqlite'])).toThrow(/--db requires --local/);
    expect(() => parsePipelineCliFlags(['--dry-run', '--db', 'a.sqlite'])).toThrow(
      /--db requires --local/,
    );
    expect(() => parsePipelineCliFlags(['--dryrun'])).toThrow(/Unknown CLI argument/);
    expect(() => parsePipelineCliFlags(['--locla'])).toThrow(/Unknown CLI argument/);
    expect(() => parseCliDbFlag(['--db', 'bad\0path.sqlite'])).toThrow(/Invalid NUL byte/);
    expect(() => parsePipelineCliFlags(['--local', '--db=bad\0path.sqlite'])).toThrow(
      /Invalid NUL byte/,
    );
  });

  it('resolves relative --db paths against INIT_CWD when invoked from workspace root', () => {
    const rootDir = createTempDir('init-cwd-');
    try {
      const nestedDir = path.join(rootDir, 'nested', 'state');
      fs.mkdirSync(nestedDir, { recursive: true });
      const dbPath = path.join(nestedDir, 'test.sqlite');
      createMigratedSqliteFile(dbPath);

      const resolved = findLocalWranglerD1SqlitePath({
        sqlitePath: 'nested/state/test.sqlite',
        env: { INIT_CWD: rootDir },
      });
      expect(resolved).toBe(dbPath);
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it('upserts synced SEC/OpenDART + contextual companies via sync-companies --local and preserves strict CI failure', async () => {
    const dir = createTempDir('sync-local-');
    try {
      const dbPath = path.join(dir, 'local-d1.sqlite');
      createMigratedSqliteFile(dbPath);

      let fetchCalled = false;
      const mockFetchAll = async () => {
        fetchCalled = true;
        return {
          companies: [
            {
              id: 'us-pltr',
              entityType: 'listed_stock' as const,
              market: 'US' as const,
              ticker: 'PLTR',
              tvSymbol: 'NASDAQ:PLTR',
              nameKo: 'Palantir Technologies',
              nameEn: 'Palantir Technologies',
              aliases: ['팔란티어'],
              sectorCode: 'semiconductor_ai' as const,
            },
            {
              id: 'kr-005930',
              entityType: 'listed_stock' as const,
              market: 'KR' as const,
              ticker: '005930',
              tvSymbol: 'KRX:005930',
              nameKo: '삼성전자',
              nameEn: 'Samsung Electronics',
              aliases: ['삼전', 'Samsung'],
              sectorCode: 'semiconductor_ai' as const,
            },
            {
              id: 'ctx-anthropic',
              entityType: 'contextual_entity' as const,
              market: 'GLOBAL' as const,
              ticker: null,
              tvSymbol: null,
              nameKo: 'Anthropic',
              nameEn: 'Anthropic',
              aliases: ['앤스로픽'],
              sectorCode: 'semiconductor_ai' as const,
            },
          ],
          counts: { sec: 1, openDart: 1, curatedAndContextual: 1, total: 3 },
          warnings: [],
        };
      };

      // Strict failure in non-local/non-dry-run CI mode when PROD_SITE_URL/INGEST_API_TOKEN missing
      await expect(
        runSyncCompaniesCli({
          argv: [],
          env: {},
          fetchAllFn: mockFetchAll,
          log: () => {},
        }),
      ).rejects.toThrow(/PROD_SITE_URL and INGEST_API_TOKEN are required/);
      expect(fetchCalled).toBe(false);

      // Conflicting flags rejected
      await expect(
        runSyncCompaniesCli({
          argv: ['--dry-run', '--local'],
          env: {},
          d1StateDir: dir,
          fetchAllFn: mockFetchAll,
          log: () => {},
        }),
      ).rejects.toThrow(/Cannot combine --dry-run and --local/);

      // --local mode upserts cleanly into local D1 without remote credentials
      const localRes = await runSyncCompaniesCli({
        argv: ['--local'],
        env: {},
        d1StateDir: dir,
        fetchAllFn: mockFetchAll,
        log: () => {},
      });
      expect(localRes.mode).toBe('local');
      expect(localRes.upserted).toBe(3);
      expect(localRes.sqlitePath).toBe(dbPath);

      const verifyDb = new DatabaseSync(dbPath, { readOnly: true });
      try {
        const pltr = verifyDb
          .prepare('SELECT id, tv_symbol, name_ko FROM companies WHERE id = ?')
          .get('us-pltr') as { id: string; tv_symbol: string; name_ko: string } | undefined;
        expect(pltr).toEqual({
          id: 'us-pltr',
          tv_symbol: 'NASDAQ:PLTR',
          name_ko: 'Palantir Technologies',
        });

        const anthropic = verifyDb
          .prepare('SELECT entity_type, market, ticker, tv_symbol FROM companies WHERE id = ?')
          .get('ctx-anthropic') as
          | { entity_type: string; market: string; ticker: string | null; tv_symbol: string | null }
          | undefined;
        expect(anthropic).toEqual({
          entity_type: 'contextual_entity',
          market: 'GLOBAL',
          ticker: null,
          tv_symbol: null,
        });
      } finally {
        verifyDb.close();
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('persists verified drafts strictly as draft via run-pipeline --local (including newly resolved stocks) and fails strictly in remote mode without secrets', async () => {
    const dir = createTempDir('pipeline-local-');
    try {
      const dbPath = path.join(dir, 'local-d1.sqlite');
      createMigratedSqliteFile(dbPath);

      // Include a stock NOT in 0002_base_defaults.sql (us-pltr) to verify companiesToEnsure prevents FK errors!
      const customResolver = new CompanyResolver([
        ...CompanyResolver.createDefault().getAll(),
        {
          id: 'us-pltr',
          entityType: 'listed_stock',
          market: 'US',
          ticker: 'PLTR',
          tvSymbol: 'NASDAQ:PLTR',
          nameKo: '팔란티어',
          nameEn: 'Palantir Technologies',
          aliases: ['Palantir'],
          sectorCode: 'semiconductor_ai',
        },
      ]);

      const mockOutput: AiBriefingOutput = {
        title: '국방 AI 전력·데이터 병목 — 팔란티어·삼성전자 2차 연쇄 수혜',
        sectorCode: 'semiconductor_ai',
        signalType: 'bottleneck',
        marketScope: 'US_KR',
        sourceFactSummary: '데이터센터 병목과 국방 AI 소프트웨어 수주 확대 보도.',
        surfaceNews: '클라우드 공급 병목으로 서버 증설 지연 보도.',
        hiddenMechanism: '한정된 GPU 클러스터 효율화를 위해 소프트웨어 최적화와 고대역폭 메모리 의존도 상승.',
        secondOrderImpact: '팔란티어와 삼성전자에 2차 수요 집중.',
        counterScenario: '국방 예산 지연 및 메모리 판가 둔화 시 기대 축소.',
        nonObviousScore: 5,
        nonObviousReason: '병목 이면의 2차 수혜.',
        issueNode: {
          title: '국방 AI 인프라 병목 및 최적화 수요',
          summary: '하드웨어 병목이 소프트웨어 및 메모리 효율화 수요로 전이.',
        },
        companies: [
          {
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'PLTR',
            nameKo: '팔란티어',
            nameEn: 'Palantir Technologies',
            impactDirection: 'benefit',
            rationale: '국방 AI 운영 소프트웨어 채택 가속.',
          },
          {
            entityType: 'listed_stock',
            market: 'KR',
            ticker: '005930',
            nameKo: '삼성전자',
            nameEn: 'Samsung Electronics',
            impactDirection: 'benefit',
            rationale: '서버용 메모리 단가 협상력 강화.',
          },
        ],
      };

      const precollected = [
        {
          id: 'raw-local-1',
          urlHash: 'localhash00000001',
          sourceType: 'us_rss' as const,
          sourceName: 'CNBC',
          url: 'https://www.cnbc.com/story/defense-ai-bottleneck-local-test',
          title: 'AI data center supply bottleneck and margin squeeze hit server OEMs',
          snippet: 'Memory shortage and cost pressure reshape enterprise software demand.',
          publishedAt: '2026-11-28T01:00:00Z',
        },
      ];

      const mockEngine = {
        async analyzeSecondOrder() {
          return { output: mockOutput, provider: 'mock' as const, fallbackUsed: false };
        },
      };

      // 1. Non-local / non-dry-run mode MUST fail strictly without PROD_SITE_URL & INGEST_API_TOKEN
      await expect(
        runPipelineCli({
          argv: [],
          env: {},
          log: () => {},
          pipelineOptions: {
            resolver: customResolver,
            precollectedItems: precollected,
            reasoningEngine: mockEngine,
            skipTransientFetch: true,
          },
        }),
      ).rejects.toThrow(/PROD_SITE_URL and INGEST_API_TOKEN are required/);

      // 2. --dry-run does NOT write to local SQLite
      const dryRes = await runPipelineCli({
        argv: ['--dry-run'],
        env: {},
        d1StateDir: dir,
        log: () => {},
        pipelineOptions: {
          resolver: customResolver,
          precollectedItems: precollected,
          reasoningEngine: mockEngine,
          skipTransientFetch: true,
        },
      });
      expect(dryRes.mode).toBe('dry-run');
      expect(dryRes.savedCount).toBe(0);
      expect(dryRes.markdownSummary).toContain('(DRY RUN)');

      // 3. --local persists verified drafts strictly as status='draft' + referenced companies + raw_items
      const localRes = await runPipelineCli({
        argv: ['--local'],
        env: {},
        d1StateDir: dir,
        log: () => {},
        pipelineOptions: {
          resolver: customResolver,
          precollectedItems: precollected,
          reasoningEngine: mockEngine,
          skipTransientFetch: true,
        },
      });
      expect(localRes.mode).toBe('local');
      expect(localRes.savedCount).toBe(1);
      expect(localRes.saveResult?.upsertedEdges).toBe(2);
      expect(localRes.sqlitePath).toBe(dbPath);

      const verifyDb = new DatabaseSync(dbPath, { readOnly: true });
      try {
        const drafts = verifyDb
          .prepare("SELECT status, editorial_track, published_at, source_url FROM briefings WHERE status = 'draft'")
          .all() as Array<{
          status: string;
          editorial_track: string;
          published_at: string | null;
          source_url: string;
        }>;
        expect(drafts).toHaveLength(1);
        expect(drafts[0]?.editorial_track).toBe('industry');
        expect(drafts[0]?.published_at).toBeNull();
        expect(drafts[0]?.source_url).toBe('https://www.cnbc.com/story/defense-ai-bottleneck-local-test');

        const published = verifyDb
          .prepare("SELECT COUNT(*) AS cnt FROM briefings WHERE status = 'published'")
          .get() as { cnt: number };
        expect(published.cnt).toBe(0);

        const hashes = readExistingRawUrlHashesFromLocalSqlite(verifyDb);
        expect(hashes.has('localhash00000001')).toBe(true);

        const pltr = verifyDb.prepare('SELECT id FROM companies WHERE id = ?').get('us-pltr');
        expect(pltr).toBeDefined();
      } finally {
        verifyDb.close();
      }

      // 4. Second --local run is idempotent (0 duplicate briefings created)
      const secondRun = await runPipelineCli({
        argv: ['--local'],
        env: {},
        d1StateDir: dir,
        log: () => {},
        pipelineOptions: {
          resolver: customResolver,
          precollectedItems: precollected,
          reasoningEngine: mockEngine,
          skipTransientFetch: true,
        },
      });
      expect(secondRun.savedCount).toBe(0);
      expect(secondRun.saveResult?.skippedExisting).toBe(1);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('pushes companies and drafts to remote ingest API when run-pipeline runs without --local or --dry-run', async () => {
    const called: string[] = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      called.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/api/ingest/companies')) {
        return new Response(JSON.stringify({ upserted: 1 }), { status: 200 });
      }
      if (url.endsWith('/api/ingest/drafts')) {
        return new Response(
          JSON.stringify({ savedBriefings: 1, skippedExisting: 0, upsertedRawItems: 1, upsertedEdges: 1 }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 200 });
    };

    const res = await runPipelineCli({
      argv: [],
      env: {
        PROD_SITE_URL: 'https://radar.example.com',
        INGEST_API_TOKEN: 'ci-token',
      },
      fetchFn: mockFetch,
      log: () => {},
      pipelineOptions: {
        skipTransientFetch: true,
        precollectedItems: [
          {
            id: 'raw-remote-1',
            urlHash: 'remotehash0000001',
            sourceType: 'us_rss',
            sourceName: 'CNBC',
            url: 'https://www.cnbc.com/story/dell-margin-squeeze-remote-cli',
            title: 'Dell margin squeeze from memory cost pressure',
            snippet: 'Higher DRAM prices compress OEM margins.',
            publishedAt: '2026-11-28T00:00:00Z',
          },
        ],
        reasoningEngine: {
          async analyzeSecondOrder() {
            return {
              output: {
                title: '델 AI 서버 마진 압박 — 마이크론 가격 결정력 부각',
                sectorCode: 'semiconductor_ai',
                signalType: 'contrarian',
                marketScope: 'US',
                sourceFactSummary: '메모리 가격 상승으로 서버 OEM 마진이 압박받는다는 보도.',
                surfaceNews: '델 AI 서버 마진 압박 리포트.',
                hiddenMechanism: '공급 부족으로 메모리 공급사가 가격 협상력 우위 확보.',
                secondOrderImpact: '마이크론 판가 상승 수혜.',
                counterScenario: 'AI 수요 둔화 시 단가 하락 리스크.',
                nonObviousScore: 5,
                nonObviousReason: '역발상 2차 해석.',
                issueNode: { title: '메모리 가격 결정력', summary: 'AI 메모리 공급 부족.' },
                companies: [
                  {
                    entityType: 'listed_stock',
                    market: 'US',
                    ticker: 'MU',
                    nameKo: '마이크론',
                    nameEn: 'Micron Technology',
                    impactDirection: 'benefit',
                    rationale: '판가 상승 수혜.',
                  },
                ],
              },
              provider: 'mock',
              fallbackUsed: false,
            };
          },
        },
      },
    });

    expect(res.mode).toBe('remote');
    expect(res.savedCount).toBe(1);
    expect(called).toEqual([
      'GET https://radar.example.com/api/ingest/state',
      'POST https://radar.example.com/api/ingest/companies',
      'POST https://radar.example.com/api/ingest/drafts',
    ]);
  });

  it('deduplicates companies safely by id and (market, ticker) in saveCompaniesToLocalSqlite', () => {
    const dir = createTempDir('save-comp-');
    try {
      const dbPath = path.join(dir, 'd1.sqlite');
      createMigratedSqliteFile(dbPath);
      const db = new DatabaseSync(dbPath);
      try {
        const res = saveCompaniesToLocalSqlite(db, [
          {
            id: 'us-old-dup',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'SNOW',
            tvSymbol: 'NYSE:SNOW',
            nameKo: 'Old Snow',
            nameEn: 'Old Snow',
            aliases: [],
            sectorCode: 'semiconductor_ai',
          },
          {
            id: 'us-snow',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'SNOW',
            tvSymbol: 'NYSE:SNOW',
            nameKo: '스노우플레이크',
            nameEn: 'Snowflake Inc.',
            aliases: ['Snowflake'],
            sectorCode: 'semiconductor_ai',
          },
        ]);
        expect(res.upserted).toBe(1);
        const row = db
          .prepare('SELECT id, name_ko FROM companies WHERE market = ? AND ticker = ?')
          .get('US', 'SNOW') as { id: string; name_ko: string } | undefined;
        expect(row).toEqual({ id: 'us-snow', name_ko: '스노우플레이크' });
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('handles pre-existing non-canonical (market, ticker) rows without crashing sync or draft edges, and skips orphan drafts', () => {
    const dir = createTempDir('mt-conflict-');
    try {
      const dbPath = path.join(dir, 'd1.sqlite');
      createMigratedSqliteFile(dbPath);
      const db = new DatabaseSync(dbPath);
      db.exec('PRAGMA foreign_keys = ON;');
      try {
        // Pre-insert a manual company with non-canonical id for US:SNOW
        db.prepare(
          `INSERT INTO companies (id, entity_type, market, ticker, tv_symbol, name_ko, name_en, aliases_json, sector_code, is_active)
           VALUES ('manual-snow', 'listed_stock', 'US', 'SNOW', 'NYSE:SNOW', 'Manual Snow', 'Manual Snow', '[]', 'other', 1)`,
        ).run();

        // saveCompaniesToLocalSqlite MUST update in-place via chained ON CONFLICT(market, ticker) instead of failing!
        const synced = saveCompaniesToLocalSqlite(db, [
          {
            id: 'us-snow',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'SNOW',
            tvSymbol: 'NYSE:SNOW',
            nameKo: '스노우플레이크 갱신',
            nameEn: 'Snowflake Inc.',
            aliases: ['Snowflake'],
            sectorCode: 'semiconductor_ai',
          },
        ]);
        expect(synced.upserted).toBe(1);
        const updated = db
          .prepare('SELECT id, name_ko FROM companies WHERE market = ? AND ticker = ?')
          .get('US', 'SNOW') as { id: string; name_ko: string } | undefined;
        expect(updated).toEqual({ id: 'manual-snow', name_ko: '스노우플레이크 갱신' });

        // saveDraftsToLocalSqlite MUST remap edge companyId us-snow -> manual-snow (no FK failure)
        // AND skip any draft whose edges reference only missing companies (no orphan 0-edge briefing)
        const saveRes = saveDraftsToLocalSqlite(
          db,
          [
            {
              slug: 'snow-remapped-edge-draft',
              title: '클라우드 데이터 병목 — 스노우플레이크 2차 수요',
              sectorCode: 'semiconductor_ai',
              signalType: 'bottleneck',
              marketScope: 'US',
              sourceName: 'Reuters',
              sourceUrl: 'https://www.reuters.com/snow-remapped-edge',
              sourcePublishedAt: '2026-11-28T00:00:00Z',
              sourceFactSummary: '데이터 파이프라인 병목 확대 보도.',
              surfaceNews: '데이터 인프라 병목 뉴스.',
              hiddenMechanism: '클라우드 데이터 정리 수요가 분석 플랫폼으로 집중.',
              secondOrderImpact: '스노우플레이크 사용량 확대.',
              counterScenario: 'IT 예산 축소 시 소비 둔화.',
              nonObviousScore: 4,
              editorNote: '',
              researchPack: {
                sourceReadMode: 'snippet_only',
                sourceFactSummary: '데이터 파이프라인 병목 확대 보도.',
                factBullets: ['데이터 웨어하우스 소비 증가'],
                extractedNumbers: [],
                biasQuestions: [],
                checkpointCandidates: [],
                titleSuggestions: [],
                verifiedCompanies: [
                  {
                    companyId: 'us-snow',
                    entityType: 'listed_stock',
                    nameKo: '스노우플레이크',
                    ticker: 'SNOW',
                    market: 'US',
                    impactDirection: 'benefit',
                    rationale: '데이터 웨어하우스 소비 증가.',
                  },
                ],
              },
              issueNode: {
                slug: 'cloud-data-bottleneck',
                title: '클라우드 데이터 파이프라인 병목',
                summary: 'AI 학습 데이터 정비 수요 확대.',
              },
              edges: [
                {
                  companyId: 'us-snow',
                  entityType: 'listed_stock',
                  impactDirection: 'benefit',
                  rationale: '데이터 웨어하우스 소비 증가.',
                },
              ],
            },
            {
              slug: 'orphan-missing-company-draft',
              title: '존재하지 않는 기업 참조 초안',
              sectorCode: 'other',
              signalType: 'contrarian',
              marketScope: 'US',
              sourceName: 'Reuters',
              sourceUrl: 'https://www.reuters.com/orphan-missing-company',
              sourcePublishedAt: '2026-11-28T00:00:00Z',
              sourceFactSummary: '존재하지 않는 기업 참조 테스트.',
              surfaceNews: '표면 뉴스.',
              hiddenMechanism: '이면 메커니즘.',
              secondOrderImpact: '2차 영향.',
              counterScenario: '반대 시나리오.',
              nonObviousScore: 4,
              editorNote: '',
              issueNode: {
                slug: 'orphan-issue',
                title: '고아 이슈',
                summary: '테스트.',
              },
              edges: [
                {
                  companyId: 'us-does-not-exist-999',
                  entityType: 'listed_stock',
                  impactDirection: 'benefit',
                  rationale: '없음.',
                },
              ],
            },
          ],
          [],
          [
            {
              id: 'us-snow',
              entityType: 'listed_stock',
              market: 'US',
              ticker: 'SNOW',
              tvSymbol: 'NYSE:SNOW',
              nameKo: '스노우플레이크',
              nameEn: 'Snowflake Inc.',
              aliases: [],
              sectorCode: 'semiconductor_ai',
            },
          ],
        );

        expect(saveRes.savedBriefings).toBe(1);
        expect(saveRes.skippedExisting).toBe(1);
        expect(saveRes.upsertedEdges).toBe(1);

        const edge = db
          .prepare('SELECT company_id FROM issue_company_edges LIMIT 1')
          .get() as { company_id: string } | undefined;
        expect(edge?.company_id).toBe('manual-snow');

        const packRow = db
          .prepare("SELECT research_pack_json FROM briefings WHERE slug = 'snow-remapped-edge-draft'")
          .get() as { research_pack_json: string } | undefined;
        const parsedPack = JSON.parse(packRow?.research_pack_json ?? '{}');
        expect(parsedPack.verifiedCompanies?.[0]?.companyId).toBe('manual-snow');
      } finally {
        db.close();
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('forwards options.env keys, fails fast without AI credentials in --local mode, and never poisons raw_items on ai_error', async () => {
    const dir = createTempDir('ai-error-retry-');
    try {
      const dbPath = path.join(dir, 'local-d1.sqlite');
      createMigratedSqliteFile(dbPath);

      // 1. --local mode without AI credentials or injected reasoningEngine MUST fail fast before touching D1
      await expect(
        runPipelineCli({
          argv: ['--local'],
          env: {},
          d1StateDir: dir,
          log: () => {},
        }),
      ).rejects.toThrow(/GEMINI_API_KEY/);

      // 2. --dry-run forwards custom options.env keys to Stage 1 & Stage 3 fetchFn calls
      const seenRequests: Array<{ url: string; headers: Headers }> = [];
      const mockFetch: typeof fetch = async (input, init) => {
        const url = String(input);
        seenRequests.push({ url, headers: new Headers(init?.headers) });
        if (url.includes('finnhub.io')) {
          return new Response(
            JSON.stringify([
              {
                headline: 'Memory price surge triggers server OEM margin squeeze',
                summary: 'DRAM supply bottleneck pressures hardware margins.',
                source: 'Reuters',
                url: 'https://www.reuters.com/env-forward-test',
                datetime: 1764288000,
              },
            ]),
            { status: 200 },
          );
        }
        if (url.includes('opendart.fss.or.kr')) {
          return new Response(JSON.stringify({ status: '013', message: 'No data' }), { status: 200 });
        }
        if (url.includes('generativelanguage.googleapis.com')) {
          return new Response('Temporary overload', { status: 503 });
        }
        return new Response('<rss><channel></channel></rss>', { status: 200 });
      };

      const dryRes = await runPipelineCli({
        argv: ['--dry-run'],
        env: {
          FINNHUB_API_KEY: 'custom-finnhub-secret',
          OPENDART_API_KEY: 'custom-dart-secret',
          GEMINI_API_KEY: 'custom-gemini-secret',
        },
        fetchFn: mockFetch,
        log: () => {},
        pipelineOptions: {
          loadFullCompanyMaster: false,
          skipTransientFetch: true,
          useLiteReranker: false,
          stage1: { rssFeeds: [] },
        },
      });
      const finnhubReq = seenRequests.find((r) => r.url.includes('finnhub.io'));
      const geminiReq = seenRequests.find((r) => r.url.includes('generativelanguage.googleapis.com'));
      expect(finnhubReq?.headers.get('X-Finnhub-Token')).toBe('custom-finnhub-secret');
      expect(finnhubReq?.url).not.toContain('custom-finnhub-secret');
      expect(seenRequests.some((r) => r.url.includes('crtfc_key=custom-dart-secret'))).toBe(true);
      expect(geminiReq?.headers.get('x-goog-api-key')).toBe('custom-gemini-secret');
      expect(geminiReq?.url).not.toContain('custom-gemini-secret');
      expect(dryRes.markdownSummary).toContain('AI 오류');

      // 3. Transient Stage 3 ai_error in --local mode MUST NOT insert the failed article into raw_items
      const failingRun = await runPipelineCli({
        argv: ['--local'],
        env: {},
        d1StateDir: dir,
        log: () => {},
        pipelineOptions: {
          skipTransientFetch: true,
          precollectedItems: [
            {
              id: 'raw-ai-err-1',
              urlHash: 'aierrorhash00001',
              sourceType: 'us_rss',
              sourceName: 'CNBC',
              url: 'https://www.cnbc.com/story/transient-ai-error-retry-me',
              title: 'Memory shortage and margin squeeze hit server OEMs',
              snippet: 'Supply bottleneck drives DRAM price increase.',
              publishedAt: '2026-11-28T01:00:00Z',
            },
          ],
          reasoningEngine: {
            async analyzeSecondOrder() {
              throw new Error('Gemini HTTP 503');
            },
          },
        },
      });
      expect(failingRun.savedCount).toBe(0);
      expect(failingRun.summary.rejectedCandidates).toHaveLength(1);
      expect(failingRun.summary.rejectedCandidates[0]?.gate).toBe('ai_error');
      expect(failingRun.markdownSummary).toContain('Gemini HTTP 503');

      const verifyDb = new DatabaseSync(dbPath, { readOnly: true });
      try {
        const hashes = readExistingRawUrlHashesFromLocalSqlite(verifyDb);
        expect(hashes.has('aierrorhash00001')).toBe(false);
      } finally {
        verifyDb.close();
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('loads .env via real tsx CLI subprocess while preserving shell process.env overrides and rejecting bad flags', () => {
    const dir = createTempDir('real-cli-env-');
    try {
      const envFile = path.join(dir, '.env');
      fs.writeFileSync(
        envFile,
        [
          'PROD_SITE_URL="https://from-dotenv.example" # quoted with comment',
          "INGEST_API_TOKEN='dotenv-token' # single quoted with comment",
          'LOCAL_D1_SQLITE_PATH="missing-from-dotenv.sqlite"',
        ].join('\n'),
        'utf-8',
      );

      const pipelineDir = path.resolve(__dirname, '..');
      const tsxCli = path.resolve(resolveWorkspaceRoot(), 'node_modules', 'tsx', 'dist', 'cli.mjs');
      const cleanEnv: NodeJS.ProcessEnv = { ...process.env, PIPELINE_ENV_FILE: envFile };
      delete cleanEnv.LOCAL_D1_SQLITE_PATH;
      delete cleanEnv.PROD_SITE_URL;
      delete cleanEnv.INGEST_API_TOKEN;
      delete cleanEnv.GEMINI_API_KEY;

      // 1. Subprocess loads LOCAL_D1_SQLITE_PATH from .env in --local mode (proving real loadRootEnv execution!)
      const localRun = spawnSync(process.execPath, [tsxCli, 'src/master/sync-companies.ts', '--local'], {
        cwd: pipelineDir,
        env: cleanEnv,
        encoding: 'utf-8',
      });
      expect(localRun.status).toBe(1);
      expect(localRun.stderr).toContain('missing-from-dotenv.sqlite');

      // 2. Shell env override takes precedence over .env value in real subprocess
      const overrideRun = spawnSync(
        process.execPath,
        [tsxCli, 'src/master/sync-companies.ts', '--local'],
        {
          cwd: pipelineDir,
          env: {
            ...cleanEnv,
            LOCAL_D1_SQLITE_PATH: 'shell-override-wins.sqlite',
          },
          encoding: 'utf-8',
        },
      );
      expect(overrideRun.status).toBe(1);
      expect(overrideRun.stderr).toContain('shell-override-wins.sqlite');

      // 3. Typo flag (--dryrun) is rejected by real CLI subprocess even when .env has PROD_SITE_URL/INGEST_API_TOKEN
      const badFlagRun = spawnSync(process.execPath, [tsxCli, 'src/run-pipeline.ts', '--dryrun'], {
        cwd: pipelineDir,
        env: cleanEnv,
        encoding: 'utf-8',
      });
      expect(badFlagRun.status).toBe(1);
      expect(badFlagRun.stderr).toContain('Unknown CLI argument');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);

  it('rejects whitespace --db, directory paths in loadRootEnv/D1 discovery, and fails fast on invalid remote PROD_SITE_URL before network calls (RSI Cycle 65)', async () => {
    expect(() => parseCliDbFlag(['--local', '--db', '   '])).toThrow(/Missing file path/);
    expect(() => parsePipelineCliFlags(['--local', '--db', '   '])).toThrow(/Missing file path/);

    const dir = createTempDir('dir-guard-');
    try {
      // Directory path must return loaded:false in loadRootEnv instead of throwing EISDIR
      expect(loadRootEnv({ envPath: dir, targetEnv: {} })).toEqual({
        loaded: false,
        filePath: null,
        keysLoaded: [],
      });
      expect(() => findLocalWranglerD1SqlitePath({ sqlitePath: dir, env: {} })).toThrow(/does not exist/);

      // Remote CLI entrypoints fail fast on malformed PROD_SITE_URL / CRLF token BEFORE running fetches
      let fetched = false;
      const failFastFetch: typeof fetch = async () => {
        fetched = true;
        return new Response('{}', { status: 200 });
      };
      await expect(
        runSyncCompaniesCli({
          argv: [],
          env: { PROD_SITE_URL: 'https://user:pass@evil.example.com', INGEST_API_TOKEN: 'tok' },
          fetchFn: failFastFetch,
          log: () => {},
        }),
      ).rejects.toThrow(/Invalid ingest site URL/);
      await expect(
        runPipelineCli({
          argv: [],
          env: {
            PROD_SITE_URL: 'not-a-url',
            INGEST_API_TOKEN: 'tok',
            GEMINI_API_KEY: 'gem',
          },
          fetchFn: failFastFetch,
          log: () => {},
        }),
      ).rejects.toThrow(/Invalid ingest site URL/);
      await expect(
        runCiEntrypoint({
          dryRun: false,
          prodSiteUrl: 'https://roundfolio.net',
          ingestApiToken: 'tok\r\nX-Inject: 1',
          fetchFn: failFastFetch,
        }),
      ).rejects.toThrow(/Invalid ingest API token/);
      expect(fetched).toBe(false);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }

    // RSI Cycle 97: CR-delimited .env parsing, non-string guards, and live env secret redaction in runFourStagePipeline errors
    expect(parseEnvFileContent('A=1\rB=2\r# comment\rC="3"')).toEqual({ A: '1', B: '2', C: '3' });
    expect(parseEnvFileContent(null as unknown as string)).toEqual({});
    expect(isDirectCliExecution(import.meta.url, null as unknown as string)).toBe(false);

    const rawGeminiSecret = 'raw-unlabeled-gemini-secret-97';
    const secretSummary = await runFourStagePipeline({
      env: { GEMINI_API_KEY: rawGeminiSecret },
      skipTransientFetch: true,
      useLiteReranker: false,
      precollectedItems: [
        {
          id: 'raw-c97-1',
          urlHash: 'h-c97-1',
          sourceType: 'us_rss',
          sourceName: 'Test',
          url: 'https://example.com/c97',
          title: 'Server OEM margin squeeze deepens as HBM memory prices surge',
          snippet: 'Cost pressure strengthens pricing power for upstream semiconductor suppliers.',
          publishedAt: '2026-12-20T00:00:00Z',
        },
      ],
      reasoningEngine: {
        async analyzeSecondOrder() {
          throw new Error(`Upstream rejected secret ${rawGeminiSecret} directly`);
        },
      },
    });
    expect(secretSummary.rejectedCandidates).toHaveLength(1);
    expect(secretSummary.rejectedCandidates[0]?.reason).not.toContain(rawGeminiSecret);
    expect(secretSummary.rejectedCandidates[0]?.reason).toContain('***');
  });

  it('Cycle 117: storage/master/ci-entry가 네트워크 오류 토큰 마스킹, 비ASCII 토큰 조기 차단, 비배열 CLI/DB 입력을 안전하게 방어한다', async () => {
    // 1. parseCliDbFlag / parsePipelineCliFlags non-array & non-string guards
    expect(parseCliDbFlag(null as unknown as string[])).toBeUndefined();
    expect(parsePipelineCliFlags(null as unknown as string[]).mode).toBe('remote');
    expect(parsePipelineCliFlags([null as unknown as string, '--dry-run']).mode).toBe('dry-run');

    // 2. CompanyResolver tolerates malformed company entries with non-array aliases
    const resolver = new CompanyResolver([
      {
        id: 'us-test-117',
        entityType: 'listed_stock',
        market: 'US',
        ticker: 'T117',
        tvSymbol: 'NASDAQ:T117',
        nameKo: '테스트117',
        nameEn: 'Test 117',
        aliases: null as unknown as string[],
        sectorCode: 'other',
      },
    ]);
    expect(resolver.resolveListedStock({ ticker: 'T117' })?.id).toBe('us-test-117');

    // 3. Fail fast on non-ASCII ingest token BEFORE any network call in sync-companies & ci-entry
    let fetched = false;
    const guardFetch: typeof fetch = async () => {
      fetched = true;
      return new Response('{}', { status: 200 });
    };
    await expect(
      runSyncCompaniesCli({
        argv: [],
        env: { PROD_SITE_URL: 'https://roundfolio.net', INGEST_API_TOKEN: '토큰117' },
        fetchFn: guardFetch,
        log: () => {},
      }),
    ).rejects.toThrow(/Invalid ingest API token/);
    await expect(
      runCiEntrypoint({
        dryRun: false,
        prodSiteUrl: 'https://roundfolio.net',
        ingestApiToken: 'bad token 117',
        fetchFn: guardFetch,
      }),
    ).rejects.toThrow(/Invalid ingest API token/);
    expect(fetched).toBe(false);

    // 4. Network errors in fetchIngestState, pushCompaniesToIngestApi, pushDraftsToIngestApi redact ingest token
    const tok117 = 'ingest-secret-token-117';
    try {
      await fetchIngestState(
        'https://roundfolio.net',
        tok117,
        async () => {
          throw new Error(`network down with ${tok117}`);
        },
        { throwOnError: true },
      );
      expect.unreachable('should reject');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(tok117);
      expect(msg).toContain('***');
    }

    try {
      await pushCompaniesToIngestApi(
        [
          {
            id: 'us-t117',
            entityType: 'listed_stock',
            market: 'US',
            ticker: 'T117',
            tvSymbol: 'NASDAQ:T117',
            nameKo: '테스트',
            nameEn: 'Test',
            aliases: [],
            sectorCode: 'other',
          },
        ],
        'https://roundfolio.net',
        tok117,
        async () => {
          throw new Error(`fatal upstream error leaking ${tok117}`);
        },
        { retryDelayMs: 0 },
      );
      expect.unreachable('should reject');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(tok117);
      expect(msg).toContain('***');
    }

    try {
      await pushDraftsToIngestApi(
        'https://roundfolio.net',
        tok117,
        [],
        [
          {
            item: {
              id: 'raw-117',
              urlHash: 'h117',
              sourceType: 'us_rss',
              sourceName: 'Test',
              url: 'https://example.com/117',
              title: 'Test',
              snippet: 'Snippet',
              publishedAt: '2026-12-20T00:00:00Z',
            },
            filterStatus: 'collected',
            triggerPattern: 'none',
          },
        ],
        [],
        async () => {
          throw new Error(`draft push failed leaking ${tok117}`);
        },
        { retryDelayMs: 0 },
      );
      expect.unreachable('should reject');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      expect(msg).not.toContain(tok117);
      expect(msg).toContain('***');
    }
  });
});
