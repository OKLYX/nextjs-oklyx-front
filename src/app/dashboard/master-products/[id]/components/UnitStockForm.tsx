'use client';

import { useEffect, useState } from 'react';
import { Spinner } from '@/presentation/components/Spinner';
import { NameText } from '@/presentation/components/NameText';
import { Button } from '@/presentation/components/ui/Button';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type { MasterUnitInput, MasterUnitStockLine } from '@/domain/entities/MasterProductEntity';

interface UnitStockFormProps {
  masterId: number;
  useCase: MasterProductUseCase;
  submitLabel: string;
  busy: boolean;
  onSubmit: (units: MasterUnitInput[]) => void;
  onCancel: () => void;
}

const MAX_UNIT_STOCK = 99999;

const isValidUnit = (value: string) => {
  if (value === '') return false;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= MAX_UNIT_STOCK;
};

/**
 * Unit stock input of every component of a master (FEATURE_2612_03).
 *
 * **Purpose**: one number per component product; the caller decides what the numbers are for
 * (unit stock save, switch to 「실제 재고」, release of a sold-out 「실제 재고」 master).
 * **File**: src/app/dashboard/master-products/[id]/components/UnitStockForm.tsx
 *
 * **Usage**:
 * ```tsx
 * <UnitStockForm masterId={id} useCase={masterUseCase} submitLabel={label} busy={busy}
 *   onSubmit={runRelease} onCancel={() => setReleaseUnitsOpen(false)} />
 * ```
 * Inside a popup use `UnitStockDialog` instead (it wraps this form in `Modal`).
 *
 * ⚠️ R14: a field is pre-filled with the intake balance only when stock linking is on and the balance is above 0.
 * ❌ Do not call the save API here — `onSubmit` hands the numbers to the caller.
 */
export function UnitStockForm({ masterId, useCase, submitLabel, busy, onSubmit, onCancel }: UnitStockFormProps) {
  const [lines, setLines] = useState<MasterUnitStockLine[]>([]);
  const [values, setValues] = useState<Record<number, string>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      setIsLoading(true);
      setError('');
      try {
        const res = await useCase.getUnitStocks(masterId);
        if (!alive) return;
        setLines(res.components);
        setValues(
          Object.fromEntries(
            res.components.map((line) => [
              line.productId,
              res.stockLinked && line.balance != null && line.balance > 0 ? String(line.balance) : '',
            ]),
          ),
        );
      } catch {
        if (alive) setError('낱개 재고를 불러오지 못했습니다.');
      } finally {
        if (alive) setIsLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [useCase, masterId]);

  const ready = lines.length > 0 && lines.every((l) => isValidUnit(values[l.productId] ?? ''));

  const handleSubmit = () => {
    onSubmit(lines.map((l) => ({ productId: l.productId, unitStock: Number(values[l.productId]) })));
  };

  return (
    <div className="space-y-3">
      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {isLoading ? (
        <div className="flex min-h-32 items-center justify-center">
          <Spinner size={24} label="불러오는 중..." />
        </div>
      ) : (
        <ul className="max-h-80 space-y-2 overflow-y-auto">
          {lines.map((line) => (
            <li key={line.productId} className="rounded border border-gray-200 px-3 py-2">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <NameText kind="product" name={line.productName ?? `물품 #${line.productId}`} />
                </div>
                <input
                  type="number"
                  min={0}
                  max={MAX_UNIT_STOCK}
                  step={1}
                  className="w-24 rounded border border-gray-300 px-2 py-1 text-sm text-gray-900"
                  value={values[line.productId] ?? ''}
                  onChange={(e) => setValues((prev) => ({ ...prev, [line.productId]: e.target.value }))}
                />
              </div>
              <p className="mt-1 text-[11px] text-gray-500">
                지금 {line.unitStock ?? 0}개{line.balance != null && ` · 입고 잔량 ${line.balance}개`}
              </p>
            </li>
          ))}
        </ul>
      )}

      <div className="flex justify-end gap-2 max-md:flex-wrap">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
        >
          취소
        </button>
        <Button
          type="button"
          onClick={handleSubmit}
          disabled={busy || isLoading || !ready}
          size="sm"
          className="flex items-center gap-1"
        >
          {busy ? <Spinner label="저장 중..." /> : submitLabel}
        </Button>
      </div>
    </div>
  );
}
