/**
 * Authentication seam.
 *
 * - Mock mode: role-based demo sign-in using fictional local accounts (no passwords).
 * - HTTP mode (local test): explicitly enabled loopback test harness (/__local-auth/*).
 * - HTTP mode (production):
 *   - Preferred when custom API scopes (e.g. chopelah/api) are enabled:
 *     Cognito Hosted UI OAuth 2.0 Authorization Code + PKCE (S256), returning an
 *     access token carrying custom scopes to API Gateway's Cognito authorizer.
 *   - Fallback when only OIDC scopes are used: SRP sign-in via amazon-cognito-identity-js.
 *   - Disabled with an explicit configuration error until Cognito pool env vars are set.
 */
import { createCognitoAuth } from 'amazon-cognito-identity-js';
import { useHttpSession, useSession } from '@/store/session';
import { useApiData } from '@/store/apiData';
import { getDB } from '@/store/db';
import { sleep } from '@/lib/utils';
import { config } from './config';

const PKCE_TX_KEY = 'chopelah-pkce-tx';
const PKCE_TOKENS_KEY = 'chopelah-pkce-tokens';

let cognitoClient = null;
let pkceRefreshPromise = null;

function getCognitoAuth() {
  if (!config.cognitoConfigured) return null;
  if (!cognitoClient) {
    cognitoClient = createCognitoAuth({
      userPoolId: config.cognito.userPoolId,
      clientId: config.cognito.clientId,
      region: config.cognito.region,
    });
  }
  return cognitoClient;
}

