/**
 * Runtime API cache & query coordinator for HTTP mode (VITE_API_MODE=http).
 * Never persists demo data and never imports mocks/seed.js.
 * Each slice is fetched from its scoped REST endpoint based on route & role.
 */
import { create } from 'zustand';
import { CATEGORIES_META, DEFAULT_SETTINGS } from '@/domain/constants';
import { getActor } from '@/store/session';

const EMPTY_REF = {
  campuses: [],
  locations: [],
  categories: CATEGORIES_META,
  kits: [],
  projects: [],
  settings: { ...DEFAULT_SETTINGS },
};

const EMPTY_ME = {
  user: null,
  favourites: [],
  recent: [],
  preferences: { subscriptions: [], collectionReminders: true, returnReminders: true, email: true, push: true },
  notifications: [],
};

const inFlight = new Map();

function dedupeFetch(key, fn) {
  if (inFlight.has(key)) return inFlight.get(key);
  const p = fn().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

let apiClient = null;
export function registerHttpClient(client) {
  apiClient = client;
}

export const useApiData = create((set, get) => ({
  reference: EMPTY_REF,
  publicEquipment: [],
  cataloguePages: {}, // queryKey -> response
  equipmentDetails: {}, // queryKey -> detail response
  availability: {}, // queryKey -> availability response
  me: EMPTY_ME,
  myLoans: [],
  loanDetails: {}, // loanId -> detail response
  staffInventory: [],
  staffUnits: [],
  staffEquipment: {}, // equipmentId -> { equipment, units }
  staffLoans: [],
  staffUsers: [],
  staffAudit: [],
  staffDashboard: null,
  loaded: {}, // sliceKey -> true
  status: {}, // sliceKey -> { loading: boolean, error: string | null }

  setSliceStatus(key, patch) {
    set((s) => ({
      status: {
        ...s.status,
        [key]: { loading: false, error: null, ...(s.status[key] ?? {}), ...patch },
      },
    }));
  },

  clearPrivate() {
    set({
      me: EMPTY_ME,
      myLoans: [],
      loanDetails: {},
      staffInventory: [],
      staffUnits: [],
      staffEquipment: {},
      staffLoans: [],
      staffUsers: [],
      staffAudit: [],
      staffDashboard: null,
      loaded: {
        reference: get().loaded.reference,
        publicEquipment: get().loaded.publicEquipment,
      },
    });
  },

  async ensureReference(force = false) {
    if (!apiClient) return null;
    if (!force && get().loaded.reference) return get().reference;
    return dedupeFetch('reference', async () => {
      get().setSliceStatus('reference', { loading: true, error: null });
      try {
        const data = await apiClient.getReference();
        set((s) => ({
          reference: { ...EMPTY_REF, ...data, settings: { ...DEFAULT_SETTINGS, ...(data?.settings ?? {}) } },
          loaded: { ...s.loaded, reference: true },
        }));
        get().setSliceStatus('reference', { loading: false, error: null });
        return data;
      } catch (e) {
        get().setSliceStatus('reference', { loading: false, error: e.message });
        return null;
      }
    });
  },

  async ensurePublicEquipment(force = false) {
    if (!apiClient) return [];
    if (!force && get().loaded.publicEquipment) return get().publicEquipment;
    return dedupeFetch('publicEquipment', async () => {
      get().setSliceStatus('publicEquipment', { loading: true, error: null });
      try {
        const data = await apiClient.getCatalogue({ pageSize: 48, page: 1 });
        set((s) => ({
          publicEquipment: data.items ?? [],
          loaded: { ...s.loaded, publicEquipment: true },
        }));
        get().setSliceStatus('publicEquipment', { loading: false, error: null });
        return data.items ?? [];
      } catch (e) {
        get().setSliceStatus('publicEquipment', { loading: false, error: e.message });
        return [];
      }
    });
  },

  async fetchCatalogue(params, force = false) {
    if (!apiClient) return null;
    const key = `cat:${JSON.stringify(params)}`;
    if (!force && get().cataloguePages[key]) return get().cataloguePages[key];
    return dedupeFetch(key, async () => {
      get().setSliceStatus('catalogue', { loading: true, error: null });
      try {
        const data = await apiClient.getCatalogue(params);
        set((s) => ({ cataloguePages: { ...s.cataloguePages, [key]: data } }));
        get().setSliceStatus('catalogue', { loading: false, error: null });
        return data;
      } catch (e) {
        get().setSliceStatus('catalogue', { loading: false, error: e.message });
        return null;
      }
    });
  },

  async fetchEquipmentDetail(id, dates = {}, force = false) {
    if (!apiClient || !id) return null;
    const key = `${id}:${dates.start || ''}:${dates.end || ''}`;
    if (!force && get().equipmentDetails[key]) return get().equipmentDetails[key];
    return dedupeFetch(`eq:${key}`, async () => {
      get().setSliceStatus(`eq:${id}`, { loading: true, error: null });
      try {
        const data = await apiClient.getEquipment(id, dates);
        set((s) => ({ equipmentDetails: { ...s.equipmentDetails, [key]: data } }));
        get().setSliceStatus(`eq:${id}`, { loading: false, error: null });
        return data;
      } catch (e) {
        get().setSliceStatus(`eq:${id}`, { loading: false, error: e.message });
        return null;
      }
    });
  },

  async fetchAvailability(id, query = {}, force = false) {
    if (!apiClient || !id) return null;
    const key = `${id}:${query.from || ''}:${query.days || ''}:${query.length || ''}`;
    if (!force && get().availability[key]) return get().availability[key];
    return dedupeFetch(`avail:${key}`, async () => {
      get().setSliceStatus(`avail:${id}`, { loading: true, error: null });
      try {
        const data = await apiClient.getAvailability(id, query);
        set((s) => ({ availability: { ...s.availability, [key]: data } }));
        get().setSliceStatus(`avail:${id}`, { loading: false, error: null });
        return data;
      } catch (e) {
        get().setSliceStatus(`avail:${id}`, { loading: false, error: e.message });
        return null;
      }
    });
  },

  async ensureMe(force = false) {
    if (!apiClient || !getActor()) return null;
    if (!force && get().loaded.me) return get().me;
    return dedupeFetch('me', async () => {
      get().setSliceStatus('me', { loading: true, error: null });
      try {
        const data = await apiClient.getMe();
        set((s) => ({
          me: { ...EMPTY_ME, ...data },
          loaded: { ...s.loaded, me: true },
        }));
        get().setSliceStatus('me', { loading: false, error: null });
        return data;
      } catch (e) {
        get().setSliceStatus('me', { loading: false, error: e.message });
        return null;
      }
    });
  },

  async ensureMyLoans(force = false) {
    const actor = getActor();
    if (!apiClient || !actor) return [];
    if (!force && get().loaded.myLoans) return get().myLoans;
    return dedupeFetch('myLoans', async () => {
      get().setSliceStatus('myLoans', { loading: true, error: null });
      try {
        const data = await apiClient.getMyLoans();
        set((s) => ({
          myLoans: data.items ?? [],
          loaded: { ...s.loaded, myLoans: true },
        }));
        get().setSliceStatus('myLoans', { loading: false, error: null });
        return data.items ?? [];
      } catch (e) {
        get().setSliceStatus('myLoans', { loading: false, error: e.message });
        return [];
      }
    });
  },

  async fetchLoanDetail(loanId, force = false) {
    if (!apiClient || !loanId || !getActor()) return null;
    if (!force && get().loanDetails[loanId]) return get().loanDetails[loanId];
    return dedupeFetch(`loan:${loanId}`, async () => {
      get().setSliceStatus(`loan:${loanId}`, { loading: true, error: null });
      try {
        const data = await apiClient.getLoan(loanId);
        set((s) => ({ loanDetails: { ...s.loanDetails, [loanId]: data } }));
        get().setSliceStatus(`loan:${loanId}`, { loading: false, error: null });
        return data;
      } catch (e) {
        get().setSliceStatus(`loan:${loanId}`, { loading: false, error: e.message });
        return null;
      }
    });
  },

  async ensureStaffInventory(force = false) {
    const actor = getActor();
    if (!apiClient || actor?.role !== 'staff') return null;
    if (!force && get().loaded.staffInventory) return get().staffInventory;
    return dedupeFetch('staffInventory', async () => {
      get().setSliceStatus('staffInventory', { loading: true, error: null });
      try {
        const data = await apiClient.getStaffInventory();
        const items = data.items ?? [];
        const units = items.flatMap((m) => m.units ?? []);
        set((s) => ({
          staffInventory: items,
          staffUnits: units,
          loaded: { ...s.loaded, staffInventory: true },
        }));
        get().setSliceStatus('staffInventory', { loading: false, error: null });
        return items;
      } catch (e) {
        get().setSliceStatus('staffInventory', { loading: false, error: e.message });
        return null;
      }
    });
  },

  async fetchStaffEquipment(id, force = false) {
    const actor = getActor();
    if (!apiClient || actor?.role !== 'staff' || !id) return null;
    if (!force && get().staffEquipment[id]) return get().staffEquipment[id];
    return dedupeFetch(`staffEq:${id}`, async () => {
      get().setSliceStatus(`staffEq:${id}`, { loading: true, error: null });
      try {
        const data = await apiClient.getStaffEquipment(id);
        set((s) => ({ staffEquipment: { ...s.staffEquipment, [id]: data } }));
        get().setSliceStatus(`staffEq:${id}`, { loading: false, error: null });
        return data;
      } catch (e) {
        get().setSliceStatus(`staffEq:${id}`, { loading: false, error: e.message });
        return null;
      }
    });
  },

  async ensureStaffLoans(force = false) {
    const actor = getActor();
    if (!apiClient || actor?.role !== 'staff') return null;
    if (!force && get().loaded.staffLoans) return get().staffLoans;
    return dedupeFetch('staffLoans', async () => {
      get().setSliceStatus('staffLoans', { loading: true, error: null });
      try {
        const data = await apiClient.getStaffLoans();
        set((s) => ({
          staffLoans: data.items ?? [],
          staffUsers: data.users ?? s.staffUsers,
          staffUnits: data.units ?? s.staffUnits,
          publicEquipment: data.equipment?.length ? data.equipment : s.publicEquipment,
          loaded: { ...s.loaded, staffLoans: true },
        }));
        get().setSliceStatus('staffLoans', { loading: false, error: null });
        return data.items ?? [];
      } catch (e) {
        get().setSliceStatus('staffLoans', { loading: false, error: e.message });
        return null;
      }
    });
  },

  async ensureStaffDashboard(force = false) {
    const actor = getActor();
    if (!apiClient || actor?.role !== 'staff') return null;
    if (!force && get().loaded.staffDashboard) return get().staffDashboard;
    return dedupeFetch('staffDashboard', async () => {
      get().setSliceStatus('staffDashboard', { loading: true, error: null });
      try {
        const data = await apiClient.getStaffDashboard();
        set((s) => ({
          staffDashboard: data,
          staffUsers: data.users ?? s.staffUsers,
          loaded: { ...s.loaded, staffDashboard: true },
        }));
        get().setSliceStatus('staffDashboard', { loading: false, error: null });
        return data;
      } catch (e) {
        get().setSliceStatus('staffDashboard', { loading: false, error: e.message });
        return null;
      }
    });
  },

  async ensureStaffAudit(force = false) {
    const actor = getActor();
    if (!apiClient || actor?.role !== 'staff') return [];
    if (!force && get().loaded.staffAudit) return get().staffAudit;
    return dedupeFetch('staffAudit', async () => {
      get().setSliceStatus('staffAudit', { loading: true, error: null });
      try {
        const data = await apiClient.getStaffAudit();
        set((s) => ({
          staffAudit: data.items ?? [],
          loaded: { ...s.loaded, staffAudit: true },
        }));
        get().setSliceStatus('staffAudit', { loading: false, error: null });
        return data.items ?? [];
      } catch (e) {
        get().setSliceStatus('staffAudit', { loading: false, error: e.message });
        return [];
      }
    });
  },

  async ensureStaffUsers(force = false) {
    const actor = getActor();
    if (!apiClient || actor?.role !== 'staff') return [];
    if (!force && get().loaded.staffUsers) return get().staffUsers;
    return dedupeFetch('staffUsers', async () => {
      get().setSliceStatus('staffUsers', { loading: true, error: null });
      try {
        const data = await apiClient.getStaffUsers();
        set((s) => ({
          staffUsers: data.items ?? [],
          loaded: { ...s.loaded, staffUsers: true },
        }));
        get().setSliceStatus('staffUsers', { loading: false, error: null });
        return data.items ?? [];
      } catch (e) {
        get().setSliceStatus('staffUsers', { loading: false, error: e.message });
        return [];
      }
    });
  },

  async refreshAfterMutation(scopes = ['all']) {
    const s = get();
    const actor = getActor();
    const setAll = scopes.includes('all');

    // Clear query caches so mounted views & next fetches receive fresh server state
    set((prev) => ({
      cataloguePages: setAll || scopes.includes('equipment') ? {} : prev.cataloguePages,
      equipmentDetails: setAll || scopes.includes('equipment') || scopes.includes('loans') ? {} : prev.equipmentDetails,
      availability: setAll || scopes.includes('equipment') || scopes.includes('loans') ? {} : prev.availability,
      loanDetails: setAll || scopes.includes('loans') ? {} : prev.loanDetails,
      staffEquipment: setAll || scopes.includes('equipment') || scopes.includes('loans') ? {} : prev.staffEquipment,
    }));

    const tasks = [];
    if (setAll || scopes.includes('reference')) tasks.push(s.ensureReference(true));
    if (setAll || scopes.includes('equipment') || scopes.includes('loans')) tasks.push(s.ensurePublicEquipment(true));
    if (actor) {
      if (setAll || scopes.includes('me') || scopes.includes('loans')) tasks.push(s.ensureMe(true));
      if (actor.role === 'student' && (setAll || scopes.includes('loans'))) tasks.push(s.ensureMyLoans(true));
      if (actor.role === 'staff') {
        if (setAll || scopes.includes('equipment') || scopes.includes('loans')) tasks.push(s.ensureStaffInventory(true));
        if (setAll || scopes.includes('loans')) tasks.push(s.ensureStaffLoans(true));
        if (setAll || scopes.includes('loans') || scopes.includes('equipment')) tasks.push(s.ensureStaffDashboard(true));
        if (setAll || scopes.includes('loans') || scopes.includes('equipment') || scopes.includes('settings')) {
          tasks.push(s.ensureStaffAudit(true));
        }
      }
    }
    await Promise.allSettled(tasks);
  },
}));
