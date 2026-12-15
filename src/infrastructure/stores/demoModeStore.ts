import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

/**
 * Demo mode on/off (FEATURE_2612_05 / D3), persisted in localStorage `demo-mode-storage`.
 *
 * **File**: src/infrastructure/stores/demoModeStore.ts
 *
 * **Usage**:
 *   const demoEnabled = useDemoModeStore((state) => state.enabled);   // components (settings/demo DemoSettingsContainer · DemoModeBanner)
 *   if (useDemoModeStore.getState().enabled) { ... }                  // axios interceptors
 *
 * ⚠️ A change must be followed by window.location.reload() — screens fetch on open.
 * ❌ No other state here.
 */
interface DemoModeStore {
  enabled: boolean;
  setEnabled: (enabled: boolean) => void;
}

export const useDemoModeStore = create<DemoModeStore>()(
  persist(
    (set) => ({
      enabled: false,
      setEnabled: (enabled) => set({ enabled }),
    }),
    {
      name: 'demo-mode-storage',
      storage: createJSONStorage(() => localStorage),
    }
  )
);
