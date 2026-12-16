import { formatWonOrUnknown, type SellerDebtEntry, type ShippingDebtBox } from '@/domain/entities/StockLotEntity';

/**
 * 「배송비 대납」 and VAT setting types and the screen texts shared by the carrier · box · seller · shipping-cost · seller-debt screens (FEATURE_2612_10).
 * ❌ Do not rewrite these texts per screen.
 */

/** Tenant-wide VAT switches plus whether any 「배송비 대납」 row exists. */
export interface ShippingCostSetting {
  carrierVat: boolean;
  boxVat: boolean;
  payerDesignated: boolean;
}

export interface ShippingCostSettingRequest {
  carrierVat: boolean;
  boxVat: boolean;
}

/** One 「배송비 대납」 history row. `payerSellerId` null = 「본인 부담」. */
export interface ShippingPayer {
  id: number;
  startMonth: string;
  payerSellerId: number | null;
  payerSellerName: string | null;
}

export interface ShippingPayerRequest {
  startMonth: string;
  payerSellerId: number | null;
}

export function shippingPayerLabel(payer: ShippingPayer): string {
  if (payer.payerSellerId === null) {
    return `${payer.startMonth}부터 · 본인 부담`;
  }
  return `${payer.startMonth}부터 · ${payer.payerSellerName}`;
}

export const SHIPPING_COST_DIFF_NOTICE = '사업자 간 채무의 배송비는 합친 상자를 판매자끼리 나누고 상자비를 더하므로 이 금액과 다를 수 있습니다';

export function shippingCostRuleText(carrierVat: boolean): string {
  return carrierVat
    ? '택배사에 낼 금액은 포장 완료한 송장만 셉니다 (등록 단가 × 1.1, 원 단위 반올림).'
    : '택배사에 낼 금액은 포장 완료한 송장만 셉니다 (등록 단가, 원 단위 반올림).';
}

export const SHIPPING_MONTH_NOTICE = '합친 상자는 판매자끼리 나눠 잡아 택배비 내역과 다를 수 있습니다';

/** The 「배송비」 month line of 「사업자 간 채무」 (FEATURE_2612_10 D10 · D35). A null month or count counts as 0. */
export function shippingMonthLabel(entry: SellerDebtEntry): string {
  const monthNumber = entry.month === null ? 0 : Number(entry.month.slice(5));
  const soloBoxCount = entry.soloBoxCount ?? 0;
  const combinedBoxCount = entry.combinedBoxCount ?? 0;
  const shippingUnknownCount = entry.shippingUnknownCount ?? 0;
  let label = `${entry.fromSellerName} → ${entry.toSellerName} · ${monthNumber}월 배송비 · 상자 ${soloBoxCount}개`;
  if (combinedBoxCount > 0) {
    label += ` · 합친 상자 ${combinedBoxCount}개`;
  }
  if (shippingUnknownCount > 0) {
    label += ` · 택배비 금액 모름 ${shippingUnknownCount}건`;
  }
  return label;
}

/** The seven cells of one per-box line under an opened month line (FEATURE_2612_10 D10 · D28 ①). */
export function shippingBoxCells(box: ShippingDebtBox): string[] {
  return [
    box.packedOn,
    '주문 ' + box.orderNumbers.join(', '),
    box.carrierName ?? '-',
    box.invoiceNumber,
    box.deliveryCharge === null ? '금액 모름' : formatWonOrUnknown(box.deliveryCharge),
    formatWonOrUnknown(box.boxCharge),
    box.sellerCount >= 2 ? '합친 상자 · ' + box.sellerCount + '곳 중 1' : '',
  ];
}
