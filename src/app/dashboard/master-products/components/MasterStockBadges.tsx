'use client';

import type { MasterStockMode, MasterStockState } from '@/domain/entities/MasterProductEntity';
import { shortageLabel, STOCK_MODE_LABEL, STOCK_STATE_LABEL } from '../masterStock';

interface MasterStockBadgesProps {
  stockMode: MasterStockMode;
  stockState: MasterStockState | null;
  shortageUnits: number;
}

/**
 * Stock badges of one master (FEATURE_2612_03): mode, state (sold out · partly sold out · stopped) and the shortage count, in that order.
 *
 * **Purpose**: list and detail both use this — the table row, the narrow-screen card and the detail header.
 * **File**: src/app/dashboard/master-products/components/MasterStockBadges.tsx
 *
 * **Usage**:
 * ```tsx
 * <MasterStockBadges stockMode={m.stockMode} stockState={m.stockState} shortageUnits={m.shortageUnits} />
 * ```
 *
 * ⚠️ The state is the one the server computes from the stored column and the channels (FEATURE_2612_16 / D9);
 * texts come from masterStock.ts.
 * ❌ Do not draw the same badges by hand in a screen.
 */
export function MasterStockBadges({ stockMode, stockState, shortageUnits }: MasterStockBadgesProps) {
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
      {stockState === 'SOLD_OUT' && (
        <span className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">{STOCK_STATE_LABEL.SOLD_OUT}</span>
      )}
      {stockState === 'STOPPED' && (
        <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[11px] font-medium text-gray-800">{STOCK_STATE_LABEL.STOPPED}</span>
      )}
      {stockState === 'PARTIAL' && (
        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">{STOCK_STATE_LABEL.PARTIAL}</span>
      )}
      {shortage !== null && (
        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[11px] font-medium text-red-800">{shortage}</span>
      )}
    </span>
  );
}
