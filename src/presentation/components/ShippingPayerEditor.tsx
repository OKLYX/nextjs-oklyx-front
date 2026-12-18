'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import { toast } from '@/infrastructure/stores/toastStore';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { Button } from '@/presentation/components/ui/Button';
import { ShippingDebtUseCase } from '@/application/usecases/ShippingDebtUseCase';
import { ShippingDebtRepositoryImpl } from '@/infrastructure/repositories/ShippingDebtRepositoryImpl';
import { SellerUseCase } from '@/application/usecases/SellerUseCase';
import { SellerRepositoryImpl } from '@/infrastructure/repositories/SellerRepositoryImpl';
import type { Seller } from '@/domain/entities/SellerEntity';
import { shippingPayerLabel, type ShippingPayer } from '@/domain/entities/ShippingDebtEntity';

/**
 * 「배송비 대납」 history editor for one seller (FEATURE_2612_10 D17 input part · R17).
 *
 * **Purpose**: list the seller's 「배송비 대납」 rows (start month + paying seller or 「본인 부담」),
 * add a row (same start month overwrites on the server) and delete a row. Every save answers the whole list.
 * **Used in**: the seller detail panel of 「판매자 관리」 (SellerDetailPanel, FEATURE_2612_11 D6) and the 「배송비 대납 설정」 popup of the seller-debt screen.
 * **File**: src/presentation/components/ShippingPayerEditor.tsx
 *
 * **Examples**:
 * ```tsx
 * <ShippingPayerEditor sellerId={sellerId} />
 * {pickedSellerId && <ShippingPayerEditor sellerId={pickedSellerId} />}
 * ```
 *
 * ⚠️ Admin only — renders nothing for other roles or when reading the history or the seller list fails.
 * ⚠️ Changing `sellerId` reloads both and clears the inputs.
 * ⚠️ Save and delete failures show the server message as a toast and keep the list as is.
 * ❌ Do not build another 「배송비 대납」 input elsewhere — reuse this component.
 */
export function ShippingPayerEditor({ sellerId }: { sellerId: number }) {
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';
  const useCase = useMemo(() => new ShippingDebtUseCase(new ShippingDebtRepositoryImpl()), []);
  const sellerUseCase = useMemo(() => new SellerUseCase(new SellerRepositoryImpl()), []);

  const [payers, setPayers] = useState<ShippingPayer[] | null>(null);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [startMonth, setStartMonth] = useState('');
  const [payerSellerId, setPayerSellerId] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void (async () => {
      setStartMonth('');
      setPayerSellerId('');
      try {
        const [payerResult, sellerResult] = await Promise.all([
          useCase.getPayers(sellerId),
          sellerUseCase.getAll(),
        ]);
        if (cancelled) return;
        setSellers(sellerResult);
        setPayers(payerResult);
      } catch {
        if (!cancelled) setPayers(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, sellerId, useCase, sellerUseCase]);

  if (!isAdmin || !payers) {
    return null;
  }

  const handleAdd = async () => {
    setIsSaving(true);
    try {
      const result = await useCase.savePayer(sellerId, {
        startMonth,
        payerSellerId: payerSellerId === '' ? null : Number(payerSellerId),
      });
      setPayers(result);
      setStartMonth('');
    } catch (e) {
      toast.error(extractErrorMessage(e, '배송비 대납을 저장하지 못했습니다.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (payerId: number) => {
    setIsSaving(true);
    try {
      const result = await useCase.deletePayer(sellerId, payerId);
      setPayers(result);
    } catch (e) {
      toast.error(extractErrorMessage(e, '배송비 대납을 저장하지 못했습니다.'));
    } finally {
      setIsSaving(false);
    }
  };

  const inputCls =
    'w-full px-3 py-1.5 border rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100';

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-semibold text-gray-900">배송비 대납</h3>

      {payers.length === 0 ? (
        <p className="text-sm text-gray-500">지정 없음 — 본인 부담</p>
      ) : (
        <ul className="space-y-2">
          {payers.map((payer) => (
            <li key={payer.id} className="flex items-center justify-between gap-2 text-sm text-gray-700">
              <span>{shippingPayerLabel(payer)}</span>
              <Button
                size="sm"
                variant="secondary"
                disabled={isSaving}
                onClick={() => void handleDelete(payer.id)}
              >
                삭제
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-end gap-2 max-md:flex-wrap">
        <div className="flex-1">
          <label htmlFor={`shippingPayerStart-${sellerId}`} className="block text-xs font-medium text-gray-700 mb-1">
            시작 월
          </label>
          <input
            id={`shippingPayerStart-${sellerId}`}
            type="month"
            value={startMonth}
            onChange={(e) => setStartMonth(e.target.value)}
            disabled={isSaving}
            className={inputCls}
          />
        </div>
        <div className="flex-1">
          <label htmlFor={`shippingPayerSeller-${sellerId}`} className="block text-xs font-medium text-gray-700 mb-1">
            대신 내 주는 판매자
          </label>
          <select
            id={`shippingPayerSeller-${sellerId}`}
            value={payerSellerId}
            onChange={(e) => setPayerSellerId(e.target.value)}
            disabled={isSaving}
            className={inputCls}
          >
            <option value="">본인 부담</option>
            {sellers
              .filter((seller) => seller.id !== sellerId)
              .map((seller) => (
                <option key={seller.id} value={String(seller.id)}>
                  {seller.sellerName}
                </option>
              ))}
          </select>
        </div>
        <Button size="sm" disabled={startMonth === '' || isSaving} onClick={() => void handleAdd()}>
          추가
        </Button>
      </div>
    </div>
  );
}
