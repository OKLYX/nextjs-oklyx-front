'use client';

import { useState, useEffect } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import type { CreateCarrierRateRequest } from '@/application/dto/CreateCarrierRateRequest';
import type { UpdateCarrierRateRequest } from '@/application/dto/UpdateCarrierRateRequest';
import type { Carrier } from '@/domain/entities/CarrierEntity';
import { Button } from '@/presentation/components/ui/Button';

const carrierRateSchema = z.object({
  carrierId: z.string().min(1, '택배사를 선택하세요'),
  type: z.string().min(1, '타입을 입력하세요').max(50, '50자 이내'),
  cost: z.string().refine((val) => !Number.isNaN(parseFloat(val)) && parseFloat(val) > 0, '비용은 양수여야 합니다'),
  effectiveDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD 형식')
    .or(z.literal('')),
  isDefault: z.boolean(),
  wholeMonth: z.boolean(),
});

type CarrierRateFormData = z.infer<typeof carrierRateSchema>;

// Local calendar date as YYYY-MM-DD. `toISOString()` is UTC and would show
// yesterday in Korea before 09:00.
const todayLocal = () => new Date().toLocaleDateString('sv-SE');

interface CarrierRateFormProps {
  isLoading: boolean;
  isDeletingCarrier?: boolean;
  carriers: Carrier[];
  onSubmit: (data: CreateCarrierRateRequest | UpdateCarrierRateRequest) => Promise<void>;
  onCancel: () => void;
  onOpenDeleteConfirm?: () => void;
  initialData?: Partial<CarrierRateFormData>;
  submitButtonLabel?: string;
  submitLoadingLabel?: string;
}

