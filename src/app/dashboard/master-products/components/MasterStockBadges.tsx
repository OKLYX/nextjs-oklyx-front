'use client';

import type { MasterOptionResponse, MasterStockMode } from '@/domain/entities/MasterProductEntity';
import { masterSoldOutState, shortageLabel, STOCK_MODE_LABEL } from '../masterStock';

interface MasterStockBadgesProps {
  stockMode: MasterStockMode;
  options: MasterOptionResponse[];
  shortageUnits: number;
}

/**
 * Stock badges of one master (FEATURE_2612_03): mode, sold-out state and the shortage count, in that order.
 *
 * **Purpose**: list and detail both use this — the table row, the narrow-screen card and the detail header.
 * **File**: src/app/dashboard/master-products/components/MasterStockBadges.tsx
 *
 * **Usage**:
 * ```tsx
 * <MasterStockBadges stockMode={m.stockMode} options={m.options} shortageUnits={m.shortageUnits} />
 * ```
 *
 * ⚠️ The texts and the sold-out rule come from `masterStock.ts`.
 * ❌ Do not draw the same badges by hand in a screen.
 */
export function MasterStockBadges({ stockMode, options, shortageUnits }: MasterStockBadgesProps) {
  const soldOut = masterSoldOutState(options);
  const shortage = shortageLabel(shortageUnits);
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span
        className={
          stockMode === 'ACTUAL'
            ? 'rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700'
            : 'rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-700'
        }
      >
        {STOCK_MODE_LABEL[stockMode]}
      </span>
      {soldOut === 'SOLD_OUT' && (
        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">품절</span>
      )}
      {soldOut === 'PARTIAL' && (
        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">일부 품절</span>
      )}
      {shortage !== null && (
        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-medium text-red-800">{shortage}</span>
      )}
    </span>
  );
}
