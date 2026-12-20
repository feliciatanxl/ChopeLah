/** Runtime configuration from Vite env vars (public values only). */
const env = import.meta.env ?? {};

const userPoolId = env.VITE_COGNITO_USER_POOL_ID || '';
const clientId = env.VITE_COGNITO_CLIENT_ID || '';
const cognitoDomain = (env.VITE_COGNITO_DOMAIN || '').replace(/\/$/, '');
const scope = env.VITE_COGNITO_SCOPE || 'openid profile email chopelah/api';
const OIDC_ONLY_SCOPES = new Set(['openid', 'profile', 'email', 'phone', 'address', 'aws.cognito.signin.user.admin']);
const scopeList = scope.split(/\s+/).filter(Boolean);
const hasCustomApiScope = scopeList.some((s) => !OIDC_ONLY_SCOPES.has(s));

export const config = {
  apiMode: 'http',
  apiBaseUrl: (env.VITE_API_BASE_URL ?? '').replace(/\/$/, ''),
  studentEmailDomain: (env.VITE_STUDENT_EMAIL_DOMAIN ?? '').trim(),
  cognito: {
    region: env.VITE_COGNITO_REGION || 'us-east-1',
    userPoolId,
    clientId,
    domain: cognitoDomain,
    redirectUri: env.VITE_COGNITO_REDIRECT_URI || (typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : ''),
    scope,
    hasCustomApiScope,
  },
  cognitoConfigured: Boolean(userPoolId && clientId),
  cognitoPkceConfigured: Boolean(userPoolId && clientId && cognitoDomain),
};
