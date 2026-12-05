'use client';

import { useSyncExternalStore } from 'react';
import { useDemoModeStore } from '@/infrastructure/stores/demoModeStore';

/**
 * Always-on strip while demo mode is on (FEATURE_2612_05 / D3).
 *
 * **File**: src/app/dashboard/components/DemoModeBanner.tsx
 *
 * **Usage**:
 *   <DemoModeBanner />   // mounted once by dashboard/layout.tsx
 *
 * ❌ Do not mount it anywhere else.
 */
export function DemoModeBanner() {
  const enabled = useDemoModeStore((state) => state.enabled);

  // Avoid hydration mismatch: the flag is read from localStorage on the client.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  if (!(mounted && enabled)) return null;

  return (
    <div role="status" className="bg-amber-50 px-4 py-1.5 text-center text-sm font-medium text-amber-800">
      데모 모드 — 보이는 상품 이름 · 사진은 가짜입니다
    </div>
  );
}
