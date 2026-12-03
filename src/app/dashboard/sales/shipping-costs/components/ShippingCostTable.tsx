import { TableCard } from '@/presentation/components/ui/TableCard';
import { formatParcelCount } from '@/domain/entities/PackingSavingsEntity';
import type { ShippingCostCounts, ShippingCostUnknownParams } from '@/domain/entities/ShippingCostEntity';
import { formatKrw } from '@/infrastructure/utils/money';

/** One row of the 「택배비 내역」 table — `total` = 「전체」, `group` = a seller, `item` = a channel or a date. */
export interface ShippingCostTableRow {
  key: string;
  label: string;
  level: 'total' | 'group' | 'item';
  counts: ShippingCostCounts;
  /** What its 「금액 모름」 number counted (FEATURE_2612_01 R8). */
  unknownScope: ShippingCostUnknownParams;
}

const ROW_CLASS: Record<ShippingCostTableRow['level'], string> = {
  total: 'font-semibold bg-gray-50',
  group: 'font-medium',
  item: '',
};

const parcels = (value: number): string => `${formatParcelCount(value)}건`;

/**
 * Presentational table of the 「택배비 내역」 screen (FEATURE_2611_35 D23 · D25). Values are drawn as the server sent them.
 * A non-zero 「금액 모름」 number is a button that opens its parcel list (FEATURE_2612_01 D2).
 */
export function ShippingCostTable({
  rows,
  firstColumn,
  isLoading,
  isEmpty,
  error,
  onOpenUnknown,
}: {
  rows: ShippingCostTableRow[];
  firstColumn: string;
  isLoading: boolean;
  isEmpty: boolean;
  error: string;
  onOpenUnknown: (row: ShippingCostTableRow) => void;
}) {
  return (
    <TableCard
      isLoading={isLoading}
      isEmpty={isEmpty}
      error={error}
      emptyMessage="이 기간에 센 송장이 없습니다."
    >
      <table className="min-w-full divide-y divide-gray-200 text-sm">
        <thead className="bg-gray-100 border-b border-gray-200">
          <tr className="text-gray-700">
            <th className="px-4 py-3 text-left font-medium">{firstColumn}</th>
            <th className="px-4 py-3 text-right font-medium">송장 건수</th>
            <th className="px-4 py-3 text-right font-medium">택배사에 낼 금액(부가세 포함)</th>
            <th className="px-4 py-3 text-right font-medium">금액 모름</th>
            <th className="px-4 py-3 text-right font-medium">포장 작업 안 거친 송장</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200 text-gray-900">
          {rows.map((row) => (
            <tr key={row.key} className={ROW_CLASS[row.level]}>
              <td className={`px-4 py-3 ${row.level === 'item' ? 'pl-8' : ''}`}>{row.label}</td>
              <td className="px-4 py-3 text-right">{parcels(row.counts.packedCount)}</td>
              <td className="px-4 py-3 text-right">{formatKrw(row.counts.amount)}</td>
              <td className="px-4 py-3 text-right">
                {row.counts.unknownAmountCount > 0 ? (
                  <button type="button" onClick={() => onOpenUnknown(row)} className="text-blue-600 hover:underline">
                    {parcels(row.counts.unknownAmountCount)}
                  </button>
                ) : (
                  parcels(row.counts.unknownAmountCount)
                )}
              </td>
              <td className="px-4 py-3 text-right">{parcels(row.counts.unpackedCount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableCard>
  );
}
