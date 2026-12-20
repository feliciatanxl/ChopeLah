/** Runtime configuration from Vite env vars (public values only). */
const env = import.meta.env ?? {};

export const config = {
  apiMode: env.VITE_API_MODE === 'http' ? 'http' : 'mock',
  apiBaseUrl: (env.VITE_API_BASE_URL ?? '').replace(/\/$/, ''),
  cognito: {
    region: env.VITE_COGNITO_REGION || 'us-east-1',
    userPoolId: env.VITE_COGNITO_USER_POOL_ID || '',
    clientId: env.VITE_COGNITO_CLIENT_ID || '',
  },
  demoAuth: env.VITE_ENABLE_DEMO_AUTH !== 'false',
  /** Simulated network latency for the mock layer, so loading states are real. */
  mockLatencyMs: env.MODE === 'test' ? 0 : 350,
};
