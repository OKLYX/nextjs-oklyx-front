'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageContainer } from '@/presentation/components/PageContainer';
import { Spinner } from '@/presentation/components/Spinner';
import { Pagination } from '@/presentation/components/Pagination';
import { DataCard, DataCardSwitch } from '@/presentation/components/DataCard';
import { NameText } from '@/presentation/components/NameText';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import { resolveThumbUrl } from '@/infrastructure/utils/thumbUrl';
import { detailHrefWithReturn } from '@/infrastructure/utils/listReturn';
import { ROUTES } from '@/config/routes';
import { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import { MasterProductRepositoryImpl } from '@/infrastructure/repositories/MasterProductRepositoryImpl';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { Button } from '@/presentation/components/ui/Button';
import { WorkTabs } from '@/app/dashboard/stock/components/WorkTabs';
import type {
  MasterProductResponse,
  MasterStockResult,
  MasterStockStateCounts,
} from '@/domain/entities/MasterProductEntity';
import {
  parseQuery,
  STOCK_TABS,
  toApiParams,
  toSearchParams,
  type MasterListQuery,
  type StockTab,
} from '../masterListQuery';
import {
  isStockStateChanged,
  releaseConfirmLines,
  soldOutConfirmLines,
  STOCK_STATE_CHANGED_MESSAGE,
} from '../masterStock';
import { MasterProductSearchCard } from './MasterProductSearchCard';
import { MasterStockBadges } from './MasterStockBadges';
import { MasterStockResultList } from './MasterStockResultList';

/**
 * 판매상품 마스터 목록(서버 페이징·정렬·검색) + **생성** 모달 진입점 (83B / 111).
 * File: src/app/dashboard/master-products/components/MasterProductList.tsx
 *
 * ⚠️ 행 액션은 [삭제] 하나뿐이다 — 행 클릭이 상세로 이동하고 **수정은 전부 상세 페이지**에서 한다
 * (편집 지점 단일화). [상세]·[수정] 버튼을 다시 추가하지 말 것.
 * ⚠️ [삭제]는 **하드 삭제**다(2609_72) — 옵션·구성·사진·마켓 미등록 채널이 함께 사라진다.
 *    마켓에 올린 채널이 남아 있으면 서버가 409 로 막고, 그 문구를 그대로 배너에 띄운다.
 *
 * ⚠️ 조회 조건(page/size/sort/q)의 단일 진실원은 **URL** 이다(`useSearchParams` 파생). 같은 값을
 * `useState` 로 이중 보관하지 말 것. 변경은 `updateQuery` 하나로만 하고 `router.replace` 를 쓴다
 * (`push` 는 정렬 한 번 바꿀 때마다 뒤로가기 스택을 오염시킨다). 입력창의 `searchTerm` 은 **아직
 * 커밋되지 않은** 글자라 조회 조건이 아니다 — [검색] 을 눌러야 URL 로 넘어간다.
 *
 * ⚠️ 같은 URL 로 replace 하면 파생값이 그대로라 재조회 이펙트가 돌지 않는다 → URL 이 안 바뀌어도
 * 재조회해야 하는 경로(**같은 조건으로 다시 [검색]**, 삭제 후, 기본 상태에서의 생성)는
 * `reloadTick` 을 올려 강제한다. 앞의 둘은 `updateQuery` 안에서 자동으로 처리된다.
 *
 * FEATURE_2612_03 · 2612_04: row checkboxes; the stock tab (URL `stock`) decides the bulk button — 「판매 중」 · 「일부 품절」 [품절 처리], 「품절」 [품절 해제], 「전체」 none (D3); current page only (D6 · D7); badges = MasterStockBadges.
 */
export function MasterProductList() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';

  // 목록은 마스터 유즈케이스 하나만 쓴다. 생성 폼이 쓰던 나머지 7개는 생성 페이지가 소유한다
  // (`master-products/new/components/MasterProductCreateContainer.tsx`).
  const useCase = useMemo(() => new MasterProductUseCase(new MasterProductRepositoryImpl()), []);

  // URL 문자열로 memo — useSearchParams 객체 동일성에 기대면 부모 리렌더마다 파생값이 새로 생긴다.
  const searchKey = searchParams.toString();
  const query = useMemo(() => parseQuery(new URLSearchParams(searchKey)), [searchKey]);
  const { page, size, sort, q, stock } = query;

  // 입력 중인 검색어는 로컬 state, 커밋된 검색어는 URL(`q`) — 마운트 시 한 번만 URL 에서 가져온다.
  // URL→입력값 역동기화를 넣지 말 것(뒤로가기로 돌아왔을 때 입력이 튄다).
  const [searchTerm, setSearchTerm] = useState(q ?? '');

  const [masters, setMasters] = useState<MasterProductResponse[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [reloadTick, setReloadTick] = useState(0);
  // 확인창 대상. null = 닫힘. busyId 는 기존 것(행 버튼 비활성)을 그대로 쓴다.
  const [deleteTarget, setDeleteTarget] = useState<MasterProductResponse | null>(null);
  const [selected, setSelected] = useState<Set<number>>(() => new Set());
  const [stockBusy, setStockBusy] = useState(false);
  const [stockResults, setStockResults] = useState<MasterStockResult[] | null>(null);
  const [soldOutOpen, setSoldOutOpen] = useState(false);
  const [counts, setCounts] = useState<MasterStockStateCounts | null>(null);
  const [releaseOpen, setReleaseOpen] = useState(false);
  const [staleOpen, setStaleOpen] = useState(false);


  /**
   * 조회 조건 갱신 단일 진입점(툴바·페이지네이션 공용).
   * `patch` 에 `page` 키가 없으면 1페이지로 리셋한다(검색·정렬·크기 변경) — 페이지 이동만 예외.
   *
   * 🔴 바뀐 조건이 지금과 같으면 `router.replace` 는 **아무 일도 하지 않는다**(같은 URL). 그러면
   * 파생값(page/size/sort/q)이 그대로라 재조회 이펙트도 돌지 않아 [검색] 을 눌러도 **요청이 아예
   * 나가지 않는다**(2026-09-23 실제 버그: 한 번 검색한 뒤 같은 검색어로 다시 [검색] → 무반응).
   * [검색] 은 언제나 다시 불러오는 동작이어야 하므로 그 자리에서 `reloadTick` 으로 재조회를 건다.
   * ⚠️ 범위 초과 페이지 보정은 항상 다른 페이지로 가므로 이 분기를 타지 않는다(tick 안 오름).
   */
  const updateQuery = useCallback(
    (patch: Partial<MasterListQuery>) => {
      const next: MasterListQuery = { ...query, ...patch };
      if (!('page' in patch)) next.page = 0;
      const qs = toSearchParams(next).toString();
      // 키 순서에 흔들리지 않게 양쪽 모두 정규화한 쿼리스트링으로 비교한다.
      if (qs === toSearchParams(query).toString()) {
        setReloadTick((tick) => tick + 1);
        return;
      }
      router.replace(`?${qs}`, { scroll: false });
    },
    [query, router],
  );

  const handleSearch = useCallback(() => {
    const next = searchTerm.trim();
    updateQuery({ q: next ? next : undefined });
  }, [searchTerm, updateQuery]);

  const handleTabChange = (next: StockTab) => {
    setSelected(new Set());
    updateQuery({ stock: next === 'ALL' ? undefined : next });
  };

  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    (async () => {
      setIsLoading(true);
      setError('');
      try {
        const [res, nextCounts] = await Promise.all([
          useCase.list(toApiParams({ page, size, sort, q, stock })),
          useCase.getStockStateCounts(q).catch(() => null),
        ]);
        if (!alive) return;
        // 범위 초과 페이지(?page=99 직접 진입, 조건 변경으로 총 페이지 감소)는 마지막 페이지로 1회 보정.
        // URL 이 실제로 바뀌므로 이 이펙트가 다시 돌고, 보정 후엔 조건이 자연 해제된다(가드 불필요).
        if (res.totalPages > 0 && page >= res.totalPages) {
          updateQuery({ page: res.totalPages - 1 });
          return;
        }
        setCounts(nextCounts);
        setMasters(res.content);
        setSelected(new Set());
        setTotalElements(res.totalElements);
        setTotalPages(res.totalPages);
      } catch {
        if (alive) {
          setError('판매상품 마스터를 불러오지 못했습니다.');
          setCounts(null);
        }
      } finally {
        if (alive) setIsLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [useCase, isAdmin, page, size, sort, q, stock, reloadTick, updateQuery]);

  /** 삭제 후: URL 은 그대로 두고 현재 페이지만 재조회. */
  const reloadCurrent = useCallback(() => setReloadTick((tick) => tick + 1), []);

  const selectedMasters = masters.filter((m) => selected.has(m.id));
  const allChecked = masters.length > 0 && masters.every((m) => selected.has(m.id));

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const toggleAll = (checked: boolean) => setSelected(checked ? new Set(masters.map((m) => m.id)) : new Set());

  const handleSoldOut = async () => {
    setStockBusy(true);
    setError('');
    try {
      const res = await useCase.soldOut([...selected]);
      setStockResults(res.results);
      setSoldOutOpen(false);
      reloadCurrent();
    } catch (e) {
      setSoldOutOpen(false);
      setError(extractErrorMessage(e, '품절 처리에 실패했습니다.'));
    } finally {
      setStockBusy(false);
    }
  };

  // Runs from the release confirm (FEATURE_2612_04 / D17); a 409 opens the reload alert (D25).
  const handleRelease = async () => {
    setStockBusy(true);
    setError('');
    try {
      const res = await useCase.releaseSoldOut([...selected]);
      setStockResults(res.results);
      setReleaseOpen(false);
      reloadCurrent();
    } catch (e) {
      setReleaseOpen(false);
      if (isStockStateChanged(e)) {
        setStaleOpen(true);
      } else {
        setError(extractErrorMessage(e, '품절 해제에 실패했습니다.'));
      }
    } finally {
      setStockBusy(false);
    }
  };

  const soldOutLines = soldOutConfirmLines(selectedMasters);
  const releaseLines = releaseConfirmLines(selectedMasters);

  const handleDelete = async () => {
    const target = deleteTarget;
    if (!target) return;
    setError('');
    setBusyId(target.id);
    try {
      await useCase.remove(target.id);
      setDeleteTarget(null);
      // 마지막 항목을 지워 현재 페이지가 비면 이전 페이지로(로컬 state 가 아니라 URL 로 이동).
      if (masters.length === 1 && page > 0) {
        updateQuery({ page: page - 1 });
      } else {
        reloadCurrent();
      }
    } catch (e) {
      // 실패 이유는 배너가 말한다 — 창을 띄운 채 겹치지 않는다.
      setDeleteTarget(null);
      setError(extractErrorMessage(e, '삭제에 실패했습니다.'));
    } finally {
      setBusyId(null);
    }
  };

  // Narrow-screen cards (FEATURE_2610_31 D14): the app's master row — photo, name, 「구성상품」 · 「옵션」 counts and [삭제] on
  // the right. A tap opens the master like a row tap.
  const renderCards = () =>
    masters.map((m) => (
      <DataCard
        key={m.id}
        onClick={() => router.push(detailHrefWithReturn(ROUTES.MASTER_PRODUCT_DETAIL(m.id), searchKey))}
        selection={{ checked: selected.has(m.id), onChange: () => toggle(m.id), label: `${m.name} 선택` }}
        badges={<MasterStockBadges stockMode={m.stockMode} options={m.options} shortageUnits={m.shortageUnits} />}
        image={
          <div className="h-20 w-20 overflow-hidden rounded bg-gray-100">
            {m.sourceImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resolveThumbUrl(m.sourceImageUrl)} alt={m.name} className="h-full w-full object-contain" />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">없음</span>
            )}
          </div>
        }
        title={<NameText kind="product" name={m.name} className="font-semibold" />}
        trailing={
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setDeleteTarget(m);
            }}
            disabled={busyId === m.id}
            className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
          >
            삭제
          </button>
        }
        body={
          <div className="text-sm text-gray-900">
            <p>구성상품: {m.components.length}</p>
            <p>옵션: {m.options.length}</p>
          </div>
        }
      />
    ));

  if (!isAdmin) {
    return (
      <PageContainer>
        <p className="text-sm text-gray-500">접근 권한이 없습니다.</p>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="판매상품 마스터">
      <MasterProductSearchCard
        searchTerm={searchTerm}
        onSearchTermChange={setSearchTerm}
        onSearch={handleSearch}
        size={size}
        onSizeChange={(next) => updateQuery({ size: next })}
        sort={sort}
        onSortChange={(next) => updateQuery({ sort: next })}
        isLoading={isLoading}
        resultCount={totalElements}
      />

      <WorkTabs
        tabs={STOCK_TABS.map((tab) => ({
          value: tab.value,
          label: counts ? `${tab.label} (${counts[tab.countKey]})` : tab.label,
        }))}
        value={stock ?? 'ALL'}
        onChange={handleTabChange}
      />

      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <div className="flex items-center gap-2 max-md:flex-wrap">
        <span className="text-sm text-gray-700">선택 {selected.size}개</span>
        {(stock === 'IN_STOCK' || stock === 'PARTIAL') && (
          <Button
            size="sm"
            variant="danger"
            onClick={() => setSoldOutOpen(true)}
            disabled={selected.size === 0 || stockBusy}
          >
            {stockBusy ? <Spinner label="처리 중..." /> : '품절 처리'}
          </Button>
        )}
        {stock === 'SOLD_OUT' && (
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setReleaseOpen(true)}
            disabled={selected.size === 0 || stockBusy}
          >
            {stockBusy ? <Spinner label="처리 중..." /> : '품절 해제'}
          </Button>
        )}
      </div>

      {stockResults && <MasterStockResultList results={stockResults} onClose={() => setStockResults(null)} />}

      <DataCardSwitch
        placement="page"
        renderCards={renderCards}
        ready={!isLoading && masters.length > 0}
        className="rounded-lg bg-white shadow list-table-scroll"
        cardsToolbar={
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={allChecked} onChange={(e) => toggleAll(e.target.checked)} />
            전체 선택
          </label>
        }
      >
        {isLoading ? (
          <div className="flex min-h-32 items-center justify-center">
            <Spinner size={24} label="불러오는 중..." />
          </div>
        ) : (
          <table>
            <thead className="bg-gray-100 border-b border-gray-200">
              <tr className="text-left text-sm text-gray-600">
                <th className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allChecked}
                    onChange={(e) => toggleAll(e.target.checked)}
                    aria-label="전체 선택"
                  />
                </th>
                <th className="px-4 py-3">사진</th>
                <th className="px-4 py-3">이름</th>
                <th className="px-4 py-3">구성상품</th>
                <th className="px-4 py-3">옵션</th>
                <th className="px-4 py-3">액션</th>
              </tr>
            </thead>
            <tbody>
              {masters.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-sm text-gray-500">
                    {q || stock ? '검색 결과가 없습니다.' : '등록된 판매상품 마스터가 없습니다.'}
                  </td>
                </tr>
              ) : (
                masters.map((m) => (
                  <tr
                    key={m.id}
                    className="cursor-pointer border-b border-gray-100 text-sm text-gray-900 hover:bg-gray-50"
                    onClick={() =>
                      router.push(
                        detailHrefWithReturn(ROUTES.MASTER_PRODUCT_DETAIL(m.id), searchKey),
                      )
                    }
                  >
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={selected.has(m.id)}
                        onChange={() => toggle(m.id)}
                        onClick={(e) => e.stopPropagation()}
                        aria-label={`${m.name} 선택`}
                      />
                    </td>
                    <td className="px-4 py-2">
                      <div className="h-24 w-24 overflow-hidden rounded bg-gray-100">
                        {m.sourceImageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={resolveThumbUrl(m.sourceImageUrl)}
                            alt={m.name}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-[10px] text-gray-400">
                            없음
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-medium">
                      <NameText kind="product" name={m.name} inTable />
                    </td>
                    <td className="px-4 py-3">{m.components.length}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span>{m.options.length}</span>
                        <MasterStockBadges stockMode={m.stockMode} options={m.options} shortageUnits={m.shortageUnits} />
                      </div>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(m)}
                          disabled={busyId === m.id}
                          className="rounded border border-red-300 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          삭제
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </DataCardSwitch>

      {totalPages > 1 && (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          onPageChange={(next) => updateQuery({ page: next })}
        />
      )}

      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title="마스터 삭제"
        confirmText="삭제"
        isDangerous
        isLoading={busyId !== null && busyId === deleteTarget?.id}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
        message={
          <div className="space-y-2 text-left">
            <p>
              <span className="font-medium">{deleteTarget?.name}</span> 을(를) 삭제합니다.
              <span className="text-red-600"> 되돌릴 수 없습니다.</span>
            </p>
            <ul className="list-disc pl-5 text-sm text-gray-600">
              <li>
                옵션 {deleteTarget?.options.length}개 · 구성상품 {deleteTarget?.components.length}개와
                사진이 함께 삭제됩니다
              </li>
              <li>마켓에 올리지 않은 채널은 함께 삭제됩니다</li>
              <li>마켓에 올린 채널이 있으면 삭제되지 않습니다 — 먼저 [연결 해제] 하세요</li>
              <li>
                연결 해제한 판매상품이 이 마스터의 사진을 쓰고 있었다면 상세 이미지가 깨질 수 있습니다
              </li>
            </ul>
          </div>
        }
      />

      <ConfirmDialog
        isOpen={soldOutOpen}
        title="품절 처리"
        confirmText="품절 처리"
        isDangerous
        isLoading={stockBusy}
        onConfirm={handleSoldOut}
        onCancel={() => setSoldOutOpen(false)}
        message={
          <div className="space-y-2 text-left">
            <p>{soldOutLines[0]}</p>
            <ul className="list-disc pl-5 text-sm text-gray-600">
              {soldOutLines.slice(1).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        }
      />

      <ConfirmDialog
        isOpen={releaseOpen}
        title="품절 해제"
        confirmText="품절 해제"
        isLoading={stockBusy}
        onConfirm={handleRelease}
        onCancel={() => setReleaseOpen(false)}
        message={
          <div className="space-y-2 text-left">
            <p>{releaseLines[0]}</p>
            <ul className="list-disc pl-5 text-sm text-gray-600">
              {releaseLines.slice(1).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        }
      />

      <ConfirmDialog
        isOpen={staleOpen}
        title="품절 해제"
        message={STOCK_STATE_CHANGED_MESSAGE}
        confirmText="새로 불러오기"
        onConfirm={() => {
          setStaleOpen(false);
          reloadCurrent();
        }}
      />
    </PageContainer>
  );
}
