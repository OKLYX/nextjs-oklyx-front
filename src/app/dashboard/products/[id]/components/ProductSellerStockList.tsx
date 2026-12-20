'use client';

import { useId, useState, type FormEvent } from 'react';
import { REASONS_BY_TYPE, STOCK_REASON_LABELS, type StockReason } from '@/domain/entities/StockEntity';
import { Button } from '@/presentation/components/ui/Button';
import { Input } from '@/presentation/components/ui/Input';
import { isIntStr } from '@/app/dashboard/stock/in-out/components/StockInOutForm';
import type { SellerStockAdjustInput, SellerStockRow } from './sellerStock';

interface ProductSellerStockListProps {
  rows: SellerStockRow[];
  /** The seller whose [조정] form is open; null = none. */
  openSellerId: number | null;
  busy: boolean;
  /** The server's refusal of the last [기록], shown inside the open form as is. */
  error: string | null;
  onToggle: (sellerId: number) => void;
  onSubmit: (sellerId: number, input: SellerStockAdjustInput) => void;
}

/**
 * The seller lines of the product detail 「재고」 card, each with an inline [조정] form (FEATURE_2612_14 D1 · D3 · D14).
 *
 * **File**: src/app/dashboard/products/[id]/components/ProductSellerStockList.tsx
 *
 * **Usage**:
 * ```tsx
 * <ProductSellerStockList
 *   rows={rows}
 *   openSellerId={adjustSellerId}
 *   busy={busy}
 *   error={adjustError}
 *   onToggle={handleAdjustToggle}
 *   onSubmit={(sellerId, input) => void handleAdjust(sellerId, input)}
 * />
 * ```
 *
 * ⚠️ The number shown is the ledger balance; the number typed is the change (+n / −n), not the resulting count.
 * ❌ Do not add a field for the current count.
 */
export function ProductSellerStockList({
  rows,
  openSellerId,
  busy,
  error,
  onToggle,
  onSubmit,
}: ProductSellerStockListProps) {
  return (
    <ul className="space-y-2 text-sm text-gray-900">
      {rows.map((row) => {
        const { sellerId } = row;
        return (
          <li key={sellerId ?? 'undecided'} className="space-y-2">
            <div className="flex items-center gap-3">
              <span>
                {row.sellerName}{' '}
                <span className={row.onHand < 0 ? 'text-red-600' : 'text-gray-900'}>{`${row.onHand}개`}</span>
              </span>
              {sellerId !== null && (
                <Button
                  size="sm"
                  variant="secondary"
                  aria-expanded={openSellerId === row.sellerId}
                  disabled={busy}
                  onClick={() => onToggle(sellerId)}
                >
                  조정
                </Button>
              )}
            </div>
            {sellerId !== null && openSellerId === sellerId && (
              <SellerStockAdjustForm busy={busy} error={error} onSubmit={(input) => onSubmit(sellerId, input)} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** The inline form of one line. The screen checks the number only; a missing reason or memo is refused by the server. */
function SellerStockAdjustForm({
  busy,
  error,
  onSubmit,
}: {
  busy: boolean;
  error: string | null;
  onSubmit: (input: SellerStockAdjustInput) => void;
}) {
  const reasonFieldId = useId();
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState<StockReason | ''>('');
  const [reasonNote, setReasonNote] = useState('');
  const [quantityError, setQuantityError] = useState<string | undefined>(undefined);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!isIntStr(quantity)) {
      setQuantityError('정수만 입력 가능합니다.');
      return;
    }
    if (Number(quantity) === 0) {
      setQuantityError('0은 입력할 수 없습니다.');
      return;
    }
    setQuantityError(undefined);
    onSubmit({
      quantity: Number(quantity),
      reason,
      reasonNote: reason === 'ETC' ? reasonNote.trim() : '',
    });
  };

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-3">
      <div className="flex flex-wrap items-start gap-3">
        <Input
          size="sm"
          type="number"
          label="수량 (음수 허용)"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          error={quantityError}
          autoFocus
        />
        <div>
          <label htmlFor={reasonFieldId} className="mb-1 block text-sm font-medium text-gray-700">
            사유
          </label>
          <select
            id={reasonFieldId}
            value={reason}
            onChange={(e) => setReason(e.target.value as StockReason | '')}
            className="rounded border border-gray-300 bg-white px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">선택</option>
            {REASONS_BY_TYPE.ADJUST.map((value) => (
              <option key={value} value={value}>
                {STOCK_REASON_LABELS[value]}
              </option>
            ))}
          </select>
        </div>
        {reason === 'ETC' && (
          <Input
            size="sm"
            label="메모"
            placeholder="기타 사유 설명"
            value={reasonNote}
            onChange={(e) => setReasonNote(e.target.value)}
          />
        )}
      </div>
      <Button type="submit" size="sm" isLoading={busy} loadingText="기록 중...">
        기록
      </Button>
      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    </form>
  );
}
