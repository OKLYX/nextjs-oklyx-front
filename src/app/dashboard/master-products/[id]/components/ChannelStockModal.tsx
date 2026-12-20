'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Spinner } from '@/presentation/components/Spinner';
import { ListingRegistrationUseCase } from '@/application/usecases/ListingRegistrationUseCase';
import { ListingRegistrationRepositoryImpl } from '@/infrastructure/repositories/ListingRegistrationRepositoryImpl';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import type {
  ChannelStockUpdateResponse,
  ListingOptionSummary,
} from '@/domain/entities/ListingRegistrationEntity';
import { Button } from '@/presentation/components/ui/Button';
import { Modal } from '@/presentation/components/ui/Modal';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import { MasterProductRepositoryImpl } from '@/infrastructure/repositories/MasterProductRepositoryImpl';
import type {
  MasterStockMode,
  MasterStockResult,
} from '@/domain/entities/MasterProductEntity';
import { MasterStockResultList } from '../../components/MasterStockResultList';
import {
  channelSoldOut,
  isStockStateChanged,
  masterSoldOutState,
  SALE_PAUSE_LABEL,
  SALE_STOPPED_MESSAGE,
  SELLING_LABEL,
  STOCK_STATE_CHANGED_MESSAGE,
} from '@/app/dashboard/master-products/masterStock';

interface ChannelStockModalProps {
  listingId: number;
  masterId: number;
  stockMode: MasterStockMode;
  // The master itself is sold out (every option 0) — used for an ALWAYS_STOCKED master only.
  masterSoldOut: boolean;
  // FEATURE_2612_17 / D12: the sale of the master is stopped — no top button.
  saleStopped: boolean;
  // "판매자명 · 플랫폼" — which channel these numbers belong to (the matrix has many cells).
  channelLabel: string;
  onSaved: () => void;
  onClose: () => void;
}

/**
 * 채널(셀)별 옵션 재고 편집 모달 (102/103).
 * File: src/app/dashboard/master-products/[id]/components/ChannelStockModal.tsx
 *
 * 마스터 옵션 재고가 기본값이고, 이 모달은 **그 채널만 더 낮은 재고**로 조정한다.
 * - 빈칸 = 상속(마스터 값 사용), `0` = 품절. 둘은 다른 값이라 같은 표시로 뭉개지 않는다.
 * - 상한(`maxStock`)은 **백엔드가 SSOT** — 프론트에서 마스터 옵션 목록으로 재계산하지 않는다.
 * - 저장은 **변경된 행만 담아 1회 bulk PUT**(옵션마다 호출하지 않는다). 변경이 없으면
 *   요청 없이 닫는다 — 백엔드가 빈 배열을 400 으로 막는다.
 * - 비활성(43에서 체크 해제) 옵션은 **숨긴다**(사용자 결정 2026-09-02). 그 채널에서 팔지 않는
 *   옵션의 재고는 화면에서 의미가 없다. 값 자체는 백엔드에 남아 있어 재활성화하면 그대로 살아난다.
 * - 헤더에 `channelLabel`(판매자 · 플랫폼)을 찍는다 — 매트릭스 셀마다 열리는 모달이라
 *   어느 채널을 고치는 중인지 모달 안에서 확인할 수 있어야 한다.
 * FEATURE_2612_03: stockMode decides the row — ALWAYS_STOCKED = [판매중]/[품절] (legacy numbers keep the input); channel-only rows keep the input.
 * ACTUAL = state text only, [이 채널 일시 정지] = E7 · [이 채널 재개] = E6 (FEATURE_2612_13 / D68 · D75); ALWAYS_STOCKED = [이 채널 품절] (0 for every active row) · [품절 해제] = E6.
 * FEATURE_2612_04 / D7 · D18 · D23: one button — [품절 해제] when every active row is 0 or the master is sold out, else [이 채널 품절]; a 409 shows the reload alert (D25).
 * FEATURE_2612_17 / D12: a stopped master hides the top button and shows SALE_STOPPED_MESSAGE; saving stock numbers stays allowed.
 */
