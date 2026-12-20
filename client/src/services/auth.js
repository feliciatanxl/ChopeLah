/**
 * Authentication seam.
 *
 * Demo mode: role-based sign-in with fictional accounts and no passwords.
 * Production: replace these functions with Amazon Cognito calls (e.g. the
 * Amplify Auth library or the Cognito Hosted UI with PKCE). Staff accounts are
 * created by administrators in a Cognito group — never through public sign-up.
 *
 * Route guards in the UI are a convenience only. The API must verify the JWT
 * and the user's Cognito group on every request.
 */
import { useSession } from '@/store/session';
import { getDB } from '@/store/db';
import { sleep } from '@/lib/utils';
import { config } from './config';

export async function demoSignIn(userId) {
  if (!config.demoAuth) throw new Error('Demo sign-in is disabled in this environment.');
  await sleep(config.mockLatencyMs);
  const user = getDB().users.find((u) => u.id === userId);
  if (!user) throw new Error('Unknown demo account.');
  useSession.getState().signIn(user.id);
  return user;
}

/**
 * Email/password sign-in. Not available until Cognito is connected; the form
 * explains this instead of pretending to authenticate.
 */
export async function passwordSignIn() {
  await sleep(config.mockLatencyMs);
  const err = new Error('Password sign-in will be available once Amazon Cognito is connected. Use a demo account below for now.');
  err.code = 'COGNITO_NOT_CONFIGURED';
  throw err;
}

export async function signOut() {
  useSession.getState().signOut();
}

/** Simulated reset flow — mirrors Cognito ForgotPassword / ConfirmForgotPassword. */
export async function startPasswordReset(email) {
  await sleep(config.mockLatencyMs);
  return { destination: email.replace(/(^.).*(@.*$)/, '$1•••$2') };
}
export async function verifyResetCode(code) {
  await sleep(config.mockLatencyMs);
  if (code !== '246810') {
    const err = new Error('That code doesn\u2019t match. In demo mode the code is 246810.');
    err.code = 'CodeMismatchException';
    throw err;
  }
  return true;
}
export async function completePasswordReset() {
  await sleep(config.mockLatencyMs);
  return true;
}

export async function getAccessToken() {
  // Replace with Cognito session token retrieval.
  return null;
}
