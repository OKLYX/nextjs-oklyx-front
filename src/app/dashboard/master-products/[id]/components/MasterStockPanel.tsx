'use client';

import { useState } from 'react';
import { Button } from '@/presentation/components/ui/Button';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type { MasterProductResponse, MasterStockResult } from '@/domain/entities/MasterProductEntity';
import {
  STOCK_MODE_LONG_LABEL,
  componentStockModeLabel,
  componentStockText,
  shortageLabel,
} from '../../masterStock';
import { MasterStockResultList } from '../../components/MasterStockResultList';
import { ActualStockOnDialog } from '../../components/ActualStockOnDialog';

interface MasterStockPanelProps {
  master: MasterProductResponse;
  useCase: MasterProductUseCase;
  onChanged: () => void;
}

/** D28: an ALWAYS_STOCKED master starts with every off product checked; an ACTUAL master with none (D79). */
const initialChecked = (master: MasterProductResponse): number[] =>
  master.stockMode === 'ALWAYS_STOCKED' ? master.components.filter((c) => !c.actualStock).map((c) => c.productId) : [];

/**
 * Stock panel of the master detail (FEATURE_2612_03 · 2612_13).
 *
 * **Purpose**: shows each component's stock mode (「실제 재고 · 판매자 통합」 · 「실제 재고 · 판매자별」 · 「상시 입고」), its actual stock and shortage, and turns checked products on (FEATURE_2612_13 / D79 ①).
 * **File**: src/app/dashboard/master-products/[id]/components/MasterStockPanel.tsx
 *
 * **Usage**:
 * ```tsx
 * {master && <MasterStockPanel master={master} useCase={masterUseCase} onChanged={load} />}
 * ```
 *
 * ⚠️ An actual product has no checkbox and no number input — fixed through the stock ledger, turned off on the product screen (D35 · D39).
 * ❌ Do not add a master-level stock mode switch (D35).
 */
export function MasterStockPanel({ master, useCase, onChanged }: MasterStockPanelProps) {
  const [results, setResults] = useState<MasterStockResult[] | null>(null);
  const [checkedFor, setCheckedFor] = useState(master.id);
  const [checked, setChecked] = useState<number[]>(() => initialChecked(master));
  const [onOpen, setOnOpen] = useState(false);

  // Reset the checks when another master is shown (state adjusted during render).
  if (checkedFor !== master.id) {
    setCheckedFor(master.id);
    setChecked(initialChecked(master));
  }

  const offIds = master.components.filter((c) => !c.actualStock).map((c) => c.productId);
  const checkedIds = checked.filter((id) => offIds.includes(id));
  const hasActual = master.components.some((c) => c.actualStock);

  const toggle = (productId: number, on: boolean) =>
    setChecked((prev) => (on ? [...prev, productId] : prev.filter((id) => id !== productId)));

  return (
    <div className="rounded border border-gray-200 p-3 space-y-2">
      <p className="text-sm text-gray-700">
        재고 관리 방식: <span className="font-semibold">{STOCK_MODE_LONG_LABEL[master.stockMode]}</span>
      </p>

      <ul className="space-y-1">
        {master.components.map((c) => {
          const shortage = shortageLabel(c.shortUnits);
          const stockText = componentStockText(c);
          return (
            <li key={c.productId} className="flex items-center gap-2 text-sm text-gray-700">
              {!c.actualStock && (
                <input
                  type="checkbox"
                  checked={checkedIds.includes(c.productId)}
                  onChange={(e) => toggle(c.productId, e.target.checked)}
                  className="h-4 w-4 accent-blue-600"
                />
              )}
              <span>
                {c.productName} · {componentStockModeLabel(c)}
                {stockText !== null && ` ${stockText}`}
                {shortage !== null && <span className="text-red-700"> · {shortage}</span>}
              </span>
            </li>
          );
        })}
      </ul>

      {hasActual && (
        <div className="text-xs text-gray-500">
          <p>입출고 화면의 조정으로 고칩니다</p>
          <p>끄기는 물품 화면에서</p>
        </div>
      )}

      {results && <MasterStockResultList results={results} onClose={() => setResults(null)} />}

      {offIds.length > 0 && (
        <div className="flex gap-2 max-md:flex-wrap">
          <Button size="sm" variant="secondary" onClick={() => setOnOpen(true)} disabled={checkedIds.length === 0}>
            실제 재고로 관리
          </Button>
        </div>
      )}

      <ActualStockOnDialog
        isOpen={onOpen}
        productIds={checkedIds}
        currentMasterId={master.id}
        useCase={useCase}
        onDone={(res) => {
          setResults(res);
          setOnOpen(false);
          onChanged();
        }}
        onClose={() => setOnOpen(false)}
      />
    </div>
  );
}
