'use client';

import type { MasterProductResponse, MasterStockResult } from '@/domain/entities/MasterProductEntity';
import {
  STOCK_MODE_LONG_LABEL,
  componentStockModeLabel,
  componentStockText,
  shortageLabel,
} from '../../masterStock';
import { MasterStockResultList } from '../../components/MasterStockResultList';

interface MasterStockPanelProps {
  master: MasterProductResponse;
  results: MasterStockResult[] | null;
  onCloseResults: () => void;
}

/**
 * Stock panel of the master detail (FEATURE_2612_03 · 2612_13).
 *
 * **Purpose**: shows each component's stock mode (「실제 재고 · 판매자 통합」 · 「실제 재고 · 판매자별」 · 「상시 입고」), its actual stock and shortage. The turn-on button sits in the detail header (FEATURE_2612_12 / D12 · D13); its result shows here.
 * **File**: src/app/dashboard/master-products/[id]/components/MasterStockPanel.tsx
 *
 * **Usage**:
 * ```tsx
 * {master && <MasterStockPanel master={master} results={actualStockResults} onCloseResults={() => setActualStockResults(null)} />}
 * ```
 *
 * ⚠️ No checkbox and no number input — the header picks products to turn on, the stock ledger fixes numbers, the product screen turns them off (D35 · D39).
 * ❌ Do not add a master-level stock mode switch (D35).
 */
export function MasterStockPanel({ master, results, onCloseResults }: MasterStockPanelProps) {
  const hasActual = master.components.some((c) => c.actualStock);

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

      {results && <MasterStockResultList results={results} onClose={onCloseResults} />}
    </div>
  );
}
