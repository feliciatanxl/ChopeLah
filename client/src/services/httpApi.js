/**
 * HTTP adapter for the ChopeLah REST API (Node.js local server or AWS API Gateway + Lambda).
 * Selected with VITE_API_MODE=http. Endpoints follow docs/api-contract.md.
 *
 * The access token comes from services/auth.js (Cognito session or explicitly enabled
 * local test harness). Nothing here trusts client-supplied roles; the backend enforces
 * auth, campus isolation, and DynamoDB conditional transactions.
 */
import { config } from './config';
import { getAccessToken } from './auth';
import { registerHttpClient, useApiData } from '@/store/apiData';

function toQueryString(params = {}) {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return;
    if (Array.isArray(v)) {
      if (v.length) sp.set(k, v.join(','));
    } else if (typeof v === 'boolean') {
      if (v) sp.set(k, '1');
    } else {
      sp.set(k, String(v));
    }
  });
  const s = sp.toString();
  return s ? `?${s}` : '';
}

async function request(method, path, body) {
  if (!config.apiBaseUrl) throw new Error('VITE_API_BASE_URL is not configured.');
  const token = await getAccessToken();
  const res = await fetch(`${config.apiBaseUrl}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(data?.message ?? `Request failed (${res.status})`);
    err.code = data?.code ?? `HTTP_${res.status}`;
    err.details = data?.details ?? null;
    throw err;
  }
  return data;
}

async function mutate(method, path, body, scopes = ['all']) {
  const res = await request(method, path, body);
  await useApiData.getState().refreshAfterMutation(scopes);
  return res;
}

export const httpApi = {
  /* Reads */
  getReference: () => request('GET', '/reference'),
  getCatalogue: (params = {}) => request('GET', `/equipment${toQueryString(params)}`),
  getEquipment: (id, dates = {}) => request('GET', `/equipment/${encodeURIComponent(id)}${toQueryString(dates)}`),
  getAvailability: (id, query = {}) => request('GET', `/equipment/${encodeURIComponent(id)}/availability${toQueryString(query)}`),
  getMe: () => request('GET', '/me'),
  getMyLoans: () => request('GET', '/loans/mine'),
  getLoan: (id) => request('GET', `/loans/${encodeURIComponent(id)}`),
  getStaffDashboard: () => request('GET', '/staff/dashboard'),
  getStaffLoans: (query = {}) => request('GET', `/staff/loans${toQueryString(query)}`),
  getStaffInventory: () => request('GET', '/staff/inventory'),
  getStaffEquipment: (id) => request('GET', `/staff/equipment/${encodeURIComponent(id)}`),
  getStaffAudit: () => request('GET', '/staff/audit'),
  getStaffUsers: () => request('GET', '/staff/users'),

  /* Loans */
  requestLoan: (input) => mutate('POST', '/loans', input, ['loans']),
  requestKit: (input) => mutate('POST', '/loans/kit', input, ['loans']),
  cancelLoan: (id, reason) => mutate('POST', `/loans/${encodeURIComponent(id)}/cancel`, { reason }, ['loans']),
  approveLoan: (id, opts) => mutate('POST', `/loans/${encodeURIComponent(id)}/approve`, opts, ['loans']),
  rejectLoan: (id, reason) => mutate('POST', `/loans/${encodeURIComponent(id)}/reject`, { reason }, ['loans']),
  markReady: (id) => mutate('POST', `/loans/${encodeURIComponent(id)}/ready`, undefined, ['loans']),
  confirmCollection: (id, data) => mutate('POST', `/loans/${encodeURIComponent(id)}/collect`, data, ['loans']),
  handOver: (id, data) => mutate('POST', `/loans/${encodeURIComponent(id)}/collect`, data, ['loans']),
  confirmReturn: (id, data) => mutate('POST', `/loans/${encodeURIComponent(id)}/return`, data, ['loans']),
  requestExtension: (id, data) => mutate('POST', `/loans/${encodeURIComponent(id)}/extension`, data, ['loans']),
  decideExtension: (id, data) => mutate('POST', `/loans/${encodeURIComponent(id)}/extension/decision`, data, ['loans']),
  reallocateUnit: (id, unitId) => mutate('POST', `/loans/${encodeURIComponent(id)}/reallocate`, { unitId }, ['loans']),
  sendReminder: (id) => mutate('POST', `/loans/${encodeURIComponent(id)}/remind`, undefined, ['loans']),

  /* Explicitly unimplemented features in Part 2 (prevents misleading success states) */
  joinWaitlist: async () => {
    const err = new Error('Waitlist notifications are not enabled in this backend build yet.');
    err.code = 'NOT_IMPLEMENTED';
    throw err;
  },
  leaveWaitlist: async () => {
    const err = new Error('Waitlist notifications are not enabled in this backend build yet.');
    err.code = 'NOT_IMPLEMENTED';
    throw err;
  },

  /* Inventory & Photos */
  createEquipment: (data) => mutate('POST', '/equipment', data, ['equipment']),
  updateEquipment: (id, patch) => mutate('PATCH', `/equipment/${encodeURIComponent(id)}`, patch, ['equipment']),
  archiveEquipment: (id) => mutate('POST', `/equipment/${encodeURIComponent(id)}/archive`, undefined, ['equipment']),
  restoreEquipment: (id) => mutate('POST', `/equipment/${encodeURIComponent(id)}/restore`, undefined, ['equipment']),
  addUnit: (equipmentId, data) => mutate('POST', `/equipment/${encodeURIComponent(equipmentId)}/units`, data, ['equipment']),
  updateUnit: (unitId, patch) => mutate('PATCH', `/units/${encodeURIComponent(unitId)}`, patch, ['equipment']),
  setMaintenance: (unitId, data) => mutate('POST', `/units/${encodeURIComponent(unitId)}/maintenance`, data, ['equipment']),
  archiveUnit: (unitId) => mutate('POST', `/units/${encodeURIComponent(unitId)}/archive`, undefined, ['equipment']),

  async uploadEquipmentPhoto(file, equipmentId = 'draft') {
    const presign = await request('POST', '/uploads/equipment-photo', {
      contentType: file.type,
      size: file.size,
      equipmentId,
    });
    const putRes = await fetch(presign.uploadUrl, {
      method: presign.method || 'PUT',
      headers: presign.headers || { 'Content-Type': file.type },
      body: file,
    });
    if (!putRes.ok) {
      throw new Error(`Photo upload failed (${putRes.status}).`);
    }
    return { key: presign.key, previewUrl: URL.createObjectURL(file) };
  },

  /* Personal data */
  async toggleFavourite(equipmentId) {
    const res = await mutate('POST', `/me/favourites/${encodeURIComponent(equipmentId)}/toggle`, undefined, ['me']);
    return res.added;
  },
  recordView: (equipmentId) => request('POST', '/me/recent', { equipmentId }).catch(() => null),
  markNotificationsRead: (ids) => mutate('POST', '/me/notifications/read', { ids }, ['me']),
  updatePreferences: (patch) => mutate('PATCH', '/me/preferences', patch, ['me']),

  /* Settings */
  updateSettings: (patch) => mutate('PATCH', '/settings', patch, ['reference', 'settings']),

  resetDemo: async () => {
    throw new Error('Demo reset is only available in mock mode.');
  },
};

registerHttpClient(httpApi);
