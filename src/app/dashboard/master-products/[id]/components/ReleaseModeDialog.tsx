'use client';

import { Modal } from '@/presentation/components/ui/Modal';
import { Button } from '@/presentation/components/ui/Button';
import type { MasterStockMode } from '@/domain/entities/MasterProductEntity';

interface ReleaseModeDialogProps {
  isOpen: boolean;
  currentMode: MasterStockMode;
  onPick: (mode: MasterStockMode) => void;
  onClose: () => void;
}

const RELEASE_MODE_CHOICES = [
  { mode: 'ALWAYS_STOCKED', label: '상시 입고 — 바로 9999개로 풀기' },
  { mode: 'ACTUAL', label: '실제 재고 — 낱개 재고 넣고 풀기' },
] as const;

/**
 * Release-mode chooser of the detail header [품절 해제] (FEATURE_2612_04 / D6 · D19 · R10).
 *
 * **Purpose**: the sold-out master picks the stock mode it sells again with — 「상시 입고」 or 「실제 재고」.
 * **File**: src/app/dashboard/master-products/[id]/components/ReleaseModeDialog.tsx
 *
 * **Usage**:
 * ```tsx
 * <ReleaseModeDialog isOpen={open} currentMode={master.stockMode} onPick={handlePick} onClose={close} />
 * ```
 *
 * ⚠️ A button runs its branch at once — there is no second confirm.
 * ❌ Do not call an API here — the caller runs E2 or the unit stock window.
 */
export function ReleaseModeDialog({ isOpen, currentMode, onPick, onClose }: ReleaseModeDialogProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="품절 해제">
      <p className="text-sm text-gray-700">어떤 재고 관리 방식으로 다시 팔까요?</p>
      {RELEASE_MODE_CHOICES.map((choice) => (
        <div key={choice.mode}>
          <div className="flex items-center gap-2">
            <Button variant="secondary" className="flex-1" onClick={() => onPick(choice.mode)}>
              {choice.label}
            </Button>
            {choice.mode === currentMode && <span className="text-xs text-gray-500">지금</span>}
          </div>
          {choice.mode !== currentMode && <p className="mt-1 text-[11px] text-gray-500">재고 관리 방식이 바뀝니다</p>}
        </div>
      ))}
    </Modal>
  );
}
