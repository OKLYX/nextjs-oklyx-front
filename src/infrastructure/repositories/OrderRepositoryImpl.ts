'use client';

import { axiosInstance } from '@/infrastructure/api/axiosInstance';
import type { OrderRepository } from '@/domain/repositories/OrderRepository';
import type { OrderDetail, OrderItem } from '@/domain/entities/OrderEntity';
import type { OrderPeriodRange } from '@/domain/entities/OrderPeriod';
import type {
  CancelReasonOption, ElevenstCancelFaultRejectPayload, ElevenstCancelRejectPayload, ElevenstCancelRequest,
  ElevenstChoices, ElevenstDeliveryDelayPayload, ElevenstDeliveryLine, ElevenstSellerReturnPayload,
  InternalStageResult, LotteonCancelRejectPayload, LotteonCancelRequest, LotteonChoices,
  LotteonDeliveryAppointmentPayload, LotteonInvoiceRecords, OrderAcknowledgeResult, OrderCancelLine, OrderCancelResult,
  OrderMonth, OrderRefreshResult, OrderSetting, OrderSyncResponse, OrderSyncResult, SyncTarget,
} from '@/application/dto/OrderDTOs';

export class OrderRepositoryImpl implements OrderRepository {
  // period omitted -> no from/to sent, so the server applies its default window.
  async getOrders(sellerId?: number, period?: OrderPeriodRange): Promise<OrderItem[]> {
    const params = {
      ...(sellerId != null ? { sellerId } : {}),
      ...(period ?? {}),
    };
    const response = await axiosInstance.get('/api/orders', {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
    return response.data.data;
  }

  // No parameters: the month list is tenant-wide, independent of the seller filter.
  async getOrderMonths(): Promise<OrderMonth[]> {
    const response = await axiosInstance.get('/api/orders/months');
    return response.data.data;
  }

  // 조회 범위는 서버 기본값(QUICK)이다 — 화면은 preset 을 실어 보내지 않는다(FEATURE_2609_49).
  async syncOrders(
    params?: { sellerId?: number; accountId?: number },
  ): Promise<OrderSyncResponse> {
    const response = await axiosInstance.post('/api/orders/sync', null, { params });
    return response.data.data;
  }

  async getSyncTargets(sellerId?: number): Promise<SyncTarget[]> {
    const response = await axiosInstance.get('/api/orders/sync/targets', {
      params: sellerId != null ? { sellerId } : undefined,
    });
    return response.data.data;
  }

  // One account per call; the server does not return the order list here (PLAN D8) — the caller
  // refetches the list for the selected period once the whole loop is done.
  async syncPeriod(accountId: number, range: OrderPeriodRange): Promise<OrderSyncResult> {
    const response = await axiosInstance.post('/api/orders/sync/period', null, {
      params: { accountId, from: range.from, to: range.to },
    });
    return response.data.data;
  }

  // 라인 id 만 보낸다 — 박스 dedupe·상태 필터는 서버가 한다(PLAN 2609_17 D1·D2).
  async acknowledgeOrders(orderItemIds: number[]): Promise<OrderAcknowledgeResult> {
    const response = await axiosInstance.post('/api/admin/orders/acknowledge', { orderItemIds });
    return response.data.data;
  }

  // 라인 id 를 보내고, 서버가 주문번호로 dedupe 한다(PLAN 2609_50 D1). 상한(주문 50건)도 서버 판정이다(D3).
  // ⚠️ 경로가 `/api/admin/orders` 가 아니다 — 마켓에 쓰지 않는 읽기라 인증만 요구한다(D2).
  async refreshOrders(orderItemIds: number[]): Promise<OrderRefreshResult> {
    const response = await axiosInstance.post('/api/orders/refresh', { orderItemIds });
    return response.data.data;
  }

  // 사유 목록은 서버가 소유한다(PLAN 2609_25 D4) — 상수로 복제하지 말 것.
  async getCancelReasons(): Promise<CancelReasonOption[]> {
    const response = await axiosInstance.get('/api/admin/orders/cancel-reasons');
    return response.data.data;
  }

  // 라인 + 수량만 보낸다 — 박스 분할·상태 필터·수량 상한은 서버가 판정한다(PLAN 2609_25 D1·D2·D3).
  async cancelOrders(lines: OrderCancelLine[], reason: string): Promise<OrderCancelResult> {
    const response = await axiosInstance.post('/api/admin/orders/cancel', { lines, reason });
    return response.data.data;
  }

  // 쿠팡에 보내지 않는다 — 우리 DB 의 내부 단계만 바꾼다(FEATURE_2609_75 / D1). 대상 판정은 서버가 한다.
  async markInternal(orderItemIds: number[]): Promise<InternalStageResult> {
    const response = await axiosInstance.post('/api/admin/orders/internal-acknowledge', { orderItemIds });
    return response.data.data;
  }

  async releaseInternal(orderItemIds: number[]): Promise<InternalStageResult> {
    const response = await axiosInstance.post('/api/admin/orders/internal-acknowledge/release', { orderItemIds });
    return response.data.data;
  }

  async getOrderSetting(): Promise<OrderSetting> {
    const response = await axiosInstance.get('/api/admin/order-settings');
    return response.data.data;
  }

  async updateOrderSetting(reservedShipmentTime: string): Promise<OrderSetting> {
    const response = await axiosInstance.put('/api/admin/order-settings', { reservedShipmentTime });
    return response.data.data;
  }

  // FEATURE_2610_17 / D19 — read for any signed-in user; approve / reject are ADMIN-only 11st writes.
  async getElevenstCancelRequests(orderItemId: number): Promise<ElevenstCancelRequest[]> {
    const response = await axiosInstance.get(`/api/orders/${orderItemId}/elevenst-cancel-requests`);
    return response.data.data;
  }

  async approveElevenstCancel(requestId: number): Promise<void> {
    await axiosInstance.post(`/api/admin/elevenst-cancel-requests/${requestId}/approve`);
  }

  async rejectElevenstCancel(requestId: number, payload: ElevenstCancelRejectPayload): Promise<void> {
    await axiosInstance.post(`/api/admin/elevenst-cancel-requests/${requestId}/reject`, payload);
  }

  // FEATURE_2610_17 / D39 ⑤ — the 13 reason codes come from the server; never copy them into the screen.
  async getElevenstReturnReasons(): Promise<CancelReasonOption[]> {
    const response = await axiosInstance.get('/api/orders/elevenst-return-reasons');
    return response.data.data;
  }

  async requestElevenstReturn(orderItemId: number, payload: ElevenstSellerReturnPayload): Promise<void> {
    await axiosInstance.post(`/api/admin/orders/${orderItemId}/elevenst-return-request`, payload);
  }

  // FEATURE_2610_17 / D61 · D62 · D63 — the reason lists come from the server; never copy them into the screen.
  async getElevenstChoices(): Promise<ElevenstChoices> {
    const response = await axiosInstance.get('/api/orders/elevenst-choices');
    return response.data.data;
  }

  // D61 — the same cancel endpoint as Coupang; an 11st line takes `reasonCode` · `reasonText` and the whole line
  // is cancelled on 11st (the quantity only passes the request check).
  async cancelElevenstLine(orderItemId: number, quantity: number, reasonCode: string, reasonText: string):
    Promise<OrderCancelResult> {
    const response = await axiosInstance.post('/api/admin/orders/cancel', {
      lines: [{ orderItemId, quantity }],
      reasonCode,
      reasonText,
    });
    return response.data.data;
  }

  async rejectElevenstCancelFault(requestId: number, payload: ElevenstCancelFaultRejectPayload): Promise<void> {
    await axiosInstance.post(`/api/admin/elevenst-cancel-requests/${requestId}/reject-fault`, payload);
  }

  async getElevenstDeliveryLines(orderItemId: number): Promise<ElevenstDeliveryLine[]> {
    const response = await axiosInstance.get(`/api/orders/${orderItemId}/elevenst-delivery-lines`);
    return response.data.data;
  }

  async sendElevenstDeliveryDelay(orderItemId: number, payload: ElevenstDeliveryDelayPayload): Promise<void> {
    await axiosInstance.post(`/api/admin/orders/${orderItemId}/elevenst-delivery-delay`, payload);
  }

  async completeElevenstVisitPickup(orderItemId: number, certCode: string): Promise<void> {
    await axiosInstance.post(`/api/admin/orders/${orderItemId}/elevenst-visit-pickup`, { certCode });
  }

  async confirmElevenstStock(orderItemId: number): Promise<void> {
    await axiosInstance.post(`/api/admin/orders/${orderItemId}/elevenst-stock-confirm`);
  }

  // FEATURE_2611_23 / D58 — the LotteON reason lists come from the server; never copy them into the screen.
  async getLotteonChoices(): Promise<LotteonChoices> {
    const response = await axiosInstance.get('/api/orders/lotteon-choices');
    return response.data.data;
  }

  async getLotteonCancelRequests(orderItemId: number): Promise<LotteonCancelRequest[]> {
    const response = await axiosInstance.get(`/api/orders/${orderItemId}/lotteon-cancel-requests`);
    return response.data.data;
  }

  async approveLotteonCancel(requestId: number): Promise<void> {
    await axiosInstance.post(`/api/admin/lotteon-cancel-requests/${requestId}/approve`);
  }

  async rejectLotteonCancel(requestId: number, payload: LotteonCancelRejectPayload): Promise<void> {
    await axiosInstance.post(`/api/admin/lotteon-cancel-requests/${requestId}/reject`, payload);
  }

  async sendLotteonDeliveryAppointment(orderItemId: number, payload: LotteonDeliveryAppointmentPayload):
    Promise<void> {
    await axiosInstance.post(`/api/admin/orders/${orderItemId}/lotteon-delivery-appointment`, payload);
  }

  // FEATURE_2611_23 / D25 — the same cancel endpoint as Coupang and 11st; a LotteON line is cancelled whole.
  async cancelLotteonLine(orderItemId: number, quantity: number, reasonCode: string, reasonText: string):
    Promise<OrderCancelResult> {
    const response = await axiosInstance.post('/api/admin/orders/cancel', {
      lines: [{ orderItemId, quantity }],
      reasonCode,
      reasonText,
    });
    return response.data.data;
  }

  async getLotteonInvoiceRecords(orderItemId: number): Promise<LotteonInvoiceRecords[]> {
    const response = await axiosInstance.get(`/api/orders/${orderItemId}/lotteon-invoice-records`);
    return response.data.data;
  }

  async getOrderRow(orderLineId: number): Promise<OrderItem> {
    const response = await axiosInstance.get(`/api/orders/lines/${orderLineId}`);
    return response.data.data;
  }

  // FEATURE_2611_07 / D30 ①: any logged-in user, same as the order list.
  async getOrderDetail(orderLineId: number): Promise<OrderDetail> {
    const response = await axiosInstance.get(`/api/orders/lines/${orderLineId}/detail`);
    return response.data.data;
  }

  // FEATURE_2611_07 / D30 ②: the packing endpoint group — ADMIN only.
  async getParcelOrderDetail(parcelId: number): Promise<OrderDetail> {
    const response = await axiosInstance.get(`/api/admin/packing/parcels/${parcelId}/order`);
    return response.data.data;
  }

  // Adds 「나머지 상자 송장」 to a delivery bundle — kept only here, never sent to the marketplace (FEATURE_2611_35 D14).
  async addExtraParcels(orderShipmentId: number, invoiceNumbers: string[]): Promise<void> {
    await axiosInstance.post('/api/admin/shipment-parcels', { orderShipmentId, invoiceNumbers });
  }

  // Registers the real invoice of a Coupang bundle whose representative is 777777777777 (FEATURE_2612_02 D10). Coupang is not called.
  async registerMarketDirectInvoice(orderShipmentId: number, deliveryCompanyCode: string, invoiceNumber: string): Promise<void> {
    await axiosInstance.post('/api/admin/shipment-parcels/market-direct', { orderShipmentId, deliveryCompanyCode, invoiceNumber });
  }

  // Deletes one non-representative invoice record before packing (FEATURE_2611_35 D19 · D22).
  async deleteParcel(parcelId: number): Promise<void> {
    await axiosInstance.delete(`/api/admin/shipment-parcels/${parcelId}`);
  }

  // Writes a carrier picked by hand on parcels, or clears it (FEATURE_2612_01 R1 · D17).
  async assignParcelCarrier(parcelIds: number[], carrierCode: string | null): Promise<void> {
    await axiosInstance.put('/api/admin/shipment-parcels/carrier', { parcelIds, carrierCode });
  }
}
