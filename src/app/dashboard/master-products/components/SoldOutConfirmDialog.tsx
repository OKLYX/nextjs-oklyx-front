'use client';

import { useEffect, useState } from 'react';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type {
  MasterProductResponse,
  MasterStockResult,
  RelatedMasterLine,
  StockWarningLine,
} from '@/domain/entities/MasterProductEntity';
import {
  SELLING_LABEL,
  STOCK_MODE_LABEL,
  STOCK_STATE_LABEL,
  soldOutConfirmLines,
  stockWarningText,
} from '../masterStock';

interface SoldOutConfirmDialogProps {
  isOpen: boolean;
  masters: MasterProductResponse[];
  showRelated: boolean;
  useCase: MasterProductUseCase;
  onDone: (results: MasterStockResult[]) => void;
  onError: (message: string) => void;
  onClose: () => void;
  /** FEATURE_2612_12 / D3 · D28: the question line on top; set = opened from the order detail (the buttons stay 「취소」 · 「품절 처리」). */
  question?: string;
  /** Set when opened over another modal (the order detail). */
  nested?: boolean;
}

/**
 * The sold-out confirm of the master detail header, the list bulk button and the order detail after a sold-out cancel (FEATURE_2612_13 / D48 · D74 · D22 · FEATURE_2612_12 / D28).
 *
 * **Purpose**: warns about the actual stock still left (D48), lists the other masters sharing an actual product with a
 * check each (D74 — the detail header and the order detail after a sold-out cancel, FEATURE_2612_12 / D28) and runs the
 * sold-out of the given masters plus the checked ones (E1).
 * **File**: src/app/dashboard/master-products/components/SoldOutConfirmDialog.tsx
 *
 * **Usage**:
 * ```tsx
 * <SoldOutConfirmDialog isOpen={open} masters={[master]} showRelated useCase={masterUseCase}
 *   onDone={handleDone} onError={handleError} onClose={() => setOpen(false)} />
 * ```
 *
 * ⚠️ The preview (E1P) loads on open and again whenever the checked related masters change — only the warning is
 *    replaced then; the related list stays the first one.
 * ⚠️ The list bulk button passes `showRelated={false}` (D22).
 * ⚠️ The order detail passes `question` and `nested` (FEATURE_2612_12 / D3 · D28).
 * ❌ Do not build the texts here — they come from masterStock.ts.
 */
export function SoldOutConfirmDialog({
  isOpen,
  masters,
  showRelated,
  useCase,
  onDone,
  onError,
  onClose,
  question,
  nested = false,
}: SoldOutConfirmDialogProps) {
  const [warnings, setWarnings] = useState<StockWarningLine[]>([]);
  const [related, setRelated] = useState<RelatedMasterLine[] | null>(null);
  const [checked, setChecked] = useState<number[]>([]);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const idsKey = masters.map((m) => m.id).join(',');
  const checkedKey = checked.join(',');

  // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    void (async () => {
      setLoadError('');
      try {
        const ids = [idsKey, checkedKey].filter((k) => k !== '').join(',').split(',').map(Number);
        const res = await useCase.soldOutPreview(ids);
        if (!alive) return;
        setWarnings(res.stockWarnings);
        setRelated((prev) => prev ?? res.relatedMasters);
      } catch (e: unknown) {
        if (alive) setLoadError(extractErrorMessage(e, '불러오지 못했습니다.'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [isOpen, idsKey, checkedKey, useCase]);

  const reset = () => {
    setWarnings([]);
    setRelated(null);
    setChecked([]);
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
      const res = await useCase.soldOut([...masters.map((m) => m.id), ...checked]);
      reset();
      onDone(res.results);
    } catch (e: unknown) {
      reset();
      onError(extractErrorMessage(e, '품절 처리에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const toggle = (masterId: number, on: boolean) =>
    setChecked((prev) => (on ? [...prev, masterId] : prev.filter((id) => id !== masterId)));

  const warning = stockWarningText(warnings);
  const lines = soldOutConfirmLines(masters);
  const relatedLines = showRelated ? (related ?? []) : [];

  return (
    <ConfirmDialog
      isOpen={isOpen}
      title="품절 처리"
      confirmText="품절 처리"
      isDangerous
      isLoading={busy}
      nested={nested}
      onConfirm={() => void handleConfirm()}
      onCancel={close}
      message={
        <div className="space-y-2 text-left">
          {question !== undefined && <p className="font-medium text-gray-900">{question}</p>}
          {loadError && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</p>}
          {warning && <p className="text-sm text-red-700">{warning}</p>}
          <p>{lines[0]}</p>
          <ul className="list-disc pl-5 text-sm text-gray-500">
            {lines.slice(1).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {relatedLines.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-medium text-gray-700">이 상품들도 품절할까요?</p>
              <ul className="space-y-0.5">
                {relatedLines.map((r) => (
                  <li key={r.masterId} className="flex items-center gap-2 text-sm text-gray-700">
                    <input
                      type="checkbox"
                      checked={checked.includes(r.masterId)}
                      onChange={(e) => toggle(r.masterId, e.target.checked)}
                      disabled={busy || r.stockState === 'SOLD_OUT' || r.stockState === 'STOPPED'}
                      className="h-4 w-4 accent-blue-600"
                    />
                    <span>
                      {r.masterName} · {STOCK_MODE_LABEL[r.stockMode]} · {r.sharedProductNames.join(', ')} ·{' '}
                      {r.stockState ? STOCK_STATE_LABEL[r.stockState] : SELLING_LABEL}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      }
    />
  );
}
