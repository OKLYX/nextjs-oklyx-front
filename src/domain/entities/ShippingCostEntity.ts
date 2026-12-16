/**
 * 「정산관리 > 택배비 내역」 entities (FEATURE_2611_35 §3-4).
 *
 * Amounts come from the server as they are — the screen never recomputes them (only `sumShippingCostCounts` adds rows).
 */

/** The four counted values of one row. */
export interface ShippingCostCounts {
  /** Packed parcels, those with an unknown amount included. */
  packedCount: number;
  /** Sum of 「registered rate × (1 + VAT when 「택배비에 부가세 10% 더하기」 is on), rounded to the won」 over packed parcels whose amount is known. */
  amount: number;
  /** Packed parcels whose amount could not be picked (D7). */
  unknownAmountCount: number;
  /** Parcels that did not go through packing (D25). */
  unpackedCount: number;
}

/** One channel (sales channel account) row under a seller. */
export interface ShippingCostChannelRow {
  accountId: number;
  platform: string;
  accountAlias: string | null;
  counts: ShippingCostCounts;
}

/** One seller row and its channels. */
export interface ShippingCostSellerRow {
  sellerId: number;
  sellerName: string;
  counts: ShippingCostCounts;
  channels: ShippingCostChannelRow[];
}

/** Response of `GET /api/admin/shipping-costs/by-channel`. */
export interface ShippingCostByChannel {
  total: ShippingCostCounts;
  sellers: ShippingCostSellerRow[];
}

/** One row of `GET /api/admin/shipping-costs/by-date` — `period` is `yyyy-MM-dd` (DAY) or `yyyy-MM` (MONTH). */
export interface ShippingCostDateRow {
  period: string;
  counts: ShippingCostCounts;
}

export type ShippingCostUnit = 'DAY' | 'MONTH';

export interface ShippingCostDateParams {
  from: string;
  to: string;
  unit: ShippingCostUnit;
  sellerId: number | null;
  accountId: number | null;
}

/** Range of one clicked 「금액 모름」 number (FEATURE_2612_01 R8). */
export interface ShippingCostUnknownParams {
  from: string;
  to: string;
  sellerId: number | null;
  accountId: number | null;
}

/** One row of GET /api/admin/shipping-costs/unknown-amounts (FEATURE_2612_01 §3-4). */
export interface ShippingCostUnknownRow {
  parcelId: number;
  packedDate: string;
  sellerName: string;
  platform: string;
  accountAlias: string | null;
  externalOrderId: string;
  invoiceNumber: string;
  carrierCode: string | null;
  carrierName: string | null;
  reason: string;
  reasonText: string;
  carrierPickable: boolean;
}

/** The day or the month (cut to the period) of a date row — the range its 「금액 모름」 number counted (FEATURE_2612_01 R8). */
export const unknownPeriodRange = (
  period: string,
  unit: ShippingCostUnit,
  from: string,
  to: string
): { from: string; to: string } => {
  if (unit === 'DAY') return { from: period, to: period };
  const [year, month] = period.split('-').map(Number);
  // Day 0 of the next month = the last day of this month (leap years included).
  const lastDay = new Date(year, month, 0).getDate();
  const monthStart = `${period}-01`;
  const monthEnd = `${period}-${String(lastDay).padStart(2, '0')}`;
  return {
    from: monthStart > from ? monthStart : from,
    to: monthEnd < to ? monthEnd : to,
  };
};

/** Adds the four values of the rows — the 「전체」 row of the date view. */
export const sumShippingCostCounts = (rows: ShippingCostCounts[]): ShippingCostCounts =>
  rows.reduce<ShippingCostCounts>(
    (sum, row) => ({
      packedCount: sum.packedCount + row.packedCount,
      amount: sum.amount + row.amount,
      unknownAmountCount: sum.unknownAmountCount + row.unknownAmountCount,
      unpackedCount: sum.unpackedCount + row.unpackedCount,
    }),
    { packedCount: 0, amount: 0, unknownAmountCount: 0, unpackedCount: 0 }
  );
