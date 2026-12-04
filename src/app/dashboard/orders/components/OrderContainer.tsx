'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ROUTES } from '@/config/routes';
import { OrderRepositoryImpl } from '@/infrastructure/repositories/OrderRepositoryImpl';
import { OrderUseCase } from '@/application/usecases/OrderUseCase';
import { SellerRepositoryImpl } from '@/infrastructure/repositories/SellerRepositoryImpl';
import { SellerUseCase } from '@/application/usecases/SellerUseCase';
import { ShippingLabelRepositoryImpl } from '@/infrastructure/repositories/ShippingLabelRepositoryImpl';
import { ShippingLabelUseCase } from '@/application/usecases/ShippingLabelUseCase';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import type { OrderGroup, OrderItem, OrderSortKey } from '@/domain/entities/OrderEntity';
import { CANCELED_FILTER, compareOrders, countOrders, groupOrders, isOrderCancelled, matchesOrderSearch, orderKey } from '@/domain/entities/OrderEntity';
import type { OrderSearchField } from '@/domain/entities/OrderEntity';
import {
  RECENT_PERIOD, buildPeriodOptions, isMonthPeriod, toPeriodRange,
} from '@/domain/entities/OrderPeriod';
import type { SyncTarget } from '@/application/dto/OrderDTOs';
import { isSyncIncomplete } from '@/application/dto/OrderDTOs';
import { formatRelativeTime } from '@/domain/entities/DateTimeFormat';
import type { Seller } from '@/domain/entities/SellerEntity';
import { PageContainer } from '@/presentation/components/PageContainer';
import { useOrderSync } from '@/presentation/hooks/useOrderSync';
import { OrderSearchCard } from './OrderSearchCard';
import { channelOptionLabel } from './OrderSearchCard';
import type { ChannelOption } from './OrderSearchCard';
import { OrderStatusFilter } from './OrderStatusFilter';
import { OrderSyncPill } from './OrderSyncPill';
import { OrderTable } from './OrderTable';
import { OrderDetailsModal } from './OrderDetailsModal';
import { SyncProgressModal } from './SyncProgressModal';
import { PeriodBackfillDialog } from './PeriodBackfillDialog';
import { platformDisplayName } from '@/config/platforms';

const PAGE_SIZE = 20;

const CHANNEL_NOT_SYNCABLE = '동기화할 수 없는 채널입니다(비활성).';

