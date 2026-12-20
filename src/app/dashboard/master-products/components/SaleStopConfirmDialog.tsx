'use client';

import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type { MasterProductResponse, MasterStockResult, StockWarningLine } from '@/domain/entities/MasterProductEntity';
import { isStockStateChanged, saleStopConfirmText, stockWarningText } from '../masterStock';

interface SaleStopConfirmDialogProps {
  isOpen: boolean;
  masters: MasterProductResponse[];
  useCase: MasterProductUseCase;
  onDone: (results: MasterStockResult[]) => void;
  onStale: () => void;
  onError: (message: string) => void;
  onClose: () => void;
}

/**
 * The sale-stop confirm of the master detail header and the list bulk button (FEATURE_2612_17 / D14 · D15).
 *
 * **Purpose**: warns about the actual stock still left, then stops the sale of the given masters.
 * **File**: src/app/dashboard/master-products/components/SaleStopConfirmDialog.tsx
 *
 * **Usage**:
 * ```tsx
 * <SaleStopConfirmDialog isOpen={open} masters={[master]} useCase={masterUseCase}
 *   onDone={handleDone} onStale={handleStale} onError={setError} onClose={() => setOpen(false)} />
 * ```
 *
 * ⚠️ No related-master question — stopping is decided per master (FEATURE_2612_17 / D15).
 * ❌ Do not build the texts here — they come from masterStock.ts.
 */
export function SaleStopConfirmDialog({
  isOpen,
  masters,
  useCase,
  onDone,
  onStale,
  onError,
  onClose,
}: SaleStopConfirmDialogProps) {
  const [warnings, setWarnings] = useState<StockWarningLine[]>([]);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const idsKey = masters.map((m) => m.id).join(',');

  // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
  useEffect(() => {
    if (!isOpen || idsKey === '') return;
    let alive = true;
    void (async () => {
      setLoadError('');
      try {
        const res = await useCase.soldOutPreview(idsKey.split(',').map(Number));
        if (alive) setWarnings(res.stockWarnings);
      } catch (e: unknown) {
        if (alive) setLoadError(extractErrorMessage(e, '불러오지 못했습니다.'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [isOpen, idsKey, useCase]);

  const reset = () => {
    setWarnings([]);
    setLoadError('');
  };

  const close = () => {
    reset();
    onClose();
  };

  const handleConfirm = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await useCase.stopSale(masters.map((m) => m.id));
      reset();
      onDone(res.results);
    } catch (e: unknown) {
      reset();
      if (isStockStateChanged(e)) onStale();
      else onError(extractErrorMessage(e, '판매 중지에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const warning = stockWarningText(warnings, 'SALE_STOP');

  return (
    <ConfirmDialog
      isOpen={isOpen}
      title="판매 중지"
      confirmText="판매 중지"
      isDangerous
      isLoading={busy}
      onConfirm={() => void handleConfirm()}
      onCancel={close}
      message={
        <div className="space-y-2 text-left">
          {loadError && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</p>}
          {warning && <p className="text-sm text-red-700">{warning}</p>}
          <p>{saleStopConfirmText(masters.length)}</p>
        </div>
      }
    />
  );
}