export function CarrierRateForm({
  isLoading,
  isDeletingCarrier = false,
  carriers,
  onSubmit,
  onCancel,
  onOpenDeleteConfirm,
  initialData,
  submitButtonLabel = '추가',
  submitLoadingLabel = '추가 중...',
}: CarrierRateFormProps) {
  const [requestError, setRequestError] = useState('');

  const currentCarrierId = initialData?.carrierId;
  const selectableCarriers = carriers.filter((c) => c.isActive);
  if (
    currentCarrierId &&
    !selectableCarriers.some((c) => String(c.id) === currentCarrierId)
  ) {
    const current = carriers.find((c) => String(c.id) === currentCarrierId);
    if (current) {
      selectableCarriers.push(current);
    }
  }
  const noCarriers = selectableCarriers.length === 0;

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors, isValid, isValidating, isSubmitting },
  } = useForm<CarrierRateFormData>({
    resolver: zodResolver(carrierRateSchema),
    mode: 'onChange',
    defaultValues: {
      carrierId: initialData?.carrierId ?? '',
      type: initialData?.type ?? '',
      cost: initialData?.cost ?? '',
      // Create prefills today; edit keeps the stored date so a past rate
      // does not get its start date pushed forward.
      effectiveDate: initialData?.effectiveDate ?? todayLocal(),
      isDefault: initialData?.isDefault ?? false,
      wholeMonth: initialData?.wholeMonth ?? false,
    },
  });

  useEffect(() => {
    if (initialData) {
      reset({
        carrierId: initialData.carrierId ?? '',
        type: initialData.type ?? '',
        cost: initialData.cost ?? '',
        effectiveDate: initialData.effectiveDate ?? '',
        isDefault: initialData.isDefault ?? false,
        wholeMonth: initialData.wholeMonth ?? false,
      });
    }
  }, [initialData, reset]);

  const onFormSubmit = handleSubmit(async (formData) => {
    setRequestError('');
    try {
      const { effectiveDate, ...rest } = formData;
      await onSubmit({
        ...rest,
        carrierId: parseInt(formData.carrierId, 10),
        cost: parseFloat(formData.cost),
        // Omit the key when cleared: the server fills today on create and keeps
        // the existing date on update. An empty string would fail LocalDate parsing.
        ...(effectiveDate ? { effectiveDate } : {}),
      });
      reset();
    } catch {
      const action = submitButtonLabel === '추가' ? '추가' : '수정';
      setRequestError(`택배비를 ${action}할 수 없습니다. 다시 시도해주세요.`);
    }
  });

  const handleCancel = () => {
    reset();
    onCancel();
  };

  return (
    <form onSubmit={onFormSubmit} className="space-y-4">
      {requestError && (
        <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
          {requestError}
        </div>
      )}

      <div>
        <label htmlFor="carrierId" className="block text-sm font-medium mb-1">
          배송사 *
        </label>
        {noCarriers ? (
          <p className="text-sm text-red-600">
            등록된 택배사가 없습니다. 먼저 택배사를 등록하세요.
          </p>
        ) : (
          <Controller
            name="carrierId"
            control={control}
            render={({ field }) => (
              <>
                <select
                  {...field}
                  id="carrierId"
                  disabled={isLoading}
                  className="w-full px-3 py-2 border rounded-md"
                >
                  <option value="">택배사 선택</option>
                  {selectableCarriers.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {errors.carrierId && (
                  <p className="mt-1 text-sm text-red-600">{errors.carrierId.message}</p>
                )}
              </>
            )}
          />
        )}
      </div>

      <div>
        <label htmlFor="type" className="block text-sm font-medium mb-1">
          타입 *
        </label>
        <Controller
          name="type"
          control={control}
          render={({ field }) => (
            <>
              <input
                {...field}
                id="type"
                type="text"
                maxLength={50}
                disabled={isLoading}
                className="w-full px-3 py-2 border rounded-md"
              />
              {errors.type && (
                <p className="mt-1 text-sm text-red-600">{errors.type.message}</p>
              )}
            </>
          )}
        />
      </div>

      <div>
        <label htmlFor="cost" className="block text-sm font-medium mb-1">
          비용 *
        </label>
        <Controller
          name="cost"
          control={control}
          render={({ field }) => (
            <>
              <input
                {...field}
                id="cost"
                type="number"
                step="0.01"
                disabled={isLoading}
                className="w-full px-3 py-2 border rounded-md"
              />
              {errors.cost && (
                <p className="mt-1 text-sm text-red-600">{errors.cost.message}</p>
              )}
            </>
          )}
        />
      </div>

      <div>
        <label htmlFor="effectiveDate" className="block text-sm font-medium mb-1">
          가격 적용
        </label>
        <Controller
          name="effectiveDate"
          control={control}
          render={({ field }) => (
            <>
              <input
                {...field}
                id="effectiveDate"
                type="date"
                value={field.value || ''}
                disabled={isLoading}
                className="w-full px-3 py-2 border rounded-md"
              />
              {errors.effectiveDate && (
                <p className="mt-1 text-sm text-red-600">{errors.effectiveDate.message}</p>
              )}
            </>
          )}
        />
      </div>

      <div className="flex items-center">
        <Controller
          name="wholeMonth"
          control={control}
          render={({ field: { value, onChange } }) => (
            <label className="flex items-center gap-2">
              <input
                id="wholeMonth"
                type="checkbox"
                checked={value || false}
                onChange={(e) => onChange(e.target.checked)}
                disabled={isLoading}
                className="w-4 h-4"
              />
              <span className="text-sm font-medium">그 달 전체에 적용</span>
            </label>
          )}
        />
      </div>

      <div className="flex items-center">
        <Controller
          name="isDefault"
          control={control}
          render={({ field: { value, onChange } }) => (
            <label className="flex items-center gap-2">
              <input
                id="isDefault"
                type="checkbox"
                checked={value || false}
                onChange={(e) => onChange(e.target.checked)}
                disabled={isLoading}
                className="w-4 h-4"
              />
              <span className="text-sm font-medium">기본값으로 설정</span>
            </label>
          )}
        />
      </div>

      <div className="flex justify-between gap-3 pt-4 border-t max-md:flex-wrap">
        {onOpenDeleteConfirm && (
          <Button
            type="button"
            onClick={onOpenDeleteConfirm}
            disabled={isLoading || isDeletingCarrier}
            variant="danger"
          >
            삭제
          </Button>
        )}
        <div className="flex gap-3 ml-auto max-md:flex-wrap">
          <button
            type="button"
            onClick={handleCancel}
            disabled={isLoading || isDeletingCarrier || isSubmitting}
            className="px-4 py-2 text-sm font-medium border rounded-md hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={isLoading || isDeletingCarrier || noCarriers || !isValid || isValidating || isSubmitting}
            className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? submitLoadingLabel : submitButtonLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
