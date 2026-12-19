'use client';

import { useState } from 'react';
import { Modal } from '@/presentation/components/ui/Modal';
import { Button } from '@/presentation/components/ui/Button';
import type { MasterProductResponse } from '@/domain/entities/MasterProductEntity';

interface ActualStockPickDialogProps {
  isOpen: boolean;
  master: MasterProductResponse;
  onNext: (productIds: number[]) => void;
  onClose: () => void;
}

/** D28: an ALWAYS_STOCKED master starts with every off product checked; an ACTUAL master with none (D79). */
const initialChecked = (master: MasterProductResponse): number[] =>
  master.stockMode === 'ALWAYS_STOCKED' ? master.components.filter((c) => !c.actualStock).map((c) => c.productId) : [];

/**
 * Off-product picker of the master detail header (FEATURE_2612_12 / D12).
 *
 * **Purpose**: the off-product picker of the master detail header [실제 재고로 관리] (FEATURE_2612_12 / D12) — the checked ids go to ActualStockOnDialog.
 * **File**: src/app/dashboard/master-products/[id]/components/ActualStockPickDialog.tsx
 *
 * **Usage**:
 * ```tsx
 * {master && <ActualStockPickDialog isOpen={actualPickOpen} master={master} onNext={(ids) => { setActualPickOpen(false); setActualOnIds(ids); }} onClose={() => setActualPickOpen(false)} />}
 * ```
 *
 * ⚠️ Shows only off products; the first checks follow D28 · D79.
 * ❌ Do not call an API here — the caller opens ActualStockOnDialog.
 */
export function ActualStockPickDialog({ isOpen, master, onNext, onClose }: ActualStockPickDialogProps) {
  const [checked, setChecked] = useState<number[]>(() => initialChecked(master));
  const [wasOpen, setWasOpen] = useState(isOpen);

  // Reset the checks on every open (state adjusted during render).
  if (isOpen !== wasOpen) {
    setWasOpen(isOpen);
    if (isOpen) setChecked(initialChecked(master));
  }

  const toggle = (productId: number, on: boolean) =>
    setChecked((prev) => (on ? [...prev, productId] : prev.filter((id) => id !== productId)));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="실제 재고로 관리"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            취소
          </Button>
          <Button
            onClick={() =>
              onNext(
                master.components
                  .filter((c) => !c.actualStock && checked.includes(c.productId))
                  .map((c) => c.productId),
              )
            }
            disabled={checked.length === 0}
          >
            다음
          </Button>
        </>
      }
    >
      <ul className="space-y-1">
        {master.components
          .filter((c) => !c.actualStock)
          .map((c) => (
            <li key={c.productId}>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={checked.includes(c.productId)}
                  onChange={(e) => toggle(c.productId, e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
                <span>{c.productName}</span>
              </label>
            </li>
          ))}
      </ul>
    </Modal>
  );
}
