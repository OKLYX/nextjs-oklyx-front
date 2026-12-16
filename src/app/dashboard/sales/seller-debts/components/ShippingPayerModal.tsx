'use client';

import { useEffect, useMemo, useState } from 'react';
import { SellerUseCase } from '@/application/usecases/SellerUseCase';
import { SellerRepositoryImpl } from '@/infrastructure/repositories/SellerRepositoryImpl';
import type { Seller } from '@/domain/entities/SellerEntity';
import { toast } from '@/infrastructure/stores/toastStore';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { Modal } from '@/presentation/components/ui/Modal';
import { ShippingPayerEditor } from '@/presentation/components/ShippingPayerEditor';

/**
 * [배송비 대납 설정] popup of 「사업자 간 채무」 (FEATURE_2612_10 D29): one seller at a time — pick the seller, then edit
 * that seller's 「배송비 대납」 rows. The input part is the shared `ShippingPayerEditor` (D17).
 */

const INPUT_CLASS =
  'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';

export function ShippingPayerModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const sellerUseCase = useMemo(() => new SellerUseCase(new SellerRepositoryImpl()), []);
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [selectedSellerId, setSelectedSellerId] = useState<number | null>(null);

  // Every opening reloads the seller list and picks the first seller. Inline async IIFE defers setState past the sync
  // effect body (set-state-in-effect lint).
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await sellerUseCase.getAll();
        if (cancelled) return;
        setSellers(result);
        setSelectedSellerId(result.length > 0 ? result[0].id : null);
      } catch (e) {
        if (cancelled) return;
        toast.error(extractErrorMessage(e, '판매자 목록을 불러오지 못했습니다.'));
        setSellers([]);
        setSelectedSellerId(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, sellerUseCase]);

  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="배송비 대납 설정">
      <div>
        <label htmlFor="shippingPayerSeller" className="block text-sm font-medium text-gray-700 mb-1">
          판매자
        </label>
        <select
          id="shippingPayerSeller"
          value={selectedSellerId ?? ''}
          onChange={(e) => setSelectedSellerId(e.target.value === '' ? null : Number(e.target.value))}
          className={INPUT_CLASS}
        >
          {sellers.map((seller) => (
            <option key={seller.id} value={seller.id}>
              {seller.sellerName}
            </option>
          ))}
        </select>
      </div>
      {selectedSellerId !== null && (
        <div className="mt-4">
          <ShippingPayerEditor key={selectedSellerId} sellerId={selectedSellerId} />
        </div>
      )}
    </Modal>
  );
}
