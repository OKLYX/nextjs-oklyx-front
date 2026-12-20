'use client';

import { Modal } from '@/presentation/components/ui/Modal';
import { Button } from '@/presentation/components/ui/Button';
import { releaseActionLabel } from '@/app/dashboard/master-products/masterStock';

/** FEATURE_2612_13 / D51: 「실제 재고」 = release on the ledger stock (E2) · 「상시 입고」 = turn the actual products off (E11). */
export type ReleaseModeChoice = 'ACTUAL' | 'TURN_OFF';

interface ReleaseModeDialogProps {
  isOpen: boolean;
  resume: boolean;
  onPick: (choice: ReleaseModeChoice) => void;
  onClose: () => void;
}

const RELEASE_MODE_CHOICES = [
  { choice: 'ACTUAL', label: '실제 재고 — 장부 재고로 다시 팔기' },
  { choice: 'TURN_OFF', label: '상시 입고 — 실제 재고 물품을 끄고 9999개로 풀기' },
] as const;

/**
 * Release-mode chooser of the detail header [품절 해제] · [판매 재개] (FEATURE_2612_04 / D6 · FEATURE_2612_13 / D51).
 *
 * **Purpose**: a sold-out or stopped ACTUAL master picks how it sells again — 「실제 재고」 or 「상시 입고」.
 * **File**: src/app/dashboard/master-products/[id]/components/ReleaseModeDialog.tsx
 *
 * **Usage**:
 * ```tsx
 * <ReleaseModeDialog isOpen={open} resume={false} onPick={handlePick} onClose={close} />
 * ```
 *
 * ⚠️ ACTUAL masters only — an ALWAYS_STOCKED master releases without this window (R16).
 * ❌ Do not call an API here — the caller opens ReleaseConfirmDialog.
 */
export function ReleaseModeDialog({ isOpen, resume, onPick, onClose }: ReleaseModeDialogProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={releaseActionLabel(resume)}>
      <p className="text-sm text-gray-700">어떤 재고 관리 방식으로 다시 팔까요?</p>
      {RELEASE_MODE_CHOICES.map((c) => (
        <div key={c.choice}>
          <Button variant="secondary" className="w-full" onClick={() => onPick(c.choice)}>
            {c.label}
          </Button>
        </div>
      ))}
    </Modal>
  );
}
