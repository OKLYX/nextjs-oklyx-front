import type { StockBalance, StockMergedRow, StockMovementType, StockReason } from './StockEntity';
import { STOCK_MOVEMENT_TYPE_LABELS, STOCK_REASON_LABELS } from './StockEntity';
import type { ReceiptSummary } from './PurchaseReceiptEntity';

/**
 * Lots, the daily in/out view and the seller debt screen (FEATURE_2610_19).
 *
 * Mirrors the server views `StockDailyView` · `StockDailyRowView` · `IntakeBarcodeView` · `SellerDebtPairView` ·
 * `SellerDebtEntryView` · `ShippingDebtBoxView`. An amount of `null` is 「미기입」 — never draw it as 0 (D137 · D123).
 */

/** One product of the day a receipt can still be assigned to (D121 ① · D147). */
export interface UnregisteredProduct {
  productId: number;
  productName: string;
  remainingQty: number;
}

/** One ledger row of 「일별 입출고 내역」 (D119 · D123 · D124 · D128 · D130). */
export interface StockDailyRow {
  movementId: number;
  movementType: StockMovementType;
  reason: StockReason | null;
  productId: number;
  productName: string;
  /** The product's representative photo as stored; null = none (FEATURE_2611_02 D8). */
  imageUrl: string | null;
  /** Signed as stored. */
  quantity: number;
  /** The seller of `sellerName`; null when `sellerName` is null (FEATURE_2611_16 D11). */
  sellerId: number | null;
  /** Outbound = the order seller. null on an undecided intake row (its owners are in `owners`). */
  sellerName: string | null;
  /** Undecided intake only: 「{seller}」 — the name only, each seller once (FEATURE_2611_18 D1 · D3). */
  owners: string[];
  /** Undecided intake only: what no receipt took yet. */
  undecidedLeft: number | null;
  orderNumber: string | null;
  /** Outbound only: 「{seller} 재고 사용」 · 「영수증 미등록 재고 사용」. */
  tags: string[];
  /**
   * Purchase-price amount; null = 「미기입」. An undecided intake row = its shares' amounts + what is left × the
   * undecided unit price (FEATURE_2611_16 D8).
   */
  amount: number | null;
  /** A decided incoming row without a receipt — a 「판매자 바꾸기」 target (FEATURE_2611_01 D15). */
  sellerChangeable: boolean;
  /** The purchase record 「매입가 넣기」 retypes (FEATURE_2611_16 D1 · D17); null = not a target. */
  recordId: number | null;
  /** That record's receipt kind; null when `recordId` is null. */
  receiptKind: ReceiptKind | null;
  /** That record's receipt; null = none. */
  receiptId: number | null;
  /** Undecided intake only: every assigned share, each a line of its own (D8). */
  shares: StockDailyShare[];
  /**
   * The unit prices behind `amount`, one per price with its count, first appearance order (FEATURE_2611_17 D1 · D16);
   * null when `amount` is null (「미기입」).
   */
  unitPrices: UnitCount[] | null;
  /** A part of `amount` has a unit price filled from the registered price — show 「미기입」 next to it (D22). */
  priceFromBase: boolean;
  /** An opening-stock or 「기타」 intake row the row popup may price (FEATURE_2611_17 D5 · D17 · FEATURE_2611_22 D38). */
  openingPriceEditable: boolean;
  /** Outgoing rows only: the lot it came from (FEATURE_2611_21 D18 · D22); null = no lot or not an outgoing row. */
  sourceMovementId: number | null;
  /** The day of that lot (YYYY-MM-DD); null with `sourceMovementId`. */
  sourceMovedOn: string | null;
  /** That lot has a value to fix — otherwise 「이 입고는 값을 고칠 수 없습니다.」 (FEATURE_2611_21 D20). */
  sourcePriceEditable: boolean;
  /** The day corrections of this row, newest first (FEATURE_2611_21 D24); empty = never corrected. */
  dateEdits: StockDateEdit[];
  /** An order outbound row without a lot that [입고로 채우기] may fill (FEATURE_2611_22 D3 ② · D11 · D28). */
  fillable: boolean;
  /** The row got its lot later — `filledLaterLabel(sourceMovedOn)` (FEATURE_2611_22 D9). */
  filledLater: boolean;
  /** The count with its corrections merged, signed (FEATURE_2612_06 D2); null = no correction rows. */
  correctedQuantity: number | null;
  /** The correction rows of this row, id ascending (FEATURE_2612_06 D2 · D13); empty = none. */
  corrections: StockCorrection[];
  /** false = an intake on a receipt with its photo, which cannot be corrected (FEATURE_2612_06 D5 · D21). */
  correctable: boolean;
  /** An older minus adjustment that may be attached to the lot it fixed (FEATURE_2612_06 D12 · D22). */
  attachable: boolean;
  /** The empty count of a `fillable` row (FEATURE_2612_06 R12); null elsewhere. */
  emptyQuantity: number | null;
  /** The per-lot pieces of this row, lot day then lot id ascending (FEATURE_2612_06 D30 · D37); empty = none. */
  allocations: StockAllocationPiece[];
  /** What left with this row as its lot, outbound day then id ascending (FEATURE_2612_06 D44 · R21); empty = none. */
  lotUses: StockLotUse[];
  /** The row's amount basis — its purchase record's, else its lot's (FEATURE_2612_09 D21); null = not known. */
  amountBasis: AmountBasis | null;
}

