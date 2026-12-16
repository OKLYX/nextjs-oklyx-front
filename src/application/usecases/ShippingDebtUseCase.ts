import type {
  ShippingCostSetting,
  ShippingCostSettingRequest,
  ShippingPayer,
  ShippingPayerRequest,
} from '@/domain/entities/ShippingDebtEntity';
import type { ShippingDebtRepository } from '@/domain/repositories/ShippingDebtRepository';

export class ShippingDebtUseCase {
  constructor(private repository: ShippingDebtRepository) {}

  async getSettings(): Promise<ShippingCostSetting> {
    return this.repository.getSettings();
  }

  async updateSettings(request: ShippingCostSettingRequest): Promise<ShippingCostSetting> {
    return this.repository.updateSettings(request);
  }

  async getPayers(sellerId: number): Promise<ShippingPayer[]> {
    return this.repository.getPayers(sellerId);
  }

  async savePayer(sellerId: number, request: ShippingPayerRequest): Promise<ShippingPayer[]> {
    return this.repository.savePayer(sellerId, request);
  }

  async deletePayer(sellerId: number, payerId: number): Promise<ShippingPayer[]> {
    return this.repository.deletePayer(sellerId, payerId);
  }
}
