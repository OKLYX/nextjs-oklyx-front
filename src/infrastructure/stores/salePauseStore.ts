import { create } from 'zustand';
import type { PausedOptionView } from '@/domain/entities/MasterProductEntity';

/**
 * Channel options still paused after a human save raised a product stock (FEATURE_2612_13 / D66 · R7).
 *
 * **Purpose**: holds the `pausedOptions` of a success response until the 「다시 팔기」 window answers.
 * **File**: src/infrastructure/stores/salePauseStore.ts
 * **Drawn by**: `presentation/components/SalePauseResumeDialog.tsx` only — `dashboard/layout.tsx` mounts it once.
 *
 * **Usage**
 * ```ts
 * import { salePausePrompt } from '@/infrastructure/stores/salePauseStore';
 * salePausePrompt.show(response.data.pausedOptions); // axiosInstance success handler — the only caller
 * ```
 *
 * ⚠️ A `listingOptionId` already listed is kept once.
 * ❌ Do not call `show` from a screen — `axiosInstance` reads `pausedOptions` of every success response.
 * ❌ No `persist` — a reload drops the window (the pause stays on the server).
 */

interface SalePauseStore {
  pausedOptions: PausedOptionView[];
  show: (options: PausedOptionView[]) => void;
  clear: () => void;
}

export const useSalePauseStore = create<SalePauseStore>((set) => ({
  pausedOptions: [],
  show: (options) =>
    set((state) => {
      const seen = new Set(state.pausedOptions.map((o) => o.listingOptionId));
      const added = options.filter((o) => {
        if (seen.has(o.listingOptionId)) return false;
        seen.add(o.listingOptionId);
        return true;
      });
      return { pausedOptions: [...state.pausedOptions, ...added] };
    }),
  clear: () => set({ pausedOptions: [] }),
}));

/** Entry outside components (the axios success handler). */
export const salePausePrompt = {
  show: (options: PausedOptionView[]) => useSalePauseStore.getState().show(options),
};
