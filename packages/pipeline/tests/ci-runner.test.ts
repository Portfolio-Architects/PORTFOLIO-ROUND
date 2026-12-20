import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { AiBriefingOutput } from '@second-order/shared';
import { runCiEntrypoint } from '../src/ci-entry.js';
import { normalizeIngestSiteUrl, resolvePositiveTimeoutMs } from '../src/filter/index.js';
import { pushCompaniesToIngestApi } from '../src/master/sync-companies.js';
import { fetchIngestState, pushDraftsToIngestApi } from '../src/storage/save-drafts.js';

describe('CI runner entrypoint & GITHUB_STEP_SUMMARY output', () => {
  it('supports dry_run without calling remote ingest API and writes markdown step summary', async () => {
    const tmpSummary = path.join(os.tmpdir(), `step-summary-${Date.now()}.md`);
    let remoteCalled = false;

    const mockOutput: AiBriefingOutput = {
      title: '델 AI 서버 마진 압박 — 메모리 가격 결정력 재확인',
      sectorCode: 'semiconductor_ai',
      signalType: 'contrarian',
      marketScope: 'US_KR',
      sourceFactSummary: '메모리 가격 상승으로 서버 OEM 마진이 압박받는다는 보도.',
      surfaceNews: '델 AI 서버 마진 압박 리포트.',
      hiddenMechanism: '공급 부족으로 메모리 공급사가 가격 협상력 우위 확보.',
      secondOrderImpact: '마이크론·삼성전자 판가 상승 수혜.',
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
    };

    try {
      const res = await runCiEntrypoint({
        dryRun: true,
        stepSummaryPath: tmpSummary,
        fetchFn: async () => {
          remoteCalled = true;
          return new Response('{}', { status: 200 });
        },
        pipelineOptions: {
          skipTransientFetch: true,
          precollectedItems: [
            {
              id: 'raw-ci-1',
              urlHash: 'cihash0000000001',
              sourceType: 'us_rss',
              sourceName: 'CNBC',
              url: 'https://www.cnbc.com/story/dell-margin-squeeze-ci-test',
              title: 'Dell margin squeeze from memory cost pressure',
              snippet: 'Higher DRAM prices compress OEM margins.',
              publishedAt: '2026-11-28T00:00:00Z',
            },
          ],
          reasoningEngine: {
            async analyzeSecondOrder() {
              return { output: mockOutput, provider: 'mock', fallbackUsed: false };
            },
          },
        },
      });

      expect(res.dryRun).toBe(true);
      expect(res.verifiedDraftCount).toBe(1);
      expect(remoteCalled).toBe(false);

      const summaryFile = fs.readFileSync(tmpSummary, 'utf-8');
      expect(summaryFile).toContain('DRY RUN');
      expect(summaryFile).toContain('3단계 3중 검증 통과 초안');
    } finally {
      if (fs.existsSync(tmpSummary)) fs.unlinkSync(tmpSummary);
    }
  });

  it('fetches existing raw_items hashes + operator taste feedback and pushes referenced companies before drafts in live CI mode', async () => {
    const calledEndpoints: string[] = [];
    let receivedTasteTitle = '';
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      calledEndpoints.push(`${init?.method ?? 'GET'} ${url}`);
      if (url.endsWith('/api/ingest/state')) {
        return new Response(
          JSON.stringify({
            urlHashes: ['already-seen-hash'],
            recentPublished: [{ title: '삼성전기가 애플 MLCC 단가 인하 요구를 거절한 이유', sectorCode: 'materials_industrial' }],
            recentArchived: [],
          }),
          { status: 200 },
        );
      }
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

    const res = await runCiEntrypoint({
      dryRun: false,
      prodSiteUrl: 'https://radar.example.com',
      ingestApiToken: 'secret-token',
      fetchFn: mockFetch,
      pipelineOptions: {
        skipTransientFetch: true,
        loadFullCompanyMaster: false,
        precollectedItems: [
          {
            id: 'raw-ci-live-1',
            urlHash: 'livehash0000000001',
            sourceType: 'us_rss',
            sourceName: 'CNBC',
            url: 'https://www.cnbc.com/story/dell-margin-squeeze-live-test',
            title: 'Dell margin squeeze from memory cost pressure',
            snippet: 'Higher DRAM prices compress OEM margins.',
            publishedAt: '2026-11-28T00:00:00Z',
          },
        ],
        reasoningEngine: {
          async analyzeSecondOrder(_item, _pattern, _text, tasteFeedback) {
            receivedTasteTitle = tasteFeedback?.recentPublished?.[0]?.title ?? '';
            return {
              output: {
                title: '델 AI 서버 마진 압박 — 메모리 가격 결정력 재확인',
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

    expect(res.savedCount).toBe(1);
    expect(receivedTasteTitle).toBe('삼성전기가 애플 MLCC 단가 인하 요구를 거절한 이유');
    expect(calledEndpoints).toEqual([
      'GET https://radar.example.com/api/ingest/state',
      'POST https://radar.example.com/api/ingest/companies',
      'POST https://radar.example.com/api/ingest/drafts',
    ]);
  });

  it('reports exact missing env var name(s) when DRY_RUN is false', async () => {
    await expect(
      runCiEntrypoint({
        dryRun: false,
        prodSiteUrl: 'https://roundfolio.net',
        ingestApiToken: '   ',
      }),
    ).rejects.toThrow(
      'Missing required environment variable(s) when DRY_RUN is false: INGEST_API_TOKEN (both PROD_SITE_URL and INGEST_API_TOKEN are required)',
    );

    await expect(
      runCiEntrypoint({
        dryRun: false,
        prodSiteUrl: '',
        ingestApiToken: 'secret-token',
      }),
    ).rejects.toThrow(
      'Missing required environment variable(s) when DRY_RUN is false: PROD_SITE_URL (both PROD_SITE_URL and INGEST_API_TOKEN are required)',
    );

    await expect(
      runCiEntrypoint({
        dryRun: false,
        prodSiteUrl: '',
        ingestApiToken: '',
      }),
    ).rejects.toThrow(
      'Missing required environment variable(s) when DRY_RUN is false: PROD_SITE_URL, INGEST_API_TOKEN (both PROD_SITE_URL and INGEST_API_TOKEN are required)',
    );
  });

  it('validates ingest site URLs & Bearer tokens before sending Authorization headers and clamps HTTP timeouts (RSI Cycle 63)', async () => {
    expect(normalizeIngestSiteUrl('https://roundfolio.net///')).toBe('https://roundfolio.net');
    expect(normalizeIngestSiteUrl('http://localhost:4321/')).toBe('http://localhost:4321');
    expect(() => normalizeIngestSiteUrl('javascript:alert(1)')).toThrow(/Invalid ingest site URL/);
    expect(() => normalizeIngestSiteUrl('https://user:pass@evil.example.com')).toThrow(/Invalid ingest site URL/);
    expect(() => normalizeIngestSiteUrl('https://roundfolio.net?evil=1')).toThrow(/Invalid ingest site URL/);
    expect(() => normalizeIngestSiteUrl('https://roundfolio.net\r\nX-Inject: 1')).toThrow(/Invalid ingest site URL/);

    expect(resolvePositiveTimeoutMs(Number.NaN, 12_000)).toBe(12_000);
    expect(resolvePositiveTimeoutMs(-50, 12_000)).toBe(12_000);
    expect(resolvePositiveTimeoutMs(1e15, 12_000)).toBe(300_000);
    expect(resolvePositiveTimeoutMs(4500.9, 12_000)).toBe(4500);

    let leakedRequest = false;
    const guardFetch: typeof fetch = async () => {
      leakedRequest = true;
      return new Response('{}', { status: 200 });
    };

    // fetchIngestState with throwOnError:false silently returns empty without leaking token
    const emptyState = await fetchIngestState('https://user:pass@evil.example.com', 'top-secret', guardFetch);
    expect(emptyState.urlHashes.size).toBe(0);

    // fetchIngestState with throwOnError:true rejects invalid URL / CRLF token
    await expect(
      fetchIngestState('https://user:pass@evil.example.com', 'top-secret', guardFetch, { throwOnError: true }),
    ).rejects.toThrow(/Invalid ingest site URL/);
    await expect(
      fetchIngestState('https://roundfolio.net', 'bad\r\ntoken', guardFetch, { throwOnError: true }),
    ).rejects.toThrow(/Invalid ingest API token/);

    // pushDraftsToIngestApi & pushCompaniesToIngestApi reject invalid URLs/tokens before any network call
    await expect(
      pushDraftsToIngestApi('https://user:pass@evil.example.com', 'top-secret', [], [], [], guardFetch),
    ).rejects.toThrow(/Invalid ingest site URL/);
    await expect(
      pushDraftsToIngestApi('https://roundfolio.net', '   ', [], [], [], guardFetch),
    ).rejects.toThrow(/Invalid ingest API token/);
    await expect(
      pushCompaniesToIngestApi([], 'ftp://evil.example.com', 'top-secret', guardFetch),
    ).rejects.toThrow(/Invalid ingest site URL/);
    await expect(
      pushCompaniesToIngestApi([], 'https://roundfolio.net', 'tok\nInjected: 1', guardFetch),
    ).rejects.toThrow(/Invalid ingest API token/);

    expect(leakedRequest).toBe(false);
  });

  it('ignores NUL-injected GITHUB_STEP_SUMMARY paths safely in runCiEntrypoint (RSI Cycle 83)', async () => {
    const res = await runCiEntrypoint({
      dryRun: true,
      stepSummaryPath: '/tmp/summary\0evil.md',
      pipelineOptions: {
        precollectedItems: [],
        skipTransientFetch: true,
      },
    });
    expect(res.dryRun).toBe(true);
    expect(res.verifiedDraftCount).toBe(0);
  });
});
