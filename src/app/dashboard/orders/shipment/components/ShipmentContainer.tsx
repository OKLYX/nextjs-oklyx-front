'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { OrderRepositoryImpl } from '@/infrastructure/repositories/OrderRepositoryImpl';
import { OrderUseCase } from '@/application/usecases/OrderUseCase';
import { SellerRepositoryImpl } from '@/infrastructure/repositories/SellerRepositoryImpl';
import { SellerUseCase } from '@/application/usecases/SellerUseCase';
import { ShippingLabelRepositoryImpl } from '@/infrastructure/repositories/ShippingLabelRepositoryImpl';
import { ShippingLabelUseCase } from '@/application/usecases/ShippingLabelUseCase';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import type { OrderGroup, OrderItem, OrderSearchField, OrderSortKey } from '@/domain/entities/OrderEntity';
import { SHIPMENT_STATUSES, compareOrders, countOrders, groupOrders, matchesOrderSearch, orderKey } from '@/domain/entities/OrderEntity';
import type {
  InternalStageResult, OrderAcknowledgeResult, OrderRefreshResult, SyncTarget,
} from '@/application/dto/OrderDTOs';
import { isSyncIncomplete } from '@/application/dto/OrderDTOs';
import { formatRelativeTime } from '@/domain/entities/DateTimeFormat';
import type { Seller } from '@/domain/entities/SellerEntity';
import { PageContainer } from '@/presentation/components/PageContainer';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { useOrderSync } from '@/presentation/hooks/useOrderSync';
import { useIsMobile } from '@/presentation/hooks/useIsMobile';
import { OrderSyncPill } from '@/app/dashboard/orders/components/OrderSyncPill';
import { OrderStatusFilter } from '../../components/OrderStatusFilter';
import { OrderTable } from '../../components/OrderTable';
import { OrderDetailsModal } from '../../components/OrderDetailsModal';
import { ShipmentConfirmModal } from '../../components/ShipmentConfirmModal';
import { ShippingLabelPreviewModal } from '../../components/ShippingLabelPreviewModal';
import { SyncProgressModal } from '../../components/SyncProgressModal';
import { channelOptionLabel } from '../../components/OrderSearchCard';
import type { ChannelOption } from '../../components/OrderSearchCard';
import { ShipmentFilterCard } from './ShipmentFilterCard';
import { AcknowledgeBar, PageSizeSelect } from './AcknowledgeBar';
import { ReservedShipmentPanel } from './ReservedShipmentPanel';
import { PaidStageFilter, matchesPaidStage } from './PaidStageFilter';
import type { PaidStage } from './PaidStageFilter';
import { StoredInvoiceModal } from './StoredInvoiceModal';
import { Card } from '@/presentation/components/ui/Card';
import { StateBlock } from '@/presentation/components/ui/StateBlock';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { platformName } from '@/config/platforms';

const SHIPMENT_STATUS_LIST = SHIPMENT_STATUSES as readonly string[];

/** 발주처리 결과 메시지 자동 소멸(ms). `MasterTagsPanel` 의 인라인 확인 메시지와 같은 값. */
const ACK_MESSAGE_TTL = 2500;

/**
 * Order-confirmation result → inline message (PLAN 2609_17 D8 · FEATURE_2610_17 / D57), top to bottom:
 * 「발주처리 완료」 · one line per marketplace that was sent (「쿠팡: 성공 n건」 · 「11번가: 성공 n건 / 실패 n건」, no
 * 「/ 실패」 at 0) · the skipped / unsupported line (not split per marketplace — those lines were never sent).
 * Failure reasons = 「{marketplace} · {code}: {text}」 as the marketplace gave them, deduped, at most 3 per marketplace.
 * `text` holds several lines joined by '\n' — `AcknowledgeBar` renders it with `whitespace-pre-line`.
 */
function buildMessage(result: OrderAcknowledgeResult): { text: string; detail: string[] } {
  const lines = ['발주처리 완료'];
  for (const part of result.byPlatform) {
    const name = platformName(part.platform);
    lines.push(part.failed.length > 0
      ? `${name}: 성공 ${part.succeeded}건 / 실패 ${part.failed.length}건`
      : `${name}: 성공 ${part.succeeded}건`);
  }
  const notSent: string[] = [];
  if (result.skipped.length > 0) notSent.push(`제외 ${result.skipped.length}건(결제완료 아님)`);
  if (result.unsupported.length > 0) notSent.push(`처리불가 ${result.unsupported.length}건`);
  if (notSent.length > 0) lines.push(notSent.join(' / '));
  const detail = result.byPlatform.flatMap((part) => {
    const name = platformName(part.platform);
    return [...new Set(part.failed.map((box) => `${name} · ${box.resultCode}: ${box.message}`))].slice(0, 3);
  });
  return { text: lines.join('\n'), detail };
}

/**
 * 주문 상태 갱신 결과 → 인라인 메시지(PLAN 2609_50). 분류 이름이 달라 `buildMessage` 와 합치지 않는다.
 *
 * ⚠️ "성공" 이 아니라 "갱신" 이다 — `refreshed` 가 0이어도 실패가 아니다(이미 최신이면 0이 정상).
 * 실패 사유는 서버 원문 그대로, 중복 제거 후 최대 3종만.
 */
function buildRefreshMessage(result: OrderRefreshResult): { text: string; detail: string[] } {
  let text = `주문 상태 갱신 완료 — ${result.refreshed}건 갱신`;
  if (result.empty.length > 0) text += ` / 주문 없음 ${result.empty.length}건`;
  if (result.cancelled.length > 0) text += ` / 마켓에서 취소·반품됨 ${result.cancelled.length}건`;
  if (result.failed.length > 0) text += ` / 실패 ${result.failed.length}건`;
  if (result.unsupported.length > 0) text += ` / 처리불가 ${result.unsupported.length}건`;
  const detail = [...new Set(result.failed.map((o) => `${o.externalOrderId}: ${o.reason}`))].slice(0, 3);
  return { text, detail };
}

