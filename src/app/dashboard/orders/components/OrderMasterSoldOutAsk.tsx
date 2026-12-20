'use client';

import { SoldOutConfirmDialog } from '@/app/dashboard/master-products/components/SoldOutConfirmDialog';
import { MasterStockResultList } from '@/app/dashboard/master-products/components/MasterStockResultList';
import { ORDER_CANCEL_SOLD_OUT_READ_FAILED, orderCancelSoldOutQuestion } from '@/app/dashboard/master-products/masterStock';
import { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import { MasterProductRepositoryImpl } from '@/infrastructure/repositories/MasterProductRepositoryImpl';
import type { MasterProductResponse, MasterStockResult } from '@/domain/entities/MasterProductEntity';
import type { OrderDetail } from '@/domain/entities/OrderEntity';
import type { OrderUseCase } from '@/application/usecases/OrderUseCase';
import { useEffect, useMemo, useState } from 'react';

interface OrderMasterSoldOutAskProps {
  askKey: number;
  orderLineId: number;
  orderUseCase: OrderUseCase;
  onDetailRead: (detail: OrderDetail) => void;
}

/**
 * The master sold-out question of the order detail cancel tab (FEATURE_2612_12).
 *
 * **Purpose**: after a sold-out cancel succeeds, re-reads the order detail and asks the master sold-out with the master
 * detail sold-out confirm (FEATURE_2612_12 / D3 · D5 · D7 · D27 · D28).
 * **File**: src/app/dashboard/orders/components/OrderMasterSoldOutAsk.tsx
 *
 * **Usage**:
 * ```tsx
 * {isAdmin && isMarketOrder && (
 *   <div className={activeTab === 'cancel' ? undefined : 'hidden'}>
 *     <OrderMasterSoldOutAsk askKey={soldOutAskKey} orderLineId={order.id} orderUseCase={orderUseCase} onDetailRead={setDetail} />
 *   </div>
 * )}
 * ```
 *
 * ⚠️ Bump `askKey` only for a succeeded cancel with a sold-out reason (`isSoldOutCancelReason`).
 * ⚠️ `onDetailRead` must be stable (pass the `setDetail` setter) — it is an effect dependency.
 * ⚠️ A stopped master is not asked either (FEATURE_2612_17 / D18).
 * ❌ Do not call the sold-out API here — SoldOutConfirmDialog runs E1.
 */
export function OrderMasterSoldOutAsk({ askKey, orderLineId, orderUseCase, onDetailRead }: OrderMasterSoldOutAskProps) {
  const masterUseCase = useMemo(() => new MasterProductUseCase(new MasterProductRepositoryImpl()), []);
  const [askMaster, setAskMaster] = useState<MasterProductResponse | null>(null);
  const [results, setResults] = useState<MasterStockResult[] | null>(null);
  const [error, setError] = useState('');

  // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
  useEffect(() => {
    if (askKey === 0) return;
    let alive = true;
    void (async () => {
      setResults(null);
      setError('');
      try {
        const detail = await orderUseCase.getOrderDetail(orderLineId);
        if (!alive) return;
        onDetailRead(detail);
        const lineMaster = detail.lineMasters.find((lm) => lm.orderLineId === orderLineId);
        if (lineMaster?.masterProductId == null) return;
        if (lineMaster.masterStockState === 'SOLD_OUT' || lineMaster.masterStockState === 'STOPPED') return;
        const master = await masterUseCase.getById(lineMaster.masterProductId);
        if (alive) setAskMaster(master);
      } catch {
        if (alive) setError(ORDER_CANCEL_SOLD_OUT_READ_FAILED);
      }
    })();
    return () => {
      alive = false;
    };
  }, [askKey, orderLineId, orderUseCase, masterUseCase, onDetailRead]);

  return (
    <div className="mt-4 space-y-2">
      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {results && <MasterStockResultList results={results} variant="order" onClose={() => setResults(null)} />}
      <SoldOutConfirmDialog
        isOpen={askMaster !== null}
        masters={askMaster ? [askMaster] : []}
        showRelated
        nested
        question={askMaster ? orderCancelSoldOutQuestion(askMaster.name) : undefined}
        useCase={masterUseCase}
        onDone={(res) => {
          setAskMaster(null);
          setResults(res);
        }}
        onError={(message) => {
          setAskMaster(null);
          setError(message);
        }}
        onClose={() => setAskMaster(null)}
      />
    </div>
  );
}
