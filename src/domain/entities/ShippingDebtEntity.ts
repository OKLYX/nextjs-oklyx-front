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
