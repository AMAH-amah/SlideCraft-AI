import { create } from 'zustand';
import { persist, devtools } from 'zustand/middleware';

interface AuthState {
  user: { id: string; email: string } | null;
  token: string | null;
  isAuthenticated: boolean;
  
  setAuth: (user: { id: string; email: string }, token: string) => void;
  logout: () => void;
}

export const useAuthStore = create<AuthState>()(
  devtools(
    persist(
      (set) => ({
        user: null,
        token: null,
        isAuthenticated: false,

        setAuth: (user, token) => set({ user, token, isAuthenticated: true }),
        logout: () => set({ user: null, token: null, isAuthenticated: false }),
      }),
      { name: 'pitchforge-auth-storage' }
    ),
    { name: 'AuthStore' }
  )
);
