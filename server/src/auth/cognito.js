/**
 * AWS API Gateway Cognito Authorizer claim extraction.
 *
 * Security rules:
 * - Never trust client-supplied role, campusId, or userId headers/body fields.
 * - Identity, groups, and campus come strictly from verified authorizer claims
 *   (or server-side trusted campus mapping when custom:campusId is absent).
 * - Deny access if sub, role group, or campus membership is missing.
 */
import { DomainError } from '../domain/constants.js';

function parseGroups(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((g) => String(g).trim().toLowerCase()).filter(Boolean);
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) return parsed.map((g) => String(g).trim().toLowerCase()).filter(Boolean);
      } catch {
        // fall through to comma/space split
      }
    }
    return trimmed
      .replace(/^\[|\]$/g, '')
      .split(/[\s,]+/)
      .map((g) => g.trim().toLowerCase())
      .filter(Boolean);
  }
  return [];
}

function parseScopes(claims) {
  const raw = claims.scope || claims.scp || '';
  if (Array.isArray(raw)) return raw.map(String);
  return String(raw)
    .split(/\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function actorFromCognitoEvent(event, config) {
  const claims = event?.requestContext?.authorizer?.claims;
  if (!claims || typeof claims !== 'object') {
    throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
  }

  const sub = claims.sub || claims['cognito:username'];
  if (!sub) {
    throw new DomainError('UNAUTHENTICATED', 'Missing subject claim in token.', 401);
  }

  // Enforce custom OAuth2 resource-server scope (e.g. "chopelah/api") on Cognito access tokens.
  const scopes = parseScopes(claims);
  if (claims.token_use === 'access' && config.requiredScope) {
    if (!scopes.includes(config.requiredScope)) {
      throw new DomainError(
        'FORBIDDEN',
        `Access token lacks required API scope (${config.requiredScope}). Authenticate with Cognito OAuth PKCE rather than SRP-only password auth.`,
        403,
      );
    }
  }

  const groups = parseGroups(claims['cognito:groups']);
  let role = null;
  if (groups.includes('staff')) role = 'staff';
  else if (groups.includes('student')) role = 'student';

  if (!role) {
    throw new DomainError('FORBIDDEN', 'Your account is not assigned to an authorised ChopeLah group.', 403);
  }

  // Note: Cognito access tokens include sub/username/cognito:groups/scope, NOT email or custom:* attributes
  // unless an optional Pre-Token Generation v2 trigger adds them. Always support TRUSTED_CAMPUS_MAP by sub/username.
  const email = claims.email ? String(claims.email).toLowerCase() : '';
  const username = claims.username || claims['cognito:username'] || '';
  const campusClaim = claims['custom:campusId'] || claims['custom:campus_id'] || '';
  const mappedCampus =
    campusClaim ||
    config.trustedCampusMap[String(sub).toLowerCase()] ||
    (username ? config.trustedCampusMap[String(username).toLowerCase()] : '') ||
    (email ? config.trustedCampusMap[email] : '') ||
    '';

  if (!mappedCampus) {
    throw new DomainError('FORBIDDEN', 'No campus membership is configured for this account.', 403);
  }

  const name = claims.name || claims.given_name || (email ? email.split('@')[0] : sub);
  return {
    id: String(sub),
    role,
    campusId: String(mappedCampus),
    name: String(name),
    email: email || `${sub}@cognito.local`,
    groups,
    scopes,
  };
}