export function OrderContainer() {
  const orderUseCase = useMemo(() => new OrderUseCase(new OrderRepositoryImpl()), []);
  const router = useRouter();
  const searchParams = useSearchParams();
  const deepLinkLineId = searchParams.get('orderLineId');
  const sellerUseCase = useMemo(() => new SellerUseCase(new SellerRepositoryImpl()), []);
  const shippingLabelUseCase = useMemo(
    () => new ShippingLabelUseCase(new ShippingLabelRepositoryImpl()),
    []
  );

  // 상세 모달의 단건 발송처리 섹션이 계속 쓴다(송장시트·발송처리 버튼은 출고관리로 옮겼다).
  const isAdmin = useAuthStore((s) => s.user?.role === 'ADMIN');

  const [sellers, setSellers] = useState<Seller[]>([]);
  const [selectedSellerId, setSelectedSellerId] = useState<number | ''>('');
  const [selectedAccountId, setSelectedAccountId] = useState<number | ''>('');
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<OrderSortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selectedOrder, setSelectedOrder] = useState<OrderItem | null>(null);
  const [syncTargets, setSyncTargets] = useState<SyncTarget[]>([]);
  // Period shown in the dropdown: picked but not yet applied to the list (needs [조회]).
  const [selectedPeriod, setSelectedPeriod] = useState<string>(RECENT_PERIOD);
  // Period the current list actually holds. The stale notice reads THIS one — reading
  // selectedPeriod would hide the notice when the select is reverted while the list is still 8월.
  const [appliedPeriod, setAppliedPeriod] = useState<string>(RECENT_PERIOD);
  const [searchField, setSearchField] = useState<OrderSearchField>('customer');
  const [searchTerm, setSearchTerm] = useState('');
  // Months that have orders — only used to label options '(데이터 없음)'.
  const [monthsWithData, setMonthsWithData] = useState<ReadonlySet<string>>(new Set());
  const periodOptions = useMemo(() => buildPeriodOptions(monthsWithData), [monthsWithData]);
  // Empty month to offer a backfill for. null = the dialog stays closed.
  const [backfillPrompt, setBackfillPrompt] = useState<{ period: string; label: string } | null>(null);
  // Suppresses a second prompt for the same scope in this session (PLAN D10) — asking once is
  // enough whether the user accepted, declined or the backfill failed. A ref because the value
  // never needs a re-render and the search callback must see the latest one.
  const askedPeriodsRef = useRef<Set<string>>(new Set());
  // Whether the progress modal is currently showing a backfill run: [재시도] means something
  // different on each path (a regular sync would overwrite the "last sync" banner, PLAN D5).
  const [isBackfillRun, setIsBackfillRun] = useState(false);
  const backfillPeriodRef = useRef<string | null>(null);

  // Opened from the 「재고 부족 주문」 alert (FEATURE_2612_03 D52): read that one line, never search the list — it may be outside the current period.
  useEffect(() => {
    if (!deepLinkLineId) return;
    void (async () => {
      try {
        setSelectedOrder(await orderUseCase.getOrderRow(Number(deepLinkLineId)));
      } catch {
        // Unknown or inaccessible line: show the list only.
      }
    })();
  }, [deepLinkLineId, orderUseCase]);

  // Reuse existing SellerUseCase.getAll() for the seller dropdown
  useEffect(() => {
    const loadSellers = async () => {
      try {
        const result = await sellerUseCase.getAll();
        setSellers(result);
      } catch {
        // Non-blocking: dropdown falls back to '전체' only
      }
    };
    loadSellers();
  }, [sellerUseCase]);

  // Fetched once on entry and deliberately not refetched after a search or sync: the sync window is
  // only 14 days, so new orders are almost always in the current month, and refetching on every
  // search would make the dropdown labels flicker. A failure only costs the labels.
  useEffect(() => {
    orderUseCase.getOrderMonths()
      .then((rows) => setMonthsWithData(new Set(rows.map((r) => r.ym))))
      .catch(() => { /* labels only — the query itself still works */ });
  }, [orderUseCase]);

  // Banner source: the server-persisted per-channel sync status. Failures only hide the banner.
  // Returns the fetched rows (null on failure) so the caller can reuse them without a second call.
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

  // On first entry: load all sellers' orders without requiring a search click.
  // (The banner's last sync time comes from the fetched syncTargets.)
  useEffect(() => {
    const loadInitialOrders = async () => {
      try {
        setIsLoading(true);
        const result = await orderUseCase.getOrders();
        setOrders(result);
        setHasSearched(true);
        await loadSyncTargets('');
      } catch {
        setError('주문 조회에 실패했습니다. 다시 시도해주세요.');
      } finally {
        setIsLoading(false);
      }
    };
    loadInitialOrders();
  }, [orderUseCase, loadSyncTargets]);

  // 동기화 루프가 끝난 뒤의 목록 재조회. 화면마다 다르므로 훅에 넘긴다.
  // 훅보다 먼저 선언한다(useCallback 은 TDZ).
  // 조회한 행을 돌려준다(실패하면 null) — 상세 모달의 상태 갱신이 "같은 id 의 새 행" 을 집어야 하기
  // 때문이다(PLAN 2609_50 D13). 기존 호출부는 반환값을 무시하므로 영향이 없다(`loadSyncTargets` 와 같은 모양).
  const refetchAfterSync = useCallback(async (): Promise<OrderItem[] | null> => {
    // The per-call `orders` payload is scoped by the sellerId parameter, so it is not reused —
    // the list is refetched once after the loop instead.
    try {
      const result = await orderUseCase.getOrders(
        selectedSellerId || undefined,
        toPeriodRange(selectedPeriod)
      );
      setOrders(result);
      setAppliedPeriod(selectedPeriod);
      setHasSearched(true);
      setCurrentPage(0);
      return result;
    } catch {
      setError('주문 목록을 불러오지 못했습니다.');
      return null;
    }
  }, [orderUseCase, selectedSellerId, selectedPeriod]);

  // 훅은 목록을 모른다 — 조회 결과를 삼키고 void 로 맞춰 준다(훅의 콜백 시그니처를 바꾸지 않는다).
  const refetchAfterSyncVoid = useCallback(async () => { await refetchAfterSync(); }, [refetchAfterSync]);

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

  const {
    runChannels, runSync, applyChannelErrors, failedTargets,
    isSyncing, syncChannels, syncCursor, syncCanceled, syncModalOpen, syncResult,
    cancelSync, closeSyncModal, stopSyncing, clearSyncResult,
  } = useOrderSync({ onAfterSync: refetchAfterSyncVoid, onSyncSettled: handleSyncSettled });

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

  // 채널 옵션 = 동기화 대상 ∪ 조회된 목록의 계정(PLAN 2609_15 D7-a).
  // ⚠️ 대상(활성 계정)만으로 채우면 비활성 채널의 과거 주문이 필터에서 영영 사라진다.
  const channelOptions = useMemo<ChannelOption[]>(() => {
    const byId = new Map<number, ChannelOption>();
    syncTargets.forEach((t) => byId.set(t.accountId, {
      accountId: t.accountId,
      label: channelOptionLabel(t.accountId, t.accountAlias),
      syncable: true,
    }));
    orders.forEach((o) => {
      if (byId.has(o.marketplaceAccountId)) return;
      // 목록에만 있는 계정은 이름을 모른다.
      byId.set(o.marketplaceAccountId, {
        accountId: o.marketplaceAccountId,
        label: channelOptionLabel(o.marketplaceAccountId, null),
        syncable: false,
      });
    });
    return [...byId.values()].sort((a, b) => a.accountId - b.accountId);
  }, [syncTargets, orders]);

  const selectedChannel = useMemo(
    () => channelOptions.find((c) => c.accountId === selectedAccountId),
    [channelOptions, selectedAccountId]
  );
  // 조회는 되고 동기화는 안 되는 상태를 그대로 드러낸다(D7-a).
  const syncDisabledReason =
    selectedAccountId !== '' && selectedChannel && !selectedChannel.syncable
      ? CHANNEL_NOT_SYNCABLE
      : undefined;

  // Period (server) -> channel -> search -> status -> sort -> page, same order as before. Filtering is per line; an order
  // shows when at least one of its lines is left, and every count is a number of orders (FEATURE_2611_30 / D17).
  const groups = useMemo(() => groupOrders(orders), [orders]);

  const channelFilteredOrders = useMemo(
    () => (selectedAccountId === ''
      ? orders
      : orders.filter((o) => o.marketplaceAccountId === selectedAccountId)),
    [orders, selectedAccountId]
  );

  const searchedOrders = useMemo(
    () => channelFilteredOrders.filter((o) => matchesOrderSearch(o, searchField, searchTerm)),
    [channelFilteredOrders, searchField, searchTerm]
  );

  const searchedGroups = useMemo((): OrderGroup[] => {
    const keys = new Set(searchedOrders.map(orderKey));
    return groups.filter((group) => keys.has(group.key));
  }, [groups, searchedOrders]);

  // Count distinct orders per status for the filter button badges (unaffected by selection).
  // Fully-canceled lines are left out; an order whose every line is fully canceled is counted by 「취소항목」 below.
  const statusCounts = useMemo(() => {
    const live = searchedOrders.filter((o) => !o.cancelled);
    return Array.from(new Set(live.map((o) => o.status))).reduce<Record<string, number>>((acc, status) => {
      acc[status] = countOrders(live.filter((o) => o.status === status));
      return acc;
    }, {});
  }, [searchedOrders]);

  // Fully-canceled orders surfaced under the 취소항목 chip. 판정은 서버가 소유한다(PLAN 2609_26 D26)
  // — 출고중지(hold)로만 전량이 빠진 주문도 여기 들어온다.
  const canceledCount = useMemo(() => searchedGroups.filter(isOrderCancelled).length, [searchedGroups]);

  // Apply the selected filter before sorting/paging:
  // - CANCELED_FILTER: only fully-canceled orders
  // - a status code: that status, excluding fully-canceled ones
  // - null: all orders except fully-canceled (those live under 취소항목)
  const liveGroups = useMemo((): OrderGroup[] => searchedGroups.filter((group) => !isOrderCancelled(group)), [searchedGroups]);
  const filteredOrders = useMemo((): OrderGroup[] => {
    if (selectedStatus === CANCELED_FILTER) return searchedGroups.filter(isOrderCancelled);
    if (selectedStatus == null) return liveGroups;
    const keys = new Set(
      searchedOrders.filter((o) => o.status === selectedStatus && !o.cancelled).map(orderKey),
    );
    return searchedGroups.filter((group) => keys.has(group.key));
  }, [searchedGroups, searchedOrders, selectedStatus, liveGroups]);

  const sortedOrders = useMemo(() => {
    if (sortKey == null) return filteredOrders;
    const copy = [...filteredOrders];
    copy.sort((a, b) => compareOrders(a, b, sortKey, sortDir));
    return copy;
  }, [filteredOrders, sortKey, sortDir]);

  const totalPages = Math.ceil(sortedOrders.length / PAGE_SIZE);

  const pagedOrders = useMemo(
    () => sortedOrders.slice(currentPage * PAGE_SIZE, currentPage * PAGE_SIZE + PAGE_SIZE),
    [sortedOrders, currentPage]
  );

  const handleSearch = async () => {
    try {
      setIsLoading(true);
      setError('');
      clearSyncResult();
      const result = await orderUseCase.getOrders(
        selectedSellerId || undefined,
        toPeriodRange(selectedPeriod)
      );
      setOrders(result);
      setAppliedPeriod(selectedPeriod);
      setHasSearched(true);
      setCurrentPage(0);
      await loadSyncTargets(selectedSellerId);

      // Empty month -> offer to fetch it from Coupang once (PLAN D1). '최근 2주' never asks:
      // it is already inside the sync window, so empty there means there is really nothing.
      const key = `${selectedSellerId || 'all'}:${selectedPeriod}`;
      if (result.length === 0 && isMonthPeriod(selectedPeriod) && !askedPeriodsRef.current.has(key)) {
        askedPeriodsRef.current.add(key);   // recorded when asked - declining does not re-ask
        const label = periodOptions.find((o) => o.value === selectedPeriod)?.label ?? selectedPeriod;
        setBackfillPrompt({ period: selectedPeriod, label });
      }
    } catch {
      setError('주문 조회에 실패했습니다. 다시 시도해주세요.');
      setOrders([]);
    } finally {
      setIsLoading(false);
    }
  };

  // 표준 동기화 진입점. 백필 플래그를 내리는 건 화면 몫이다(훅은 백필의 존재를 모른다).
  const startSync = (targets: SyncTarget[]) => {
    setIsBackfillRun(false);
    setError('');
    return runSync(targets);
  };

  // Backfills one month, account by account. Borrows the shared channel runner but calls the period
  // endpoint, refetches the selected period afterwards and deliberately leaves the sync banners
  // alone (the server records no channel status for a period backfill, PLAN 2609_10 D5).
  // retryTargets: the progress modal's [재시도] path - only those channels run again.
  const runPeriodBackfill = async (period: string, retryTargets?: SyncTarget[]) => {
    const range = toPeriodRange(period);
    if (!range) return;                                   // RECENT guard - unreachable
    let targets: SyncTarget[];
    if (retryTargets) {
      targets = retryTargets;
    } else {
      try {
        targets = await orderUseCase.getSyncTargets(selectedSellerId || undefined);   // PLAN D12
      } catch {
        setError('동기화 대상을 불러오지 못했습니다.');
        return;
      }
    }
    if (targets.length === 0) {
      setError('불러올 채널이 없습니다.');
      return;
    }

    setIsBackfillRun(true);
    backfillPeriodRef.current = period;
    setError('');

    let newOrders = 0;
    let skipped = 0;
    await runChannels(targets, async (target) => {
      const result = await orderUseCase.syncPeriod(target.accountId, range);
      newOrders += result.newOrders;                      // PLAN D9
      skipped += result.skippedAccounts;                  // 2609_48 D6
      return result.skippedAccounts > 0 ? 'skipped' : 'success';
    });
    // 백필은 루프 직후 스피너를 푼다(표준 동기화는 재조회까지 끝낸 뒤 — 현행 유지).
    stopSyncing();

    // Refetch the period that was backfilled - the month the screen was looking at.
    try {
      const refreshed = await orderUseCase.getOrders(selectedSellerId || undefined, range);
      setOrders(refreshed);
      setCurrentPage(0);
      if (skipped > 0) {
        // A skipped channel was never queried, so "there are none" would be a lie (2609_48 D6).
        setError('이미 동기화 중이라 일부 채널을 불러오지 못했습니다. 잠시 후 다시 시도해주세요.');
      } else if (refreshed.length === 0 && newOrders === 0) {
        setError('쿠팡에도 해당 기간 주문이 없습니다.');      // PLAN D11
      }
    } catch {
      setError('주문 목록을 불러오지 못했습니다.');
    }

    // Something landed -> drop the '(데이터 없음)' label from the dropdown (PLAN D15).
    if (newOrders > 0) {
      try {
        const rows = await orderUseCase.getOrderMonths();
        setMonthsWithData(new Set(rows.map((r) => r.ym)));
      } catch { /* label refresh failure is harmless */ }
    }
  };

  const handleSync = async () => {
    try {
      const targets = await orderUseCase.getSyncTargets(selectedSellerId || undefined);
      // 동기화 가능한 채널이 선택돼 있으면 그 대상 1개만 돌린다(PLAN 2609_15 D7).
      const scoped = selectedAccountId === '' || syncDisabledReason
        ? targets
        : targets.filter((t) => t.accountId === selectedAccountId);
      if (scoped.length === 0) {
        setError('동기화할 채널이 없습니다.');
        return;
      }
      await startSync(scoped);
    } catch {
      setError('동기화 대상을 불러오지 못했습니다.');
    }
  };

  const handleRetryFailed = () => {
    if (failedTargets.length === 0) return;
    // Retrying a failed backfill re-runs the backfill for that period - routing it through the
    // regular sync would stamp the "last sync" banner with a period run (PLAN 2609_10 D5).
    if (isBackfillRun && backfillPeriodRef.current) {
      void runPeriodBackfill(backfillPeriodRef.current, failedTargets);
      return;
    }
    void startSync(failedTargets);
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

  // Search input / chip changes reset to page 1 (searching from page 3 would show a blank list).
  const handleSearchTermChange = (value: string) => {
    setSearchTerm(value);
    setCurrentPage(0);
  };

  const handleSearchFieldChange = (field: OrderSearchField) => {
    setSearchField(field);
    setCurrentPage(0);
  };

  // The period only takes effect on [조회] — this just records the picked value.
  const handlePeriodChange = (value: string) => setSelectedPeriod(value);

  // 판매자를 바꾸면 채널 선택을 푼다 — 다른 판매자의 계정이 남으면 목록이 영문 없이 0건이 된다.
  const handleSellerChange = (value: number | '') => {
    setSelectedSellerId(value);
    setSelectedAccountId('');
  };

  const handleAccountChange = (value: number | '') => {
    setSelectedAccountId(value);
    setCurrentPage(0);
  };

  const handleStatusChange = (status: string | null) => {
    setSelectedStatus(status);
    setCurrentPage(0);
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const handleRowClick = (order: OrderItem) => {
    setSelectedOrder(order);
  };

  // Reason text is owned by the server (lastSyncError) — never composed here.
  const nonSuccessTargets = syncTargets.filter(isSyncIncomplete);

  return (
    <PageContainer
      title="주문내역"
      action={
        <>
          <p className="text-sm text-gray-500 whitespace-nowrap max-md:hidden">
            마지막 동기화:{' '}
            <span className="font-medium text-gray-700">{formatRelativeTime(lastSyncedAt)}</span>
          </p>
          <OrderSyncPill
            className="md:hidden"
            lastSyncedAt={lastSyncedAt}
            hasIncompleteChannel={nonSuccessTargets.length > 0}
            isSyncing={isSyncing}
            disabled={isSyncing || syncDisabledReason != null}
            title={syncDisabledReason}
            onClick={() => void handleSync()}
          />
        </>
      }
    >
        <OrderSearchCard
          sellers={sellers}
          selectedSellerId={selectedSellerId}
          onSellerChange={handleSellerChange}
          onSearch={handleSearch}
          onSync={handleSync}
          isLoading={isLoading}
          isSyncing={isSyncing}
          resultCount={searchedGroups.length}
          channelOptions={channelOptions}
          selectedAccountId={selectedAccountId}
          onAccountChange={handleAccountChange}
          syncDisabledReason={syncDisabledReason}
          periodOptions={periodOptions}
          selectedPeriod={selectedPeriod}
          onPeriodChange={handlePeriodChange}
          searchField={searchField}
          onSearchFieldChange={handleSearchFieldChange}
          searchTerm={searchTerm}
          onSearchTermChange={handleSearchTermChange}
          showStaleNotice={isMonthPeriod(appliedPeriod)}
        />

        {syncResult && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4 text-green-800 text-sm">
            동기화 완료 — 신규 {syncResult.newOrders}건, 수정 {syncResult.updatedOrders}건, 취소 {syncResult.canceledUpdated}건
            {/* Only when something was skipped - "건너뜀 0" would just lengthen the usual line (2609_48 D5). */}
            {syncResult.skippedAccounts > 0 && ` · ${syncResult.skippedAccounts}채널은 이미 동기화 중이라 건너뜀`}
          </div>
        )}

        {nonSuccessTargets.length > 0 && (
          <div className="bg-amber-50 border border-amber-200 rounded-lg p-4 text-amber-900 text-sm">
            <p className="font-medium">
              ⚠️ 마지막 동기화가 완료되지 않은 채널이 {nonSuccessTargets.length}개 있습니다
            </p>
            <ul className="mt-2 space-y-1">
              {nonSuccessTargets.map((target) => {
                const reason =
                  target.lastSyncStatus === 'FAILED'
                    ? `(실패) ${target.lastSyncError ?? ''}`.trim()
                    : target.lastSyncError ?? '부분 성공';
                return (
                  <li key={target.accountId} className="line-clamp-2" title={reason}>
                    · {target.sellerName}·{platformDisplayName(target.platform)} — {reason}
                  </li>
                );
              })}
            </ul>
            <button
              onClick={() => void startSync(nonSuccessTargets)}
              disabled={isSyncing}
              className="mt-3 px-4 py-2 border border-amber-300 rounded-lg font-medium hover:bg-amber-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              해당 채널만 다시 조회
            </button>
          </div>
        )}

        <OrderStatusFilter
          selectedStatus={selectedStatus}
          onStatusChange={handleStatusChange}
          counts={statusCounts}
          canceledCount={canceledCount}
          allCount={liveGroups.length}
        />

        <OrderTable
          orders={pagedOrders}
          isLoading={isLoading}
          error={error}
          hasSearched={hasSearched}
          sortKey={sortKey}
          sortDir={sortDir}
          onSort={handleSort}
          onRowClick={handleRowClick}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={handlePageChange}
        />

        {/* key remount resets the modal's sheet state when the order changes or the modal closes
            (it is always rendered, so it never unmounts on its own). */}
        <OrderDetailsModal
          key={selectedOrder?.id ?? 'none'}
          order={selectedOrder}
          onClose={(didSucceed) => {
            setSelectedOrder(null);
            if (deepLinkLineId) router.replace(ROUTES.ORDERS_RETRIEVE);
            // Re-run the current search so the write-back'd 배송지시 row shows up without a full reload.
            if (didSucceed) void handleSearch();
          }}
          onRefreshed={async () => {
            // 목록을 다시 불러와 같은 주문의 새 행으로 교체한다 — 모달은 닫지 않는다(PLAN 2609_50 D13).
            // 재조회가 실패하면(null) 모달을 그대로 둔다: 갱신은 이미 끝났고 배너가 결과를 말해 준다.
            const rows = await refetchAfterSync();
            if (rows) {
              const row = rows.find((o) => o.id === selectedOrder?.id);
              if (row) {
                setSelectedOrder(row);
              } else if (deepLinkLineId && selectedOrder) {
                // A deep-linked order may not be in the list window — re-read that one row (D52).
                setSelectedOrder(await orderUseCase.getOrderRow(selectedOrder.id).catch(() => null));
              } else {
                setSelectedOrder(null);
              }
            }
          }}
          isAdmin={isAdmin}
          useCase={shippingLabelUseCase}
          orderUseCase={orderUseCase}
        />

        <SyncProgressModal
          open={syncModalOpen}
          channels={syncChannels}
          doneCount={syncCursor}
          isRunning={isSyncing}
          canceled={syncCanceled}
          onCancel={cancelSync}
          onRetryFailed={handleRetryFailed}
          onClose={closeSyncModal}
        />

        <PeriodBackfillDialog
          open={backfillPrompt != null}
          periodLabel={backfillPrompt?.label ?? ''}
          onCancel={() => setBackfillPrompt(null)}
          onConfirm={() => {
            const period = backfillPrompt?.period;
            setBackfillPrompt(null);           // close first so it does not stack on the progress modal
            if (period) void runPeriodBackfill(period);
          }}
        />
    </PageContainer>
  );
}
