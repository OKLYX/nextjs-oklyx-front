'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import { MasterProductRepositoryImpl } from '@/infrastructure/repositories/MasterProductRepositoryImpl';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import type {
  ActualStockMasterLine,
  MasterStockResult,
  ProductActualStockResponse,
} from '@/domain/entities/MasterProductEntity';
import { Card } from '@/presentation/components/ui/Card';
import { Button } from '@/presentation/components/ui/Button';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { ROUTES } from '@/config/routes';
import { STOCK_MODE_LABEL, STOCK_STATE_LABEL, SELLING_LABEL } from '../../../master-products/masterStock';
import { MasterStockResultList } from '../../../master-products/components/MasterStockResultList';
import { ActualStockOnDialog } from '../../../master-products/components/ActualStockOnDialog';

interface ProductActualStockSectionProps {
  productId: number;
}

/**
 * The 「실제 재고」 section of the product detail (FEATURE_2612_13 / D32 · D34 · D31 · D79 ②): method, current stock, the masters using the product, turn on / off.
 *
 * **File**: src/app/dashboard/products/[id]/components/ProductActualStockSection.tsx
 *
 * **Usage**:
 * ```tsx
 * <ProductActualStockSection productId={product.id} />
 * ```
 *
 * ⚠️ No number input — the stock follows the ledger (D39).
 * ❌ Do not compute the stock or the affected masters here — E12 · E10 are the source.
 */