/**
 * 내부 발주처리·해제 결과 → 인라인 메시지(FEATURE_2609_75). 쿠팡에 보내지 않으므로 실패 사유 줄이 없다.
 * 건수 단위는 배송건(박스)이다 — 서버가 배송 묶음 단위로 바꾼다.
 */
function buildInternalMessage(label: string, result: InternalStageResult): { text: string; detail: string[] } {
  let text = `${label} — ${result.changedShipments}건`;
  if (result.skippedOrderIds.length > 0) text += ` / 제외 ${result.skippedOrderIds.length}건(대상 아님)`;
  if (result.unsupported.length > 0) text += ` / 처리불가 ${result.unsupported.length}건`;
  return { text, detail: [] };
}

/**
 * 출고관리 컨테이너 — 아직 발송하지 않은 주문(결제완료·상품준비중)의 작업 화면.
 *
 * 주문내역이 조회 화면인 것과 달리 여기는 작업 화면이라 기간 선택이 없고(PLAN 2609_15 D8)
 * 송장 접수시트·발송처리 입구가 여기 하나뿐이다(D4).
 * 검색은 주문내역과 **같은 규칙**을 쓴다(같은 칩 4종·같은 `matchesOrderSearch`) — 서버 창은
 * 그대로 14일이고 검색은 그 안에서만 걸린다(클라이언트 필터).
 *
 * ⚠️ 표·모달은 주문내역 것을 그대로 재사용한다(D12) — 복사하지 말 것.
 * ⚠️ 동기화 오케스트레이션은 `useOrderSync` 한 벌만 쓴다(D6).
 */
