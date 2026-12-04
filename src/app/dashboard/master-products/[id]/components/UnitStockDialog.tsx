'use client';

import { Modal } from '@/presentation/components/ui/Modal';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type { MasterUnitInput } from '@/domain/entities/MasterProductEntity';
import { UnitStockForm } from './UnitStockForm';

interface UnitStockDialogProps {
  isOpen: boolean;
  masterId: number;
  useCase: MasterProductUseCase;
  submitLabel: string;
  busy: boolean;
  onSubmit: (units: MasterUnitInput[]) => void;
  onClose: () => void;
}

/**
 * Popup around `UnitStockForm` (FEATURE_2612_03) — the 「낱개 재고 입력」 window.
 *
 * **Purpose**: detail header release, mode panel (unit stock fix · switch to 「실제 재고」).
 * **File**: src/app/dashboard/master-products/[id]/components/UnitStockDialog.tsx
 *
 * **Usage**:
 * ```tsx
 * <UnitStockDialog isOpen={open} masterId={id} useCase={masterUseCase} submitLabel={label} busy={busy}
 *   onSubmit={handleSave} onClose={() => setOpen(false)} />
 * ```
 *
 * ⚠️ The form mounts only while open, so every open reads the unit stocks again.
 * ❌ Do not open this from the per-channel stock window — that window embeds `UnitStockForm` directly.
 */
export function UnitStockDialog({
  isOpen,
  masterId,
  useCase,
  submitLabel,
  busy,
  onSubmit,
  onClose,
}: UnitStockDialogProps) {
  return (
    <Modal isOpen={isOpen} onClose={onClose} title="낱개 재고 입력">
      {isOpen && (
        <UnitStockForm
          masterId={masterId}
          useCase={useCase}
          submitLabel={submitLabel}
          busy={busy}
          onSubmit={onSubmit}
          onCancel={onClose}
        />
      )}
    </Modal>
  );
}
