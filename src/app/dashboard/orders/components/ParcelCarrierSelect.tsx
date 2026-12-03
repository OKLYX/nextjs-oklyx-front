'use client';

import { useState } from 'react';
import { Button } from '@/presentation/components/ui/Button';
import { useCarrierOptions } from '@/presentation/hooks/useCarrierOptions';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { toast } from '@/infrastructure/stores/toastStore';
import type { OrderUseCase } from '@/application/usecases/OrderUseCase';

interface ParcelCarrierSelectProps {
  /** Market of the order — the source of the carrier list (useCarrierOptions) */
  platform: string | null;
  /** The parcel's current carrier code, null = 「택배사 모름」 */
  value: string | null;
  disabled: boolean;
  /** Saves the picked code (null = 「택배사 모름」); resolves true on success, false on failure */
  onSubmit: (carrierCode: string | null) => Promise<boolean>;
}

/**
 * Carrier picker of a parcel whose carrier is 「택배사 모름」 or was picked by hand (FEATURE_2612_01 D10 · D12 · D17).
 *
 * The first option 「택배사 모름」 clears the carrier; the rest are the order market's registered carriers,
 * labeled `name (code)` in the server's order. [택배사 지정] stays disabled until the pick differs from `value`.
 * Saving is the caller's job (`onSubmit`) — use `saveParcelCarrier` below for the call and its toasts.
 *
 * **File**: src/app/dashboard/orders/components/ParcelCarrierSelect.tsx
 * **Used by**: `OrderDetailSummary` (the order detail 「택배사」 row) · `UnknownAmountPanel`
 * (the 「금액 모름」 list of the shipping cost details screen, FEATURE_2612_01 04)
 *
 * **Examples**:
 * ```tsx
 * // Order detail — one parcel
 * <ParcelCarrierSelect key={parcel.parcelId} platform={detail.platform} value={parcel.carrierCode}
 *   disabled={false} onSubmit={(code) => onPickCarrier(parcel, code)} />
 *
 * // List — the checked rows; sharedCode = their carrierCode when all the same, otherwise null
 * <ParcelCarrierSelect key={parcelIds.join(',')} platform={platform} value={sharedCode}
 *   disabled={parcelIds.length === 0} onSubmit={(code) => saveParcelCarrier(orderUseCase, parcelIds, code)} />
 * ```
 *
 * ⚠️ Mount with key={parcelId} — picked starts from value once.
 * ⚠️ Options = registered carriers of the order's market only (useCarrierOptions).
 * ❌ Do not show it when carrierPickable is false — the server refuses (400).
 */
export function ParcelCarrierSelect({ platform, value, disabled, onSubmit }: ParcelCarrierSelectProps) {
  const { carriers, loading, failed } = useCarrierOptions(platform ?? undefined);
  const registeredCarriers = carriers.filter((option) => option.registered);
  const [picked, setPicked] = useState(value ?? '');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    try {
      setSaving(true);
      await onSubmit(picked === '' ? null : picked);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <select
          value={loading ? '' : picked}
          onChange={(e) => setPicked(e.target.value)}
          disabled={loading || disabled || saving}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          {loading ? (
            <option value="">택배사를 불러오는 중…</option>
          ) : (
            <>
              <option value="">택배사 모름</option>
              {registeredCarriers.map((option) => (
                <option key={option.deliveryCompanyCode} value={option.deliveryCompanyCode}>
                  {option.carrierName} ({option.deliveryCompanyCode})
                </option>
              ))}
            </>
          )}
        </select>
        <Button
          size="sm"
          isLoading={saving}
          disabled={disabled || loading || picked === (value ?? '')}
          onClick={() => void submit()}
        >
          택배사 지정
        </Button>
      </div>
      {failed ? (
        <p className="mt-1 text-xs text-gray-500">택배사 목록을 불러오지 못했습니다.</p>
      ) : (
        !loading && registeredCarriers.length === 0 && (
          <p className="mt-1 text-xs text-gray-500">택배사 관리에 이 마켓 코드가 등록된 택배사가 없습니다.</p>
        )
      )}
    </div>
  );
}

/** Saves a carrier picked by hand on parcels and tells the result by toast — the one place of these toasts (FEATURE_2612_01 R1 · R12). */
export async function saveParcelCarrier(
  orderUseCase: OrderUseCase,
  parcelIds: number[],
  carrierCode: string | null,
): Promise<boolean> {
  try {
    await orderUseCase.assignParcelCarrier(parcelIds, carrierCode);
    toast.success('택배사를 지정했습니다.');
    return true;
  } catch (err) {
    toast.error(extractErrorMessage(err, '택배사를 지정하지 못했습니다.'));
    return false;
  }
}
