import type { KeyboardEvent } from 'react';

/**
 * Enter check shared by every search input (FEATURE_2612_16 / D16). While a Korean IME composes, the browser
 * reports that Enter as key 'Process', so the physical key (code) is checked too.
 *
 * **File**: src/infrastructure/utils/isEnterKey.ts
 *
 * **Usage**:
 * onKeyDown={(e) => { if (isEnterKey(e)) onSearch(e.currentTarget.value); }}
 *
 * ⚠️ Pass e.currentTarget.value to the search: the composed text can be newer than the state.
 * ❌ Do not compare e.key alone in a search input.
 */
export function isEnterKey(e: Pick<KeyboardEvent, 'key' | 'code'>): boolean {
  return e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter';
}
