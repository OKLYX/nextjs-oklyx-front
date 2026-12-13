import type { ReceiptLineRequest } from './PurchaseReceiptDTOs';

/**
 * Request bodies of FEATURE_2610_19 (intake work · cash settlement), FEATURE_2611_01 (seller without a receipt),
 * FEATURE_2611_16 (「매입가 넣기」), FEATURE_2611_17 (the daily row popup) and FEATURE_2611_21 (the day correction).
 */

/** 「입고 작업」 reasons (FEATURE_2611_01 D1): 「매입」 · 「기초재고」. */
export type IntakeReason = 'PURCHASE' | 'OPENING';

/**
 * 「입고 작업」 [입고 저장] (D117 ⑥ · FEATURE_2611_01 D1 · D16): sellerId omitted = 「미정」. An 「기초재고」 line without a
 * seller is refused (D19).
 */
export interface IntakeRequest {
  movedOn: string;
  lines: { productId: number; quantity: number; sellerId?: number; reason: IntakeReason }[];
}

/**
 * 「영수증 없이 판매자 정하기」 (FEATURE_2611_01 D2 · D4): RECEIPT_LATER = a receipt without a photo (added later from the
 * receipt edit) · NO_RECEIPT = 「영수증 없음(발견 재고 등)」. The purchase day is the screen day (D8).
 */
export interface ReceiptlessAssignRequest {
  mode: 'RECEIPT_LATER' | 'NO_RECEIPT';
  sellerId: number;
  lines: ReceiptLineRequest[];
}

/** 「판매자 바꾸기」 (FEATURE_2611_01 D7 · D15): incoming row ids and 「영수증 없음」 share record ids. */
export interface SellerChangeRequest {
  sellerId: number;
  movementIds: number[];
  shareRecordIds: number[];
}

/**
 * 「매입가 넣기」 (FEATURE_2611_16 D2 · D3 · D7 · D12): the JSON part next to the optional photo. A line without
 * totalAmount and unitPrice keeps its amount (D7); send at most one of them. cardId = the new receipt's card (D12) —
 * omitted = 「카드로 알 수 없음」 or no new receipt.
 */
export interface PurchasePriceRequest {
  cardId?: number;
  lines: { recordId: number; totalAmount?: number; unitPrice?: number; reflectToBasePrice: boolean }[];
}

/**
 * The daily row popup's one save (FEATURE_2611_17 D5): the JSON part next to the optional photo. Exactly one of
 * movementId / shareRecordId. sellerId omitted = the seller stays · totalAmount / unitPrice omitted = the price stays
 * (send at most one) · reflectToBasePrice is read for a purchase only · receiptId = a receipt of that day to add the
 * purchase to (D23) · cardId = the card of a new receipt from the photo (omitted = 「카드로 알 수 없음」) · newMovedOn = the
 * row's new day, YYYY-MM-DD (FEATURE_2611_21 D9 — omitted = the day stays; never for a share).
 */
export interface DailyRowEditRequest {
  movementId?: number;
  shareRecordId?: number;
  sellerId?: number;
  totalAmount?: number;
  unitPrice?: number;
  reflectToBasePrice?: boolean;
  receiptId?: number;
  cardId?: number;
  newMovedOn?: string;
  /** The right count of the row, unsigned (FEATURE_2612_06 D9 · D20); omitted = the count stays. */
  correctedQuantity?: number;
  /** The note of that correction (FEATURE_2612_06 D20); read only with `correctedQuantity`. */
  correctionNote?: string;
  /** 「총액 … 지킴」 picked — sent only as true with a changed count and no amount (FEATURE_2612_09 D24); omitted otherwise. */
  keepTotal?: boolean;
}

/**
 * The 「날짜 바꾸기」 window (FEATURE_2611_21 D9): one row and its new day (YYYY-MM-DD) — an order outbound row moves
 * with every row of that order on that day (D4).
 */
export interface DailyDateMoveRequest {
  movementId: number;
  newMovedOn: string;
}

/**
 * The correction of a row without an amount field (FEATURE_2612_06 D3 · D20): the right count (unsigned), an optional
 * note and an optional new day (YYYY-MM-DD).
 */
export interface DailyCorrectRequest {
  movementId: number;
  quantity: number;
  note?: string;
  newMovedOn?: string;
}

/** Ties an older minus adjustment to the lot it fixed (FEATURE_2612_06 D12 · D22). */
export interface DailyAttachRequest {
  movementId: number;
  lotId: number;
}

/**
 * [채우기] of the 「채울까요?」 window and of [입고로 채우기] (FEATURE_2611_22 D3 · D15 · D23 · D32): per lot, the
 * order outbound rows without a lot it fills and how many pieces each (1 or more), in the order they are applied.
 */
export interface StockFillRequest {
  fills: { lotId: number; lines: { movementId: number; quantity: number }[] }[];
}

/** 「돈으로 정리」 (D90 · D99 ①). */
export interface SettlementRequest {
  payerSellerId: number;
  receiverSellerId: number;
  settledOn: string;
  amount: number;
  memo?: string;
}
