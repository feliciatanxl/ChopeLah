import { config } from './config';
import { httpApi } from './httpApi';

/** Single API client surface used by the application. */
export const api = httpApi;
export { config };
