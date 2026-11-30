import type { LangCode } from '@ghartrack/core';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface User { id: string; name: string; email: string; lang: LangCode }

interface AuthState {
  token: string | null;
  user: User | null;
  setSession: (token: string, user: User) => void;
  setUser: (user: User) => void;
  logout: () => void;
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      token: null,
      user: null,
      setSession: (token, user) => set({ token, user }),
      setUser: (user) => set({ user }),
      logout: () => set({ token: null, user: null }),
    }),
    { name: 'ghartrack.auth' },
  ),
);

export const isDemoUser = (u: User | null) => !!u?.email.endsWith('@demo.ghartrack.app');
