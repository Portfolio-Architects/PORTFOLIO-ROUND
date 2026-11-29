import { describe, expect, it } from 'vitest';
import { createSeededTestD1 } from '../src/lib/local-sqlite-d1.js';
import { authenticateAdminRequest, isLocalhostRequest } from '../src/lib/auth.js';
import {
  createAdminBriefing,
  createAdminColumn,
  createManualGraphEdge,
  MAX_UPLOAD_IMAGE_BYTES,
  updateAdminBriefing,
  updateGraphEdgeWithOverride,
  updateSiteTextsAndSectors,
  validateImageUploadBuffer,
} from '../src/lib/admin-service.js';
import { fetchListedCompanyDetail } from '../src/lib/queries/details.js';
import { fetchUnifiedPublishedFeed } from '../src/lib/queries/feed.js';
import { fetchPublicConnectionGraph } from '../src/lib/queries/graph.js';

function base64UrlEncode(input: Uint8Array | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createSignedTestJwt(claims: Record<string, unknown>, kid = 'test-key-1') {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const publicJwk = (await crypto.subtle.exportKey('jwk', keyPair.publicKey)) as JsonWebKey & {
    kty: string;
    kid?: string;
    alg?: string;
  };
  publicJwk.kid = kid;
  publicJwk.alg = 'RS256';

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT', kid }));
  const payload = base64UrlEncode(JSON.stringify(claims));
  const signingInput = new TextEncoder().encode(`${header}.${payload}`);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', keyPair.privateKey, signingInput);
  const token = `${header}.${payload}.${base64UrlEncode(new Uint8Array(sig))}`;

  return { token, jwk: publicJwk };
}

describe('Admin auth middleware (Cloudflare Access RS256 + localhost bypass) (Task 14)', () => {
  it('blocks unauthenticated prod requests and verifies genuine RS256 Cloudflare Access JWTs', async () => {
    const prodReq = new Request('https://radar.example.com/api/admin/texts');
    const prodEnv = {
      CF_ACCESS_TEAM_DOMAIN: 'myteam.cloudflareaccess.com',
      CF_ACCESS_AUD: 'aud-12345',
      ADMIN_DEV_BYPASS: 'true', // Must NEVER bypass in prod when CF_ACCESS_AUD is set or non-localhost!
    };

    const unauth = await authenticateAdminRequest(prodReq, prodEnv);
    expect(unauth.authenticated).toBe(false);

    // Valid signed RS256 JWT
    const now = Math.floor(Date.now() / 1000);
    const { token, jwk } = await createSignedTestJwt({
      aud: ['aud-12345'],
      iss: 'https://myteam.cloudflareaccess.com',
      exp: now + 600,
      email: 'editor@example.com',
    });

    const authedReq = new Request('https://radar.example.com/api/admin/texts', {
      headers: { 'Cf-Access-Jwt-Assertion': token },
    });
    const ok = await authenticateAdminRequest(authedReq, prodEnv, { jwksOverride: [jwk] });
    expect(ok.authenticated).toBe(true);
    expect(ok.user?.email).toBe('editor@example.com');
    expect(ok.user?.mode).toBe('cloudflare_access');

    // Wrong audience must be rejected
    const wrongAud = await authenticateAdminRequest(
      authedReq,
      { ...prodEnv, CF_ACCESS_AUD: 'different-aud' },
      { jwksOverride: [jwk] },
    );
    expect(wrongAud.authenticated).toBe(false);

    // Localhost explicit dev bypass works ONLY on localhost (including IPv6 [::1]) when CF_ACCESS_AUD is empty
    const localReq = new Request('http://localhost:4321/admin/drafts');
    const localOk = await authenticateAdminRequest(localReq, { ADMIN_DEV_BYPASS: 'true' });
    expect(localOk.authenticated).toBe(true);
    expect(localOk.user?.mode).toBe('dev_bypass');
    expect(isLocalhostRequest(new Request('http://[::1]:4321/admin/drafts'))).toBe(true);

    // Malicious JWT alg header must NEVER be reflected verbatim into auth.reason (XSS prevention)
    const xssHeader = base64UrlEncode(JSON.stringify({ alg: '<img src=x onerror=alert(1)>' }));
    const xssRes = await authenticateAdminRequest(
      new Request('https://radar.example.com/admin', {
        headers: { 'Cf-Access-Jwt-Assertion': `${xssHeader}.e30.sig` },
      }),
      prodEnv,
    );
    expect(xssRes.authenticated).toBe(false);
    expect(xssRes.reason).not.toContain('<img');
  });
});

describe('Admin CMS drafts, columns, R2 upload guard & manual_override protection (Tasks 14-16)', () => {
  it('publishes draft -> reflects in home feed & map, and preserves manual_override edges on briefing re-edit', async () => {
    const db = createSeededTestD1();
    try {
      // 1. Publish seeded draft brf-draft-liquid-cooling-06
      const beforeFeed = await fetchUnifiedPublishedFeed(db);
      expect(beforeFeed).toHaveLength(6);

      await updateAdminBriefing(db, 'brf-draft-liquid-cooling-06', {
        title: '차세대 AI 랙 발열 급증 — 액체냉각 부품 병목 (발행)',
        sectorCode: 'power_energy',
        signalType: 'bottleneck',
        marketScope: 'US',
        sourceName: 'Yahoo Finance',
        sourceUrl: 'https://finance.yahoo.com/news/ai-server-rack-liquid-cooling-bottleneck',
        sourceFactSummary: '차세대 GPU 서버 랙 소비전력 급증으로 액체냉각 전환 가속.',
        surfaceNews: 'AI 서버 발열 증가 우려 보도.',
        hiddenMechanism: '공랭 한계 돌파로 CDU 및 액체냉각 부품 병목 발생.',
        secondOrderImpact: '버티브 등 열관리 솔루션 기업 수혜.',
        counterScenario: '하이브리드 공랭 연장으로 전환 속도 둔화 가능.',
        nonObviousScore: 5,
        status: 'published',
      });

      const afterFeed = await fetchUnifiedPublishedFeed(db);
      expect(afterFeed).toHaveLength(7);
      const afterGraph = await fetchPublicConnectionGraph(db);
      expect(afterGraph.issues.some((i) => i.id === 'iss-liquid-cooling')).toBe(true);

      // 2. Protect manual_override edge when parent briefing is edited!
      await updateGraphEdgeWithOverride(db, 'edge-02', {
        rationale: '에디터 수동 보강 설명 (덮어쓰기 금지)',
        hiddenByAdmin: false,
      });

      // Re-edit brf-dell-memory-01 with new edges array attempting to change kr-005930
      await updateAdminBriefing(db, 'brf-dell-memory-01', {
        title: '델 AI 서버 마진 압박 보도 이면 — 수정본',
        sectorCode: 'semiconductor_ai',
        signalType: 'contrarian',
        marketScope: 'US_KR',
        sourceName: 'CNBC',
        sourceUrl: 'https://www.cnbc.com/2025/11/17/dell-ai-server-margins-memory-costs.html',
        sourceFactSummary: '메모리 가격 상승으로 델 마진 압박.',
        surfaceNews: '델 악재 리포트.',
        hiddenMechanism: '메모리 공급 부족으로 공급자 가격 결정력 강화.',
        secondOrderImpact: '메모리 3사 수혜.',
        counterScenario: 'AI 투자 둔화 리스크.',
        status: 'published',
        edges: [
          { companyId: 'kr-005930', impactDirection: 'watch', rationale: '덮어쓰기 시도!' },
          { companyId: 'us-dell', impactDirection: 'pressure', rationale: '갱신된 델 설명' },
        ],
      });

      const protectedEdge = await db
        .prepare("SELECT rationale, impact_direction, manual_override FROM issue_company_edges WHERE id = 'edge-02'")
        .first<{ rationale: string; impact_direction: string; manual_override: number }>();
      expect(protectedEdge?.manual_override).toBe(1);
      expect(protectedEdge?.rationale).toBe('에디터 수동 보강 설명 (덮어쓰기 금지)');
      expect(protectedEdge?.impact_direction).toBe('benefit');

      // 3. Create manual briefing without AI & manual graph edge
      const manual = await createAdminBriefing(db, {
        title: '에디터 직접 작성 2차 브리핑 테스트',
        sectorCode: 'materials_industrial',
        signalType: 'capex_order',
        marketScope: 'KR',
        sourceName: 'OpenDART',
        sourceUrl: 'https://dart.fss.or.kr/',
        sourceFactSummary: '대규모 소재 설비투자 공시 확인.',
        surfaceNews: '신규 증설 발표.',
        hiddenMechanism: '고순도 핵심 소재 병목 장기화.',
        secondOrderImpact: '국내 소재 기업 장기 납품 확대.',
        counterScenario: '전방 수요 둔화 시 가동률 하락.',
        status: 'published',
      });
      expect(manual.status).toBe('published');

      const manualEdge = await createManualGraphEdge(db, {
        issueId: 'iss-memory-pricing',
        companyId: 'us-vrt',
        impactDirection: 'watch',
        rationale: '수동 추가된 연결선 테스트',
      });
      expect(manualEdge.edgeId).toBeTruthy();

      // 4. Single global pinned item invariant across BOTH briefings and columns + auto-dedupe duplicate column slug
      await createAdminBriefing(db, {
        title: '대표 고정 브리핑 테스트',
        sectorCode: 'other',
        signalType: 'contrarian',
        marketScope: 'US',
        sourceName: 'Reuters',
        sourceUrl: 'https://www.reuters.com/pin-test',
        sourceFactSummary: '대표 고정 브리핑 사실 요약.',
        surfaceNews: '표면 뉴스 테스트.',
        hiddenMechanism: '이면 메커니즘 테스트.',
        secondOrderImpact: '2차 영향 테스트.',
        counterScenario: '반대 시나리오 테스트.',
        isPinned: true,
        status: 'published',
      });
      const pinnedColsAfterBrf = await db
        .prepare('SELECT id FROM columns WHERE is_pinned = 1')
        .all<{ id: string }>();
      expect(pinnedColsAfterBrf.results).toHaveLength(0);

      const colA = await createAdminColumn(db, {
        title: '신규 대표 고정 칼럼',
        slug: 'why-margin-pressure-reports-reveal-pricing-power', // Duplicate explicit slug must auto-dedupe!
        summary: '핀 고정 전환 동작 테스트 요약입니다.',
        bodyMarkdown: '## 본문\n\n테스트 칼럼 본문입니다.',
        sectorCode: 'bio_health',
        status: 'published',
        isPinned: true,
        companyIds: ['kr-207940'],
      });
      expect(colA.slug).not.toBe('why-margin-pressure-reports-reveal-pricing-power');
      const pinnedCols = await db
        .prepare('SELECT id FROM columns WHERE is_pinned = 1')
        .all<{ id: string }>();
      const pinnedBrfs = await db
        .prepare('SELECT id FROM briefings WHERE is_pinned = 1')
        .all<{ id: string }>();
      expect(pinnedCols.results).toHaveLength(1);
      expect(pinnedBrfs.results).toHaveLength(0);

      // 5. Updating briefing issueTitle without issueSummary MUST preserve existing issue summary
      await updateAdminBriefing(db, 'brf-dell-memory-01', {
        title: '델 AI 서버 마진 압박 보도 이면 — 요약 보존 테스트',
        sectorCode: 'semiconductor_ai',
        signalType: 'contrarian',
        marketScope: 'US_KR',
        sourceName: 'CNBC',
        sourceUrl: 'https://www.cnbc.com/2025/11/17/dell-ai-server-margins-memory-costs.html',
        sourceFactSummary: '메모리 가격 상승으로 델 마진 압박.',
        surfaceNews: '델 악재 리포트.',
        hiddenMechanism: '메모리 공급 부족으로 공급자 가격 결정력 강화.',
        secondOrderImpact: '메모리 3사 수혜.',
        counterScenario: 'AI 투자 둔화 리스크.',
        status: 'published',
        issueTitle: 'AI 서버용 메모리 가격 상승 (제목만 수정)',
      });
      const preservedIssue = await db
        .prepare("SELECT summary FROM issue_nodes WHERE id = 'iss-memory-pricing'")
        .first<{ summary: string }>();
      expect(preservedIssue?.summary.length).toBeGreaterThan(10);

      // 6. Deleting a draft briefing must NEVER leak its orphaned non-manual edge onto /companies/...
      await db.prepare("DELETE FROM briefings WHERE id = 'brf-draft-liquid-cooling-06'").run();
      const vrtAfterDelete = await fetchListedCompanyDetail(db, 'US', 'VRT');
      expect(vrtAfterDelete?.connectedIssues.some((i) => i.issueId === 'iss-liquid-cooling')).toBe(
        false,
      );

      // 7. updateSiteTextsAndSectors upserts cleanly even if a key row was missing in site_texts
      await db.prepare("DELETE FROM site_texts WHERE key = 'ads.label'").run();
      await updateSiteTextsAndSectors(db, { texts: { 'ads.label': 'AD_PARTNER' } });
      const upsertedText = await db
        .prepare("SELECT custom_value FROM site_texts WHERE key = 'ads.label'")
        .first<{ custom_value: string | null }>();
      expect(upsertedText?.custom_value).toBe('AD_PARTNER');
    } finally {
      db.close();
    }
  });

  it('validates R2 image uploads: enforces 2MB size guard, MIME type, and real PNG/JPEG/WebP magic bytes', () => {
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
    expect(validateImageUploadBuffer(validPng, 'image/png').valid).toBe(true);

    // Oversized (> 2MB) rejected
    const oversized = new Uint8Array(MAX_UPLOAD_IMAGE_BYTES + 1);
    oversized.set(validPng, 0);
    const overRes = validateImageUploadBuffer(oversized, 'image/png');
    expect(overRes.valid).toBe(false);

    // Disallowed MIME (SVG / HTML) rejected
    const svgBytes = new TextEncoder().encode('<svg onload=alert(1)></svg>');
    expect(validateImageUploadBuffer(svgBytes, 'image/svg+xml').valid).toBe(false);

    // Spoofed MIME claiming image/png with non-PNG bytes rejected
    const spoofed = new TextEncoder().encode('<html><script>alert(1)</script></html>');
    expect(validateImageUploadBuffer(spoofed, 'image/png').valid).toBe(false);
  });
});
