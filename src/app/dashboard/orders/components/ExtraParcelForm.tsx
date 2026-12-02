'use client';

import { useState } from 'react';
import { Spinner } from '@/presentation/components/Spinner';
import { Button } from '@/presentation/components/ui/Button';
import { parseInvoiceLines } from '@/domain/entities/OrderEntity';

interface ExtraParcelFormProps {
  /** Saves the invoices; resolves true on success (the text is then cleared), false on failure (the text stays). */
  onSubmit: (invoiceNumbers: string[]) => Promise<boolean>;
}

/**
 * 「나머지 상자 송장 추가」 of the open invoice chip's delivery bundle (FEATURE_2611_35 D14 · D17).
 *
 * One invoice per line — blank lines and surrounding spaces are dropped (R5); no count or format check (D18).
 * The invoices are kept only here, never sent to the marketplace; their carrier = the representative's (D15).
 *
 * **File**: src/app/dashboard/orders/components/ExtraParcelForm.tsx
 * ❌ Used only by `OrderDetailSummary` — the opener decides whether it shows (R17).
 */
export function ExtraParcelForm({ onSubmit }: ExtraParcelFormProps) {
  const [text, setText] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async () => {
    const numbers = parseInvoiceLines(text);
    if (numbers.length === 0) return;
    try {
      setIsSaving(true);
      if (await onSubmit(numbers)) setText('');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-2">
      <h5 className="text-sm font-medium text-gray-700">나머지 상자 송장 추가</h5>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="송장번호를 한 줄에 하나씩 입력하세요"
        disabled={isSaving}
        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm disabled:bg-gray-100"
      />
      <div className="flex justify-end">
        <Button size="sm" onClick={() => void submit()} disabled={isSaving || parseInvoiceLines(text).length === 0}>
          {isSaving ? <Spinner label="추가 중..." /> : '추가'}
        </Button>
      </div>
    </div>
  );
}