/** One outgoing row that took pieces from a lot (FEATURE_2612_06 D44). */
export interface StockLotUse {
  movementId: number;
  movedOn: string;
  movementType: StockMovementType;
  reason: StockReason | null;
  orderNumber: string | null;
  orderSellerName: string | null;
  quantity: number;
}

/** One correction row of a daily row (FEATURE_2612_06 D2 · D13). `correctedAt` = KST wall clock. */
export interface StockCorrection {
  movementId: number;
  quantity: number;
  correctedBy: string | null;
  correctedAt: string;
  note: string | null;
}

/** One lot piece of a daily row, merged per lot (FEATURE_2612_06 D30 · D37). */
export interface StockAllocationPiece {
  lotId: number;
  lotMovedOn: string;
  quantity: number;
  filledLater: boolean;
}

/** One lot an older adjustment may be attached to (FEATURE_2612_06 D12). */
export interface CorrectionLot {
  lotId: number;
  movedOn: string;
  sellerName: string;
  quantity: number;
}

/** The fixed texts of the correction (FEATURE_2612_06 §3-6). */
export const CORRECTION_NOTE_LABEL = '메모';
export const ATTACH_LOT_LABEL = '고친 입고';
export const CORRECTIONS_TITLE = '정정 내역';
export const ALLOCATIONS_TITLE = '입고별 내역';
export const EXPAND_LABEL = '펼치기';
export const COLLAPSE_LABEL = '접기';
export const PHOTO_RECEIPT_CORRECTION_MESSAGE = '사진 영수증으로 들어온 입고는 정정할 수 없습니다.';
export const PICK_PLACEHOLDER = '고르세요';
export const COUNT_ERROR_MESSAGE = '개수는 0 이상이어야 합니다.';
export const LOT_USES_TITLE = '이 입고에서 나간 것';

/** The fixed texts of the 「개수」 and 「금액」 lines of the row windows (FEATURE_2612_08 D2 · D7). */
export const COUNT_LABEL = '개수';
export const AMOUNT_LABEL = '금액';
export const FIELD_EDIT_LABEL = '수정';
export const FIELD_CANCEL_LABEL = '취소';
export const MEMO_NEEDS_COUNT_MESSAGE = '개수를 바꿔야 메모가 남습니다.';
export const KEEP_BASIS_MESSAGE = '총액과 단가 중 지킬 값을 고르세요.';

/** 「12/1」 of a YYYY-MM-DD day — month and date without a leading zero. */
const shortDay = (day: string) => {
  const [, month, date] = day.split('-');
  return `${Number(month)}/${Number(date)}`;
};

/** The kind of a ledger row: 「{type} · {reason}」, or 「{type}」 without a reason (FEATURE_2612_06 §3-6). */
export function movementKindLabel(movementType: StockMovementType, reason: StockReason | null): string {
  const type = STOCK_MOVEMENT_TYPE_LABELS[movementType] ?? movementType;
  const reasonLabel = reason ? STOCK_REASON_LABELS[reason] ?? reason : '';
  return reasonLabel ? `${type} · ${reasonLabel}` : type;
}

