/**
 * Authenticated session state (`chopelah-http-session`).
 * Legacy browser demonstration sessions are ignored during normal operation.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

const ALLOWED_AUTH_SOURCES = new Set(['cognito', 'cognito-pkce']);

export const useHttpSession = create(
  persist(
    (set) => ({
      user: null,
      token: null,
      authSource: null, // 'cognito' | 'cognito-pkce'
      setSession: ({ user, token = null, authSource = 'cognito-pkce' }) => set({ user, token, authSource }),
      setUser: (user) => set({ user }),
      clear: () => set({ user: null, token: null, authSource: null }),
    }),
    {
      name: 'chopelah-http-session',
      storage: createJSONStorage(() => localStorage),
      onRehydrateStorage: () => (state) => {
        if (state && state.user && !ALLOWED_AUTH_SOURCES.has(state.authSource)) {
          state.clear();
        }
      },
    },
  ),
);

export function useCurrentUser() {
  const user = useHttpSession((s) => (ALLOWED_AUTH_SOURCES.has(s.authSource) ? s.user : null));
  return user;
}

export const getActor = () => {
  const state = useHttpSession.getState();
  return ALLOWED_AUTH_SOURCES.has(state.authSource) ? state.user : null;
};
