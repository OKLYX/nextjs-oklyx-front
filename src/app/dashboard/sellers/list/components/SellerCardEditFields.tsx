'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { SellerCard } from '@/domain/entities/SellerCardEntity';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { Button } from '@/presentation/components/ui/Button';
import { Input } from '@/presentation/components/ui/Input';
import { sellerCardSchema, type SellerCardFormData } from './SellerCardModal';
import { useSellerEditGuardContext } from './SellerEditGuard';

export interface SellerCardEditFieldsProps {
  card: SellerCard;
  onSubmit: (data: SellerCardFormData) => Promise<void>;
  onCancel: () => void;
}

/**
 * In-row edit of one payment card (alias and masked number) in the seller detail panel (FEATURE_2612_11 D10 · R7).
 *
 * Same rule as `SellerCardModal` (`sellerCardSchema`); the server rejection text shows in the red strip and the row
 * stays open. The inputs register with `SellerEditGuard`.
 */
export function SellerCardEditFields({ card, onSubmit, onCancel }: SellerCardEditFieldsProps) {
  const [submitError, setSubmitError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<SellerCardFormData>({
    resolver: zodResolver(sellerCardSchema),
    defaultValues: { alias: card.alias, maskedNumber: card.maskedNumber },
  });
  const guard = useSellerEditGuardContext();

  const submit = async (data: SellerCardFormData) => {
    setSubmitError('');
    setIsSubmitting(true);
    try {
      await onSubmit(data);
    } catch (err) {
      setSubmitError(extractErrorMessage(err, '카드를 저장하지 못했습니다.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    // eslint-disable-next-line react-hooks/refs -- `editorRef` is a ref callback, not a ref value read during render.
    <form ref={guard.editorRef} onSubmit={handleSubmit(submit)} className="space-y-2">
      {submitError && (
        <div className="p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">{submitError}</div>
      )}
      <Input size="sm" label="별칭" error={errors.alias?.message} disabled={isSubmitting} {...register('alias')} />
      <Input
        size="sm"
        label="가려진 번호"
        error={errors.maskedNumber?.message}
        hint="영수증에 찍힌 그대로 넣으세요. 예: 1234-56**-****-3456"
        disabled={isSubmitting}
        {...register('maskedNumber')}
      />
      <div className="flex justify-end gap-1">
        <Button size="sm" variant="secondary" type="button" onClick={onCancel} disabled={isSubmitting}>
          취소
        </Button>
        <Button size="sm" type="submit" isLoading={isSubmitting} loadingText="저장 중...">
          저장
        </Button>
      </div>
    </form>
  );
}
