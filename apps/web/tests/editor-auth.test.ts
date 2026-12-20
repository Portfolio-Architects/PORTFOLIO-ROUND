import { describe, expect, it } from 'vitest';
import { extractClientIp, readIngestToken, sha256Hex, verifyBearerToken } from '../src/lib/auth.js';
import {
  buildClearEditorSessionCookie,
  buildEditorSessionCookie,
  constantTimeStringEqual,
  createEditorSessionToken,
  isSameOriginMutation,
  parseCookieHeader,
  resolveEditorSecret,
  verifyEditorSessionToken,
} from '../src/lib/editor-auth.js';
import { POST as editorSessionPost } from '../src/pages/api/editor/session.js';

describe('Inline editor HMAC session auth & CSRF helpers', () => {
  it('signs and verifies valid HMAC tokens while rejecting tampered, expired, or wrong-secret tokens', async () => {
    const now = Date.parse('2026-12-03T06:00:00.000Z');
    const secret = 'super-secret-editor-key-2026';
    const token = await createEditorSessionToken(secret, now);

    expect(await verifyEditorSessionToken(token, secret, now + 60_000)).toBe(true);
    expect(await verifyEditorSessionToken(token, 'wrong-secret', now + 60_000)).toBe(false);
    // Tampered signature
    const tampered = `${token.slice(0, -1)}${token.endsWith('a') ? 'b' : 'a'}`;
    expect(await verifyEditorSessionToken(tampered, secret, now + 60_000)).toBe(false);
    // Expired token (8 days later)
    expect(await verifyEditorSessionToken(token, secret, now + 8 * 24 * 60 * 60 * 1000)).toBe(false);
    // Reject far-future or non-decimal exp / non-hex signature (RSI Cycle 30)
    const sig = token.split('.')[2]!;
    expect(await verifyEditorSessionToken(`v1.1e16.${sig}`, secret, now)).toBe(false);
    expect(await verifyEditorSessionToken(`v1.${now + 30 * 86400_000}.${sig}`, secret, now)).toBe(false);
    expect(await verifyEditorSessionToken(`v1.${now + 60_000}.${'Z'.repeat(64)}`, secret, now)).toBe(false);

    // resolveEditorSecret skips empty EDITOR_PASSWORD="" and falls back to INGEST_API_TOKEN
    expect(
      resolveEditorSecret({
        runtime: { env: { EDITOR_PASSWORD: '   ', INGEST_API_TOKEN: 'fallback-ingest-key' } },
      } as unknown as App.Locals),
    ).toBe('fallback-ingest-key');
  });

  it('performs constant-time equality checks and parses Cookie headers safely', async () => {
    expect(await constantTimeStringEqual('alpha123', 'alpha123')).toBe(true);
    expect(await constantTimeStringEqual('alpha123', 'alpha124')).toBe(false);
    expect(await constantTimeStringEqual('short', 'much-longer-string')).toBe(false);

    const parsed = parseCookieHeader('foo=bar; round_editor_session=v1.123.abc; theme=dark');
    expect(parsed.get('round_editor_session')).toBe('v1.123.abc');
    expect(parsed.get('theme')).toBe('dark');
  });

  it('builds HttpOnly SameSite=Strict cookies with Secure on HTTPS and enforces same-origin mutations', () => {
    const httpsCookie = buildEditorSessionCookie('v1.999.sig', new URL('https://portfolio-trade.pages.dev/api/editor/session'));
    expect(httpsCookie).toContain('HttpOnly');
    expect(httpsCookie).toContain('SameSite=Strict');
    expect(httpsCookie).toContain('Secure');

    const clearCookie = buildClearEditorSessionCookie(new URL('http://localhost:4321/api/editor/session'));
    expect(clearCookie).toContain('Max-Age=0');
    expect(clearCookie).not.toContain('Secure');

    const url = new URL('https://portfolio-trade.pages.dev/api/editor/briefing');
    const goodReq = new Request(url, {
      method: 'PATCH',
      headers: { Origin: 'https://portfolio-trade.pages.dev' },
    });
    const evilReq = new Request(url, {
      method: 'PATCH',
      headers: { Origin: 'https://evil.example' },
    });
    const missingOriginReq = new Request(url, { method: 'PATCH' });

    expect(isSameOriginMutation(goodReq, url, undefined)).toBe(true);
    expect(isSameOriginMutation(evilReq, url, undefined)).toBe(false);
    expect(isSameOriginMutation(missingOriginReq, url, undefined)).toBe(false);
  });

  it('extracts client IP with CF-Connecting-IP precedence and rejects oversized editor passwords (RSI Cycle 25)', async () => {
    const cfReq = new Request('https://roundfolio.net/api/test', {
      headers: {
        'CF-Connecting-IP': ' 203.0.113.10 ',
        'X-Forwarded-For': '198.51.100.1, 198.51.100.2',
      },
    });
    expect(extractClientIp(cfReq)).toBe('203.0.113.10');

    const xffReq = new Request('https://roundfolio.net/api/test', {
      headers: { 'X-Forwarded-For': ' 198.51.100.1 , 198.51.100.2 ' },
    });
    expect(extractClientIp(xffReq)).toBe('198.51.100.1');
    expect(extractClientIp(new Request('https://roundfolio.net/api/test'))).toBeNull();

    const sessionUrl = new URL('https://roundfolio.net/api/editor/session');
    const oversizedPassword = 'A'.repeat(600);
    const res = await editorSessionPost({
      request: new Request(sessionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://roundfolio.net',
        },
        body: JSON.stringify({ password: oversizedPassword }),
      }),
      url: sessionUrl,
      locals: {
        runtime: {
          env: {
            EDITOR_PASSWORD: oversizedPassword,
            PUBLIC_SITE_URL: 'https://roundfolio.net',
          },
        },
      } as unknown as App.Locals,
    } as Parameters<typeof editorSessionPost>[0]);
    expect(res.status).toBe(401);
    expect(res.headers.get('Cache-Control')).toContain('no-store');

    // Oversized session payload (>8 KiB) -> 413 no-store before JSON parsing (RSI Cycle 67)
    const hugeSessionRes = await editorSessionPost({
      request: new Request(sessionUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://roundfolio.net',
        },
        body: JSON.stringify({ password: 'B'.repeat(10 * 1024) }),
      }),
      url: sessionUrl,
      locals: {
        runtime: {
          env: {
            EDITOR_PASSWORD: 'valid-password',
            PUBLIC_SITE_URL: 'https://roundfolio.net',
          },
        },
      } as unknown as App.Locals,
    } as Parameters<typeof editorSessionPost>[0]);
    expect(hugeSessionRes.status).toBe(413);
    expect(hugeSessionRes.headers.get('Cache-Control')).toContain('no-store');
  });

  it('rejects non-finite nowMs in verifyEditorSessionToken, Origin: null CSRF, and oversized client IP headers (RSI Cycle 47)', async () => {
    const now = Date.parse('2026-12-20T00:00:00.000Z');
    const secret = 'editor-secret-c47';
    const token = await createEditorSessionToken(secret, now);
    expect(await verifyEditorSessionToken(token, secret, Number.NaN)).toBe(false);
    expect(await verifyEditorSessionToken(token, secret, Number.POSITIVE_INFINITY)).toBe(false);

    const opaqueUrl = new URL('data:text/plain,test');
    const nullOriginReq = new Request('https://roundfolio.net/api/editor/briefing', {
      method: 'PATCH',
      headers: { Origin: 'null' },
    });
    expect(isSameOriginMutation(nullOriginReq, opaqueUrl, undefined)).toBe(false);

    const oversizedIpReq = new Request('https://roundfolio.net/api/test', {
      headers: {
        'CF-Connecting-IP': '1'.repeat(200),
        'X-Forwarded-For': '203.0.113.55',
      },
    });
    expect(extractClientIp(oversizedIpReq)).toBe('203.0.113.55');

    const onlyOversizedReq = new Request('https://roundfolio.net/api/test', {
      headers: { 'CF-Connecting-IP': '1'.repeat(200) },
    });
    expect(extractClientIp(onlyOversizedReq)).toBeNull();
  });

  it('hardens readIngestToken blank fallback, createEditorSessionToken non-finite/float nowMs, cookie CRLF stripping, and non-HTTP PUBLIC_SITE_URL (RSI Cycle 59)', async () => {
    const prevEnvToken = process.env.INGEST_API_TOKEN;
    process.env.INGEST_API_TOKEN = '  proc-fallback-secret  ';
    try {
      expect(
        readIngestToken({
          runtime: { env: { INGEST_API_TOKEN: '   ' } },
        } as unknown as App.Locals),
      ).toBe('proc-fallback-secret');
      expect(
        readIngestToken({
          runtime: { env: { INGEST_API_TOKEN: '  runtime-secret  ' } },
        } as unknown as App.Locals),
      ).toBe('runtime-secret');
    } finally {
      if (prevEnvToken === undefined) delete process.env.INGEST_API_TOKEN;
      else process.env.INGEST_API_TOKEN = prevEnvToken;
    }

    const secret = 'editor-secret-c59';
    const floatToken = await createEditorSessionToken(secret, 1_796_000_000_123.75);
    expect(await verifyEditorSessionToken(floatToken, secret, 1_796_000_000_500)).toBe(true);
    const nanNowToken = await createEditorSessionToken(secret, Number.NaN);
    expect(await verifyEditorSessionToken(nanNowToken, secret)).toBe(true);

    const cookie = buildEditorSessionCookie(
      'v1.123.abc;\r\nSet-Cookie: evil=1',
      new URL('https://roundfolio.net/api/editor/session'),
    );
    expect(cookie).not.toMatch(/[\r\n]/);
    expect(cookie).not.toContain('evil=1');
    expect(cookie.startsWith('round_editor_session=v1.123.abcSet-Cookieevil1; HttpOnly')).toBe(
      true,
    );

    const ftpReq = new Request('https://roundfolio.net/api/editor/briefing', {
      method: 'PATCH',
      headers: { Origin: 'ftp://evil.example' },
    });
    expect(
      isSameOriginMutation(ftpReq, new URL('https://roundfolio.net/api/editor/briefing'), {
        runtime: { env: { PUBLIC_SITE_URL: 'ftp://evil.example' } },
      } as unknown as App.Locals),
    ).toBe(false);
  });

  it('enforces first-cookie precedence, credentialed PUBLIC_SITE_URL rejection, and 400 on malformed session JSON shape (RSI Cycle 78)', async () => {
    // RFC 6265: more-specific first cookie wins over trailing duplicate name
    const dupCookies = parseCookieHeader(
      'round_editor_session=first-valid-token; round_editor_session=second-stale-token',
    );
    expect(dupCookies.get('round_editor_session')).toBe('first-valid-token');

    // Credentialed or control-char PUBLIC_SITE_URL must NOT be trusted in isSameOriginMutation
    const credReq = new Request('https://other.example/api/editor/briefing', {
      method: 'PATCH',
      headers: { Origin: 'https://roundfolio.net' },
    });
    expect(
      isSameOriginMutation(credReq, new URL('https://other.example/api/editor/briefing'), {
        runtime: { env: { PUBLIC_SITE_URL: 'https://user:pass@roundfolio.net' } },
      } as unknown as App.Locals),
    ).toBe(false);
    expect(
      isSameOriginMutation(credReq, new URL('https://other.example/api/editor/briefing'), {
        runtime: { env: { PUBLIC_SITE_URL: 'https://roundfolio.net\r\nX-Test: 1' } },
      } as unknown as App.Locals),
    ).toBe(false);

    // Non-object / missing-password payloads return 400 immediately without 401
    const sessionUrl = new URL('https://roundfolio.net/api/editor/session');
    const sessionLocals = {
      runtime: {
        env: { EDITOR_PASSWORD: 'valid-password', PUBLIC_SITE_URL: 'https://roundfolio.net' },
      },
    } as unknown as App.Locals;
    for (const rawBody of ['null', '[]', '{"password":123}', '{}']) {
      const badShapeRes = await editorSessionPost({
        request: new Request(sessionUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: 'https://roundfolio.net' },
          body: rawBody,
        }),
        url: sessionUrl,
        locals: sessionLocals,
      } as Parameters<typeof editorSessionPost>[0]);
      expect(badShapeRes.status, rawBody).toBe(400);
      expect(badShapeRes.headers.get('Cache-Control')).toContain('no-store');
    }
  });

  it('rejects whitespace-polluted client IPs and bounds Cookie parsing without unbounded split allocations (RSI Cycle 85)', () => {
    const wsIpReq = new Request('https://roundfolio.net/api/test', {
      headers: {
        'CF-Connecting-IP': '203.0.113.10 injected',
        'X-Forwarded-For': '198.51.100.7',
      },
    });
    expect(extractClientIp(wsIpReq)).toBe('198.51.100.7');

    // Oversized multi-hundred cookie header caps cleanly at 100 entries with first-wins precedence
    const hugeCookies = Array.from({ length: 250 }, (_, i) => `k${i}=v${i}`).join('; ');
    const parsed = parseCookieHeader(`round_editor_session=first; ${hugeCookies}; round_editor_session=last`);
    expect(parsed.get('round_editor_session')).toBe('first');
    expect(parsed.size).toBe(100);
  });

  it('guards non-string inputs across auth and editor-auth helpers without throwing or coercing (RSI Cycle 94)', async () => {
    expect(await constantTimeStringEqual(null as unknown as string, 'undefined')).toBe(false);
    expect(await constantTimeStringEqual(undefined as unknown as string, undefined as unknown as string)).toBe(false);
    expect(parseCookieHeader(123 as unknown as string).size).toBe(0);
    expect(await verifyEditorSessionToken(123 as unknown as string, 'secret')).toBe(false);
    expect(await verifyEditorSessionToken('v1.1.a', 123 as unknown as string)).toBe(false);
    expect(buildEditorSessionCookie(null as unknown as string, new URL('https://roundfolio.net/'))).toContain(
      'round_editor_session=;',
    );
    expect(
      verifyBearerToken(
        new Request('https://roundfolio.net/api/ingest/state', {
          headers: { Authorization: 'Bearer 123' },
        }),
        123 as unknown as string,
      ),
    ).toBe(false);
    expect(await sha256Hex(null as unknown as string)).toBe(await sha256Hex(''));
    expect(
      readIngestToken({
        runtime: { env: { INGEST_API_TOKEN: 12345 } },
      } as unknown as App.Locals),
    ).toBeUndefined();

    // RSI Cycle 108: nullish request / url inputs degrade safely without throwing TypeError
    expect(extractClientIp(null as unknown as Request)).toBeNull();
    expect(verifyBearerToken(null as unknown as Request, 'secret')).toBe(false);
    expect(isSameOriginMutation(null as unknown as Request, new URL('https://roundfolio.net/'), undefined)).toBe(false);
    expect(isSameOriginMutation(new Request('https://roundfolio.net/'), null as unknown as URL, undefined)).toBe(false);
    expect(buildEditorSessionCookie('v1.1.a', null as unknown as URL)).not.toContain('Secure');
  });
});
