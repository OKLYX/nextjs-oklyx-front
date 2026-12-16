'use client';

import { useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import { toast } from '@/infrastructure/stores/toastStore';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { ShippingDebtUseCase } from '@/application/usecases/ShippingDebtUseCase';
import { ShippingDebtRepositoryImpl } from '@/infrastructure/repositories/ShippingDebtRepositoryImpl';
import type { ShippingCostSetting } from '@/domain/entities/ShippingDebtEntity';

const LABELS: Record<'carrierVat' | 'boxVat', string> = {
  carrierVat: '택배비에 부가세 10% 더하기',
  boxVat: '상자비에 부가세 10% 더하기',
};

/**
 * Tenant-wide VAT switch shown on top of a cost screen (FEATURE_2612_10 D9 · D18 · R17).
 *
 * **Purpose**: one checkbox that reads the shipping-cost setting once on mount and saves right away when toggled.
 * Only the toggled field gets the new value; the other field is sent as currently loaded.
 * **Used on**: top of the 「택배비」 screen (`carrierVat`) and the 「상자비」 screen (`boxVat`).
 * **File**: src/presentation/components/ShippingVatCheckbox.tsx
 *
 * **Examples**:
 * ```tsx
 * <ShippingVatCheckbox field="carrierVat" />
 * <ShippingVatCheckbox field="boxVat" />
 * ```
 *
 * ⚠️ Admin only — renders nothing for other roles.
 * ⚠️ Renders nothing when reading the setting fails (USER gets 403).
 * ⚠️ A failed save keeps the old value (the box flips back) and shows the server message as a toast.
 * ❌ Do not build a separate VAT checkbox per screen — use this component.
 */
export function ShippingVatCheckbox({ field }: { field: 'carrierVat' | 'boxVat' }) {
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';
  const useCase = useMemo(() => new ShippingDebtUseCase(new ShippingDebtRepositoryImpl()), []);
  const [setting, setSetting] = useState<ShippingCostSetting | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await useCase.getSettings();
        if (!cancelled) setSetting(result);
      } catch {
        if (!cancelled) setSetting(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdmin, useCase]);

  if (!isAdmin || !setting) {
    return null;
  }

  const handleChange = async (checked: boolean) => {
    setIsSaving(true);
    try {
      const result = await useCase.updateSettings({
        carrierVat: field === 'carrierVat' ? checked : setting.carrierVat,
        boxVat: field === 'boxVat' ? checked : setting.boxVat,
      });
      setSetting(result);
    } catch (e) {
      toast.error(extractErrorMessage(e, '부가세 설정을 저장하지 못했습니다.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <label className="flex items-center gap-2 text-sm text-gray-700">
      <input
        type="checkbox"
        className="w-4 h-4"
        checked={setting[field]}
        disabled={isSaving}
        onChange={(e) => void handleChange(e.target.checked)}
      />
      {LABELS[field]}
    </label>
  );
}
