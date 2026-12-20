import { create } from 'zustand';

let n = 0;
export const useToasts = create((set, get) => ({
  toasts: [],
  push: (t) => {
    n += 1;
    const id = n;
    set({ toasts: [...get().toasts.slice(-3), { id, tone: 'success', duration: 4200, ...t }] });
    return id;
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

export const toast = {
  success: (title, opts = {}) => useToasts.getState().push({ tone: 'success', title, ...opts }),
  error: (title, opts = {}) => useToasts.getState().push({ tone: 'error', title, duration: 6000, ...opts }),
  info: (title, opts = {}) => useToasts.getState().push({ tone: 'info', title, ...opts }),
};
