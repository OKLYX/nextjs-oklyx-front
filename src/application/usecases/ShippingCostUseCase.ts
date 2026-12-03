import type { ShippingCostRepository } from '@/domain/repositories/ShippingCostRepository';
import type {
  ShippingCostByChannel,
  ShippingCostDateParams,
  ShippingCostDateRow,
  ShippingCostUnknownParams,
  ShippingCostUnknownRow,
} from '@/domain/entities/ShippingCostEntity';

/** 「정산관리 > 택배비 내역」 use case (FEATURE_2611_35). */
export class ShippingCostUseCase {
  constructor(private readonly repository: ShippingCostRepository) {}

  async byChannel(from: string, to: string): Promise<ShippingCostByChannel> {
    return this.repository.getByChannel(from, to);
  }

  async byDate(params: ShippingCostDateParams): Promise<ShippingCostDateRow[]> {
    return this.repository.getByDate(params);
  }

  async unknownAmounts(params: ShippingCostUnknownParams): Promise<ShippingCostUnknownRow[]> {
    return this.repository.getUnknownAmounts(params);
  }
}
