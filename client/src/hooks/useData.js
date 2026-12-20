/**
 * Read-side hooks. Components never touch the raw store shape directly, so
 * swapping the mock store for API-backed queries later only changes this file.
 */
import { useMemo } from 'react';
import { useDB } from '@/store/db';
import { useCurrentUser } from '@/store/session';
import { todayISO } from '@/lib/dates';
import { effectiveStatus, modelAvailability } from '@/domain/availability';

export const useDb = () => useDB((s) => s.db);

export function useEquipment(id) {
  return useDB((s) => s.db.equipment.find((e) => e.id === id) ?? null);
}

export function useAvailability(equipmentId, start, end) {
  const db = useDb();
  return useMemo(() => modelAvailability(db, equipmentId, start || undefined, end || start || undefined), [db, equipmentId, start, end]);
}

export function useFavourites() {
  const user = useCurrentUser();
  const favs = useDB((s) => (user ? s.db.favourites[user.id] : null));
  return useMemo(() => favs ?? [], [favs]);
}

export function useRecent() {
  const user = useCurrentUser();
  const list = useDB((s) => s.db.recent[user?.id ?? 'guest']);
  return useMemo(() => list ?? [], [list]);
}

/** Current user's loans with derived status, newest first. */
export function useMyLoans() {
  const user = useCurrentUser();
  const loans = useDB((s) => s.db.loans);
  return useMemo(() => {
    if (!user) return [];
    const today = todayISO();
    return loans.filter((l) => l.userId === user.id).map((l) => ({ ...l, eff: effectiveStatus(l, today) }));
  }, [loans, user]);
}

export function useMyNotifications() {
  const user = useCurrentUser();
  const all = useDB((s) => s.db.notifications);
  return useMemo(() => {
    if (!user) return [];
    const aud = user.role === 'staff' ? 'staff' : user.id;
    return all.filter((n) => n.audience === aud);
  }, [all, user]);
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