/** One line of 「이 입고에서 나간 것」: day · kind · order number · order seller · count, nulls left out (FEATURE_2612_06 D44). */
export function lotUseText(use: StockLotUse): string {
  return [
    shortDay(use.movedOn),
    movementKindLabel(use.movementType, use.reason),
    use.orderNumber,
    use.orderSellerName,
    `${use.quantity}개`,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');
}

/** One line of an opened history row: day · kind · signed count (FEATURE_2612_06 D49). */
export function mergedRowText(row: StockMergedRow): string {
  return [
    shortDay(row.movedOn),
    movementKindLabel(row.movementType, row.reason),
    `${row.quantity > 0 ? '+' : ''}${row.quantity}개`,
  ].join(' · ');
}

/** The count cell of a daily row: 「19」, or 「19 → 4」 with corrections (FEATURE_2612_06 D2). */
export function dailyQuantityText(row: StockDailyRow): string {
  return row.correctedQuantity === null ? String(row.quantity) : `${row.quantity} → ${row.correctedQuantity}`;
}

/** The count a row window shows and its 「개수」 field starts with — the merged count, unsigned (FEATURE_2612_06 D9 · FEATURE_2612_08 D2). */
export function currentCount(quantity: number, correctedQuantity: number | null): number {
  return Math.abs(correctedQuantity ?? quantity);
}

/** The big count of a row window: 「4개」 (FEATURE_2612_08 D2 · D10). */
export function editCountText(quantity: number, correctedQuantity: number | null): string {
  return `${currentCount(quantity, correctedQuantity)}개`;
}

/** The small grey line under the count of a corrected row: 「19 → 4개」; null without corrections (FEATURE_2612_08 D2). */
export function correctedCountText(row: StockDailyRow): string | null {
  return row.correctedQuantity === null ? null : `${dailyQuantityText(row)}개`;
}

/** 「입고별 내역」: 「12/1 입고 3개 · 새 입고 2개」 (FEATURE_2612_06 D30 · D37). */
export function allocationText(row: StockDailyRow): string {
  return row.allocations
    .map((piece) =>
      piece.lotId === row.movementId
        ? `새 입고 ${piece.quantity}개`
        : `${shortDay(piece.lotMovedOn)} 입고 ${piece.quantity}개`
    )
    .join(' · ');
}

/** One 「고친 입고」 choice: 「12/1 · A상사 · 남은 5개」 (FEATURE_2612_06 D12). */
export function attachLotText(lot: CorrectionLot): string {
  return `${shortDay(lot.movedOn)} · ${lot.sellerName} · 남은 ${lot.quantity}개`;
}

/** The row has something to open with 「펼치기」 (FEATURE_2612_06 D2 · D30 · D44). */
export function hasRowDetails(row: StockDailyRow): boolean {
  return row.corrections.length > 0 || row.allocations.length > 0 || row.lotUses.length > 0;
}

/** One day correction of a daily row (FEATURE_2611_21 D7 · D24). `editedAt` = KST wall clock as stored. */
export interface StockDateEdit {
  editedAt: string;
  /** The login email of the admin; null = written outside a request. */
  editedBy: string | null;
  oldMovedOn: string;
  newMovedOn: string;
}

/** The side a person last typed (FEATURE_2612_09 D19 · D21); null on a row = not known (D15). */
export type AmountBasis = 'TOTAL' | 'UNIT';

/** One unit price of a row and how many pieces carry it (FEATURE_2611_17 D16). */
export interface UnitCount {
  unitPrice: number;
  quantity: number;
}

/** Which receipt a purchase is a line of (FEATURE_2611_16 D8 · D13 · D18). */
export type ReceiptKind = 'NO_RECEIPT' | 'RECEIPT_LATER' | 'RECEIPT';

/** One share of an undecided intake row (FEATURE_2611_16 D8) — always a 「매입가 넣기」 target. */
export interface StockDailyShare {
  recordId: number;
  sellerId: number;
  sellerName: string;
  quantity: number;
  /** The share's total; null = 「미기입」. */
  amount: number | null;
  receiptKind: ReceiptKind;
  receiptId: number | null;
  /** A 「영수증 없음」 share — a 「판매자 바꾸기」 target (FEATURE_2611_01 D15). */
  sellerChangeable: boolean;
  /** The share's unit price; null = 「미기입」 (FEATURE_2611_17 D2). */
  unitPrice: number | null;
  /** The unit price was filled from the registered price — show 「미기입」 (D22). */
  priceFromBase: boolean;
  /** The share record's amount basis (FEATURE_2612_09 D21); null = not known. */
  amountBasis: AmountBasis | null;
}

/** The share-line words (D8): 「영수증 없음」 · 「영수증 나중에」 · 「영수증」. */
export const RECEIPT_KIND_LABELS: Record<ReceiptKind, string> = {
  NO_RECEIPT: '영수증 없음',
  RECEIPT_LATER: '영수증 나중에',
  RECEIPT: '영수증',
};

/** A share line's amount as D8 writes it (「12,000원」), or 「미기입」 for null. */
export function formatShareAmount(amount: number | null): string {
  return amount === null ? '미기입' : `${Math.round(amount).toLocaleString('ko-KR')}원`;
}

/**
 * The share line of the daily table (D8 · FEATURE_2611_17 D2 · D22): 「└ ○○ 3개 · 영수증 없음 · 12,000원 · 단가 4,000원」,
 * then 「 · 미기입」 when the unit price was filled from the registered price.
 */
export function shareLineText(share: StockDailyShare): string {
  const base = `└ ${share.sellerName} ${share.quantity}개 · ${RECEIPT_KIND_LABELS[share.receiptKind]} · ${formatShareAmount(share.amount)} · 단가 ${formatShareAmount(share.unitPrice)}`;
  return share.priceFromBase ? `${base} · ${PRICE_FROM_BASE_LABEL}` : base;
}

/** The mark next to a unit price and amount filled from the registered price (FEATURE_2611_17 D22). */
export const PRICE_FROM_BASE_LABEL = '미기입';

/**
 * The 「단가」 cell (FEATURE_2611_17 D1 · D16): one price 「4,000원」 · several 「4,000원×3 · 5,000원×2」 · null 「미기입」.
 * Each price is written as a share amount (rounded won with thousands separators).
 */
export function unitPriceText(unitPrices: UnitCount[] | null): string {
  if (unitPrices === null || unitPrices.length === 0) return '미기입';
  if (unitPrices.length === 1) return formatShareAmount(unitPrices[0].unitPrice);
  return unitPrices.map((u) => `${formatShareAmount(u.unitPrice)}×${u.quantity}`).join(' · ');
}

/** The mark of a row whose day was corrected (FEATURE_2611_21 D24). */
export const DATE_EDITED_LABEL = '날짜 고침';

/** The fixed texts of the day correction (FEATURE_2611_21 D9 · D13 · D20) — the server sends the same refusals. */
export const RECEIPT_ROW_DATE_MESSAGE = '영수증에 묶인 입고는 날짜를 옮길 수 없습니다.';
export const RECEIPT_SHARE_DATE_MESSAGE = '영수증에 묶인 몫이 있어 날짜를 옮길 수 없습니다.';
export const NO_SOURCE_MESSAGE = '어느 입고에서 나갔는지 기록이 없어 값을 고칠 곳이 없습니다.';
export const SOURCE_FIXED_MESSAGE = '이 입고는 값을 고칠 수 없습니다.';

/** 「11월 3일」 of a YYYY-MM-DD day (FEATURE_2611_21 D9 · D17 · D34 「○월 ○일」). */
export function monthDayText(day: string): string {
  const [, month, date] = day.split('-');
  return `${Number(month)}월 ${Number(date)}일`;
}

/** The notice after a day was moved (FEATURE_2611_21 D9): 「11월 3일로 옮겼습니다.」. */
export function movedMessage(day: string): string {
  return `${monthDayText(day)}로 옮겼습니다.`;
}

/** The button of an outgoing row with a lot (FEATURE_2611_21 D17 · D21): 「11월 3일 입고로 이동」. */
export function goToIntakeLabel(day: string): string {
  return `${monthDayText(day)} 입고로 이동`;
}

/** The mark of a row that got its lot later (FEATURE_2611_22 D9 · D27): 「11월 7일 입고로 나중에 채움」. */
export function filledLaterLabel(day: string): string {
  return `${monthDayText(day)} 입고로 나중에 채움`;
}

/** The fixed texts of filling a row later (FEATURE_2611_22 D27) — the server sends the same refusals. */
export const FILL_BUTTON_LABEL = '입고로 채우기';
export const NO_FILL_LOT_MESSAGE = '채울 수 있는 입고가 없습니다.';

/** The head of the 「채울까요?」 window (D27 · D30): 「입고 기록 없이 나간 출고 2건(5개)이 있습니다. 이 입고로 채울까요?」. */
export function fillWindowHead(rowCount: number, emptyQuantity: number): string {
  return `입고 기록 없이 나간 출고 ${rowCount}건(${emptyQuantity}개)이 있습니다. 이 입고로 채울까요?`;
}

/** A lot's label in both windows (D15 · D19): 「11월 7일 입고 · A상사 · 4개」, an undecided lot 「… · 영수증 미등록 · …」. */
export function fillLotLabel(movedOn: string, sellerName: string | null, quantity: number): string {
  return `${monthDayText(movedOn)} 입고 · ${sellerName ?? '영수증 미등록'} · ${quantity}개`;
}

/** One row of the 「채울까요?」 window (FEATURE_2611_22 D19 · D23); `checkedQuantity` 0 = not checked at first. */
export interface FillRow {
  movementId: number;
  orderNumber: string;
  movedOn: string;
  sellerName: string;
  emptyQuantity: number;
  checkedQuantity: number;
}

/** One saved lot of a window, with every row in D17 order (D32). `sellerName` null = 「영수증 미등록」. */
export interface FillCandidateLot {
  lotId: number;
  movedOn: string;
  sellerName: string | null;
  quantity: number;
  rows: FillRow[];
}

/** One product's 「채울까요?」 window (D30 · D31): N = `rowCount`, M = `emptyQuantity`. */
export interface FillCandidate {
  productId: number;
  productName: string;
  rowCount: number;
  emptyQuantity: number;
  lots: FillCandidateLot[];
}

/** One lot [입고로 채우기] offers (D15). `sellerName` null = 「영수증 미등록」. */
export interface FillLot {
  lotId: number;
  movedOn: string;
  sellerName: string | null;
  quantity: number;
}

/** The column title of the outbound tags (FEATURE_2611_17 D3). */
export const OTHER_STOCK_COLUMN_LABEL = '타출처 재고 사용';

/** The chips of the daily table (FEATURE_2611_17 D4), in screen order. */
export type DailyChip = 'ALL' | 'IN' | 'OUT';
export const DAILY_CHIPS: { key: DailyChip; label: string }[] = [
  { key: 'ALL', label: '전체' },
  { key: 'IN', label: '입고' },
  { key: 'OUT', label: '출고' },
];

/** The two check boxes next to the chips (FEATURE_2611_17 D24 · D29). */
export const UNDECIDED_BOX_LABEL = '판매자 미정 상품';
export const RECEIPT_PENDING_BOX_LABEL = '영수증 미등록 상품';

/** The table message when rows exist but none passes the chip and boxes (FEATURE_2611_17 D28). */
export const NO_MATCH_MESSAGE = '조건에 맞는 줄이 없습니다.';

/** One row of the table with the shares shown under it (FEATURE_2611_17 D11 · D30). */
export interface VisibleDailyRow {
  row: StockDailyRow;
  shares: StockDailyShare[];
}

/** D29: a purchase with a decided seller and no receipt with its photo — 「영수증 없음」 or 「영수증 나중에」. */
const isReceiptPending = (kind: ReceiptKind | null) => kind === 'NO_RECEIPT' || kind === 'RECEIPT_LATER';

/**
 * The rows the table shows (FEATURE_2611_17 D4 · D11 · D24 · D28 · D29 · D30), in record order:
 * - chip 「입고」 = movementType STOCK_IN · 「출고」 = STOCK_OUT · 「전체」 = every row; a share follows its row.
 * - no box on → every row with all its shares.
 * - 「판매자 미정 상품」 on → an undecided intake row with a quantity left, with all its shares.
 * - 「영수증 미등록 상품」 on → a decided purchase row (`recordId`) whose receipt kind is 「영수증 없음」 or 「영수증 나중에」;
 *   and an undecided row with such shares, showing only those shares (all of them when the row is in by the first box).
 * - both on → a row in by either box (D30).
 */
export function visibleDailyRows(
  rows: StockDailyRow[],
  chip: DailyChip,
  undecidedBox: boolean,
  receiptBox: boolean
): VisibleDailyRow[] {
  const result: VisibleDailyRow[] = [];
  for (const row of rows) {
    if (chip === 'IN' && row.movementType !== 'STOCK_IN') continue;
    if (chip === 'OUT' && row.movementType !== 'STOCK_OUT') continue;
    if (!undecidedBox && !receiptBox) {
      result.push({ row, shares: row.shares });
      continue;
    }
    if (undecidedBox && (row.undecidedLeft ?? 0) > 0) {
      result.push({ row, shares: row.shares });
      continue;
    }
    if (!receiptBox) continue;
    const shares = row.shares.filter((share) => isReceiptPending(share.receiptKind));
    if (shares.length > 0) {
      result.push({ row, shares });
    } else if (row.recordId !== null && isReceiptPending(row.receiptKind)) {
      result.push({ row, shares: [] });
    }
  }
  return result;
}

/**
 * What the row popup can change for one row or share (FEATURE_2611_17 D5 · D10 · D12 · D17 ~ D20 · D24):
 * - `sellerEditable` = a 「판매자 바꾸기」 target (row `sellerChangeable` · share `sellerChangeable`).
 * - `price` = PURCHASE (a 「매입가 넣기」 target — total or unit price + 「상품 기준가에 반영」) · OPENING (an
 *   opening-stock or 「기타」 intake row — total or unit price only, D18 · FEATURE_2611_22 D38) · null (no price field).
 * - `receipt` = PICK (「영수증 없음」 purchase — a receipt of that day or a new photo, D6 · D23) · LATER_PHOTO
 *   (「영수증 나중에」 — a photo for that receipt, D19) · FIXED (a receipt with its photo — shown as text, D19) · null
 *   (not a purchase — no receipt field, D20).
 * - `dateField` (FEATURE_2611_21 D9) = EDIT (a row — the 「날짜」 field on top) · LOCKED (a purchase on a receipt with its
 *   photo — the field is off with `RECEIPT_ROW_DATE_MESSAGE`) · null (a share — no day of its own, D13).
 * - `dateEdits` = the row's day corrections (D24); empty for a share.
 */
export interface RowEditTarget {
  movementId: number | null;
  shareRecordId: number | null;
  productName: string;
  quantity: number;
  sellerId: number;
  sellerName: string;
  /** The current total; null = 「미기입」. */
  amount: number | null;
  /** The unit prices behind `amount`; null = 「미기입」 (FEATURE_2612_08 D2 · D6). */
  unitPrices: UnitCount[] | null;
  sellerEditable: boolean;
  price: 'PURCHASE' | 'OPENING' | null;
  receipt: 'PICK' | 'LATER_PHOTO' | 'FIXED' | null;
  receiptId: number | null;
  dateField: 'EDIT' | 'LOCKED' | null;
  dateEdits: StockDateEdit[];
  correctable: boolean;
  correctedQuantity: number | null;
  /** The amount basis the price field opens on and keeps (FEATURE_2612_09 D13 · D21); null = ask 「지킬 값」 (D24). */
  amountBasis: AmountBasis | null;
}

const RECEIPT_FIELD: Record<ReceiptKind, 'PICK' | 'LATER_PHOTO' | 'FIXED'> = {
  NO_RECEIPT: 'PICK',
  RECEIPT_LATER: 'LATER_PHOTO',
  RECEIPT: 'FIXED',
};

/**
 * The popup target of a row, or null when the row has no popup (D12 · D24 — an undecided row has none); a row without
 * one opens the 「날짜 바꾸기」 window instead (FEATURE_2611_21 D9).
 */
export function rowEditTarget(row: StockDailyRow): RowEditTarget | null {
  if (row.undecidedLeft !== null || row.sellerId === null || row.sellerName === null) return null;
  const price = row.recordId !== null ? 'PURCHASE' : row.openingPriceEditable ? 'OPENING' : null;
  if (!row.sellerChangeable && price === null) return null;
  return {
    movementId: row.movementId,
    shareRecordId: null,
    productName: row.productName,
    quantity: row.quantity,
    sellerId: row.sellerId,
    sellerName: row.sellerName,
    amount: row.amount,
    unitPrices: row.unitPrices,
    sellerEditable: row.sellerChangeable,
    price,
    receipt: row.recordId !== null && row.receiptKind !== null ? RECEIPT_FIELD[row.receiptKind] : null,
    receiptId: row.receiptId,
    dateField: row.recordId !== null && row.receiptKind === 'RECEIPT' ? 'LOCKED' : 'EDIT',
    dateEdits: row.dateEdits,
    correctable: row.correctable,
    correctedQuantity: row.correctedQuantity,
    amountBasis: row.amountBasis,
  };
}

/** The popup target of a share of `row` (D10 — every share is a 「매입가 넣기」 target). */
export function shareEditTarget(row: StockDailyRow, share: StockDailyShare): RowEditTarget {
  return {
    movementId: null,
    shareRecordId: share.recordId,
    productName: row.productName,
    quantity: share.quantity,
    sellerId: share.sellerId,
    sellerName: share.sellerName,
    amount: share.amount,
    unitPrices: share.unitPrice === null ? null : [{ unitPrice: share.unitPrice, quantity: share.quantity }],
    sellerEditable: share.sellerChangeable,
    price: 'PURCHASE',
    receipt: RECEIPT_FIELD[share.receiptKind],
    receiptId: share.receiptId,
    dateField: null,
    dateEdits: [],
    correctable: false,
    correctedQuantity: null,
    amountBasis: share.amountBasis,
  };
}

/**
 * The receipts the popup offers (FEATURE_2611_17 D23): that day's receipts with their photo — the given seller's
 * first, then the other sellers', each group in the order received.
 */
export function dayReceiptChoices(receipts: ReceiptSummary[], sellerId: number): ReceiptSummary[] {
  const withPhoto = receipts.filter((r) => r.hasPhoto);
  return [...withPhoto.filter((r) => r.payerSellerId === sellerId), ...withPhoto.filter((r) => r.payerSellerId !== sellerId)];
}

/** One receipt choice (D23): 「{결제 판매자} · {첫 상품} 외 N개 · {카드 별칭 | 카드 없음}」. */
export function receiptChoiceLabel(receipt: ReceiptSummary): string {
  const more = receipt.productCount > 1 ? ` 외 ${receipt.productCount - 1}개` : '';
  return `${receipt.payerSellerName} · ${receipt.firstProductName ?? '상품 없음'}${more} · ${receipt.cardAlias ?? '카드 없음'}`;
}

/** The notice before a receipt of another payer is picked (D23). */
export function sellerSwitchMessage(fromSeller: string, toSeller: string): string {
  return `판매자가 ${fromSeller} → ${toSeller} 로 바뀝니다.`;
}

/** One checked 「매입가 넣기」 target — a decided row's purchase record or a share (FEATURE_2611_16 D7). */
export interface PurchasePriceTarget {
  recordId: number;
  productName: string;
  quantity: number;
  sellerId: number;
  sellerName: string;
  /** 「지금 금액」; null = 「미기입」. */
  amount: number | null;
  receiptKind: ReceiptKind;
  receiptId: number | null;
}

/** The target of a decided row, or null when the row is not one (D1 · D17). */
export function rowPriceTarget(row: StockDailyRow): PurchasePriceTarget | null {
  if (row.recordId === null || row.receiptKind === null || row.sellerId === null || row.sellerName === null) {
    return null;
  }
  return {
    recordId: row.recordId,
    productName: row.productName,
    quantity: row.quantity,
    sellerId: row.sellerId,
    sellerName: row.sellerName,
    amount: row.amount,
    receiptKind: row.receiptKind,
    receiptId: row.receiptId,
  };
}

/** The target of a share of `row` (D8 · D17). */
export function sharePriceTarget(row: StockDailyRow, share: StockDailyShare): PurchasePriceTarget {
  return {
    recordId: share.recordId,
    productName: row.productName,
    quantity: share.quantity,
    sellerId: share.sellerId,
    sellerName: share.sellerName,
    amount: share.amount,
    receiptKind: share.receiptKind,
    receiptId: share.receiptId,
  };
}

/** The save refusal of D11 — a photo with two or more sellers (the server sends the same text). */
export const PHOTO_ONE_SELLER_MESSAGE = '사진을 넣으면 같은 판매자 입고만 묶을 수 있습니다.';

/**
 * What the 「영수증 사진」 field can do for the checked targets (D2 · D11 · D13 · D18), checked in this order:
 * a receipt with its photo among them → BLOCKED (D18) · 「영수증 나중에」 lines only, one receipt → LATER_RECEIPT (D13) ·
 * any other mix with 「영수증 나중에」 lines → BLOCKED (D13) · otherwise NEW_RECEIPT, `sellerId` = the one seller or
 * null for two or more (D11 refuses the save with a photo).
 */
export type PurchasePricePhoto =
  | { kind: 'NEW_RECEIPT'; sellerId: number | null }
  | { kind: 'LATER_RECEIPT'; receiptId: number }
  | { kind: 'BLOCKED'; message: string };

export function purchasePricePhoto(targets: PurchasePriceTarget[]): PurchasePricePhoto {
  if (targets.some((t) => t.receiptKind === 'RECEIPT')) {
    return { kind: 'BLOCKED', message: '사진 있는 영수증 입고가 있어 사진을 올릴 수 없습니다.' };
  }
  const later = targets.filter((t) => t.receiptKind === 'RECEIPT_LATER');
  if (later.length > 0) {
    const receiptIds = new Set(later.map((t) => t.receiptId));
    if (later.length === targets.length && receiptIds.size === 1 && later[0].receiptId !== null) {
      return { kind: 'LATER_RECEIPT', receiptId: later[0].receiptId };
    }
    return { kind: 'BLOCKED', message: '사진은 같은 영수증의 「영수증 나중에」 입고만 체크했을 때 올릴 수 있습니다.' };
  }
  const sellerIds = new Set(targets.map((t) => t.sellerId));
  return { kind: 'NEW_RECEIPT', sellerId: sellerIds.size === 1 ? targets[0].sellerId : null };
}

export interface StockDaily {
  date: string;
  /** 「영수증 미등록 N건」 (D147); 0 = not shown. */
  unregisteredProductCount: number;
  unregistered: UnregisteredProduct[];
  rows: StockDailyRow[];
}

/** 「입고 작업」 barcode lookup (D117 ② ④). */
export interface IntakeBarcode {
  found: boolean;
  productId: number | null;
  productName: string | null;
  price: number | null;
  /** The found product's representative photo as stored; null = none or not found (FEATURE_2611_02 D15). */
  imageUrl: string | null;
}

/** One seller pair of 「사업자 간 채무」 (D51 · D137). sellerA has the smaller id. */
export interface SellerDebtPair {
  sellerAId: number;
  sellerAName: string;
  sellerBId: number;
  sellerBName: string;
  /** Who owes `balance`; null = balance 0 (listed only because of 「미기입」 or 「배송비 금액 모름」). */
  debtorId: number | null;
  balance: number;
  unknownCount: number;
  /** 「배송비 금액 모름」 count (FEATURE_2612_10 R10). */
  shippingUnknownCount: number;
}

export interface ShippingDebtBox {
  parcelId: number;
  packedOn: string;
  orderNumbers: string[];
  carrierName: string | null;
  invoiceNumber: string;
  deliveryCharge: number | null;
  boxCharge: number;
  sellerCount: number;
}

/** One cause line of a pair (D51 · D90 · D141 · D143). */
export interface SellerDebtEntry {
  kind: 'BORROW' | 'SETTLEMENT' | 'SHIPPING';
  /** null on 「배송비」 (SHIPPING) lines. */
  id: number | null;
  date: string;
  fromSellerId: number;
  fromSellerName: string;
  toSellerId: number;
  toSellerName: string;
  orderNumber: string | null;
  productName: string | null;
  quantity: number | null;
  unitPrice: number | null;
  /** null = 「미기입」 (BORROW only). */
  amount: number | null;
  canFillPrice: boolean;
  canEditPrice: boolean;
  memo: string | null;
  cancelled: boolean;
  /** SHIPPING only (FEATURE_2612_10 D10 · D35); null on the other kinds. */
  month: string | null;
  soloBoxCount: number | null;
  combinedBoxCount: number | null;
  shippingUnknownCount: number | null;
  boxes: ShippingDebtBox[] | null;
}

export function sellerDebtKindLabel(kind: SellerDebtEntry['kind']): string {
  if (kind === 'BORROW') {
    return '출고 차용';
  }
  if (kind === 'SETTLEMENT') {
    return '돈 정리';
  }
  return '배송비';
}

/** 「판매자 미정」 seller label — the stock views show this for a seller of `null` (R2 · D116 ②). */
export const UNDECIDED_SELLER_LABEL = '판매자 미정';

/** ₩ amount with thousands separators, or 「미기입」 for null (D137 · D123). */
export function formatWonOrUnknown(amount: number | null): string {
  return amount === null ? '미기입' : `₩${Math.round(amount).toLocaleString('ko-KR')}`;
}

/** The one unit price of a row window, or null (「미기입」) — the rows it opens carry one price (FEATURE_2612_08 D2 · D6). */
export function singleUnitPrice(unitPrices: UnitCount[] | null): number | null {
  return unitPrices !== null && unitPrices.length === 1 ? unitPrices[0].unitPrice : null;
}

/** The amount line of the row window: 「총액 ₩57,000 (단가 ₩3,000)」 (FEATURE_2612_08 D2). */
export function amountLineText(amount: number | null, unitPrices: UnitCount[] | null): string {
  return `총액 ${formatWonOrUnknown(amount)} (단가 ${formatWonOrUnknown(singleUnitPrice(unitPrices))})`;
}

/** What the amount field holds when it opens on that basis — the current value, empty for 「미기입」 (FEATURE_2612_08 D6). */
export function amountStartText(target: RowEditTarget, mode: 'TOTAL' | 'UNIT'): string {
  const value = mode === 'TOTAL' ? target.amount : singleUnitPrice(target.unitPrices);
  return value === null ? '' : String(value);
}

/** The basis the price field opens on: the row's UNIT basis, otherwise 「총액」 (FEATURE_2612_09 D13 · D24). */
export function startAmountMode(target: RowEditTarget): 'TOTAL' | 'UNIT' {
  return target.amountBasis === 'UNIT' ? 'UNIT' : 'TOTAL';
}

/** The typed amount to send, or undefined when the field is blank or still holds its opening number (FEATURE_2612_08 D6). */
export function changedAmount(target: RowEditTarget, mode: 'TOTAL' | 'UNIT', text: string): number | undefined {
  const typed = text.trim();
  if (typed === '') return undefined;
  const start = amountStartText(target, mode);
  if (start !== '' && Number(typed) === Number(start)) return undefined;
  return Number(typed);
}

/**
 * The 「지킬 값」 line shows: a row without a basis, a known amount, a changed count and the amount number kept
 * (FEATURE_2612_09 D22 · D24 · PLAN R8).
 */
export function keepChoiceNeeded(target: RowEditTarget, count: string, amount: string, mode: 'TOTAL' | 'UNIT'): boolean {
  return (
    target.price !== null &&
    target.amountBasis === null &&
    target.amount !== null &&
    target.movementId !== null &&
    target.correctable &&
    /^\d+$/.test(count.trim()) &&
    Number(count.trim()) !== currentCount(target.quantity, target.correctedQuantity) &&
    changedAmount(target, mode, amount) === undefined &&
    singleUnitPrice(target.unitPrices) !== null
  );
}

/** One choice of the 「지킬 값」 line: 「총액 ₩19,000 지킴」 · 「단가 ₩1,000 지킴」 (FEATURE_2612_09 D24). */
export function keepBasisText(target: RowEditTarget, basis: AmountBasis): string {
  return basis === 'TOTAL'
    ? `총액 ${formatWonOrUnknown(target.amount)} 지킴`
    : `단가 ${formatWonOrUnknown(singleUnitPrice(target.unitPrices))} 지킴`;
}

/** One line of the 「재고 조회」 amount box (FEATURE_2611_02 D26 · D34). */
export interface StockAmountLine {
  /** `ALL_AMOUNT_KEY` = 「전체」 · `seller:{sellerId}` (`seller:null` = 「판매자 미정」). */
  key: string;
  label: string;
  /** Σ `amount` of that line's rows; a row with a null amount is not added (D24 · D25). */
  total: number;
  /** Rows left out of `total` — 「미기입 N줄」 (D36 · D37). */
  unknownCount: number;
}

/** The 「전체」 line of the amount box (D26). */
export const ALL_AMOUNT_KEY = 'ALL';

/** The amount-box key of a row's seller (D34). */
export const sellerAmountKey = (balance: StockBalance) => `seller:${balance.sellerId}`;

/** Whether a row belongs to an amount-box line — 「전체」 takes every row (D34 · D37). */
export const inAmountLine = (balance: StockBalance, key: string) =>
  key === ALL_AMOUNT_KEY || key === sellerAmountKey(balance);

/**
 * The amount box of the rows received (D26 · D34): 「전체」, then one line per seller in name order (the list's order —
 * plain code-unit comparison, as the server sorts), 「판매자 미정」 last.
 */
export function stockAmountLines(balances: StockBalance[]): StockAmountLine[] {
  const line = (key: string, label: string): StockAmountLine => {
    const rows = balances.filter((balance) => inAmountLine(balance, key));
    return {
      key,
      label,
      total: rows.reduce((sum, balance) => sum + (balance.amount ?? 0), 0),
      unknownCount: rows.filter((balance) => balance.amount === null).length,
    };
  };
  const sellers = new Map<string, string | null>();
  balances.forEach((balance) => sellers.set(sellerAmountKey(balance), balance.sellerName));
  const ordered = [...sellers.entries()].sort(([, a], [, b]) => {
    if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1;
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return [
    line(ALL_AMOUNT_KEY, '전체'),
    ...ordered.map(([key, name]) => line(key, name ?? UNDECIDED_SELLER_LABEL)),
  ];
}
