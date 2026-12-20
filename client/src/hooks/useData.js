/**
 * Read-side hooks.
 * - Mock mode (VITE_API_MODE=mock): reads synchronously from Zustand + localStorage (useDB).
 * - HTTP mode (VITE_API_MODE=http): hydrates scoped slices from REST endpoints via useApiData,
 *   never touching the mock database or exposing full demo data.
 */
import { useCallback, useEffect, useMemo } from 'react';
import { useDB } from '@/store/db';
import { useApiData } from '@/store/apiData';
import { useCurrentUser } from '@/store/session';
import { config } from '@/services/config';
import { todayISO } from '@/lib/dates';
import { effectiveStatus, modelAvailability } from '@/domain/availability';

const isHttp = config.apiMode === 'http';

export function useDb() {
  const mockDb = useDB((s) => s.db);
  const user = useCurrentUser();

  const reference = useApiData((s) => s.reference);
  const publicEquipment = useApiData((s) => s.publicEquipment);
  const me = useApiData((s) => s.me);
  const myLoans = useApiData((s) => s.myLoans);
  const staffInventory = useApiData((s) => s.staffInventory);
  const staffUnits = useApiData((s) => s.staffUnits);
  const staffLoans = useApiData((s) => s.staffLoans);
  const staffUsers = useApiData((s) => s.staffUsers);
  const staffAudit = useApiData((s) => s.staffAudit);

  useEffect(() => {
    if (!isHttp) return;
    const store = useApiData.getState();
    store.ensureReference();
    store.ensurePublicEquipment();
    if (!user) return;
    store.ensureMe();
    if (user.role === 'student') {
      store.ensureMyLoans();
    } else if (user.role === 'staff') {
      store.ensureStaffInventory();
      store.ensureStaffLoans();
      store.ensureStaffAudit();
      store.ensureStaffUsers();
    }
  }, [user]);

  return useMemo(() => {
    if (!isHttp) return mockDb;
    const isStaff = user?.role === 'staff';
    const equipment = isStaff && staffInventory.length ? staffInventory : publicEquipment;
    const loans = isStaff ? staffLoans : user ? myLoans : [];
    const users = isStaff ? staffUsers : user ? [user] : [];
    return {
      ...reference,
      equipment,
      units: isStaff ? staffUnits : [],
      users,
      loans,
      notifications: me.notifications ?? [],
      audit: isStaff ? staffAudit : [],
      waitlist: [],
      favourites: user ? { [user.id]: me.favourites ?? [] } : {},
      recent: { [user?.id ?? 'guest']: me.recent ?? [] },
      preferences: user ? { [user.id]: me.preferences ?? {} } : {},
    };
  }, [mockDb, user, reference, publicEquipment, me, myLoans, staffInventory, staffUnits, staffLoans, staffUsers, staffAudit]);
}

export function useDataStatus(sliceKey) {
  const status = useApiData((s) => s.status[sliceKey]);
  const loaded = useApiData((s) => Boolean(s.loaded[sliceKey]));
  if (!isHttp) return { loading: false, error: null, loaded: true };
  return {
    loading: Boolean(status?.loading),
    error: status?.error ?? null,
    loaded,
  };
}

export function useEquipment(id) {
  const mockEq = useDB((s) => s.db.equipment.find((e) => e.id === id) ?? null);
  const publicEq = useApiData((s) => s.publicEquipment.find((e) => e.id === id) ?? null);
  const detailEq = useApiData((s) => {
    const entry = Object.entries(s.equipmentDetails).find(([k]) => k.startsWith(`${id}:`));
    return entry?.[1]?.equipment ?? null;
  });

  useEffect(() => {
    if (!isHttp || !id) return;
    useApiData.getState().fetchEquipmentDetail(id, {});
  }, [id]);

  return isHttp ? (detailEq ?? publicEq) : mockEq;
}

