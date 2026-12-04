'use client';

import { useState } from 'react';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { Button } from '@/presentation/components/ui/Button';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type {
  MasterProductResponse,
  MasterStockResult,
  MasterUnitInput,
} from '@/domain/entities/MasterProductEntity';
import { STOCK_MODE_LONG_LABEL, masterSoldOutState, shortageLabel } from '../../masterStock';
import { MasterStockResultList } from '../../components/MasterStockResultList';
import { UnitStockDialog } from './UnitStockDialog';

interface MasterStockPanelProps {
  master: MasterProductResponse;
  useCase: MasterProductUseCase;
  onChanged: () => void;
}

type UnitDialog = 'FIX' | 'TO_ACTUAL' | null;
type ModeConfirm = 'TO_ACTUAL_SOLD_OUT' | 'TO_ALWAYS' | null;

const CONFIRM_MESSAGE: Record<Exclude<ModeConfirm, null>, string> = {
  TO_ACTUAL_SOLD_OUT: '품절 중인 마스터라 낱개 재고를 0 으로 두고 실제 재고 모드로 바꿉니다. 풀 때 낱개 재고를 입력하세요.',
  TO_ALWAYS: '상시 입고 모드로 바꾸면 품절이 아닌 옵션은 9999개로 바로 마켓에 나갑니다.',
};

const CONFIRM_TEXT: Record<Exclude<ModeConfirm, null>, string> = {
  TO_ACTUAL_SOLD_OUT: '실제 재고 모드로 바꾸기',
  TO_ALWAYS: '상시 입고 모드로 바꾸기',
};

/**
 * Stock management mode panel of the master detail (FEATURE_2612_03).
 *
 * **Purpose**: shows the mode (「상시 입고」 · 「실제 재고」), the component unit stocks and shortages, and runs
 * the unit stock fix and the mode switch.
 * **File**: src/app/dashboard/master-products/[id]/components/MasterStockPanel.tsx
 *
 * **Usage**:
 * ```tsx
 * {master && <MasterStockPanel master={master} useCase={masterUseCase} onChanged={load} />}
 * ```
 *
 * ⚠️ The four mode-switch branches (and what happens to channel stocks) are decided by the server — PLAN §3-5.
 *    The screen only picks the request: a sold-out master switches to ACTUAL without units, otherwise units first.
 * ❌ Do not write channel stocks from the screen here — every change goes through the master stock endpoints.
 */
export function MasterStockPanel({ master, useCase, onChanged }: MasterStockPanelProps) {
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<MasterStockResult[] | null>(null);
  const [error, setError] = useState('');
  const [unitDialog, setUnitDialog] = useState<UnitDialog>(null);
  const [confirm, setConfirm] = useState<ModeConfirm>(null);

  const isActual = master.stockMode === 'ACTUAL';

  const run = async (call: () => Promise<MasterStockResult>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await call();
      setResults([res]);
      setUnitDialog(null);
      setConfirm(null);
      onChanged();
    } catch (e: unknown) {
      setUnitDialog(null);
      setConfirm(null);
      setError(extractErrorMessage(e, '저장에 실패했습니다.'));
    } finally {
      setBusy(false);
    }
  };

  const handleToActualClick = () => {
    if (masterSoldOutState(master.options) === 'SOLD_OUT') setConfirm('TO_ACTUAL_SOLD_OUT');
    else setUnitDialog('TO_ACTUAL');
  };

  const handleUnitSubmit = (units: MasterUnitInput[]) => {
    if (unitDialog === 'FIX') {
      void run(() => useCase.saveUnitStocks(master.id, { units, release: false }));
    } else if (unitDialog === 'TO_ACTUAL') {
      void run(() => useCase.changeStockMode(master.id, { stockMode: 'ACTUAL', units }));
    }
  };

  const handleConfirm = () => {
    if (confirm === 'TO_ACTUAL_SOLD_OUT') {
      void run(() => useCase.changeStockMode(master.id, { stockMode: 'ACTUAL' }));
    } else if (confirm === 'TO_ALWAYS') {
      void run(() => useCase.changeStockMode(master.id, { stockMode: 'ALWAYS_STOCKED' }));
    }
  };

  return (
    <div className="rounded border border-gray-200 p-3 space-y-2">
      <p className="text-sm text-gray-700">
        재고 관리 방식: <span className="font-semibold">{STOCK_MODE_LONG_LABEL[master.stockMode]}</span>
      </p>

      <ul className="space-y-1">
        {master.components.map((c) => {
          const shortage = shortageLabel(c.shortUnits);
          if (!isActual && shortage === null) return null;
          return (
            <li key={c.productId} className="text-sm text-gray-700">
              {isActual ? `${c.productName} 낱개 ${c.unitStock ?? 0}개` : c.productName}
              {shortage !== null && <span className="text-red-700"> · {shortage}</span>}
            </li>
          );
        })}
      </ul>

      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {results && <MasterStockResultList results={results} onClose={() => setResults(null)} />}

      <div className="flex gap-2 max-md:flex-wrap">
        {isActual ? (
          <>
            <Button size="sm" variant="secondary" onClick={() => setUnitDialog('FIX')} disabled={busy}>
              낱개 재고 고치기
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setConfirm('TO_ALWAYS')} disabled={busy}>
              상시 입고 모드로 바꾸기
            </Button>
          </>
        ) : (
          <Button size="sm" variant="secondary" onClick={handleToActualClick} disabled={busy}>
            실제 재고 모드로 바꾸기
          </Button>
        )}
      </div>

      <UnitStockDialog
        isOpen={unitDialog !== null}
        masterId={master.id}
        useCase={useCase}
        submitLabel={unitDialog === 'TO_ACTUAL' ? '실제 재고 모드로 바꾸기' : '저장'}
        busy={busy}
        onSubmit={handleUnitSubmit}
        onClose={() => setUnitDialog(null)}
      />

      <ConfirmDialog
        isOpen={confirm !== null}
        title="재고 관리 방식"
        message={confirm ? CONFIRM_MESSAGE[confirm] : ''}
        confirmText={confirm ? CONFIRM_TEXT[confirm] : undefined}
        isLoading={busy}
        onConfirm={handleConfirm}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
