'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/presentation/components/ui/Modal';
import { Button } from '@/presentation/components/ui/Button';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type {
  ActualStockCount,
  ActualStockOnPreviewResponse,
  MasterStockResult,
} from '@/domain/entities/MasterProductEntity';
import { STOCK_MODE_LABEL, STOCK_STATE_LABEL, SELLING_LABEL } from '../masterStock';

interface ActualStockOnDialogProps {
  isOpen: boolean;
  productIds: number[];
  currentMasterId: number | null;
  useCase: MasterProductUseCase;
  onDone: (results: MasterStockResult[]) => void;
  onClose: () => void;
}

const countKey = (productId: number, sellerId: number) => `${productId}:${sellerId}`;

/**
 * The turn-on window of product actual stock (FEATURE_2612_13 / D28 ~ D30 · D45 · D79 · D80 ①).
 *
 * **Purpose**: picks 「판매자 통합」 · 「판매자별」 once for the given products, lists the other masters that change
 * (「함께 바뀌는 상품」) and, for a company without stock linking, takes a stock count per seller.
 * **File**: src/app/dashboard/master-products/components/ActualStockOnDialog.tsx
 *
 * **Usage** (master detail header · product detail):
 * ```tsx
 * <ActualStockOnDialog isOpen={open} productIds={checkedIds} currentMasterId={master.id} useCase={masterUseCase}
 *   onDone={(results) => { setResults(results); setOpen(false); onChanged(); }} onClose={() => setOpen(false)} />
 * ```
 *
 * ⚠️ Every open loads the preview (E8) once. A count cell starts at the seller's ledger balance; only cells changed
 *    from it are sent (D80 ①) — a company with stock linking sends no counts.
 * ❌ Do not write the ledger from the screen — the server records the adjustment rows on [켜기].
 */
export function ActualStockOnDialog({
  isOpen,
  productIds,
  currentMasterId,
  useCase,
  onDone,
  onClose,
}: ActualStockOnDialogProps) {
  const [preview, setPreview] = useState<ActualStockOnPreviewResponse | null>(null);
  const [perSeller, setPerSeller] = useState(false);
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const idsKey = productIds.join(',');

  // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    void (async () => {
      setPreview(null);
      setPerSeller(false);
      setCounts({});
      setError('');
      try {
        const ids = idsKey === '' ? [] : idsKey.split(',').map(Number);
        const res = await useCase.actualStockOnPreview(ids);
        if (!alive) return;
        setPreview(res);
        setCounts(
          Object.fromEntries(res.sellers.map((s) => [countKey(s.productId, s.sellerId), String(s.onHand)])),
        );
      } catch (e: unknown) {
        if (alive) setError(extractErrorMessage(e, '불러오지 못했습니다.'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [isOpen, idsKey, useCase]);

  const sellers = preview && !preview.stockLinked ? preview.sellers : [];
  const changed = sellers.filter((s) => counts[countKey(s.productId, s.sellerId)] !== String(s.onHand));
  const countsValid = changed.every((s) => Number.isInteger(Number(counts[countKey(s.productId, s.sellerId)] || 'x')));
  const otherMasters = preview ? preview.masters.filter((m) => m.masterId !== currentMasterId) : [];
  const productName = (productId: number) =>
    preview?.products.find((p) => p.productId === productId)?.productName ?? '';

  const handleTurnOn = async () => {
    if (busy || !preview) return;
    const sent: ActualStockCount[] = changed.map((s) => ({
      productId: s.productId,
      sellerId: s.sellerId,
      quantity: Number(counts[countKey(s.productId, s.sellerId)]),
    }));
    setBusy(true);
    setError('');
    try {
      const res = await useCase.turnOnActualStock({ productIds, perSeller, counts: sent });
      onDone(res.results);
    } catch (e: unknown) {
      setError(extractErrorMessage(e, '저장에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="실제 재고로 관리"
      disableClose={busy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            취소
          </Button>
          <Button onClick={() => void handleTurnOn()} disabled={!preview || !countsValid} isLoading={busy}>
            켜기
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {preview && (
          <>
            <div className="flex gap-4 text-sm text-gray-700">
              <label className="inline-flex items-center gap-1">
                <input type="radio" name="actual-stock-method" checked={!perSeller} onChange={() => setPerSeller(false)} />
                판매자 통합
              </label>
              <label className="inline-flex items-center gap-1">
                <input type="radio" name="actual-stock-method" checked={perSeller} onChange={() => setPerSeller(true)} />
                판매자별
              </label>
            </div>

            <ul className="space-y-0.5 text-sm text-gray-700">
              {preview.products.map((p) => (
                <li key={p.productId}>{p.productName}</li>
              ))}
            </ul>

            {otherMasters.length > 0 && (
              <div className="space-y-1">
                <p className="text-sm font-medium text-gray-700">{'함께 바뀌는 상품'}</p>
                <ul className="space-y-0.5 text-sm text-gray-700">
                  {otherMasters.map((m) => (
                    <li key={m.masterId}>
                      {m.masterName} · {STOCK_MODE_LABEL[m.stockMode]} ·{' '}
                      {m.stockState ? STOCK_STATE_LABEL[m.stockState] : SELLING_LABEL}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {sellers.length > 0 && (
              <div className="space-y-1">
                {sellers.map((s) => {
                  const key = countKey(s.productId, s.sellerId);
                  return (
                    <div key={key} className="flex items-center gap-2 text-sm text-gray-700">
                      <span className="flex-1">
                        {s.sellerName} · {productName(s.productId)}
                      </span>
                      <input
                        type="number"
                        value={counts[key] ?? ''}
                        onChange={(e) => setCounts((prev) => ({ ...prev, [key]: e.target.value }))}
                        disabled={busy}
                        className="w-24 px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                  );
                })}
                {changed.length > 0 && (
                  <p className="text-xs text-gray-500">입출고 장부에 조정 {changed.length}개로 기록됩니다</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
