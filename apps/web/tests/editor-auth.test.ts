import { describe, expect, it } from 'vitest';
import {
  buildClearEditorSessionCookie,
  buildEditorSessionCookie,
  constantTimeStringEqual,
  createEditorSessionToken,
  isSameOriginMutation,
  parseCookieHeader,
  verifyEditorSessionToken,
} from '../src/lib/editor-auth.js';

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
});
