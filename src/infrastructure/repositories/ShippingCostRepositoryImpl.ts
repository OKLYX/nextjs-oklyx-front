import { axiosInstance } from '@/infrastructure/api/axiosInstance';
import type { ShippingCostRepository } from '@/domain/repositories/ShippingCostRepository';
import type {
  ShippingCostByChannel,
  ShippingCostDateParams,
  ShippingCostDateRow,
  ShippingCostUnknownParams,
  ShippingCostUnknownRow,
} from '@/domain/entities/ShippingCostEntity';

/**
 * Calls of `/api/admin/shipping-costs/**` (FEATURE_2611_35).
 *
 * ⚠️ Empty keys are not sent — `sellerId` · `accountId` stay out of the query when null.
 */
export class ShippingCostRepositoryImpl implements ShippingCostRepository {
  private toQuery(params: ShippingCostDateParams): Record<string, string | number> {
    const query: Record<string, string | number> = { unit: params.unit };
    if (params.from) query.from = params.from;
    if (params.to) query.to = params.to;
    if (params.sellerId != null) query.sellerId = params.sellerId;
    if (params.accountId != null) query.accountId = params.accountId;
    return query;
  }

  async getByChannel(from: string, to: string): Promise<ShippingCostByChannel> {
    const query: Record<string, string> = {};
    if (from) query.from = from;
    if (to) query.to = to;
    const response = await axiosInstance.get('/api/admin/shipping-costs/by-channel', { params: query });
    return response.data.data;
  }

  async getByDate(params: ShippingCostDateParams): Promise<ShippingCostDateRow[]> {
    const response = await axiosInstance.get('/api/admin/shipping-costs/by-date', {
      params: this.toQuery(params),
    });
    return response.data.data;
  }

  async getUnknownAmounts(params: ShippingCostUnknownParams): Promise<ShippingCostUnknownRow[]> {
    const query: Record<string, string | number> = {};
    if (params.from) query.from = params.from;
    if (params.to) query.to = params.to;
    if (params.sellerId != null) query.sellerId = params.sellerId;
    if (params.accountId != null) query.accountId = params.accountId;
    const response = await axiosInstance.get('/api/admin/shipping-costs/unknown-amounts', { params: query });
    return response.data.data;
  }
}
