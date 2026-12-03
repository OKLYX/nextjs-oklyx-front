import type { InternalStage, OrderStatus } from '@/domain/entities/OrderEntity';

export interface FailedBox {
  shipmentBoxId: string;
  resultCode: string;
  message: string;
}

// An order excluded from the send. `status` = the neutral status used for the decision
// (SHIPPED etc.) — the Korean label is resolved at render time. `reason` = the server's sentence for
// that row (FEATURE_2610_17 / D47); null on order-acknowledge results, absent on an older server.
export interface SkippedOrder {
  orderId: string;
  status: OrderStatus;
  reason?: string | null;
}

export interface ShipmentConfirmResult {
  totalRows: number;
  matchedOrders: number;      // orders confirmed as send targets (skipped ones excluded)
  unmatched: string[];
  succeeded: number;
  failed: FailedBox[];
  // Optional on purpose: the UI can ship before the backend reaches dev, and then the field is
  // simply absent. Declaring it required would make the `?? []` fallback a lie the checker can't catch.
  skipped?: SkippedOrder[];
}

// V2 preview row — server(01_BACKEND) issues `rowKey` (line-unique, do NOT regenerate on client).
// Full row is held in component state; the table renders an abbreviated subset only.
export interface ShippingLabelPreviewRow {
  rowKey: string;
  receiverName: string;
  receiverPhone: string;
  postCode: string;
  address: string;
  productName: string;
  quantity: number;
  parcelQuantity: number;
  vendorItemId: string;
  orderId: string;
  deliveryMessage: string;
  shipmentBoxId: string;
  sellerName: string;
  platform: string;
}

// Same fields as PreviewRow (edited parcelQuantity included) — posted back for xlsx export.
export type ShippingLabelExportRow = ShippingLabelPreviewRow;

// --- Manual single-box shipment (PLAN 2609_11) ---

// Carrier dropdown item. The identifier IS the marketplace code — Coupang has no carrier-list API,
// so the dropdown is its documented code table and most carriers have no local `carrier` row to
// hang an id on (D2 revised 2026-09-03). The server whitelists whatever code comes back.
// `registered` = 택배사 관리에 등록해 둔 코드 (목록 맨 위로 올린다).
export interface CarrierOption {
  deliveryCompanyCode: string;
  carrierName: string;
  registered: boolean;
}

export interface ManualShipmentRequest {
  orderItemId: number;
  deliveryCompanyCode: string;
  invoiceNumber: string;
  // 11st only (FEATURE_2610_17 / D64): omitted = 'ALL' (the whole delivery, one invoice). 'PARTIAL' sends only
  // `orderItemIds` with one invoice; 'SPLIT' sends the one line in `orderItemIds` over `splits` (2~10 invoices).
  mode?: 'ALL' | 'PARTIAL' | 'SPLIT';
  orderItemIds?: number[];
  splits?: ManualShipmentSplit[];
  // LotteON invoice edit only (FEATURE_2611_23 / D19): the chosen records; other orders and the first send omit it.
  records?: ManualShipmentRecordChoice[];
  // FEATURE_2611_35 D3: the 「나머지 상자 송장」 — kept only here, never sent to the marketplace; sent only when non-empty.
  extraInvoiceNumbers?: string[];
  // FEATURE_2612_02 D5 ①: Coupang only — DIRECT · 777777777777 go to Coupang, the typed invoice stays here; sent only when true.
  marketDirectDelivery?: boolean;
}

/** One invoice of an 11st 'SPLIT' send — its quantities add up to the line's order quantity (D64). */
export interface ManualShipmentSplit {
  invoiceNumber: string;
  quantity: number;
}