function base64UrlEncode(bytes) {
  let bin = '';
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 1) bin += String.fromCharCode(arr[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeJwtPayload(jwt) {
  const parts = String(jwt || '').split('.');
  if (parts.length < 2) return {};
  const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '==='.slice((b64.length + 3) % 4);
  try {
    return JSON.parse(atob(padded));
  } catch {
    return {};
  }
}

export async function buildPkceChallenge() {
  const verifierBytes = new Uint8Array(32);
  crypto.getRandomValues(verifierBytes);
  const verifier = base64UrlEncode(verifierBytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(digest);
  const stateBytes = new Uint8Array(16);
  crypto.getRandomValues(stateBytes);
  const state = base64UrlEncode(stateBytes);
  return { verifier, challenge, state };
}

export function buildAuthorizeUrl({ domain, clientId, redirectUri, scope, challenge, state }) {
  const url = new URL(`${domain.replace(/\/$/, '')}/oauth2/authorize`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('scope', scope);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('state', state);
  return url.toString();
}

function readPkceTokens() {
  if (typeof sessionStorage === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(PKCE_TOKENS_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writePkceTokens(tokens) {
  if (typeof sessionStorage === 'undefined') return;
  if (!tokens) sessionStorage.removeItem(PKCE_TOKENS_KEY);
  else sessionStorage.setItem(PKCE_TOKENS_KEY, JSON.stringify(tokens));
}

function assertGrantedScopes(accessToken, requestedScope) {
  const payload = decodeJwtPayload(accessToken);
  const granted = String(payload.scope || '').split(/\s+/).filter(Boolean);
  const requiredCustom = String(requestedScope || '')
    .split(/\s+/)
    .filter((s) => s && !['openid', 'profile', 'email', 'phone', 'address'].includes(s));
  for (const s of requiredCustom) {
    if (!granted.includes(s)) {
      const err = new Error(`Cognito access token does not include required scope "${s}". Check App Client OAuth scopes.`);
      err.code = 'MISSING_SCOPE';
      throw err;
    }
  }
}

export async function demoSignIn(userId) {
  if (!config.demoAuth) throw new Error('Demo sign-in is disabled in this environment.');
  await sleep(config.mockLatencyMs);
  const user = getDB().users.find((u) => u.id === userId);
  if (!user) throw new Error('Unknown demo account.');
  useSession.getState().signIn(user.id);
  return user;
}

export async function listLocalTestAccounts() {
  if (!config.localTestAuth || !config.apiBaseUrl) return [];
  const res = await fetch(`${config.apiBaseUrl}/__local-auth/accounts`);
  if (!res.ok) return [];
  const data = await res.json();
  return data.accounts ?? [];
}

export async function localTestSignIn(userId) {
  if (!config.localTestAuth) {
    throw new Error('Local test sign-in is disabled in this environment.');
  }
  if (!config.apiBaseUrl) {
    throw new Error('VITE_API_BASE_URL is not configured.');
  }
  const res = await fetch(`${config.apiBaseUrl}/__local-auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.message ?? 'Local test sign-in failed.');
    err.code = data?.code ?? `HTTP_${res.status}`;
    throw err;
  }
  useHttpSession.getState().setSession({ user: data.user, token: data.token, authSource: 'local' });
  return data.user;
}

/**
 * Starts Cognito Hosted UI OAuth 2.0 Authorization Code + PKCE sign-in.
 * Required when obtaining custom API resource-server scopes (such as `chopelah/api`).
 */
export async function startCognitoPkceSignIn(redirectAfter = '') {
  if (config.apiMode !== 'http' || !config.cognitoPkceConfigured) {
    const err = new Error(
      'Cognito Hosted UI PKCE is not configured (set VITE_COGNITO_USER_POOL_ID, VITE_COGNITO_CLIENT_ID, and VITE_COGNITO_DOMAIN).',
    );
    err.code = 'COGNITO_NOT_CONFIGURED';
    throw err;
  }
  const { verifier, challenge, state } = await buildPkceChallenge();
  sessionStorage.setItem(
    PKCE_TX_KEY,
    JSON.stringify({ state, verifier, redirectTo: redirectAfter || '' }),
  );
  const url = buildAuthorizeUrl({
    domain: config.cognito.domain,
    clientId: config.cognito.clientId,
    redirectUri: config.cognito.redirectUri,
    scope: config.cognito.scope,
    challenge,
    state,
  });
  window.location.assign(url);
}

/**
 * Exchanges the Cognito authorization code for OAuth tokens and fetches `/me`.
 */
export async function completeCognitoPkceCallback(search = window.location.search) {
  if (config.apiMode !== 'http' || !config.cognitoPkceConfigured) {
    throw new Error('Cognito Hosted UI PKCE is not configured in this environment.');
  }
  const params = new URLSearchParams(search);
  const oauthError = params.get('error_description') || params.get('error');
  if (oauthError) {
    throw new Error(`Cognito sign-in error: ${oauthError}`);
  }
  const code = params.get('code');
  const state = params.get('state');
  const rawTx = sessionStorage.getItem(PKCE_TX_KEY);
  sessionStorage.removeItem(PKCE_TX_KEY);
  const tx = rawTx ? JSON.parse(rawTx) : null;
  if (!code || !tx || !tx.state || tx.state !== state) {
    throw new Error('Invalid or expired sign-in state. Please try signing in again.');
  }

  const tokenRes = await fetch(`${config.cognito.domain}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: config.cognito.clientId,
      code,
      redirect_uri: config.cognito.redirectUri,
      code_verifier: tx.verifier,
    }),
  });
  const tokenData = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || !tokenData?.access_token) {
    throw new Error(tokenData?.error_description || tokenData?.error || 'Could not exchange authorization code for tokens.');
  }

  assertGrantedScopes(tokenData.access_token, config.cognito.scope);

  writePkceTokens({
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || '',
    expiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
  });

  const res = await fetch(`${config.apiBaseUrl}/me`, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.user) {
    writePkceTokens(null);
    throw new Error(data?.message ?? 'Signed in to Cognito, but could not load ChopeLah profile.');
  }
  useHttpSession.getState().setSession({ user: data.user, token: null, authSource: 'cognito-pkce' });
  await useApiData.getState().refreshAfterMutation(['all']);
  return { user: data.user, redirectTo: tx.redirectTo };
}

async function refreshPkceTokens() {
  if (pkceRefreshPromise) return pkceRefreshPromise;
  pkceRefreshPromise = (async () => {
    const stored = readPkceTokens();
    if (!stored?.refreshToken || !config.cognitoPkceConfigured) return null;
    try {
      const res = await fetch(`${config.cognito.domain}/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          client_id: config.cognito.clientId,
          refresh_token: stored.refreshToken,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.access_token) {
        writePkceTokens(null);
        return null;
      }
      const next = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || stored.refreshToken,
        expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      };
      writePkceTokens(next);
      return next.accessToken;
    } catch {
      return null;
    } finally {
      pkceRefreshPromise = null;
    }
  })();
  return pkceRefreshPromise;
}

/**
 * Email/password sign-in.
 * - Disabled explicitly in mock mode and when Cognito is unconfigured.
 * - Because SRP (USER_SRP_AUTH) cannot obtain custom resource-server scopes (such as chopelah/api),
 *   direct password SRP sign-in refuses when a custom API scope is configured without Hosted UI PKCE.
 */
export async function passwordSignIn({ email, password } = {}) {
  if (config.apiMode === 'mock' || !config.cognitoConfigured) {
    await sleep(config.mockLatencyMs);
    const err = new Error(
      config.apiMode === 'http'
        ? 'Amazon Cognito is not configured yet (set VITE_COGNITO_USER_POOL_ID and VITE_COGNITO_CLIENT_ID).'
        : 'Password sign-in will be available once Amazon Cognito is connected. Use a demo account below for now.',
    );
    err.code = 'COGNITO_NOT_CONFIGURED';
    throw err;
  }

  if (config.cognito.hasCustomApiScope) {
    if (config.cognitoPkceConfigured) {
      const err = new Error('Custom API scopes (chopelah/api) require Campus SSO (Cognito Hosted UI PKCE) below.');
      err.code = 'USE_COGNITO_PKCE';
      throw err;
    }
    const err = new Error(
      'Cognito SRP password login cannot request custom API scopes (chopelah/api). Set VITE_COGNITO_DOMAIN to enable Hosted UI PKCE.',
    );
    err.code = 'COGNITO_PKCE_REQUIRED';
    throw err;
  }

  const cognito = getCognitoAuth();
  const signInOut = await cognito.signIn({ username: email.trim(), password });
  if (!signInOut?.isSignedIn && signInOut?.nextStep?.signInStep !== 'DONE') {
    const step = signInOut?.nextStep?.signInStep ?? 'CHALLENGE';
    const err = new Error(`Additional Cognito sign-in step required (${step}).`);
    err.code = step;
    throw err;
  }

  const session = await cognito.fetchAuthSession();
  const token = session?.tokens?.accessToken?.toString();
  if (!token) {
    const err = new Error('Cognito sign-in succeeded but no access token was issued.');
    err.code = 'NO_ACCESS_TOKEN';
    throw err;
  }

  const res = await fetch(`${config.apiBaseUrl}/me`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.user) {
    const err = new Error(data?.message ?? 'Signed in to Cognito, but could not load ChopeLah profile.');
    err.code = data?.code ?? 'PROFILE_ERROR';
    throw err;
  }
  useHttpSession.getState().setSession({ user: data.user, token: null, authSource: 'cognito' });
  return data.user;
}

export async function signOut() {
  useSession.getState().signOut();
  const stored = readPkceTokens();
  if (stored?.refreshToken && config.cognitoPkceConfigured) {
    fetch(`${config.cognito.domain}/oauth2/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: stored.refreshToken, client_id: config.cognito.clientId }),
    }).catch(() => {});
  }
  writePkceTokens(null);
  if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(PKCE_TX_KEY);

  const cognito = getCognitoAuth();
  if (cognito) {
    await cognito.signOut().catch(() => {});
  }
  useHttpSession.getState().clear();
  useApiData.getState().clearPrivate();
}

/** Simulated reset flow — disabled in HTTP mode when Cognito is not configured. */
export async function startPasswordReset(email) {
  if (config.apiMode === 'http') {
    const err = new Error('Password reset requires Amazon Cognito to be configured.');
    err.code = 'COGNITO_NOT_CONFIGURED';
    throw err;
  }
  await sleep(config.mockLatencyMs);
  return { destination: email.replace(/(^.).*(@.*$)/, '$1•••$2') };
}
export async function verifyResetCode(code) {
  if (config.apiMode === 'http') {
    const err = new Error('Password reset requires Amazon Cognito to be configured.');
    err.code = 'COGNITO_NOT_CONFIGURED';
    throw err;
  }
  await sleep(config.mockLatencyMs);
  if (code !== '246810') {
    const err = new Error('That code doesn\u2019t match. In demo mode the code is 246810.');
    err.code = 'CodeMismatchException';
    throw err;
  }
  return true;
}
export async function completePasswordReset() {
  if (config.apiMode === 'http') {
    const err = new Error('Password reset requires Amazon Cognito to be configured.');
    err.code = 'COGNITO_NOT_CONFIGURED';
    throw err;
  }
  await sleep(config.mockLatencyMs);
  return true;
}

/**
 * Retrieve the active bearer token for API Gateway / local HTTP API requests.
 * - Cognito PKCE session: returns stored access token (refreshing via refresh_token if near expiry).
 * - Cognito SRP session (when custom scopes are disabled): calls fetchAuthSession().
 * - Local test auth: retrieves the loopback test token from session state.
 * - Otherwise: returns null.
 */
export async function getAccessToken() {
  if (config.apiMode !== 'http') return null;

  const pkce = readPkceTokens();
  if (pkce?.accessToken) {
    if (pkce.expiresAt && Date.now() < pkce.expiresAt - 60_000) {
      return pkce.accessToken;
    }
    return refreshPkceTokens();
  }

  const cognito = getCognitoAuth();
  if (cognito && !config.cognito.hasCustomApiScope) {
    try {
      const session = await cognito.fetchAuthSession();
      return session?.tokens?.accessToken?.toString() ?? null;
    } catch {
      return null;
    }
  }

  if (config.localTestAuth) {
    return useHttpSession.getState().token ?? null;
  }

  return null;
}