export function ShipmentContainer() {
  const orderUseCase = useMemo(() => new OrderUseCase(new OrderRepositoryImpl()), []);
  const sellerUseCase = useMemo(() => new SellerUseCase(new SellerRepositoryImpl()), []);
  // 접수시트·발송처리·상세 모달이 요구한다. 빠뜨리면 모달을 마운트할 수 없다.
  const shippingLabelUseCase = useMemo(
    () => new ShippingLabelUseCase(new ShippingLabelRepositoryImpl()),
    []
  );

  const isAdmin = useAuthStore((s) => s.user?.role === 'ADMIN');

  const [sellers, setSellers] = useState<Seller[]>([]);
  const [selectedSellerId, setSelectedSellerId] = useState<number | ''>('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | ''>('');
  // 채널 셀렉트 옵션이자 동기화 대상. 출고관리는 미발송 주문만 다루므로 대상이 곧 활성 계정이다.
  const [syncTargets, setSyncTargets] = useState<SyncTarget[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);   // 서버 응답 원본(필터 전)
  // Always one status — there is no 「전체」 tab on this screen; 결제완료 first.
  const [selectedStatus, setSelectedStatus] = useState<string | null>('PAID');
  // 2nd-row chip under PAID. Every 1st-row click resets it to 'ALL' (FEATURE_2610_07 / D10·D14).
  const [paidStage, setPaidStage] = useState<PaidStage>('ALL');
  // 주문내역과 같은 클라이언트 검색(칩 4종). 서버를 부르지 않으므로 [조회] 없이 즉시 반영된다.
  const [searchField, setSearchField] = useState<OrderSearchField>('customer');
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [sortKey, setSortKey] = useState<OrderSortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  // 「내부 상품준비중」 접수시트(D26)와 기존 시트를 같은 모달로 연다 — 어느 쪽인지.
  const [previewSource, setPreviewSource] = useState<'instruct' | 'internal'>('instruct');
  // [예약 발송] 기본 시각(D12)과 업로드 모달 재마운트 키 — 열 때마다 설정을 새로 읽는다.
  const [defaultExecuteAt, setDefaultExecuteAt] = useState<string | null>(null);
  const [confirmKey, setConfirmKey] = useState(0);
  // 발송처리 모달의 저장된 송장 모드 대상(D18 🔁). null = 파일 모드.
  const [storedConfirmIds, setStoredConfirmIds] = useState<number[] | null>(null);
  // First line of the order whose [송장 수정] is open — only its order number and market are used (D18 🔁 · FEATURE_2611_23 / D64 ②). null = closed.
  const [invoiceOrder, setInvoiceOrder] = useState<OrderItem | null>(null);
  // 예약 발송 현황 재조회 신호(업로드·예약 취소 뒤).
  const [panelReloadKey, setPanelReloadKey] = useState(0);
  // 페이지 크기는 판매상품 마스터와 같은 25/50/100 (PLAN 2609_17 D16).
  const [pageSize, setPageSize] = useState(25);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [ackMessage, setAckMessage] = useState<{ text: string; detail: string[] } | null>(null);
  const [isAcknowledging, setIsAcknowledging] = useState(false);
  // 발주처리와 별도 state 다 — 하나로 묶으면 상태 갱신 중에 발주처리 버튼까지 '처리 중' 으로 보인다.
  const [isRefreshing, setIsRefreshing] = useState(false);
  // 내부 발주처리·해제 진행 표시. 발주처리(`isAcknowledging`)와 따로 둔다 — 버튼이 서로의 스피너를 켜지 않게.
  const [internalBusy, setInternalBusy] = useState<'mark' | 'release' | 'cancel' | null>(null);
  // 떠 있는 확인창. 'acknowledge' = D14 안내 Modal, 'release' = 내부 발주 해제 경고(D18 행1).
  const [confirmKind, setConfirmKind] = useState<'acknowledge' | 'release' | null>(null);
  // 자동 소멸 타이머. 연속 전송 시 이전 타이머가 새 메시지를 지우지 않게 ref 로 붙잡는다.
  const ackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (ackTimerRef.current) clearTimeout(ackTimerRef.current);
  }, []);

  // 알림(종)에서 들어온 새 주문 딥링크(PLAN 2609_51 D9). 검색 로직은 새로 만들지 않는다 —
  // 이미 있는 칩 검색(`searchField='orderNo'` + `matchesOrderSearch`)의 값을 URL 로 채울 뿐이다.
  const searchParams = useSearchParams();
  const deepLinkOrderNo = searchParams.get('orderNo');

  // 🔴 `useState(초기값 = 파라미터)` 로 끝내면 안 된다 — 이미 출고관리 화면에 있는 상태에서 종을 열어
  // 다른 주문을 누르면 URL 만 바뀌고 컴포넌트는 다시 마운트되지 않아 검색어가 그대로다. 효과로 맞춘다.
  useEffect(() => {
    if (!deepLinkOrderNo) return;
    // ⚠️ setState 를 효과 본문에서 바로 부르면 lint(set-state-in-effect) 에 걸린다 — 화면의 다른
    // 효과들과 같은 방식으로 함수에 감싼다.
    const applyDeepLink = () => {
      setSearchField('orderNo');
      setSearchTerm(deepLinkOrderNo);
      // 🔴 채널 선택도 푼다 — `visible` 은 selectedAccountId 로도 거르므로, 다른 채널이 골라진 채
      // 들어오면 검색어를 맞춰도 그 주문이 안 보인다.
      setSelectedAccountId('');
      // 🔴 「전체」 탭이 없으므로 결제완료 · 그 아래 「전체」 칩으로 맞춘다 — 새 주문 알림의 주문은 결제완료다.
      setSelectedStatus('PAID');
      setPaidStage('ALL');
      // 🔴 서버 조회 조건은 건드리지 않는다 — 새 주문 알림은 14일 안의 건이라 이미 받아온 목록에 있다(D8).
    };
    applyDeepLink();
  }, [deepLinkOrderNo]);

  useEffect(() => {
    const loadSellers = async () => {
      try {
        setSellers(await sellerUseCase.getAll());
      } catch {
        // Non-blocking: dropdown falls back to '전체' only
      }
    };
    loadSellers();
  }, [sellerUseCase]);

  // 동기화 대상 = 채널 셀렉트 옵션. 조회 실패는 옵션만 비우고 화면을 막지 않는다.
  // 조회한 행을 반환해 호출부가 두 번 부르지 않게 한다(사유 보강에서 재사용).
  const loadSyncTargets = useCallback(async (sellerId: number | ''): Promise<SyncTarget[] | null> => {
    try {
      const targets = await orderUseCase.getSyncTargets(sellerId || undefined);
      setSyncTargets(targets);
      return targets;
    } catch {
      setSyncTargets([]);
      return null;
    }
  }, [orderUseCase]);

  // 기간 파라미터를 보내지 않는다(D8) — 서버 기본 창(14일)이 곧 출고 대상 범위다.
  // useOrderSync 보다 먼저 선언한다(useCallback 은 TDZ — 아래에 두면 참조 불가).
  // 조회한 행을 돌려준다(실패하면 null) — 상세 모달의 상태 갱신이 "같은 id 의 새 행" 을 집어야 하기
  // 때문이다(PLAN 2609_50 D13). 기존 호출부는 반환값을 무시하므로 영향이 없다(`loadSyncTargets` 와 같은 모양).
  const load = useCallback(async (): Promise<OrderItem[] | null> => {
    try {
      setIsLoading(true);
      setError('');
      const result = await orderUseCase.getOrders(selectedSellerId || undefined);
      setOrders(result);
      setHasSearched(true);
      setCurrentPage(0);
      await loadSyncTargets(selectedSellerId);
      return result;
    } catch {
      setError('출고 대상 조회에 실패했습니다. 다시 시도해주세요.');
      setOrders([]);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [orderUseCase, selectedSellerId, loadSyncTargets]);

  // 훅은 목록을 모른다 — 조회 결과를 삼키고 void 로 맞춰 준다(훅의 콜백 시그니처를 바꾸지 않는다).
  const loadVoid = useCallback(async () => { await load(); }, [load]);

  // 함수 선언문이라 호이스팅된다 — 훅이 돌려주는 applyChannelErrors 를 호출 시점(렌더 이후)에 읽는다.
  async function handleSyncSettled() {
    const refreshed = await loadSyncTargets(selectedSellerId);
    if (!refreshed) return;
    applyChannelErrors(new Map(
      refreshed
        .filter((t): t is SyncTarget & { lastSyncError: string } => Boolean(t.lastSyncError))
        .map((t) => [t.accountId, t.lastSyncError])
    ));
  }

  // 조회 범위는 서버가 정한다(기본 QUICK) — 화면은 범위를 실어 보내지 않는다(FEATURE_2609_49).
  const {
    runSync, applyChannelErrors, failedTargets,
    isSyncing, syncChannels, syncCursor, syncCanceled, syncModalOpen,
    cancelSync, closeSyncModal,
  } = useOrderSync({ onAfterSync: loadVoid, onSyncSettled: handleSyncSettled });

  // 백그라운드 동기화(FEATURE_2609_49)가 돌기 때문에 "내가 마지막으로 누른 시각"은 더 이상 최신 상태를
  // 뜻하지 않는다. 서버가 채널별로 낙인한 시각 중 가장 최근을 쓴다(정산 화면과 같은 방식).
  // 값이 모두 오프셋 없는 같은 형식이라 사전순 = 시간순이다.
  const lastSyncedAt = useMemo(
    () => syncTargets
      .map((t) => t.lastOrderSyncAt)
      .filter((v): v is string => Boolean(v))
      .sort()
      .at(-1) ?? null,
    [syncTargets]
  );

  // 최초 진입 로드(주문내역과 같은 형태). 이후 재조회는 [조회]·동기화·모달 성공이 담당한다.
  // ⚠️ `load()` 를 직접 부르면 lint(set-state-in-effect) 에 걸린다 — 인라인 async 함수로 감싼다.
  useEffect(() => {
    const loadInitialOrders = async () => {
      try {
        setIsLoading(true);
        const result = await orderUseCase.getOrders();
        setOrders(result);
        setHasSearched(true);
        await loadSyncTargets('');
      } catch {
        setError('출고 대상 조회에 실패했습니다. 다시 시도해주세요.');
      } finally {
        setIsLoading(false);
      }
    };
    loadInitialOrders();
  }, [orderUseCase, loadSyncTargets]);

  const channelOptions = useMemo<ChannelOption[]>(
    () => syncTargets.map((t) => ({
      accountId: t.accountId,
      label: channelOptionLabel(t.accountId, t.accountAlias),
      syncable: true,
    })),
    [syncTargets]
  );

  // Filter → sort → page. The shown list is derived only (no separate state — two copies drift apart).
  // The per-line chain is unchanged: fully-cancelled lines go out by the server's `cancelled` (PLAN 2609_26 D26), then
  // channel → search → status → paid stage (FEATURE_2610_07 / D16). An order shows when at least one of its lines is left,
  // and chip counts are numbers of orders (FEATURE_2611_30 / D17).
  const groups = useMemo(() => groupOrders(orders), [orders]);

  const visible = useMemo(() => orders
    .filter((o) => SHIPMENT_STATUS_LIST.includes(o.status))
    .filter((o) => !o.cancelled)
    .filter((o) => !selectedAccountId || o.marketplaceAccountId === selectedAccountId)
    .filter((o) => matchesOrderSearch(o, searchField, searchTerm))
    .filter((o) => !selectedStatus || o.status === selectedStatus)
    .filter((o) => selectedStatus !== 'PAID' || matchesPaidStage(o, paidStage)),
    [orders, selectedAccountId, selectedStatus, paidStage, searchField, searchTerm]);

  const visibleOrders = useMemo((): OrderGroup[] => {
    const keys = new Set(visible.map(orderKey));
    return groups.filter((group) => keys.has(group.key));
  }, [groups, visible]);

  // Chip counts come from the list before a chip is picked (picking one does not zero the others), counted as orders.
  const statusScoped = useMemo(() => orders
    .filter((o) => SHIPMENT_STATUS_LIST.includes(o.status))
    .filter((o) => !o.cancelled)
    .filter((o) => !selectedAccountId || o.marketplaceAccountId === selectedAccountId)
    .filter((o) => matchesOrderSearch(o, searchField, searchTerm)), [orders, selectedAccountId, searchField, searchTerm]);
  const statusCounts = useMemo(() => {
    return Array.from(new Set(statusScoped.map((o) => o.status))).reduce<Record<string, number>>((acc, status) => {
      acc[status] = countOrders(statusScoped.filter((o) => o.status === status));
      return acc;
    }, {});
  }, [statusScoped]);

  // 2nd-row chip counts: the same list as the 1st-row counts, narrowed to PAID (FEATURE_2610_07 / D13).
  const paidScoped = useMemo(() => orders
    .filter((o) => o.status === 'PAID')
    .filter((o) => !o.cancelled)
    .filter((o) => !selectedAccountId || o.marketplaceAccountId === selectedAccountId)
    .filter((o) => matchesOrderSearch(o, searchField, searchTerm)),
    [orders, selectedAccountId, searchField, searchTerm]);

  const sorted = useMemo(() => {
    if (sortKey == null) return visibleOrders;
    const copy = [...visibleOrders];
    copy.sort((a, b) => compareOrders(a, b, sortKey, sortDir));
    return copy;
  }, [visibleOrders, sortKey, sortDir]);

  const totalPages = Math.ceil(sorted.length / pageSize);

  const paged = useMemo(
    () => sorted.slice(currentPage * pageSize, currentPage * pageSize + pageSize),
    [sorted, currentPage, pageSize]
  );

  // Paid + Coupang, 11st or LotteON + a box (11st: delivery number) = order-confirmation target (PLAN 2609_17 D2·D10 ·
  // FEATURE_2610_17 / D20 · FEATURE_2611_23 / D16), minus an 11st reserved sale still waiting for [입고완료 처리] (D67). This is the only
  // place that decides it.
  const isAcknowledgeTarget = useCallback((o: OrderItem) =>
    o.status === 'PAID' && (o.platform === 'COUPANG' || o.platform === 'ELEVENST' || o.platform === 'LOTTEON') && Boolean(o.externalBoxId)
      && !o.reservedSale, []);

  /**
   * Whether to draw the checkbox = **a Coupang, 11st or LotteON order, whatever its status** (FEATURE_2610_17 / D28 ·
   * FEATURE_2611_23 / D16).
   *
   * 🔴 Do not use the confirmation whitelist (`isAcknowledgeTarget`) for the checkbox — then an order stuck in
   * preparing has no checkbox and [주문 상태 갱신] stays disabled forever. Unsticking those is why 2609_50 exists,
   * so the decision is split per action. [주문 상태 갱신] stays Coupang only (D12) and internal stage is Coupang ·
   * 11st · LotteON (FEATURE_2611_23 / D51 · R50) — their id lists narrow the selection again below.
   *
   * Confirmation is the narrow one (an irreversible write) — the server filters non-paid lines into `skipped`
   * and reports them (`OrderAcknowledgeServiceImpl`'s `STATUS_PAID` check), so a mixed selection never reaches
   * the marketplace.
   */
  const isSelectable = useCallback(
    (o: OrderItem) => o.platform === 'COUPANG' || o.platform === 'ELEVENST' || o.platform === 'LOTTEON', []);
  const isSelectableOrder = useCallback((order: OrderGroup) => order.lines.some(isSelectable), [isSelectable]);

  /**
   * 선택한 것 중 실제로 발주처리되는 라인 id.
   *
   * 체크박스가 상태 무관으로 넓어졌으므로 발주처리는 **여기서 다시 좁힌다** — 넓어진 선택을 그대로
   * 보내면 상품준비중 주문이 발주처리 요청에 섞여 서버 `skipped` 로 되돌아오는 왕복이 생긴다.
   * 현재 페이지가 아니라 조회 결과 전체(`orders`)에서 찾는다 — 선택은 페이지를 넘겨도 유지되기 때문.
   */
  const ackTargetIds = useMemo(
    () => orders.filter((o) => selectedIds.has(o.id) && isAcknowledgeTarget(o)).map((o) => o.id),
    [orders, selectedIds, isAcknowledgeTarget]
  );
  // Marketplaces among the confirmation targets, Coupang → 11st → LotteON — one notice line each (FEATURE_2610_17 / D56 ·
  // FEATURE_2611_23 / D17).
  const ackPlatforms = useMemo(() => {
    const present = new Set(
      orders.filter((o) => selectedIds.has(o.id) && isAcknowledgeTarget(o)).map((o) => o.platform));
    return (['COUPANG', 'ELEVENST', 'LOTTEON'] as const).filter((platform) => present.has(platform));
  }, [orders, selectedIds, isAcknowledgeTarget]);

  // Internal-acknowledge targets = Coupang · 11st · LotteON confirmation targets without an internal stage yet, 11st visit
  // pickup excluded (D1 · FEATURE_2610_17 / D12 · FEATURE_2611_23 / D51 · D53 · R50). The server judges again (PLAN §4-6).
  const isInternalTarget = useCallback(
    (o: OrderItem) => isAcknowledgeTarget(o) && (o.platform === 'COUPANG' || o.platform === 'LOTTEON' || (o.platform === 'ELEVENST' && !o.visitPickup)) && o.internalStage == null,
    [isAcknowledgeTarget]);
  // [주문 상태 갱신] sends only the selected Coupang orders (FEATURE_2610_17 / D12).
  const refreshTargetIds = useMemo(
    () => orders.filter((o) => selectedIds.has(o.id) && o.platform === 'COUPANG').map((o) => o.id),
    [orders, selectedIds]);
  // 해제 대상 = 「내부 상품준비중」만. 발송대기중은 먼저 [예약 취소] 한다(D18 행1·행2).
  const isReleaseTarget = useCallback((o: OrderItem) => o.internalStage === 'INTERNAL_PREPARING', []);

  const internalTargetIds = useMemo(
    () => orders.filter((o) => selectedIds.has(o.id) && isInternalTarget(o)).map((o) => o.id),
    [orders, selectedIds, isInternalTarget]
  );
  const releaseTargetIds = useMemo(
    () => orders.filter((o) => selectedIds.has(o.id) && isReleaseTarget(o)).map((o) => o.id),
    [orders, selectedIds, isReleaseTarget]
  );
  // D14 — 발주처리로 보낼 주문 중 내부 단계가 있는 것이 하나라도 있으면 안내 Modal 을 1회 띄운다.
  // 예약 취소 대상 = 「발송대기중」(D18 행2).
  const cancelTargetIds = useMemo(
    () => orders.filter((o) => selectedIds.has(o.id) && o.internalStage === 'AWAITING_SHIPMENT').map((o) => o.id),
    [orders, selectedIds]
  );
  // 저장된 송장으로 발송 대상 = 내부 단계 주문(D18 🔁). 송장 유무·단계는 서버가 다시 판정한다.
  const storedTargetIds = useMemo(
    () => orders.filter((o) => selectedIds.has(o.id) && o.internalStage != null).map((o) => o.id),
    [orders, selectedIds]
  );
  const ackIncludesInternal = useMemo(
    () => orders.some((o) => ackTargetIds.includes(o.id) && o.internalStage != null),
    [orders, ackTargetIds]
  );
  const selectedOrderCount = useMemo(() => countOrders(orders.filter((o) => selectedIds.has(o.id))), [orders, selectedIds]);
  const ackTargetOrderCount = useMemo(
    () => countOrders(orders.filter((o) => selectedIds.has(o.id) && isAcknowledgeTarget(o))),
    [orders, selectedIds, isAcknowledgeTarget]
  );

  // Select-all works on the current page's orders only (D7); the selection itself is line ids, so it survives a page
  // change. Picking an order puts every one of its lines in (FEATURE_2611_30 / D16).
  const selectablePaged = useMemo(() => paged.filter(isSelectableOrder), [paged, isSelectableOrder]);
  const isPageAllSelected = selectablePaged.length > 0
    && selectablePaged.every((order) => order.lines.every((line) => selectedIds.has(line.id)));

  const toggleOne = (order: OrderGroup) => setSelectedIds((prev) => {
    const next = new Set(prev);   // A new Set is needed for a re-render
    const ids = order.lines.map((line) => line.id);
    if (ids.every((id) => next.has(id))) ids.forEach((id) => next.delete(id));
    else ids.forEach((id) => next.add(id));
    return next;
  });

  // 현재 페이지가 이미 전부 선택돼 있으면 이 페이지 분만 해제한다 — 다른 페이지 선택은 건드리지 않는다.
  const togglePage = () => setSelectedIds((prev) => {
    const next = new Set(prev);
    const ids = selectablePaged.flatMap((order) => order.lines.map((line) => line.id));
    if (isPageAllSelected) ids.forEach((id) => next.delete(id));
    else ids.forEach((id) => next.add(id));
    return next;
  });

  // 목록이 바뀌면 선택은 무효다(조회·동기화·필터 변경).
  const clearSelection = () => {
    setSelectedIds(new Set());
    setAckMessage(null);
  };

  // 발주처리 전송 본문 — 확인(window.confirm · D14 안내 Modal)은 호출부가 끝낸 뒤 부른다.
  const runAcknowledge = async (ids: number[]) => {
    if (ackTimerRef.current) clearTimeout(ackTimerRef.current);
    try {
      setIsAcknowledging(true);
      const result = await orderUseCase.acknowledgeOrders(ids);
      setAckMessage(buildMessage(result));
      setSelectedIds(new Set());
      await load();
      // 성공만 있을 때만 자동 소멸 — 실패·제외가 섞이면 사용자가 읽을 때까지 남긴다(D8).
      if (result.failed.length === 0 && result.skipped.length === 0 && result.unsupported.length === 0) {
        ackTimerRef.current = setTimeout(() => setAckMessage(null), ACK_MESSAGE_TTL);
      }
    } catch (err) {
      // 서버 message 를 살린다 — 사용자가 고칠 수 있는 사유가 여기 담긴다(예약 처리 중 400 포함). 선택은 유지.
      setAckMessage({
        text: extractErrorMessage(err, '발주처리에 실패했습니다. 다시 시도해주세요.'),
        detail: [],
      });
    } finally {
      setIsAcknowledging(false);
    }
  };

  const handleAcknowledge = async () => {
    // 선택 전체가 아니라 발주처리 대상만 보낸다 — 체크박스를 넓히기 전과 같은 요청이 된다.
    const ids = ackTargetIds;
    if (ids.length === 0) return;
    // 내부 발주·발송대기중이 섞이면 D14 안내 Modal 1회로 대신한다 — 확인창을 두 번 띄우지 않는다.
    if (ackIncludesInternal) {
      setConfirmKind('acknowledge');
      return;
    }
    // 되돌릴 수 없다 — 브라우저 confirm 으로 마지막 방어선을 둔다.
    if (!window.confirm(`${ackTargetOrderCount}건을 발주처리합니다. 되돌릴 수 없습니다. 계속할까요?`)) return;
    await runAcknowledge(ids);
  };

  /** 내부 발주처리('mark')·해제('release') — 쿠팡 호출 없음(D1). 해제는 확인창을 거친 뒤 부른다(D18 행1). */
  const runInternal = async (kind: 'mark' | 'release') => {
    const ids = kind === 'mark' ? internalTargetIds : releaseTargetIds;
    if (ids.length === 0) return;
    if (ackTimerRef.current) clearTimeout(ackTimerRef.current);
    try {
      setInternalBusy(kind);
      const result = kind === 'mark'
        ? await orderUseCase.markInternal(ids)
        : await orderUseCase.releaseInternal(ids);
      setAckMessage(buildInternalMessage(kind === 'mark' ? '내부 발주처리 완료' : '내부 발주 해제 완료', result));
      setSelectedIds(new Set());
      await load();
      if (result.skippedOrderIds.length === 0 && result.unsupported.length === 0) {
        ackTimerRef.current = setTimeout(() => setAckMessage(null), ACK_MESSAGE_TTL);
      }
    } catch (err) {
      setAckMessage({ text: extractErrorMessage(err, '처리에 실패했습니다. 다시 시도해주세요.'), detail: [] });
    } finally {
      setInternalBusy(null);
    }
  };

  /** [예약 취소] — 발송대기중 → 「내부 상품준비중」, 송장은 예약 결과에 남는다(D18 행2). 쿠팡 호출 없음. */
  const runCancelReservation = async () => {
    if (cancelTargetIds.length === 0) return;
    if (ackTimerRef.current) clearTimeout(ackTimerRef.current);
    try {
      setInternalBusy('cancel');
      const result = await shippingLabelUseCase.cancelReservedItems(cancelTargetIds);
      setAckMessage(buildInternalMessage('예약 취소 완료', result));
      setSelectedIds(new Set());
      await load();
      setPanelReloadKey((k) => k + 1);
      if (result.skippedOrderIds.length === 0 && result.unsupported.length === 0) {
        ackTimerRef.current = setTimeout(() => setAckMessage(null), ACK_MESSAGE_TTL);
      }
    } catch (err) {
      setAckMessage({ text: extractErrorMessage(err, '예약 취소에 실패했습니다. 다시 시도해주세요.'), detail: [] });
    } finally {
      setInternalBusy(null);
    }
  };

  /**
   * 업로드 모달 열기 — 기본 예약 시각(D12)을 새로 읽고(실패하면 빈 칸) 모달을 다시 마운트한다.
   * `storedIds` = 저장된 송장 모드의 주문 라인 id(D18 🔁). null = 파일 모드([발송처리] 버튼).
   */
  const openConfirm = async (storedIds: number[] | null) => {
    let next: string | null = null;
    try {
      next = (await orderUseCase.getOrderSetting()).nextExecuteAt;
    } catch {
      next = null;
    }
    setDefaultExecuteAt(next);
    setStoredConfirmIds(storedIds);
    setConfirmKey((k) => k + 1);
    setIsConfirmOpen(true);
  };

  /**
   * 선택한 주문을 쿠팡에서 다시 읽어 상태를 맞춘다(PLAN 2609_50).
   *
   * - confirm 이 없다(D15) — 마켓에 쓰지 않는 읽기라 되돌릴 것이 없다.
   * - 50건 상한은 서버가 판정한다(D3). 여기서 미리 막지 않고 서버 400 메시지를 그대로 보여준다.
   * - 메시지 자리는 발주처리와 공유한다(`ackMessage`) — 결과 줄을 둘로 늘리지 않는다.
   */
  const handleRefresh = async () => {
    const ids = refreshTargetIds;
    if (ackTimerRef.current) clearTimeout(ackTimerRef.current);
    try {
      setIsRefreshing(true);
      const result = await orderUseCase.refreshOrders(ids);
      setAckMessage(buildRefreshMessage(result));
      setSelectedIds(new Set());
      await load();
      // 성공만 있을 때만 자동 소멸 — 실패·처리불가가 섞이면 사용자가 읽을 때까지 남긴다.
      if (result.failed.length === 0 && result.unsupported.length === 0) {
        ackTimerRef.current = setTimeout(() => setAckMessage(null), ACK_MESSAGE_TTL);
      }
    } catch (err) {
      // 서버 message 를 살린다(상한 초과 400 이 여기로 온다). 선택은 유지 — 줄여서 다시 누르면 된다.
      setAckMessage({
        text: extractErrorMessage(err, '주문 상태 갱신에 실패했습니다. 다시 시도해주세요.'),
        detail: [],
      });
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleSync = async () => {
    setError('');
    clearSelection();
    try {
      const targets = await orderUseCase.getSyncTargets(selectedSellerId || undefined);
      // 채널이 선택돼 있으면 그 대상 1개만 돌린다(D7).
      const scoped = selectedAccountId === ''
        ? targets
        : targets.filter((t) => t.accountId === selectedAccountId);
      if (scoped.length === 0) {
        setError('동기화할 채널이 없습니다.');
        return;
      }
      await runSync(scoped);
    } catch {
      setError('동기화 대상을 불러오지 못했습니다.');
    }
  };

  // 판매자를 바꾸면 채널 선택을 푼다 — 다른 판매자의 계정이 남으면 목록이 영문 없이 0건이 된다.
  const handleSellerChange = (value: number | '') => {
    setSelectedSellerId(value);
    setSelectedAccountId('');
    clearSelection();
  };

  const handleAccountChange = (value: number | '') => {
    setSelectedAccountId(value);
    setCurrentPage(0);
    clearSelection();
  };

  // 검색어·칩이 바뀌면 목록이 줄어든다 — 1페이지로 되돌리고, 화면 밖 건이 전송되지 않게 선택을 버린다.
  const handleSearchTermChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(0);
    clearSelection();
  };

  const handleSearchFieldChange = (field: OrderSearchField) => {
    setSearchField(field);
    setCurrentPage(0);
    clearSelection();
  };

  const handleStatusChange = (status: string | null) => {
    setSelectedStatus(status);
    setPaidStage('ALL');
    setCurrentPage(0);
    clearSelection();
  };

  // Same as a 1st-row change: back to page 1 and drop the selection (FEATURE_2610_07 / D15).
  const handlePaidStageChange = (stage: PaidStage) => {
    setPaidStage(stage);
    setCurrentPage(0);
    clearSelection();
  };

  const handleSort = (key: OrderSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setCurrentPage(0);
  };

  // 결과 0건은 에러가 아니다 — OrderTable 의 '조회 결과가 없습니다.' 대신 출고 문구를 쓴다(표 diff 0).
  const showEmpty = hasSearched && !isLoading && error === '' && sorted.length === 0;
  const isMobile = useIsMobile();
  const hasRows = hasSearched && !isLoading && error === '' && sorted.length > 0;
  const ackBar = (docked: boolean) => (
    <AcknowledgeBar
      selectedCount={selectedOrderCount}
      acknowledgeableCount={ackTargetOrderCount}
      acknowledgeLineCount={ackTargetIds.length}
      acknowledgePlatforms={ackPlatforms}
      onAcknowledge={() => void handleAcknowledge()}
      isSubmitting={isAcknowledging}
      internalCount={internalTargetIds.length}
      releaseCount={releaseTargetIds.length}
      onInternalAcknowledge={() => void runInternal('mark')}
      onReleaseInternal={() => setConfirmKind('release')}
      cancelCount={cancelTargetIds.length}
      onCancelReservation={() => void runCancelReservation()}
      storedCount={storedTargetIds.length}
      onShipStored={() => void openConfirm(storedTargetIds)}
      internalBusy={internalBusy}
      onRefresh={() => void handleRefresh()}
      refreshableCount={refreshTargetIds.length}
      isRefreshing={isRefreshing}
      canAcknowledge={isAdmin}
      pageSize={pageSize}
      onPageSizeChange={(n) => { setPageSize(n); setCurrentPage(0); }}
      message={ackMessage}
      docked={docked}
    />
  );

  return (
    <PageContainer
      title="출고관리"
      action={
        <>
          <p className="text-sm text-gray-500 whitespace-nowrap max-md:hidden">
            마지막 동기화:{' '}
            <span className="font-medium text-gray-700">{formatRelativeTime(lastSyncedAt)}</span>
          </p>
          <OrderSyncPill
            className="md:hidden"
            lastSyncedAt={lastSyncedAt}
            hasIncompleteChannel={syncTargets.some(isSyncIncomplete)}
            isSyncing={isSyncing}
            disabled={isSyncing}
            onClick={() => void handleSync()}
          />
        </>
      }
    >
      <ShipmentFilterCard
        sellers={sellers}
        selectedSellerId={selectedSellerId}
        onSellerChange={handleSellerChange}
        channelOptions={channelOptions}
        selectedAccountId={selectedAccountId}
        onAccountChange={handleAccountChange}
        onSearch={() => { clearSelection(); void load(); }}
        onSync={handleSync}
        isLoading={isLoading}
        isSyncing={isSyncing}
        resultCount={visibleOrders.length}
        canDownload={isAdmin}
        onDownload={() => { setPreviewSource('instruct'); setIsPreviewOpen(true); }}
        onDownloadInternal={() => { setPreviewSource('internal'); setIsPreviewOpen(true); }}
        onOpenConfirm={() => void openConfirm(null)}
        searchField={searchField}
        onSearchFieldChange={handleSearchFieldChange}
        searchTerm={searchTerm}
        onSearchTermChange={handleSearchTermChange}
      />

      {isAdmin && (
        <ReservedShipmentPanel
          useCase={shippingLabelUseCase}
          reloadKey={panelReloadKey}
          onChanged={() => void load()}
        />
      )}

      <div className="space-y-2">
        <OrderStatusFilter
          selectedStatus={selectedStatus}
          onStatusChange={handleStatusChange}
          counts={statusCounts}
          canceledCount={0}
          statuses={SHIPMENT_STATUSES}
          showCanceledChip={false}
          equalWidth
          requireSelection
        />
        {selectedStatus === 'PAID' && (
          <PaidStageFilter orders={paidScoped} selected={paidStage} onChange={handlePaidStageChange} />
        )}
      </div>

      {/* 바는 showEmpty 분기 밖에 둔다 — 결과 0건이어도 페이지 크기 select 는 남아야 한다. */}
      {/* Below 768px it moves after the list, docked, and only with rows (FEATURE_2611_32 / D12). */}
      {!isMobile && ackBar(false)}
      {/* The docked bar has no page-size select — below 768px it sits above the list. */}
      {isMobile && hasRows && (
        <div className="flex justify-end">
          <PageSizeSelect value={pageSize} onChange={(n) => { setPageSize(n); setCurrentPage(0); }} />
        </div>
      )}

      {showEmpty ? (
        <Card padded={false}>
          <StateBlock variant="empty" message="발송할 주문이 없습니다." />
        </Card>
      ) : (
        <OrderTable
          orders={paged}
          isLoading={isLoading}
          error={error}
          hasSearched={hasSearched}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          onRowClick={setSelectedOrder}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          // [송장 수정] is per order, ADMIN only; the dialog is `StoredInvoiceModal` below (FEATURE_2611_30 / D16).
          onEditInvoice={isAdmin ? (order) => setInvoiceOrder(order.lines[0]) : undefined}
          // 비-ADMIN 에게는 선택 열 자체를 만들지 않는다(서버가 403 인 체크박스를 그리지 않는다).
          selection={isAdmin
            ? { selectedIds, isSelectable: isSelectableOrder, onToggle: toggleOne, onTogglePage: togglePage, isPageAllSelected }
            : undefined}
        />
      )}
      {isMobile && hasRows && ackBar(true)}

      {/* key remount resets the modal's sheet state when the order changes or the modal closes
          (it is always rendered, so it never unmounts on its own). */}
      <OrderDetailsModal
        key={selectedOrder?.id ?? 'none'}
        order={selectedOrder}
        onClose={(didSucceed) => {
          setSelectedOrder(null);
          if (didSucceed) void load();
        }}
        onRefreshed={async () => {
          // 목록을 다시 불러와 같은 주문의 새 행으로 교체한다 — 모달은 닫지 않는다(PLAN 2609_50 D13).
          // 목록에서 사라졌으면 `?? null` 이 모달을 닫고, 재조회가 실패하면(null) 그대로 둔다.
          const rows = await load();
          if (rows) setSelectedOrder(rows.find((o) => o.id === selectedOrder?.id) ?? null);
        }}
        isAdmin={isAdmin}
        useCase={shippingLabelUseCase}
        orderUseCase={orderUseCase}
      />

      <ShipmentConfirmModal
        key={confirmKey}
        isOpen={isConfirmOpen}
        onClose={(didSucceed) => {
          setIsConfirmOpen(false);
          // 발송처리에 성공하면 배송지시로 바뀐 행이 목록에서 빠져야 한다. 예약이면 배지·현황이 바뀐다.
          if (didSucceed) {
            // 저장된 송장 모드는 선택한 주문을 보냈다 — 선택을 비운다(파일 모드는 선택을 쓰지 않는다).
            if (storedConfirmIds != null) setSelectedIds(new Set());
            void load();
            setPanelReloadKey((k) => k + 1);
          }
        }}
        useCase={shippingLabelUseCase}
        defaultExecuteAt={defaultExecuteAt}
        storedOrderItemIds={storedConfirmIds}
      />

      {isAdmin && (
        <StoredInvoiceModal
          key={invoiceOrder?.externalOrderId ?? 'none'}
          externalOrderId={invoiceOrder?.externalOrderId ?? null}
          platform={invoiceOrder?.platform ?? null}
          useCase={shippingLabelUseCase}
          onClose={(didChange) => {
            setInvoiceOrder(null);
            // 송장이 바뀌면 현황 카드의 송장 칸도 바뀐다(발송대기중 주문).
            if (didChange) setPanelReloadKey((k) => k + 1);
          }}
        />
      )}

      <ShippingLabelPreviewModal
        open={isPreviewOpen}
        onOpenChange={setIsPreviewOpen}
        sellerId={selectedSellerId || undefined}
        isAdmin={isAdmin}
        useCase={shippingLabelUseCase}
        source={previewSource}
      />

      <SyncProgressModal
        open={syncModalOpen}
        channels={syncChannels}
        doneCount={syncCursor}
        isRunning={isSyncing}
        canceled={syncCanceled}
        onCancel={cancelSync}
        onRetryFailed={() => void runSync(failedTargets)}
        onClose={closeSyncModal}
      />

      {/* D14 — 문구 시작 "예약된 주문입니다…" 고정. 진행 = 즉시 발주처리, 성공 묶음만 서버가 예약을 해제한다. */}
      <ConfirmDialog
        isOpen={confirmKind === 'acknowledge'}
        title="예약된 주문 포함"
        message="예약된 주문입니다. 마켓에 지금 발주처리하면 해당 주문의 내부 발주·예약 발송이 해제됩니다. 계속할까요?"
        confirmText="발주처리"
        isDangerous
        onConfirm={() => { setConfirmKind(null); void runAcknowledge(ackTargetIds); }}
        onCancel={() => setConfirmKind(null)}
      />
      {/* D18 행1 — 접수시트를 받았는지는 저장하지 않는다(PLAN §7). 조건 문구를 항상 보여준다. */}
      <ConfirmDialog
        isOpen={confirmKind === 'release'}
        title="내부 발주 해제"
        message="내부 발주를 해제하고 결제완료로 되돌립니다. 이미 접수시트를 받은 주문이면 택배사에 택배 접수 취소가 필요합니다."
        confirmText="해제"
        onConfirm={() => { setConfirmKind(null); void runInternal('release'); }}
        onCancel={() => setConfirmKind(null)}
      />
    </PageContainer>
  );
}