// `mode` is decided by the server from the order status (D3) — the client only reports it.
// `resultStatus` is the neutral 'SHIPPED' after a successful CREATE, null otherwise.
export interface ManualShipmentResult {
  orderId: string;
  shipmentBoxId: string;
  mode: 'CREATE' | 'UPDATE';
  sentLines: number;
  succeeded: number;
  failed: FailedBox[];
  resultStatus: OrderStatus | null;
  // LotteON invoice edit: one outcome per chosen record, in request order. Absent on an older server — read with `?? []`.
  records?: ManualShipmentRecordOutcome[];
  // FEATURE_2612_02 D5 ① · D15: true = a market-direct send or a local edit of a market-direct bundle (Coupang not called). Absent on an older server.
  marketDirectDelivery?: boolean;
}

/** One chosen LotteON record of an invoice edit — (product line, process number) (FEATURE_2611_23 / D19). */
export interface ManualShipmentRecordChoice {
  orderItemId: number;
  procSeq: string;
}

/** Outcome of one chosen LotteON record. `message` = LotteON's own text on failure, null on success. */
export interface ManualShipmentRecordOutcome {
  orderItemId: number;
  procSeq: string;
  oldInvoiceNumber: string | null;
  succeeded: boolean;
  message: string | null;
}

// --- Reserved shipment (FEATURE_2609_75) ---

export type ReservedShipmentStatus = 'SCHEDULED' | 'RUNNING' | 'DONE' | 'STOPPED' | 'CANCELLED';
export type ReservedItemResult = 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED' | 'EXTERNAL' | 'RELEASED';

/** [예약 발송] 결과 (POST /api/admin/reserved-shipments). 시각은 KST 벽시계 문자열 — Date 로 바꾸지 않는다. */
export interface ReservationCreateResult {
  reservationId: number | null;
  executeAt: string;
  reservedShipments: number;
  updatedInvoices: number;
  excluded: { orderId: string; reason: string }[];
}

/**
 * 예약 발송 현황 1행 = 주문(배송 묶음) 1개 (GET /api/admin/reserved-shipments · /orders/{externalOrderId}, D30).
 * `id` = 결과 행 id — 행 작업(시각 변경·다시 시도)의 경로 변수. `orderShipmentId` = [송장 수정] 경로 변수(D18).
 * `orderItemIds` = [예약 취소] 입력. `status` = 그 행이 속한 예약의 상태. 시각은 KST 벽시계 문자열 — Date 로 바꾸지 않는다.
 */
export interface ReservedShipmentRow {
  id: number;
  orderShipmentId: number;
  externalOrderId: string;
  externalShipmentId: string;
  orderItemIds: number[];
  executeAt: string;
  lastRunAt: string | null;
  status: ReservedShipmentStatus;
  firstRunKind: 'ON_TIME' | 'DELAYED' | null;
  carrierCode: string;
  invoiceNumber: string | null;
  result: ReservedItemResult;
  failureReason: string | null;
  /** Market `Platform` name of the row's shipment (e.g. COUPANG · ELEVENST) — null when the shipment has no lines (FEATURE_2611_23 / D64). */
  platform: string | null;
}

/** 「내부 상품준비중」 접수시트 미리보기 (GET /api/admin/shipping-labels/v2/preview/internal, D26). */
export interface InternalLabelPreview {
  rows: ShippingLabelPreviewRow[];
  notAcceptedOrderIds: string[];
}

/**
 * 내부 단계 배송 묶음 1개의 현재 송장 (GET /api/admin/reserved-shipments/orders/{externalOrderId}/invoices ·
 * PUT /api/admin/reserved-shipments/shipments/{orderShipmentId}/invoice, D18). 송장이 없으면 carrierCode·invoiceNumber 가 null.
 * `extraInvoiceNumbers` = the 「나머지 상자 송장」 after the representative, `[]` when none (FEATURE_2611_35 R7).
 */
export interface StoredInvoice {
  orderShipmentId: number;
  externalShipmentId: string;
  internalStage: InternalStage;
  carrierCode: string | null;
  invoiceNumber: string | null;
  extraInvoiceNumbers: string[];
}
