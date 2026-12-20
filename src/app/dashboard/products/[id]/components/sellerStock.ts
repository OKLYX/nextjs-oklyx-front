import type { Seller } from '@/domain/entities/SellerEntity';
import {
  STOCK_MOVEMENT_TYPE_LABELS,
  type StockBalance,
  type StockMovement,
  type StockReason,
} from '@/domain/entities/StockEntity';
import { UNDECIDED_SELLER_LABEL } from '@/domain/entities/StockLotEntity';

/** One line of the product detail 「재고」 card: a seller's ledger balance of the product. `sellerId` null = 「판매자 미정」. */
export interface SellerStockRow {
  sellerId: number | null;
  sellerName: string;
  onHand: number;
}

/** What the [조정] form hands over: the signed change, not the count after it. */
export interface SellerStockAdjustInput {
  quantity: number;
  reason: StockReason | '';
  reasonNote: string;
}

/**
 * Every seller in the given order (0 without a ledger row), then the 「판매자 미정」 line only when the balances have one
 * (FEATURE_2612_14 D1 · D14). A negative balance stays negative.
 */
export function sellerStockRows(sellers: Seller[], balances: StockBalance[]): SellerStockRow[] {
  const rows: SellerStockRow[] = sellers.map((seller) => ({
    sellerId: seller.id,
    sellerName: seller.sellerName,
    onHand: balances.find((balance) => balance.sellerId === seller.id)?.onHand ?? 0,
  }));
  const undecided = balances.find((balance) => balance.sellerId === null);
  if (undecided) {
    rows.push({ sellerId: null, sellerName: UNDECIDED_SELLER_LABEL, onHand: undecided.onHand });
  }
  return rows;
}

/** 「전체 재고」 — the sum of the lines shown, the 「판매자 미정」 line included (FEATURE_2612_15 D3). */
export function sellerStockTotal(rows: SellerStockRow[]): number {
  return rows.reduce((sum, row) => sum + row.onHand, 0);
}

/** The success line of the product detail [조정]; the intake screen keeps recordedMovementText (FEATURE_2612_15 D4). */
export function adjustAppliedText(movement: StockMovement): string {
  return `${STOCK_MOVEMENT_TYPE_LABELS[movement.movementType]} ${movement.quantity} 반영됨 — ${movement.productName} / ${movement.sellerName}`;
}
