/**
 * LOCAL-ONLY test identity harness.
 * Bound to loopback in src/local.js and EXCLUDED from the Lambda deployment ZIP.
 *
 * Issues short-lived HMAC-signed bearer tokens for fictional local test accounts.
 * Never reads role/campus/userId from arbitrary request headers; only verifies
 * its own signed local token and maps the subject to a known fictional user.
 */
import crypto from 'node:crypto';
import { DomainError } from '../domain/constants.js';

export function signLocalToken(user, secret, ttlSeconds = 43200) {
  const payload = {
    sub: user.id,
    role: user.role,
    campusId: user.campusId,
    name: user.name,
    email: user.email,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  return `local.${body}.${sig}`;
}

export function verifyLocalToken(authHeader, secret, usersById) {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new DomainError('UNAUTHENTICATED', 'Authentication is required.', 401);
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'local') {
    throw new DomainError('UNAUTHENTICATED', 'Invalid local test token.', 401);
  }
  const [, body, sig] = parts;
  const expected = crypto.createHmac('sha256', secret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new DomainError('UNAUTHENTICATED', 'Invalid local test token signature.', 401);
  }
  let payload;
  try {
    payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    throw new DomainError('UNAUTHENTICATED', 'Malformed local test token.', 401);
  }
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
    throw new DomainError('UNAUTHENTICATED', 'Local test session has expired. Sign in again.', 401);
  }
  const user = usersById.get(payload.sub);
  if (!user) {
    throw new DomainError('UNAUTHENTICATED', 'Unknown test user.', 401);
  }
  return {
    id: user.id,
    role: user.role,
    campusId: user.campusId,
    name: user.name,
    firstName: user.firstName,
    email: user.email,
    studentId: user.studentId,
    course: user.course,
    year: user.year,
    title: user.title,
    department: user.department,
    avatarHue: user.avatarHue,
  };
}
