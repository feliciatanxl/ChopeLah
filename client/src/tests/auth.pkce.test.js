import { describe, it, expect, beforeEach } from 'vitest';
import { buildAuthorizeUrl, buildPkceChallenge, decodeJwtPayload } from '@/services/auth';

describe('Cognito OAuth 2.0 PKCE helpers', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('generates S256 PKCE verifier, SHA-256 challenge, and CSRF state', async () => {
    const pkce = await buildPkceChallenge();
    expect(pkce.verifier.length).toBeGreaterThanOrEqual(40);
    expect(pkce.challenge.length).toBeGreaterThanOrEqual(40);
    expect(pkce.state.length).toBeGreaterThanOrEqual(16);
    expect(pkce.challenge).not.toBe(pkce.verifier);
  });

  it('builds Cognito Hosted UI authorize URL with custom chopelah/api scope and S256 challenge', async () => {
    const pkce = await buildPkceChallenge();
    const url = new URL(
      buildAuthorizeUrl({
        domain: 'https://chopelah-dev.auth.us-east-1.amazoncognito.com/',
        clientId: 'client123',
        redirectUri: 'https://app.chopelah.example/auth/callback',
        scope: 'openid profile email chopelah/api',
        challenge: pkce.challenge,
        state: pkce.state,
      }),
    );
    expect(url.origin).toBe('https://chopelah-dev.auth.us-east-1.amazoncognito.com');
    expect(url.pathname).toBe('/oauth2/authorize');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('client123');
    expect(url.searchParams.get('redirect_uri')).toBe('https://app.chopelah.example/auth/callback');
    expect(url.searchParams.get('scope')).toBe('openid profile email chopelah/api');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('code_challenge')).toBe(pkce.challenge);
    expect(url.searchParams.get('state')).toBe(pkce.state);
  });

  it('decodes JWT payload safely for scope verification', () => {
    const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const body = btoa(JSON.stringify({ sub: 'abc', token_use: 'access', scope: 'openid chopelah/api' }))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
    const decoded = decodeJwtPayload(`${header}.${body}.sig`);
    expect(decoded.sub).toBe('abc');
    expect(decoded.scope).toBe('openid chopelah/api');
  });
});
