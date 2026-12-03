'use client';

import { useState } from 'react';
import { Spinner } from '@/presentation/components/Spinner';
import { Button } from '@/presentation/components/ui/Button';
import type { CarrierOption } from '@/application/dto/ShippingLabelDTOs';

interface MarketDirectInvoiceFormProps {
  /** Carrier choices of the real invoice (the order detail already loaded them). */
  carrierOptions: CarrierOption[];
  /** Saves the real invoice; resolves true on success (the form is cleared and closed), false on failure (the input stays). */
  onSubmit: (deliveryCompanyCode: string, invoiceNumber: string) => Promise<boolean>;
}

/**
 * 「실제 송장 등록(업체직송 처리)」 of a Coupang bundle whose representative invoice is 777777777777 (FEATURE_2612_02 D10 · D20).
 *
 * The typed real invoice becomes the representative here; Coupang is not called. The server rejects
 * 777777777777 and the DIRECT carrier — its message is shown by the opener's toast.
 *
 * **File**: src/app/dashboard/orders/components/MarketDirectInvoiceForm.tsx
 * ❌ Used only by OrderDetailSummary (its 「송장」 section, when the opener passes onRegisterMarketDirect) — the opener decides whether it shows.
 */
export function MarketDirectInvoiceForm({ carrierOptions, onSubmit }: MarketDirectInvoiceFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [carrierCode, setCarrierCode] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async () => {
    try {
      setIsSaving(true);
      if (await onSubmit(carrierCode, invoiceNumber.trim())) {
        setInvoiceNumber('');
        setCarrierCode('');
        setIsOpen(false);
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button variant="secondary" onClick={() => setIsOpen((open) => !open)}>
        실제 송장 등록(업체직송 처리)
      </Button>
      {isOpen && (
        <div className="space-y-2">
          <p className="text-xs text-gray-500">
            쿠팡에는 보내지 않습니다. 입력한 실제 송장이 대표 송장이 됩니다.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={carrierCode}
              onChange={(e) => setCarrierCode(e.target.value)}
              disabled={isSaving}
              className="max-w-full px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
            >
              <option value="">택배사 선택</option>
              {carrierOptions.map((option) => (
                <option key={option.deliveryCompanyCode} value={option.deliveryCompanyCode}>
                  {option.carrierName}
                </option>
              ))}
            </select>
            <input
              type="text"
              maxLength={50}
              placeholder="실제 송장번호"
              value={invoiceNumber}
              onChange={(e) => setInvoiceNumber(e.target.value)}
              disabled={isSaving}
              className="w-56 max-w-full px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
            />
            <Button
              size="sm"
              onClick={() => void submit()}
              disabled={isSaving || carrierCode === '' || invoiceNumber.trim() === ''}
            >
              {isSaving ? <Spinner label="등록 중..." /> : '등록'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
