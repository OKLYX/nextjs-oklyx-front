import {
  ALLOCATIONS_TITLE,
  CORRECTIONS_TITLE,
  LOT_USES_TITLE,
  allocationText,
  lotUseText,
  type StockDailyRow,
} from '@/domain/entities/StockLotEntity';
import { formatKstWallClock } from '@/infrastructure/utils/kstWallClock';

/**
 * The corrections (FEATURE_2612_06 D2 · D13), the per-lot pieces (D30 · D37) and what left this lot (D44) of one daily
 * row, in that order; an empty block is not drawn. Used by the opened row of `DailyContainer`, `RowEditModal` and
 * `DateMoveModal`.
 */
export function RowDetails({ row }: { row: StockDailyRow }) {
  return (
    <>
      {row.corrections.length > 0 && (
        <div>
          <p className="text-xs font-medium text-gray-700 mb-1">{CORRECTIONS_TITLE}</p>
          <ul className="space-y-1 text-xs text-gray-600">
            {row.corrections.map((c) => (
              <li key={c.movementId}>
                {`${formatKstWallClock(c.correctedAt)} · ${c.correctedBy ?? '-'} · ${c.quantity > 0 ? '+' : ''}${c.quantity}개`}
                {c.note && ` · ${c.note}`}
              </li>
            ))}
          </ul>
        </div>
      )}
      {row.allocations.length > 0 && (
        <div>
          <p className="text-xs font-medium text-gray-700 mb-1">{ALLOCATIONS_TITLE}</p>
          <ul className="space-y-1 text-xs text-gray-600">
            <li>{allocationText(row)}</li>
          </ul>
        </div>
      )}
      {row.lotUses.length > 0 && (
        <div>
          <p className="text-xs font-medium text-gray-700 mb-1">{LOT_USES_TITLE}</p>
          <ul className="space-y-1 text-xs text-gray-600">
            {row.lotUses.map((use) => (
              <li key={use.movementId}>{lotUseText(use)}</li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}
