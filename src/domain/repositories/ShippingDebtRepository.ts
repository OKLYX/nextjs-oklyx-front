import type {
  ShippingCostSetting,
  ShippingCostSettingRequest,
  ShippingPayer,
  ShippingPayerRequest,
} from '@/domain/entities/ShippingDebtEntity';

export interface ShippingDebtRepository {
  getSettings(): Promise<ShippingCostSetting>;
  updateSettings(request: ShippingCostSettingRequest): Promise<ShippingCostSetting>;
  getPayers(sellerId: number): Promise<ShippingPayer[]>;
  savePayer(sellerId: number, request: ShippingPayerRequest): Promise<ShippingPayer[]>;
  deletePayer(sellerId: number, payerId: number): Promise<ShippingPayer[]>;
}
