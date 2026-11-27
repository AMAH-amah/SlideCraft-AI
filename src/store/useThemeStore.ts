import { create } from 'zustand';
import { persist, devtools } from 'zustand/middleware';

export type Theme = 'light' | 'dark';

interface ThemeState {
  theme: Theme;
  resolved: 'light' | 'dark';
  setTheme: (theme: Theme) => void;
  setResolved: (resolved: 'light' | 'dark') => void;
}

export const useThemeStore = create<ThemeState>()(
  devtools(
    persist(
      (set) => ({
        theme: 'dark',
        resolved: 'dark',
        setTheme: (theme) => set({ theme, resolved: theme }),
        setResolved: (resolved) => set({ resolved }),
      }),
      {
        name: 'pitchforge-theme',
        partialize: (state) => ({ theme: state.theme }), // Only persist the preference, not the resolved state
        // ── يحوّل أي قيمة "system" قديمة كانت محفوظة قبل إزالة هذا الخيار ──
        migrate: (persistedState: any) => {
          if (persistedState?.theme !== 'light' && persistedState?.theme !== 'dark') {
            return { ...persistedState, theme: 'dark' };
          }
          return persistedState;
        },
        version: 1,
      }
    ),
    { name: 'ThemeStore' }
  )
);