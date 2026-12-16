import { axiosInstance } from '@/infrastructure/api/axiosInstance';
import type {
  ShippingCostSetting,
  ShippingCostSettingRequest,
  ShippingPayer,
  ShippingPayerRequest,
} from '@/domain/entities/ShippingDebtEntity';
import type { ShippingDebtRepository } from '@/domain/repositories/ShippingDebtRepository';

export class ShippingDebtRepositoryImpl implements ShippingDebtRepository {
  async getSettings(): Promise<ShippingCostSetting> {
    const response = await axiosInstance.get('/api/admin/shipping-cost-settings');
    return response.data.data;
  }

  async updateSettings(request: ShippingCostSettingRequest): Promise<ShippingCostSetting> {
    const response = await axiosInstance.put('/api/admin/shipping-cost-settings', request);
    return response.data.data;
  }

  async getPayers(sellerId: number): Promise<ShippingPayer[]> {
    const response = await axiosInstance.get(`/api/admin/seller/${sellerId}/shipping-payers`);
    return response.data.data;
  }

  async savePayer(sellerId: number, request: ShippingPayerRequest): Promise<ShippingPayer[]> {
    const response = await axiosInstance.put(`/api/admin/seller/${sellerId}/shipping-payers`, request);
    return response.data.data;
  }

  async deletePayer(sellerId: number, payerId: number): Promise<ShippingPayer[]> {
    const response = await axiosInstance.delete(`/api/admin/seller/${sellerId}/shipping-payers/${payerId}`);
    return response.data.data;
  }
}