export function ChannelStockModal({
  listingId,
  masterId,
  stockMode,
  masterSoldOut,
  saleStopped,
  channelLabel,
  onSaved,
  onClose,
}: ChannelStockModalProps) {
  const useCase = useMemo(
    () => new ListingRegistrationUseCase(new ListingRegistrationRepositoryImpl()),
    [],
  );

  const [rows, setRows] = useState<ListingOptionSummary[]>([]);
  // 행별 입력 버퍼. '' = 상속(저장 시 null 로 전송).
  const [draft, setDraft] = useState<Record<number, number | ''>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [result, setResult] = useState<ChannelStockUpdateResponse | null>(null);
  const masterUseCase = useMemo(() => new MasterProductUseCase(new MasterProductRepositoryImpl()), []);
  const [busy, setBusy] = useState<'SOLD_OUT' | 'RELEASE' | null>(null);
  const [stockResult, setStockResult] = useState<MasterStockResult | null>(null);
  const [staleOpen, setStaleOpen] = useState(false);
  const [staleMessage, setStaleMessage] = useState(STOCK_STATE_CHANGED_MESSAGE);
  const [liveMasterSoldOut, setLiveMasterSoldOut] = useState(masterSoldOut);
  const [liveSaleStopped, setLiveSaleStopped] = useState(saleStopped);
  const [staleShown, setStaleShown] = useState(false);

  // Hide inactive options and reseed the input buffer from the server values.
  // ⚠️ `?? ''` only — `0`(품절) must stay `0`, never collapse into '' with `||`.
  const applyOptions = useCallback((options: ListingOptionSummary[]) => {
    const visible = options.filter((o) => o.active);
    setRows(visible);
    setDraft(Object.fromEntries(visible.map((o) => [o.optionId, o.stockQuantity ?? ''])));
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setIsLoading(true);
      setError('');
      try {
        const res = await useCase.getListingOptions(listingId);
        if (!alive) return;
        applyOptions(res.options);
      } catch {
        if (alive) setError('옵션 재고를 불러오지 못했습니다.');
      } finally {
        if (alive) setIsLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [useCase, listingId, applyOptions]);

  // ⚠️ 비교는 항상 `=== ''` — `0`(품절)과 ''(상속)을 falsy 로 뭉개면 안 된다.
  const dirty = rows.filter((r) => (draft[r.optionId] ?? '') !== (r.stockQuantity ?? ''));
  const invalid = rows.some(
    (r) => draft[r.optionId] !== '' && Number(draft[r.optionId]) > r.maxStock,
  );

  const handleSave = async () => {
    if (dirty.length === 0) {
      handleClose();
      return;
    }
    setIsSaving(true);
    setError('');
    setResult(null);
    try {
      const res = await useCase.setOptionStocks(listingId, {
        stocks: dirty.map((r) => ({
          optionId: r.optionId,
          stockQuantity: draft[r.optionId] === '' ? null : Number(draft[r.optionId]),
        })),
      });
      // FEATURE_2611_19 / D7 · D8: a Coupang, LotteON, 11st or ESM listing sends the saved stock to
      // the market right away and answers needsResync = false. For other platforms needsResync keeps
      // its old rule (not DRAFT) and the notice asks for [수정 요청].
      if (res.listing.needsResync) {
        setNotice('등록된 셀입니다 — 마켓 반영은 [수정 요청]이 필요합니다.');
        applyOptions(res.listing.options);
        onSaved();
        return;
      }
      // Nothing saved-only or failed → close. Otherwise keep the modal open with the lines (a failed
      // line = saved, the market refused).
      applyOptions(res.listing.options);
      setResult(res);
      onSaved();
      if (res.skipped.length === 0 && res.failed.length === 0) onClose();
    } catch (e: unknown) {
      // 백엔드 400 문구(상한 초과·소속 아님 등)를 그대로 노출한다.
      setError(extractErrorMessage(e, '재고 저장에 실패했습니다.'));
    } finally {
      setIsSaving(false);
    }
  };

  // [이 채널 품절]: 0 for every active option of this listing (PLAN §3-2) — the modal stays open.
  const handleChannelSoldOut = async () => {
    if (busy !== null) return;
    setBusy('SOLD_OUT');
    setError('');
    setNotice('');
    setResult(null);
    setStockResult(null);
    try {
      const res = await useCase.setOptionStocks(listingId, {
        stocks: rows.map((r) => ({ optionId: r.optionId, stockQuantity: 0 })),
      });
      if (res.listing.needsResync) {
        setNotice('등록된 셀입니다 — 마켓 반영은 [수정 요청]이 필요합니다.');
      } else {
        setResult(res);
      }
      applyOptions(res.listing.options);
      onSaved();
    } catch (e: unknown) {
      setError(extractErrorMessage(e, '품절 처리에 실패했습니다.'));
    } finally {
      setBusy(null);
    }
  };

  // E6: the only place that calls the channel release.
  const runRelease = async () => {
    if (busy !== null) return;
    setBusy('RELEASE');
    setError('');
    setNotice('');
    setResult(null);
    setStockResult(null);
    try {
      const res = await masterUseCase.releaseChannelSoldOut(masterId, listingId);
      setStockResult(res);
      const fresh = await useCase.getListingOptions(listingId);
      applyOptions(fresh.options);
      onSaved();
    } catch (e: unknown) {
      if (isStockStateChanged(e)) {
        setStaleMessage(extractErrorMessage(e, STOCK_STATE_CHANGED_MESSAGE));
        setStaleOpen(true);
        setStaleShown(true);
      } else {
        setError(extractErrorMessage(e, '품절 해제에 실패했습니다.'));
      }
    } finally {
      setBusy(null);
    }
  };

  const handleReleaseClick = () => {
    void runRelease();
  };

  // FEATURE_2612_13 / D68: E7 — pause every active option of this channel of an ACTUAL master.
  const handleChannelPause = async () => {
    if (busy !== null) return;
    setBusy('SOLD_OUT');
    setError('');
    setNotice('');
    setResult(null);
    setStockResult(null);
    try {
      const res = await masterUseCase.pauseChannel(masterId, listingId);
      setStockResult(res);
      const fresh = await useCase.getListingOptions(listingId);
      applyOptions(fresh.options);
      onSaved();
    } catch (e: unknown) {
      setError(extractErrorMessage(e, '품절 처리에 실패했습니다.'));
    } finally {
      setBusy(null);
    }
  };

  const handleClose = () => {
    if (staleShown) onSaved();
    onClose();
  };

  const reloadOptions = async () => {
    setError('');
    try {
      const [res, master] = await Promise.all([useCase.getListingOptions(listingId), masterUseCase.getById(masterId)]);
      applyOptions(res.options);
      setLiveMasterSoldOut(masterSoldOutState(master.options) === 'SOLD_OUT');
      setLiveSaleStopped(master.stockState === 'STOPPED');
    } catch {
      setError('옵션 재고를 불러오지 못했습니다.');
    }
  };

  const isLinked = (r: ListingOptionSummary) => r.masterOptionId != null && !r.channelOnly;
  const hasChannelOnly = rows.some((r) => !isLinked(r));
  const channelIsSoldOut = channelSoldOut(liveMasterSoldOut, rows.map((r) => r.stockQuantity));
  const channelPaused = rows.some((r) => isLinked(r) && r.salePause != null);
  const toggleBase = 'rounded px-2 py-1 text-xs font-medium disabled:opacity-50';
  const toggleOn = `${toggleBase} bg-blue-600 text-white`;
  const toggleOff = `${toggleBase} border border-gray-300 text-gray-700`;

  return (
    <Modal
      isOpen
      onClose={handleClose}
      title="채널별 재고 설정"
    >
      <p className="truncate text-xs text-gray-500">{channelLabel}</p>

      {error && <p className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {stockResult && (
        <div className="mb-4">
          <MasterStockResultList results={[stockResult]} onClose={() => setStockResult(null)} />
        </div>
      )}
      {notice && (
        <p className="mb-4 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">{notice}</p>
      )}

      {result && (
        <div className="mb-4 space-y-1">
          {result.pushed > 0 && (
            <p className="rounded bg-green-50 px-3 py-2 text-sm text-green-700">
              마켓에 {result.pushed}건 반영했습니다.
            </p>
          )}
          {result.skipped.length > 0 && (
            <p className="rounded bg-gray-50 px-3 py-2 text-sm text-gray-600">
              아직 마켓에 없는 옵션은 저장만 했습니다: {result.skipped.join(', ')}. [마켓에 올리기] 시
              이 재고로 올라갑니다.
            </p>
          )}
          {result.failed.map((f) => (
            <p key={f.optionName} className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">
              마켓 반영 실패(저장은 됨): {f.optionName} — {f.message}. 다음 [수정 요청] 때 이 재고로
              나갑니다.
            </p>
          ))}
        </div>
      )}

      {isLoading ? (
        <div className="flex min-h-32 items-center justify-center">
          <Spinner size={24} label="불러오는 중..." />
        </div>
      ) : rows.length === 0 ? (
        <p className="text-sm text-gray-500">이 채널에 재고를 설정할 활성 옵션이 없습니다.</p>
      ) : (
        <>
          {liveSaleStopped ? (
            <p className="mb-3 text-sm text-gray-500">{SALE_STOPPED_MESSAGE}</p>
          ) : (
            <div className="mb-3 flex gap-2 max-md:flex-wrap">
              {stockMode === 'ACTUAL' ? (
                <button
                  type="button"
                  onClick={channelPaused ? handleReleaseClick : handleChannelPause}
                  disabled={isLoading || isSaving || busy !== null}
                  className="flex items-center gap-1 rounded border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                >
                  {busy !== null ? <Spinner label="처리 중..." /> : channelPaused ? '이 채널 재개' : '이 채널 일시 정지'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={channelIsSoldOut ? handleReleaseClick : handleChannelSoldOut}
                  disabled={isLoading || isSaving || busy !== null}
                  className="flex items-center gap-1 rounded border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                >
                  {busy !== null ? <Spinner label="처리 중..." /> : channelIsSoldOut ? '품절 해제' : '이 채널 품절'}
                </button>
              )}
            </div>
          )}
          {stockMode === 'ACTUAL' ? (
            <p className="mb-3 text-[11px] text-gray-500">
              실제 재고 마스터는 채널마다 숫자를 넣지 않습니다 — 이 채널 일시 정지 · 재개만 합니다.
            </p>
          ) : (
            hasChannelOnly && (
              <p className="mb-3 text-[11px] text-gray-500">
                비우면 마스터 재고를 그대로 사용하고, 0은 품절입니다. 마스터 재고보다 크게 설정할 수
                없습니다.
              </p>
            )
          )}
          <ul className="max-h-80 space-y-2 overflow-y-auto">
            {rows.map((r) => {
              const value = draft[r.optionId] ?? '';
              const over = value !== '' && Number(value) > r.maxStock;
              const linked = isLinked(r);
              if (linked && stockMode === 'ACTUAL') {
                return (
                  <li key={r.optionId} className="rounded border border-gray-200 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm text-gray-900">{r.optionName}</span>
                      {r.salePause != null ? (
                        <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                          {SALE_PAUSE_LABEL[r.salePause]}
                        </span>
                      ) : (
                        <span className="shrink-0 text-sm text-gray-600">
                          {SELLING_LABEL} {`재고 ${r.stockQuantity ?? r.maxStock}개`}
                        </span>
                      )}
                    </div>
                  </li>
                );
              }
              const legacyNumber = linked && r.stockQuantity !== null && r.stockQuantity !== 0;
              if (linked && !legacyNumber) {
                const soldOut = value !== '' && Number(value) === 0;
                const masterZero = r.maxStock === 0;
                return (
                  <li key={r.optionId} className="rounded border border-gray-200 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm text-gray-900">{r.optionName}</span>
                      <button
                        type="button"
                        aria-pressed={!soldOut}
                        disabled={masterZero}
                        onClick={() => setDraft((prev) => ({ ...prev, [r.optionId]: '' }))}
                        className={!soldOut ? toggleOn : toggleOff}
                      >
                        판매중
                      </button>
                      <button
                        type="button"
                        aria-pressed={soldOut}
                        onClick={() => setDraft((prev) => ({ ...prev, [r.optionId]: 0 }))}
                        className={soldOut ? toggleOn : toggleOff}
                      >
                        품절
                      </button>
                    </div>
                    {masterZero && (
                      <p className="mt-1 text-[11px] text-amber-700">
                        마스터가 품절이라 이 채널만 팔 수 없습니다 — [품절 해제]를 쓰세요
                      </p>
                    )}
                  </li>
                );
              }
              return (
                <li key={r.optionId} className="rounded border border-gray-200 px-3 py-2">
                  <div className="flex items-center gap-2">
                    {/* min-w-0 so a long option name truncates instead of squeezing the badge. */}
                    <span className="min-w-0 flex-1 truncate text-sm text-gray-900">
                      {r.optionName}
                    </span>
                    {value === '' ? (
                      <span className="shrink-0 rounded bg-blue-50 px-1.5 py-0.5 text-[11px] font-medium text-blue-700">
                        마스터 재고 기본값 사용중
                      </span>
                    ) : (
                      Number(value) === 0 && (
                        <span className="shrink-0 rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                          품절
                        </span>
                      )
                    )}
                    <input
                      type="number"
                      min={0}
                      max={r.maxStock}
                      step={1}
                      className="w-24 rounded border border-gray-300 px-2 py-1 text-sm text-gray-900"
                      placeholder={`마스터 ${r.maxStock}`}
                      value={value}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          [r.optionId]: e.target.value === '' ? '' : Number(e.target.value),
                        }))
                      }
                    />
                  </div>
                  {over && (
                    <p className="mt-1 text-[11px] text-red-600">
                      마스터 재고({r.maxStock})보다 클 수 없습니다
                    </p>
                  )}
                  {legacyNumber && (
                    <p className="mt-1 text-[11px] text-gray-500">예전에 넣은 재고 — 비우면 9999 로 나갑니다</p>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <div className="mt-5 flex justify-end gap-2 max-md:flex-wrap">
        <button
          type="button"
          onClick={handleClose}
          disabled={isSaving}
          className="rounded border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
        >
          취소
        </button>
        <Button
          type="button"
          onClick={handleSave}
          disabled={isLoading || isSaving || invalid || dirty.length === 0}
          size="sm"
          className="flex items-center gap-1"
        >
          {isSaving ? <Spinner label="저장 중..." /> : '저장'}
        </Button>
      </div>

      <ConfirmDialog
        nested
        isOpen={staleOpen}
        title="품절 해제"
        message={staleMessage}
        confirmText="새로 불러오기"
        onConfirm={() => {
          setStaleOpen(false);
          void reloadOptions();
        }}
      />
    </Modal>
  );
}