export function ProductActualStockSection({ productId }: ProductActualStockSectionProps) {
  const useCase = useMemo(() => new MasterProductUseCase(new MasterProductRepositoryImpl()), []);

  const [data, setData] = useState<ProductActualStockResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [results, setResults] = useState<MasterStockResult[] | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [onOpen, setOnOpen] = useState(false);
  const [methodTarget, setMethodTarget] = useState<boolean | null>(null);
  const [offMasters, setOffMasters] = useState<ActualStockMasterLine[] | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setData(await useCase.getProductActualStock(productId));
    } catch (e: unknown) {
      setData(null);
      setLoadError(extractErrorMessage(e, '불러오지 못했습니다.'));
    } finally {
      setLoading(false);
    }
  }, [useCase, productId]);

  // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  /** Shows the result lines (only when a master was affected) and reloads the section. */
  const afterSave = (res: MasterStockResult[]) => {
    setResults(res.length > 0 ? res : null);
    void load();
  };

  const handleMethodConfirm = async () => {
    if (methodTarget === null || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await useCase.changeActualStockMethod(productId, methodTarget);
      setMethodTarget(null);
      afterSave(res.results);
    } catch (e: unknown) {
      setMethodTarget(null);
      setActionError(extractErrorMessage(e, '저장에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const handleOffClick = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const preview = await useCase.actualStockOffPreview([productId]);
      setOffMasters(preview.masters);
    } catch (e: unknown) {
      setActionError(extractErrorMessage(e, '저장에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const handleOffConfirm = async () => {
    if (busy) return;
    setBusy(true);
    setActionError(null);
    try {
      const res = await useCase.turnOffActualStock({ productIds: [productId] });
      setOffMasters(null);
      afterSave(res.results);
    } catch (e: unknown) {
      setOffMasters(null);
      setActionError(extractErrorMessage(e, '저장에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <Card title="실제 재고">
        <div className="space-y-3">
          <div className="h-4 w-32 animate-pulse rounded bg-gray-200" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
        </div>
      </Card>
    );
  }

  if (loadError || !data) {
    return (
      <Card title="실제 재고" className="space-y-3">
        <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{loadError ?? '불러오지 못했습니다.'}</p>
        <Button variant="secondary" size="sm" onClick={() => void load()}>
          다시 시도
        </Button>
      </Card>
    );
  }

  const methodLabel = (perSeller: boolean) => (perSeller ? '판매자별' : '판매자 통합');

  return (
    <Card title="실제 재고" className="space-y-3">
      {actionError && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</p>}
      {results && <MasterStockResultList results={results} onClose={() => setResults(null)} />}

      {data.actualStock ? (
        <>
          <div className="flex gap-2">
            {[false, true].map((perSeller) => (
              <Button
                key={String(perSeller)}
                size="sm"
                variant={data.perSeller === perSeller ? 'primary' : 'secondary'}
                aria-pressed={data.perSeller === perSeller}
                disabled={busy}
                onClick={() => {
                  if (data.perSeller !== perSeller) setMethodTarget(perSeller);
                }}
              >
                {methodLabel(perSeller)}
              </Button>
            ))}
          </div>

          <div className="text-sm text-gray-900">
            {!data.perSeller ? (
              <p>{`${data.unitStock ?? 0}개`}</p>
            ) : data.sellerStocks.length === 0 ? (
              <p>{'0개'}</p>
            ) : (
              <ul className="space-y-0.5">
                {data.sellerStocks.map((s) => (
                  <li key={s.sellerId}>{`${s.sellerName} ${s.unitStock}개`}</li>
                ))}
              </ul>
            )}
          </div>

          <p className="text-xs text-gray-500">입출고 화면의 조정으로 고칩니다</p>

          {data.masters.length > 0 && (
            <div className="space-y-1">
              <p className="text-sm font-medium text-gray-700">{'함께 쓰는 마스터'}</p>
              <MasterLines masters={data.masters} />
            </div>
          )}

          <div>
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => void handleOffClick()}>
              실제 재고 끄기
            </Button>
          </div>
        </>
      ) : (
        <div>
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => setOnOpen(true)}>
            실제 재고로 관리
          </Button>
        </div>
      )}

      <ActualStockOnDialog
        isOpen={onOpen}
        productIds={[productId]}
        currentMasterId={null}
        useCase={useCase}
        onDone={(res) => {
          setOnOpen(false);
          afterSave(res);
        }}
        onClose={() => setOnOpen(false)}
      />

      <ConfirmDialog
        isOpen={methodTarget !== null}
        title="실제 재고"
        message={<ChangedMasters masters={data.masters} />}
        confirmText={methodTarget === null ? undefined : methodLabel(methodTarget)}
        onConfirm={() => void handleMethodConfirm()}
        onCancel={() => setMethodTarget(null)}
        isLoading={busy}
      />

      <ConfirmDialog
        isOpen={offMasters !== null}
        title="실제 재고"
        message={<ChangedMasters masters={offMasters ?? []} showBecomesAlwaysStocked />}
        confirmText="실제 재고 끄기"
        onConfirm={() => void handleOffConfirm()}
        onCancel={() => setOffMasters(null)}
        isDangerous
        isLoading={busy}
      />
    </Card>
  );
}

/** The 「함께 바뀌는 마스터」 body of the method / turn-off confirm; nothing when no master is affected. */
function ChangedMasters({
  masters,
  showBecomesAlwaysStocked = false,
}: {
  masters: ActualStockMasterLine[];
  showBecomesAlwaysStocked?: boolean;
}) {
  if (masters.length === 0) return null;
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium text-gray-700">{'함께 바뀌는 마스터'}</p>
      <MasterLines masters={masters} showBecomesAlwaysStocked={showBecomesAlwaysStocked} />
    </div>
  );
}

/** One line per master: name · stock mode · sold-out state, linked to the master detail. */
function MasterLines({
  masters,
  showBecomesAlwaysStocked = false,
}: {
  masters: ActualStockMasterLine[];
  showBecomesAlwaysStocked?: boolean;
}) {
  return (
    <ul className="space-y-0.5 text-sm">
      {masters.map((m) => (
        <li key={m.masterId}>
          <Link href={ROUTES.MASTER_PRODUCT_DETAIL(m.masterId)} className="text-blue-600 hover:underline">
            {m.masterName} · {STOCK_MODE_LABEL[m.stockMode]} ·{' '}
            {m.stockState ? STOCK_STATE_LABEL[m.stockState] : SELLING_LABEL}
          </Link>
          {showBecomesAlwaysStocked && m.becomesAlwaysStocked && (
            <span className="text-gray-700"> {'(상시 입고가 됨)'}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
