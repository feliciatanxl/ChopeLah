/**
 * Authentication service.
 *
 * - Supports Cognito Hosted UI OAuth 2.0 Authorization Code + PKCE (S256)
 *   for school account sign-in with API access scopes.
 * - Supports standard credentials sign-in when configured without custom OAuth scopes.
 * - Fails gracefully with user-friendly unavailable messages until AWS services are connected.
 */
import { createCognitoAuth } from 'amazon-cognito-identity-js';
import { useHttpSession } from '@/store/session';
import { useApiData } from '@/store/apiData';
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
      const err = new Error('Your account does not have permission to access ChopeLah. Please contact support.');
      err.code = 'MISSING_SCOPE';
      throw err;
    }
  }
}

/**
 * Starts OAuth 2.0 Authorization Code + PKCE sign-in using the configured school login host.
 */
export async function startCognitoPkceSignIn(redirectAfter = '') {
  if (!config.cognitoPkceConfigured) {
    const err = new Error('Sign-in is temporarily unavailable. Please try again later.');
    err.code = 'AUTH_UNAVAILABLE';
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
 * Exchanges the OAuth authorization code for tokens and loads the signed-in user's profile.
 */
export async function completeCognitoPkceCallback(search = window.location.search) {
  if (!config.cognitoPkceConfigured) {
    throw new Error('Sign-in is temporarily unavailable. Please try again later.');
  }
  const params = new URLSearchParams(search);
  const oauthError = params.get('error_description') || params.get('error');
  if (oauthError) {
    throw new Error('Sign-in could not be completed. Please try again.');
  }
  const code = params.get('code');
  const state = params.get('state');
  const rawTx = sessionStorage.getItem(PKCE_TX_KEY);
  sessionStorage.removeItem(PKCE_TX_KEY);
  const tx = rawTx ? JSON.parse(rawTx) : null;
  if (!code || !tx || !tx.state || tx.state !== state) {
    throw new Error('Your sign-in session expired. Please try signing in again.');
  }

  let tokenRes;
  try {
    tokenRes = await fetch(`${config.cognito.domain}/oauth2/token`, {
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
  } catch {
    throw new Error('Sign-in is temporarily unavailable. Please try again later.');
  }
  const tokenData = await tokenRes.json().catch(() => null);
  if (!tokenRes.ok || !tokenData?.access_token) {
    throw new Error('Sign-in could not be completed. Please try again.');
  }

  assertGrantedScopes(tokenData.access_token, config.cognito.scope);

  writePkceTokens({
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token || '',
    expiresAt: Date.now() + (Number(tokenData.expires_in) || 3600) * 1000,
  });

  if (!config.apiBaseUrl) {
    writePkceTokens(null);
    throw new Error('Unable to retrieve your information. Please refresh the page or try again later.');
  }

  let res;
  try {
    res = await fetch(`${config.apiBaseUrl}/me`, {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
  } catch {
    writePkceTokens(null);
    throw new Error('Unable to retrieve your information. Please try again later.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.user) {
    writePkceTokens(null);
    throw new Error('Unable to retrieve your account profile. Please try again later.');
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
 * Email/password sign-in when configured without custom OAuth scopes.
 * Uses Hosted UI PKCE when custom API scopes are enabled.
 */
export async function passwordSignIn({ email, password } = {}) {
  if (!config.cognitoConfigured) {
    const err = new Error('Sign-in is temporarily unavailable. Please try again later.');
    err.code = 'AUTH_UNAVAILABLE';
    throw err;
  }

  if (config.cognito.hasCustomApiScope) {
    if (config.cognitoPkceConfigured) {
      const err = new Error('Please use “Continue with school account” below to sign in.');
      err.code = 'USE_SCHOOL_ACCOUNT';
      throw err;
    }
    const err = new Error('Sign-in is temporarily unavailable. Please try again later.');
    err.code = 'AUTH_UNAVAILABLE';
    throw err;
  }

  const cognito = getCognitoAuth();
  const signInOut = await cognito.signIn({ username: email.trim(), password });
  if (!signInOut?.isSignedIn && signInOut?.nextStep?.signInStep !== 'DONE') {
    const err = new Error('Sign-in requires an additional verification step. Please use “Continue with school account”.');
    err.code = signInOut?.nextStep?.signInStep ?? 'CHALLENGE';
    throw err;
  }

  const session = await cognito.fetchAuthSession();
  const token = session?.tokens?.accessToken?.toString();
  if (!token) {
    const err = new Error('Sign-in could not be completed. Please try again.');
    err.code = 'NO_ACCESS_TOKEN';
    throw err;
  }

  if (!config.apiBaseUrl) {
    const err = new Error('Sign-in is temporarily unavailable. Please try again later.');
    err.code = 'SERVICE_UNAVAILABLE';
    throw err;
  }

  let res;
  try {
    res = await fetch(`${config.apiBaseUrl}/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch {
    const err = new Error('Unable to retrieve your information. Please try again later.');
    err.code = 'SERVICE_UNAVAILABLE';
    throw err;
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.user) {
    const err = new Error('Unable to retrieve your account profile. Please try again later.');
    err.code = data?.code ?? 'PROFILE_ERROR';
    throw err;
  }
  useHttpSession.getState().setSession({ user: data.user, token: null, authSource: 'cognito' });
  return data.user;
}

export async function registerAccount() {
  const err = new Error('Account registration is temporarily unavailable. Please try again later.');
  err.code = 'AUTH_UNAVAILABLE';
  throw err;
}

export async function signOut() {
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

export async function startPasswordReset() {
  const err = new Error('Password recovery is temporarily unavailable. Please try again later.');
  err.code = 'AUTH_UNAVAILABLE';
  throw err;
}

export async function verifyResetCode() {
  const err = new Error('Password recovery is temporarily unavailable. Please try again later.');
  err.code = 'AUTH_UNAVAILABLE';
  throw err;
}

export async function completePasswordReset() {
  const err = new Error('Password recovery is temporarily unavailable. Please try again later.');
  err.code = 'AUTH_UNAVAILABLE';
  throw err;
}

/**
 * Retrieve the active bearer token for API requests.
 */
export async function getAccessToken() {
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

  return null;
}
