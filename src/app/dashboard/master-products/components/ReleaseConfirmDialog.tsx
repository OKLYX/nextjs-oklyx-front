'use client';

import { useEffect, useState } from 'react';
import { Modal } from '@/presentation/components/ui/Modal';
import { Button } from '@/presentation/components/ui/Button';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type {
  ActualStockMasterLine,
  ChannelPauseLine,
  MasterProductResponse,
  MasterStockBatchResponse,
  MasterStockResult,
} from '@/domain/entities/MasterProductEntity';
import {
  SELLING_LABEL,
  STOCK_STATE_LABEL,
  channelPauseQuestion,
  isStockStateChanged,
  releaseActionLabel,
  releaseConfirmLines,
} from '../masterStock';

interface ReleaseConfirmDialogProps {
  isOpen: boolean;
  masters: MasterProductResponse[];
  turnOffActualProducts: boolean;
  resume: boolean;
  useCase: MasterProductUseCase;
  onDone: (results: MasterStockResult[]) => void;
  onStale: () => void;
  onError: (message: string) => void;
  onClose: () => void;
}

/**
 * The release confirm of the master detail header and the list bulk button (FEATURE_2612_13 / D51 · D52 · D67 · R16).
 *
 * **Purpose**: shows the release summary, the masters turned to ALWAYS_STOCKED with it (D51 ②) and asks whether the
 * channels paused before should sell again (D67), then releases (E2) or turns the actual products off (E11).
 * **File**: src/app/dashboard/master-products/components/ReleaseConfirmDialog.tsx
 *
 * **Usage**:
 * ```tsx
 * <ReleaseConfirmDialog isOpen={open} masters={[master]} turnOffActualProducts={turnOff} resume={false} useCase={masterUseCase}
 *   onDone={handleDone} onStale={handleStale} onError={setError} onClose={() => setOpen(false)} />
 * ```
 *
 * ⚠️ `turnOffActualProducts` = the D51 ② choice of one master (`masters[0]`) — its actual products are turned off.
 * ⚠️ A 409 means the state moved meanwhile — `onStale` opens the reload alert.
 * ⚠️ `resume` = stopped masters: the same flow through resumeSale, 「판매 재개」 texts (FEATURE_2612_17 / D19).
 * ❌ Do not build the texts here — they come from masterStock.ts.
 */
export function ReleaseConfirmDialog({
  isOpen,
  masters,
  turnOffActualProducts,
  resume,
  useCase,
  onDone,
  onStale,
  onError,
  onClose,
}: ReleaseConfirmDialogProps) {
  const [channelPauses, setChannelPauses] = useState<ChannelPauseLine[]>([]);
  const [offMasters, setOffMasters] = useState<ActualStockMasterLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const idsKey = masters.map((m) => m.id).join(',');
  const first = masters[0];
  const actualProductIds = first ? first.components.filter((c) => c.actualStock).map((c) => c.productId) : [];
  const productsKey = turnOffActualProducts ? actualProductIds.join(',') : '';

  // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    void (async () => {
      setChannelPauses([]);
      setOffMasters([]);
      setLoaded(false);
      setLoadError('');
      try {
        const ids = idsKey === '' ? [] : idsKey.split(',').map(Number);
        const release = await useCase.releasePreview(ids);
        if (!alive) return;
        setChannelPauses(release.channelPauses);
        if (turnOffActualProducts) {
          const productIds = productsKey === '' ? [] : productsKey.split(',').map(Number);
          const off = await useCase.actualStockOffPreview(productIds);
          if (!alive) return;
          setOffMasters(off.masters);
        }
      } catch (e: unknown) {
        if (alive) setLoadError(extractErrorMessage(e, '불러오지 못했습니다.'));
      } finally {
        if (alive) setLoaded(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, [isOpen, idsKey, productsKey, turnOffActualProducts, useCase]);

  const actionLabel = releaseActionLabel(resume);

  const run = async (revive: boolean) => {
    if (busy || !first) return;
    setBusy(true);
    try {
      let res: MasterStockBatchResponse;
      if (turnOffActualProducts) {
        res = await useCase.turnOffActualStock({
          productIds: actualProductIds,
          releaseMasterId: first.id,
          reviveChannelPauses: revive,
          releaseMasterState: resume ? 'STOPPED' : 'SOLD_OUT',
        });
      } else {
        const ids = masters.map((m) => m.id);
        res = resume ? await useCase.resumeSale(ids, revive) : await useCase.releaseSoldOut(ids, revive);
      }
      onDone(res.results);
    } catch (e: unknown) {
      if (isStockStateChanged(e)) onStale();
      else onError(extractErrorMessage(e, `${actionLabel}에 실패했습니다.`));
    } finally {
      setBusy(false);
    }
  };

  const lines = releaseConfirmLines(masters, turnOffActualProducts, resume);
  const becomeAlways = turnOffActualProducts
    ? offMasters.filter((m) => m.becomesAlwaysStocked && m.masterId !== first?.id)
    : [];
  const question = channelPauseQuestion(channelPauses);
  const disabled = busy || !loaded;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={actionLabel}
      disableClose={busy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            취소
          </Button>
          {channelPauses.length === 0 ? (
            <Button onClick={() => void run(false)} disabled={disabled}>
              {actionLabel}
            </Button>
          ) : (
            <>
              <Button variant="secondary" onClick={() => void run(false)} disabled={disabled}>
                그대로 두기
              </Button>
              <Button onClick={() => void run(true)} disabled={disabled}>
                되살리기
              </Button>
            </>
          )}
        </>
      }
    >
      <div className="space-y-2 text-sm text-gray-700">
        {loadError && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</p>}
        <p>{lines[0]}</p>
        <ul className="list-disc pl-5 text-gray-500">
          {lines.slice(1).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        {becomeAlways.length > 0 && (
          <div className="space-y-1">
            <p className="font-medium">함께 상시 입고가 되는 마스터</p>
            <ul className="space-y-0.5">
              {becomeAlways.map((m) => (
                <li key={m.masterId}>
                  {m.masterName} · {m.stockState ? STOCK_STATE_LABEL[m.stockState] : SELLING_LABEL}
                </li>
              ))}
            </ul>
          </div>
        )}
        {question && <p>{question}</p>}
      </div>
    </Modal>
  );
}
