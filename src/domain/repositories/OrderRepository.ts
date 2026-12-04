import type { OrderDetail, OrderItem } from '@/domain/entities/OrderEntity';
import type { OrderPeriodRange } from '@/domain/entities/OrderPeriod';
import type {
  CancelReasonOption, ElevenstCancelFaultRejectPayload, ElevenstCancelRejectPayload, ElevenstCancelRequest,
  ElevenstChoices, ElevenstDeliveryDelayPayload, ElevenstDeliveryLine, ElevenstSellerReturnPayload,
  InternalStageResult, LotteonCancelRejectPayload, LotteonCancelRequest, LotteonChoices,
  LotteonDeliveryAppointmentPayload, LotteonInvoiceRecords, OrderAcknowledgeResult, OrderCancelLine, OrderCancelResult,
  OrderMonth, OrderRefreshResult, OrderSetting, OrderSyncResponse, OrderSyncResult, SyncTarget,
} from '@/application/dto/OrderDTOs';

export interface OrderRepository {
  getOrders(sellerId?: number, period?: OrderPeriodRange): Promise<OrderItem[]>;
  getOrderMonths(): Promise<OrderMonth[]>;
  syncOrders(params?: { sellerId?: number; accountId?: number }): Promise<OrderSyncResponse>;
  getSyncTargets(sellerId?: number): Promise<SyncTarget[]>;
  syncPeriod(accountId: number, range: OrderPeriodRange): Promise<OrderSyncResult>;
  acknowledgeOrders(orderItemIds: number[]): Promise<OrderAcknowledgeResult>;
  refreshOrders(orderItemIds: number[]): Promise<OrderRefreshResult>;
  getCancelReasons(): Promise<CancelReasonOption[]>;
  cancelOrders(lines: OrderCancelLine[], reason: string): Promise<OrderCancelResult>;
  markInternal(orderItemIds: number[]): Promise<InternalStageResult>;
  releaseInternal(orderItemIds: number[]): Promise<InternalStageResult>;
  getOrderSetting(): Promise<OrderSetting>;
  updateOrderSetting(reservedShipmentTime: string): Promise<OrderSetting>;
  getElevenstCancelRequests(orderItemId: number): Promise<ElevenstCancelRequest[]>;
  approveElevenstCancel(requestId: number): Promise<void>;
  rejectElevenstCancel(requestId: number, payload: ElevenstCancelRejectPayload): Promise<void>;
  getElevenstReturnReasons(): Promise<CancelReasonOption[]>;
  requestElevenstReturn(orderItemId: number, payload: ElevenstSellerReturnPayload): Promise<void>;
  getElevenstChoices(): Promise<ElevenstChoices>;
  cancelElevenstLine(orderItemId: number, quantity: number, reasonCode: string, reasonText: string):
    Promise<OrderCancelResult>;
  rejectElevenstCancelFault(requestId: number, payload: ElevenstCancelFaultRejectPayload): Promise<void>;
  getElevenstDeliveryLines(orderItemId: number): Promise<ElevenstDeliveryLine[]>;
  sendElevenstDeliveryDelay(orderItemId: number, payload: ElevenstDeliveryDelayPayload): Promise<void>;
  completeElevenstVisitPickup(orderItemId: number, certCode: string): Promise<void>;
  confirmElevenstStock(orderItemId: number): Promise<void>;
  getLotteonChoices(): Promise<LotteonChoices>;
  getLotteonCancelRequests(orderItemId: number): Promise<LotteonCancelRequest[]>;
  approveLotteonCancel(requestId: number): Promise<void>;
  rejectLotteonCancel(requestId: number, payload: LotteonCancelRejectPayload): Promise<void>;
  sendLotteonDeliveryAppointment(orderItemId: number, payload: LotteonDeliveryAppointmentPayload): Promise<void>;
  cancelLotteonLine(orderItemId: number, quantity: number, reasonCode: string, reasonText: string):
    Promise<OrderCancelResult>;
  getLotteonInvoiceRecords(orderItemId: number): Promise<LotteonInvoiceRecords[]>;
  /** One order line as a list row — opened from the 「재고 부족 주문」 alert (FEATURE_2612_03 D52). */
  getOrderRow(orderLineId: number): Promise<OrderItem>;
  /** The shared order detail of the order this line belongs to (FEATURE_2611_07 / D17 · D18 · D30) */
  getOrderDetail(orderLineId: number): Promise<OrderDetail>;
  /** The shared order detail of the order this parcel belongs to — ADMIN only (FEATURE_2611_07 / D17 · D30) */
  getParcelOrderDetail(parcelId: number): Promise<OrderDetail>;
  addExtraParcels(orderShipmentId: number, invoiceNumbers: string[]): Promise<void>;
  registerMarketDirectInvoice(orderShipmentId: number, deliveryCompanyCode: string, invoiceNumber: string): Promise<void>;
  deleteParcel(parcelId: number): Promise<void>;
  /** Writes a carrier picked by hand on parcels; null = back to 「택배사 모름」 (FEATURE_2612_01 R1 · D17) */
  assignParcelCarrier(parcelIds: number[], carrierCode: string | null): Promise<void>;
}
