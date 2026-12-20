/**
 * HTTP adapter for the future API Gateway + Lambda backend (Part 2 onwards).
 * It is selected with VITE_API_MODE=http. Endpoints follow docs/api-contract.md.
 *
 * The access token comes from Cognito (services/auth.js); the backend must
 * verify it and enforce roles. Nothing here is trusted by the server.
 */
import { config } from './config';
import { getAccessToken } from './auth';

async function request(method, path, body) {
  if (!config.apiBaseUrl) throw new Error('VITE_API_BASE_URL is not configured.');
  const token = await getAccessToken();
  const res = await fetch(`${config.apiBaseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.message ?? `Request failed (${res.status})`);
    err.code = data?.code ?? `HTTP_${res.status}`;
    throw err;
  }
  return data;
}

export const httpApi = {
  requestLoan: (input) => request('POST', '/loans', input),
  requestKit: (input) => request('POST', '/loans/kit', input),
  cancelLoan: (id, reason) => request('POST', `/loans/${id}/cancel`, { reason }),
  approveLoan: (id, opts) => request('POST', `/loans/${id}/approve`, opts),
  rejectLoan: (id, reason) => request('POST', `/loans/${id}/reject`, { reason }),
  markReady: (id) => request('POST', `/loans/${id}/ready`),
  confirmCollection: (id, data) => request('POST', `/loans/${id}/collect`, data),
  handOver: (id, data) => request('POST', `/loans/${id}/collect`, data),
  confirmReturn: (id, data) => request('POST', `/loans/${id}/return`, data),
  requestExtension: (id, data) => request('POST', `/loans/${id}/extension`, data),
  decideExtension: (id, data) => request('POST', `/loans/${id}/extension/decision`, data),
  reallocateUnit: (id, unitId) => request('POST', `/loans/${id}/reallocate`, { unitId }),
  sendReminder: (id) => request('POST', `/loans/${id}/remind`),
  joinWaitlist: (input) => request('POST', '/waitlist', input),
  leaveWaitlist: (id) => request('DELETE', `/waitlist/${id}`),
  createEquipment: (data) => request('POST', '/equipment', data),
  updateEquipment: (id, patch) => request('PATCH', `/equipment/${id}`, patch),
  archiveEquipment: (id) => request('POST', `/equipment/${id}/archive`),
  restoreEquipment: (id) => request('POST', `/equipment/${id}/restore`),
  addUnit: (equipmentId, data) => request('POST', `/equipment/${equipmentId}/units`, data),
  updateUnit: (unitId, patch) => request('PATCH', `/units/${unitId}`, patch),
  setMaintenance: (unitId, data) => request('POST', `/units/${unitId}/maintenance`, data),
  archiveUnit: (unitId) => request('POST', `/units/${unitId}/archive`),
  toggleFavourite: (equipmentId) => request('POST', `/me/favourites/${equipmentId}/toggle`),
  recordView: (equipmentId) => request('POST', '/me/recent', { equipmentId }),
  markNotificationsRead: (ids) => request('POST', '/me/notifications/read', { ids }),
  updatePreferences: (patch) => request('PATCH', '/me/preferences', patch),
  updateSettings: (patch) => request('PATCH', '/settings', patch),
  resetDemo: async () => {
    throw new Error('Demo reset is only available in mock mode.');
  },
};
