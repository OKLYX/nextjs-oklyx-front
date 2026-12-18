'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { SellerRepositoryImpl } from '@/infrastructure/repositories/SellerRepositoryImpl';
import { SellerUseCase } from '@/application/usecases/SellerUseCase';
import type { Seller } from '@/domain/entities/SellerEntity';
import type { CreateSellerRequest } from '@/application/dto/SellerDTOs';
import type { OptionCheckSuffixConfig } from '@/domain/entities/OptionCheckSuffix';
import { Button } from '@/presentation/components/ui/Button';
import { ShippingPayerEditor } from '@/presentation/components/ShippingPayerEditor';
import { EditSellerForm } from './EditSellerForm';
import { SellerChannelSection } from './SellerChannelSection';
import { SellerCardSection } from './SellerCardSection';
import { useSellerEditGuardContext } from './SellerEditGuard';

interface SellerDetailPanelProps {
  sellerId: number;
  showPaymentCards: boolean;
  inModal: boolean;
  onSaved: () => Promise<void>;
  onDeleteClick: () => void;
}

const formatDate = (dateString: string) => new Date(dateString).toISOString().split('T')[0];

/**
 * Detail panel of one seller — the right-hand panel on wide screens and the popup body on narrow screens are this
 * same component (FEATURE_2612_11 D3 · D4 · D8 · D14).
 *
 * The parent mounts it with `key={sellerId}`, so choosing another seller mounts a fresh panel.
 * Editing goes through `SellerEditGuard` (one open input area at a time, leave warning).
 */
export function SellerDetailPanel({ sellerId, showPaymentCards, inModal, onSaved, onDeleteClick }: SellerDetailPanelProps) {
  const guard = useSellerEditGuardContext();
  const [seller, setSeller] = useState<Seller | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const sellerUseCase = useMemo(() => new SellerUseCase(new SellerRepositoryImpl()), []);

  // Keeps the current `seller` while re-reading, so the sections below are not remounted.
  const loadSeller = useCallback(async () => {
    try {
      setIsLoading(true);
      setError('');
      const result = await sellerUseCase.getById(sellerId);
      setSeller(result);
    } catch {
      setError('판매자 정보를 찾을 수 없습니다');
    } finally {
      setIsLoading(false);
    }
  }, [sellerId, sellerUseCase]);

  useEffect(() => {
    (async () => {
      await loadSeller();
    })();
  }, [loadSeller]);

  const handleSaveSeller = async (data: CreateSellerRequest, suffixConfig: OptionCheckSuffixConfig): Promise<void> => {
    await sellerUseCase.update(sellerId, data);
    try {
      await sellerUseCase.updateRegistrationNameSuffix(sellerId, {
        enabled: suffixConfig.optionCheckSuffixEnabled,
        suffix: suffixConfig.optionCheckSuffix,
      });
    } catch {
      throw new Error('추가 문구를 저장하지 못했습니다');
    }
    guard.endEdit();
    await loadSeller();
    await onSaved();
  };

  const isEditing = guard.isEditTarget({ kind: 'seller' });

  return (
    <div className={inModal ? undefined : 'bg-white rounded-lg shadow'}>
      {isLoading && seller === null && (
        <div className="p-6 space-y-4">
          {[...Array(3)].map((_, i) => (
            <div key={i}>
              <div className="h-4 bg-gray-200 rounded w-24 animate-pulse mb-2"></div>
              <div className="h-6 bg-gray-200 rounded animate-pulse"></div>
            </div>
          ))}
        </div>
      )}

      {error && seller === null && (
        <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-800">
          {error}
        </div>
      )}

      {seller !== null && (
        <>
          <div className="p-6 space-y-5">
            <p className="text-xs text-gray-500">ID: {seller.id}</p>

            {isEditing ? (
              // eslint-disable-next-line react-hooks/refs -- `editorRef` is a ref callback, not a ref value read during render.
              <div ref={guard.editorRef}>
                {/* eslint-disable-next-line react-hooks/refs -- the guard holds ref callbacks, so the compiler treats it as ref-like; `endEdit` is a plain state setter. */}
                <EditSellerForm seller={seller} onSubmit={handleSaveSeller} onCancel={guard.endEdit} />
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    판매자명
                  </label>
                  <p className="text-sm text-gray-900">{seller.sellerName}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    사업자등록번호
                  </label>
                  <p className="text-sm text-gray-900">{seller.businessRegistration}</p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    등록상품명 추가 문구{' '}
                    <span className="inline-flex rounded-full px-2 py-0.5 text-xs font-medium bg-red-100 text-red-700">
                      쿠팡
                    </span>
                  </label>
                  <p className="text-sm text-gray-900">
                    {seller.optionCheckSuffix && seller.optionCheckSuffix.trim() !== ''
                      ? `추가 문구 "${seller.optionCheckSuffix}"`
                      : '미등록'}
                  </p>
                </div>
              </>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                등록일
              </label>
              <p className="text-sm text-gray-900">{formatDate(seller.createdAt)}</p>
            </div>

            {seller.updatedAt && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  수정일
                </label>
                <p className="text-sm text-gray-900">{formatDate(seller.updatedAt)}</p>
              </div>
            )}

            {!isEditing && (
              <div className="flex gap-2 max-md:flex-wrap">
                <button
                  onClick={() => guard.requestEdit({ kind: 'seller' })}
                  className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 transition-colors text-sm font-medium"
                >
                  수정
                </button>
                <Button onClick={() => onDeleteClick()} variant="danger" className="flex-1">
                  삭제
                </Button>
              </div>
            )}
          </div>

          {/* eslint-disable-next-line react-hooks/refs -- `payerRef` is a ref callback, not a ref value read during render. */}
          <div ref={guard.payerRef} className="border-t border-gray-200 px-6 py-4 empty:hidden">
            <ShippingPayerEditor sellerId={sellerId} />
          </div>

          <SellerChannelSection sellerId={sellerId} sellerName={seller.sellerName} inModal={inModal} />
          {showPaymentCards && <SellerCardSection sellerId={sellerId} sellerName={seller.sellerName} inModal={inModal} />}
        </>
      )}
    </div>
  );
}