export function useAvailability(equipmentId, start, end) {
  const db = useDb();
  const detail = useApiData((s) => s.equipmentDetails[`${equipmentId}:${start || ''}:${end || ''}`]);

  useEffect(() => {
    if (!isHttp || !equipmentId) return;
    useApiData.getState().fetchEquipmentDetail(equipmentId, { start: start || '', end: end || start || '' });
  }, [equipmentId, start, end]);

  return useMemo(() => {
    if (isHttp) {
      if (detail?.equipment?.avail) return detail.equipment.avail;
      const eq = db.equipment.find((e) => e.id === equipmentId);
      if (eq?.avail && !start) return eq.avail;
      return { total: 0, serviceable: 0, free: 0, freeUnitIds: [], maintenance: 0, pendingForRange: 0 };
    }
    return modelAvailability(db, equipmentId, start || undefined, end || start || undefined);
  }, [db, equipmentId, start, end, detail]);
}

export function useCatalogueQuery(filters) {
  const params = useMemo(
    () => ({
      q: filters.q || '',
      cat: filters.cats?.join(',') || '',
      loc: filters.locs?.join(',') || '',
      avail: filters.availableOnly ? '1' : '',
      start: filters.start || '',
      end: filters.end || '',
      dur: filters.duration || '',
      sort: filters.sort || 'popular',
      page: filters.page || 1,
      pageSize: 12,
    }),
    [filters],
  );
  const key = `cat:${JSON.stringify(params)}`;
  const cached = useApiData((s) => s.cataloguePages[key] ?? null);
  const status = useApiData((s) => s.status.catalogue);

  const retry = useCallback(() => {
    if (!isHttp) return;
    useApiData.getState().fetchCatalogue(params, true);
  }, [params]);

  useEffect(() => {
    if (!isHttp) return;
    useApiData.getState().ensureReference();
    useApiData.getState().fetchCatalogue(params);
  }, [params]);

  return {
    data: cached,
    loading: isHttp ? Boolean(status?.loading) && !cached : false,
    error: isHttp ? status?.error ?? null : null,
    retry,
  };
}

export function useEquipmentDetailQuery(id, dates = {}) {
  const key = `${id}:${dates.start || ''}:${dates.end || ''}`;
  const data = useApiData((s) => s.equipmentDetails[key] ?? null);
  const status = useApiData((s) => s.status[`eq:${id}`]);

  const retry = useCallback(() => {
    if (!isHttp || !id) return;
    useApiData.getState().fetchEquipmentDetail(id, dates, true);
  }, [id, dates]);

  useEffect(() => {
    if (!isHttp || !id) return;
    useApiData.getState().ensureReference();
    useApiData.getState().fetchEquipmentDetail(id, dates);
  }, [id, dates.start, dates.end]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    data,
    loading: isHttp ? Boolean(status?.loading) && !data : false,
    error: isHttp ? status?.error ?? null : null,
    retry,
  };
}

