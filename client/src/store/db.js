/**
 * In-browser demonstration database (Zustand + localStorage).
 * Holds only fictional, non-sensitive data. It is NOT a security boundary and
 * cannot provide concurrent consistency — see docs/architecture.md.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { buildSeed, DB_VERSION } from '@/mocks/seed';
import { runAutomations } from '@/domain/automations';

export const STORAGE_KEY = 'chopelah-demo-db';

export const useDB = create(
  persist(
    (set, get) => ({
      db: runAutomations(buildSeed()),
      commit: (db) => set({ db: runAutomations(db) }),
      reset: () => set({ db: runAutomations(buildSeed()) }),
      get: () => get().db,
    }),
    {
      name: STORAGE_KEY,
      version: DB_VERSION,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ db: s.db }),
      migrate: () => ({ db: runAutomations(buildSeed()) }),
      onRehydrateStorage: () => (state) => {
        if (!state?.db || state.db.version !== DB_VERSION) {
          state?.reset?.();
          return;
        }
        // Daily reminders / expiries catch up when the app is reopened.
        state.commit(state.db);
      },
    },
  ),
);

export const getDB = () => useDB.getState().db;
