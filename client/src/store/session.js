/**
 * Demo session. Stores only the selected demo user id — no tokens, no passwords.
 * In production this is replaced by Amazon Cognito (see services/auth.js).
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useDB } from './db';

export const useSession = create(
  persist(
    (set) => ({
      userId: null,
      signIn: (userId) => set({ userId }),
      signOut: () => set({ userId: null }),
    }),
    { name: 'chopelah-demo-session', storage: createJSONStorage(() => localStorage) },
  ),
);

export function useCurrentUser() {
  const userId = useSession((s) => s.userId);
  return useDB((s) => (userId ? s.db.users.find((u) => u.id === userId) ?? null : null));
}

export const getActor = () => {
  const id = useSession.getState().userId;
  return id ? useDB.getState().db.users.find((u) => u.id === id) ?? null : null;
};
