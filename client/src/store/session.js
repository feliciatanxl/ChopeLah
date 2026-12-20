/**
 * Session state:
 * - Mock mode: stores only the selected demo user id (`chopelah-demo-session`).
 * - HTTP mode: stores the authenticated user profile + token (`chopelah-http-session`).
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useDB } from './db';
import { config } from '@/services/config';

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

export const useHttpSession = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      authSource: null, // 'local' | 'cognito'
      setSession: ({ user, token = null, authSource = 'local' }) => set({ user, token, authSource }),
      setUser: (user) => set({ user }),
      clear: () => set({ user: null, token: null, authSource: null }),
    }),
    { name: 'chopelah-http-session', storage: createJSONStorage(() => localStorage) },
  ),
);

export function useCurrentUser() {
  const mockUserId = useSession((s) => s.userId);
  const mockUser = useDB((s) => (mockUserId ? s.db.users.find((u) => u.id === mockUserId) ?? null : null));
  const httpUser = useHttpSession((s) => s.user);
  return config.apiMode === 'http' ? httpUser : mockUser;
}

export const getActor = () => {
  if (config.apiMode === 'http') return useHttpSession.getState().user;
  const id = useSession.getState().userId;
  return id ? useDB.getState().db.users.find((u) => u.id === id) ?? null : null;
};
