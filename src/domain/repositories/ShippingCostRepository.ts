import type {
  ShippingCostByChannel,
  ShippingCostDateParams,
  ShippingCostDateRow,
  ShippingCostUnknownParams,
  ShippingCostUnknownRow,
} from '@/domain/entities/ShippingCostEntity';

/** 「택배비 내역」 API (FEATURE_2611_35) — `/api/admin/shipping-costs/**`, ADMIN only. */
export interface ShippingCostRepository {
  /** ⑦ Per seller and channel over the period. */
  getByChannel(from: string, to: string): Promise<ShippingCostByChannel>;
  /** ⑧ Per day or month over the period, optionally narrowed to a seller or a channel. */
  getByDate(params: ShippingCostDateParams): Promise<ShippingCostDateRow[]>;
  /** ② The 「금액 모름」 parcels of the range (FEATURE_2612_01 D1 · D2). */
  getUnknownAmounts(params: ShippingCostUnknownParams): Promise<ShippingCostUnknownRow[]>;
}
