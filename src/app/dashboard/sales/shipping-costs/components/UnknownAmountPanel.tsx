'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/presentation/components/ui/Button';
import { TableCard } from '@/presentation/components/ui/TableCard';
import { OrderUseCase } from '@/application/usecases/OrderUseCase';
import { OrderRepositoryImpl } from '@/infrastructure/repositories/OrderRepositoryImpl';
import type { ShippingCostUseCase } from '@/application/usecases/ShippingCostUseCase';
import type {
  ShippingCostUnknownParams,
  ShippingCostUnknownRow,
} from '@/domain/entities/ShippingCostEntity';
import { salesChannelLabel } from '@/domain/entities/OrderEntity';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { OrderDetailsModal } from '@/app/dashboard/orders/components/OrderDetailsModal';
import { ParcelCarrierSelect, saveParcelCarrier } from '@/app/dashboard/orders/components/ParcelCarrierSelect';

interface UnknownAmountPanelProps {
  /** Label of the clicked row (「전체」, a seller, a channel or a date) */
  title: string;
  /** Range the clicked 「금액 모름」 number counted (R8) */
  scope: ShippingCostUnknownParams;
  /** The screen's instance — not created again here */
  useCase: ShippingCostUseCase;
  onClose: () => void;
  /** A carrier was set here or in the order detail — the screen reads its numbers again (R12) */
  onChanged: () => void;
}

/**
 * The 「금액 모름」 parcel list of one clicked number on 「정산관리 > 택배비 내역」
 * (FEATURE_2612_01 D1 · D2 · D10 ① · R9 · R10).
 *
 * Opens under the table. Each row shows the packed date, seller, channel, order number, invoice number, carrier and
 * the reason; clicking a row opens the order detail in packing mode by its parcel. Checked rows of one market can get
 * a carrier at once through the shared `ParcelCarrierSelect` · `saveParcelCarrier`; after a save the list and the
 * screen's numbers are read again (R12).
 *
 * **File**: src/app/dashboard/sales/shipping-costs/components/UnknownAmountPanel.tsx
 *
 * **Example**:
 * ```tsx
 * {unknownTarget && (
 *   <UnknownAmountPanel key={scopeKey} title={unknownTarget.label} scope={unknownTarget.scope}
 *     useCase={useCase} onClose={() => setUnknownTarget(null)} onChanged={() => void load()} />
 * )}
 * ```
 *
 * ⚠️ Rows and counts come from the server — the reason text is reasonText as sent.
 * ⚠️ Only rows with carrierPickable get a checkbox; rows of two markets cannot be set together (R9).
 * ❌ Not a popup — the order detail opens over the page, never over another modal.
 */
export function UnknownAmountPanel({ title, scope, useCase, onClose, onChanged }: UnknownAmountPanelProps) {
  const orderUseCase = useMemo(() => new OrderUseCase(new OrderRepositoryImpl()), []);

  const [rows, setRows] = useState<ShippingCostUnknownRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [detailParcelId, setDetailParcelId] = useState<number | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const sectionRef = useRef<HTMLElement>(null);

  // Brings the list into view when it first shows.
  useEffect(() => {
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // Reads on open and after every change; rows gone or no longer pickable leave the selection.
  useEffect(() => {
    let alive = true;
    void (async () => {
      setIsLoading(true);
      setError('');
      try {
        const loaded = await useCase.unknownAmounts(scope);
        if (alive) {
          setRows(loaded);
          setSelected((prev) => prev.filter((id) => loaded.some((r) => r.parcelId === id && r.carrierPickable)));
        }
      } catch (err) {
        if (alive) setError(extractErrorMessage(err, '금액 모름 송장을 불러오지 못했습니다.'));
      } finally {
        if (alive) setIsLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [useCase, scope, reloadTick]);

  const selectedRows = rows.filter((row) => selected.includes(row.parcelId));
  const selectedPlatforms = Array.from(new Set(selectedRows.map((row) => row.platform)));
  const sharedCode =
    selectedRows.length > 0 && selectedRows.every((row) => row.carrierCode === selectedRows[0].carrierCode)
      ? selectedRows[0].carrierCode
      : null;

  const toggle = (parcelId: number) => {
    setSelected((prev) => (prev.includes(parcelId) ? prev.filter((id) => id !== parcelId) : [...prev, parcelId]));
  };

  const handleAssign = async (carrierCode: string | null): Promise<boolean> => {
    const saved = await saveParcelCarrier(orderUseCase, selected, carrierCode);
    if (saved) {
      setSelected([]);
      setReloadTick((t) => t + 1);
      onChanged();
    }
    return saved;
  };

  return (
    <section ref={sectionRef} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 max-md:flex-wrap">
        <div className="flex items-center gap-2 max-md:flex-wrap">
          <h3 className="text-sm font-semibold text-gray-900">금액 모름 송장 · {title}</h3>
          <span className="text-sm text-gray-500">{scope.from} ~ {scope.to}</span>
        </div>
        <Button size="sm" variant="secondary" onClick={onClose}>닫기</Button>
      </div>

      {selected.length > 0 && (
        <div className="flex items-center gap-3 max-md:flex-wrap">
          <span className="text-sm text-gray-700">{selected.length}건 선택</span>
          {selectedPlatforms.length === 1 ? (
            <ParcelCarrierSelect
              key={selected.join(',')}
              platform={selectedPlatforms[0]}
              value={sharedCode}
              disabled={false}
              onSubmit={handleAssign}
            />
          ) : (
            <p className="text-sm text-gray-500">같은 마켓의 송장만 함께 지정할 수 있습니다.</p>
          )}
        </div>
      )}

      <TableCard
        isLoading={isLoading}
        isEmpty={rows.length === 0}
        error={error}
        emptyMessage="금액 모름 송장이 없습니다."
      >
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-100 border-b border-gray-200">
            <tr className="text-gray-700">
              <th className="px-4 py-3" />
              <th className="px-4 py-3 text-left font-medium">포장한 날</th>
              <th className="px-4 py-3 text-left font-medium">판매자</th>
              <th className="px-4 py-3 text-left font-medium">채널</th>
              <th className="px-4 py-3 text-left font-medium">주문번호</th>
              <th className="px-4 py-3 text-left font-medium">송장번호</th>
              <th className="px-4 py-3 text-left font-medium">택배사</th>
              <th className="px-4 py-3 text-left font-medium">이유</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 text-gray-900">
            {rows.map((row) => (
              <tr
                key={row.parcelId}
                className="cursor-pointer hover:bg-gray-50"
                onClick={() => setDetailParcelId(row.parcelId)}
              >
                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={selected.includes(row.parcelId)}
                    disabled={!row.carrierPickable}
                    onChange={() => toggle(row.parcelId)}
                  />
                </td>
                <td className="px-4 py-3">{row.packedDate}</td>
                <td className="px-4 py-3">{row.sellerName}</td>
                <td className="px-4 py-3">{salesChannelLabel(row.platform, row.accountAlias)}</td>
                <td className="px-4 py-3">{row.externalOrderId}</td>
                <td className="px-4 py-3">{row.invoiceNumber}</td>
                <td className="px-4 py-3">{row.carrierName ?? row.carrierCode ?? '-'}</td>
                <td className="px-4 py-3">{row.reasonText}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableCard>

      {detailParcelId != null && (
        <OrderDetailsModal
          parcelId={detailParcelId}
          orderUseCase={orderUseCase}
          reloadKey={0}
          onClose={() => {
            setDetailParcelId(null);
            setReloadTick((t) => t + 1);
            onChanged();
          }}
        />
      )}
    </section>
  );
}
