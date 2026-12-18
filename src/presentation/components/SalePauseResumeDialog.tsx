'use client';

import { useMemo, useState } from 'react';
import { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import { MasterProductRepositoryImpl } from '@/infrastructure/repositories/MasterProductRepositoryImpl';
import { useSalePauseStore } from '@/infrastructure/stores/salePauseStore';
import { toast } from '@/infrastructure/stores/toastStore';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { pausedOptionsQuestion } from '@/app/dashboard/master-products/masterStock';
import { Button } from '@/presentation/components/ui/Button';
import { Modal } from '@/presentation/components/ui/Modal';

/**
 * The 「다시 팔기」 window after a human save raised a product stock (FEATURE_2612_13 / D66 · R7).
 * File: src/presentation/components/SalePauseResumeDialog.tsx
 *
 * **Required rules**
 * - Mounted **once**, in `dashboard/layout.tsx` (no props). Screens do not mount it — `axiosInstance` fills
 *   `salePauseStore` from `pausedOptions` of a success response.
 * - Nothing is drawn while the list is empty.
 *
 * **Behaviour**
 * - Body = `pausedOptionsQuestion(pausedOptions)`. [다시 팔기] clears those pauses (E14) and closes; a failure
 *   stays open with a toast. [그대로 두기] · ✕ close without a call.
 *
 * ❌ Do not draw a hand-made overlay — the window is a `ui/Modal`.
 */
export function SalePauseResumeDialog() {
  const useCase = useMemo(() => new MasterProductUseCase(new MasterProductRepositoryImpl()), []);
  const pausedOptions = useSalePauseStore((s) => s.pausedOptions);
  const clear = useSalePauseStore((s) => s.clear);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (pausedOptions.length === 0) return null;

  const resume = async () => {
    setIsSubmitting(true);
    try {
      await useCase.clearSalePauses(pausedOptions.map((o) => o.listingOptionId));
      clear();
    } catch (e) {
      toast.error(extractErrorMessage(e, '저장에 실패했습니다.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={clear}
      title="다시 팔기"
      disableClose={isSubmitting}
      footer={
        <>
          <Button variant="secondary" onClick={clear} disabled={isSubmitting}>
            그대로 두기
          </Button>
          <Button onClick={() => void resume()} disabled={isSubmitting}>
            다시 팔기
          </Button>
        </>
      }
    >
      <p className="text-sm text-gray-700">{pausedOptionsQuestion(pausedOptions)}</p>
    </Modal>
  );
}