export function useAvailabilityQuery(id, query = {}) {
  const key = `${id}:${query.from || ''}:${query.days || ''}:${query.length || ''}`;
  const data = useApiData((s) => s.availability[key] ?? null);
  const status = useApiData((s) => s.status[`avail:${id}`]);

  const retry = useCallback(() => {
    if (!isHttp || !id) return;
    useApiData.getState().fetchAvailability(id, query, true);
  }, [id, query]);

  useEffect(() => {
    if (!isHttp || !id) return;
    useApiData.getState().fetchAvailability(id, query);
  }, [id, query.from, query.days, query.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    data,
    loading: isHttp ? Boolean(status?.loading) && !data : false,
    error: isHttp ? status?.error ?? null : null,
    retry,
  };
}

export function useLoanDetailQuery(loanId) {
  const data = useApiData((s) => (loanId ? s.loanDetails[loanId] ?? null : null));
  const status = useApiData((s) => (loanId ? s.status[`loan:${loanId}`] : null));

  const retry = useCallback(() => {
    if (!isHttp || !loanId) return;
    useApiData.getState().fetchLoanDetail(loanId, true);
  }, [loanId]);

  useEffect(() => {
    if (!isHttp || !loanId) return;
    useApiData.getState().fetchLoanDetail(loanId);
  }, [loanId]);

  return {
    data,
    loading: isHttp ? Boolean(status?.loading) && !data : false,
    error: isHttp ? status?.error ?? null : null,
    retry,
  };
}

export function useStaffEquipmentQuery(id) {
  const data = useApiData((s) => (id ? s.staffEquipment[id] ?? null : null));
  const status = useApiData((s) => (id ? s.status[`staffEq:${id}`] : null));

  const retry = useCallback(() => {
    if (!isHttp || !id) return;
    useApiData.getState().fetchStaffEquipment(id, true);
  }, [id]);

  useEffect(() => {
    if (!isHttp || !id) return;
    useApiData.getState().fetchStaffEquipment(id);
  }, [id]);

  return {
    data,
    loading: isHttp ? Boolean(status?.loading) && !data : false,
    error: isHttp ? status?.error ?? null : null,
    retry,
  };
}

export function useStaffDashboardQuery() {
  const data = useApiData((s) => s.staffDashboard);
  const status = useApiData((s) => s.status.staffDashboard);
  const retry = useCallback(() => {
    if (!isHttp) return;
    useApiData.getState().ensureStaffDashboard(true);
  }, []);
  useEffect(() => {
    if (!isHttp) return;
    useApiData.getState().ensureStaffDashboard();
  }, []);
  return {
    data,
    loading: isHttp ? Boolean(status?.loading) && !data : false,
    error: isHttp ? status?.error ?? null : null,
    retry,
  };
}

export function useFavourites() {
  const user = useCurrentUser();
  const mockFavs = useDB((s) => (user ? s.db.favourites[user.id] : null));
  const httpFavs = useApiData((s) => s.me.favourites);
  useEffect(() => {
    if (isHttp && user) useApiData.getState().ensureMe();
  }, [user]);
  return useMemo(() => (isHttp ? httpFavs ?? [] : mockFavs ?? []), [mockFavs, httpFavs]);
}

export function useRecent() {
  const user = useCurrentUser();
  const mockList = useDB((s) => s.db.recent[user?.id ?? 'guest']);
  const httpList = useApiData((s) => s.me.recent);
  useEffect(() => {
    if (isHttp && user) useApiData.getState().ensureMe();
  }, [user]);
  return useMemo(() => (isHttp ? httpList ?? [] : mockList ?? []), [mockList, httpList]);
}

/** Current user's loans with derived status, newest first. */
export function useMyLoans() {
  const user = useCurrentUser();
  const mockLoans = useDB((s) => s.db.loans);
  const httpLoans = useApiData((s) => s.myLoans);

  useEffect(() => {
    if (!isHttp || !user || user.role !== 'student') return;
    useApiData.getState().ensureMyLoans();
    useApiData.getState().ensurePublicEquipment();
    useApiData.getState().ensureReference();
  }, [user]);

  return useMemo(() => {
    if (!user) return [];
    const today = todayISO();
    if (isHttp) {
      return httpLoans.map((l) => ({ ...l, eff: l.eff ?? effectiveStatus(l, today) }));
    }
    return mockLoans.filter((l) => l.userId === user.id).map((l) => ({ ...l, eff: effectiveStatus(l, today) }));
  }, [mockLoans, httpLoans, user]);
}

export function useMyNotifications() {
  const user = useCurrentUser();
  const mockAll = useDB((s) => s.db.notifications);
  const httpAll = useApiData((s) => s.me.notifications);

  useEffect(() => {
    if (!isHttp || !user) return;
    useApiData.getState().ensureMe();
  }, [user]);

  return useMemo(() => {
    if (!user) return [];
    if (isHttp) return httpAll ?? [];
    const aud = user.role === 'staff' ? 'staff' : user.id;
    return mockAll.filter((n) => n.audience === aud);
  }, [mockAll, httpAll, user]);
}

export function useLookup() {
  const db = useDb();
  return useMemo(
    () => ({
      eq: (id) => db.equipment.find((e) => e.id === id),
      unit: (id) => db.units.find((u) => u.id === id),
      user: (id) => db.users.find((u) => u.id === id),
      loc: (id) => db.locations.find((l) => l.id === id),
      cat: (id) => db.categories.find((c) => c.id === id),
    }),
    [db],
  );
}
