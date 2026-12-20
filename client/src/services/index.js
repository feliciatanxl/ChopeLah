import { config } from './config';
import { mockApi } from './mockApi';
import { httpApi } from './httpApi';

/** The single API surface the UI talks to. Swap via VITE_API_MODE. */
export const api = config.apiMode === 'http' ? httpApi : mockApi;
export { config };
