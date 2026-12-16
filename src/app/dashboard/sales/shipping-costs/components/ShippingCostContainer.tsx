'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageContainer } from '@/presentation/components/PageContainer';
import { ShippingCostUseCase } from '@/application/usecases/ShippingCostUseCase';
import { ShippingCostRepositoryImpl } from '@/infrastructure/repositories/ShippingCostRepositoryImpl';
import { ShippingDebtUseCase } from '@/application/usecases/ShippingDebtUseCase';
import { ShippingDebtRepositoryImpl } from '@/infrastructure/repositories/ShippingDebtRepositoryImpl';
import {
  SHIPPING_COST_DIFF_NOTICE,
  shippingCostRuleText,
  type ShippingCostSetting,
} from '@/domain/entities/ShippingDebtEntity';
import {
  sumShippingCostCounts,
  unknownPeriodRange,
  type ShippingCostByChannel,
  type ShippingCostDateRow,
  type ShippingCostUnit,
  type ShippingCostUnknownParams,
} from '@/domain/entities/ShippingCostEntity';
import { salesChannelLabel } from '@/domain/entities/OrderEntity';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import {
  PeriodFilter,
  currentMonthRange,
  currentYearRange,
} from '../../components/PeriodFilter';
import { ShippingCostTable, type ShippingCostTableRow } from './ShippingCostTable';
import { UnknownAmountPanel } from './UnknownAmountPanel';

type ShippingCostView = 'CHANNEL' | 'DATE';

/** Chip look of the `PeriodFilter` preset buttons — the selected one is blue. */
const chipClass = (active: boolean): string =>
  `px-3 py-2 text-sm rounded-lg border disabled:opacity-50 ${
    active
      ? 'bg-blue-600 text-white border-blue-600'
      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
  }`;

const SELECT_CLASS =
  'px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500';

/**
 * 「정산관리 > 택배비 내역」 (FEATURE_2611_35 D20 · D23 · D24).
 *
 * - Two views: 「판매자 · 채널별」 (「전체」 → seller rows → their channel rows) and 「날짜별」 (「전체」 → one row per day or
 *   month, zero rows included).
 * - 「월별」 sets the period to this year, 「일별」 back to this month (D24). Changing the seller resets the channel.
 * - The by-channel call always runs — its sellers and channels fill the two selects of the date view.
 * - Amounts are the server's values; the screen only adds rows for the date view's 「전체」.
 * - A non-zero 「금액 모름」 number opens UnknownAmountPanel under the table for that row's range (FEATURE_2612_01 D2 · R8); changing the view or a filter closes it.
 * - The rule sentence follows 「택배비에 부가세 10% 더하기」 and the 「사업자 간 채무」 notice shows once any 「배송비 대납」 row exists (FEATURE_2612_10 R16 · D32 ②).
 */
export function ShippingCostContainer() {
  const useCase = useMemo(() => new ShippingCostUseCase(new ShippingCostRepositoryImpl()), []);
  const debtUseCase = useMemo(() => new ShippingDebtUseCase(new ShippingDebtRepositoryImpl()), []);
  const [setting, setSetting] = useState<ShippingCostSetting | null>(null);

  const initialRange = useMemo(() => currentMonthRange(), []);
  const [view, setView] = useState<ShippingCostView>('CHANNEL');
  const [unit, setUnit] = useState<ShippingCostUnit>('DAY');
  const [from, setFrom] = useState(initialRange.from);
  const [to, setTo] = useState(initialRange.to);
  const [sellerId, setSellerId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);

  const [byChannel, setByChannel] = useState<ShippingCostByChannel | null>(null);
  const [dateRows, setDateRows] = useState<ShippingCostDateRow[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [unknownTarget, setUnknownTarget] = useState<{ label: string; scope: ShippingCostUnknownParams } | null>(null);

  // Only the latest request's result is applied — quick clicks may answer out of order.
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    if (!from || !to || from > to) return;
    const requestId = ++requestIdRef.current;
    setIsLoading(true);
    setError('');
    try {
      const channelResult = await useCase.byChannel(from, to);
      if (requestId !== requestIdRef.current) return;
      setByChannel(channelResult);
      if (view === 'DATE') {
        const dateResult = await useCase.byDate({ from, to, unit, sellerId, accountId });
        if (requestId !== requestIdRef.current) return;
        setDateRows(dateResult);
      }
    } catch (err) {
      if (requestId !== requestIdRef.current) return;
      setError(extractErrorMessage(err, '택배비 내역을 불러오지 못했습니다.'));
    } finally {
      if (requestId === requestIdRef.current) setIsLoading(false);
    }
  }, [useCase, from, to, view, unit, sellerId, accountId]);

  // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  useEffect(() => {
    void (async () => {
      try {
        setSetting(await debtUseCase.getSettings());
      } catch {
        // Keep null: the rule sentence falls back to the default (VAT on) and the notice stays hidden.
      }
    })();
  }, [debtUseCase]);

  const handlePeriodChange = useCallback((nextFrom: string, nextTo: string) => {
    setFrom(nextFrom);
    setTo(nextTo);
    setUnknownTarget(null);
  }, []);

  const pickUnit = (next: ShippingCostUnit) => {
    const range = next === 'MONTH' ? currentYearRange() : currentMonthRange();
    setUnit(next);
    setFrom(range.from);
    setTo(range.to);
    setUnknownTarget(null);
  };

  const pickSeller = (next: number | null) => {
    setSellerId(next);
    setAccountId(null);
    setUnknownTarget(null);
  };

  const sellers = useMemo(() => byChannel?.sellers ?? [], [byChannel]);
  const channelOptions = useMemo(
    () =>
      sellerId == null
        ? sellers.flatMap((seller) => seller.channels)
        : (sellers.find((seller) => seller.sellerId === sellerId)?.channels ?? []),
    [sellers, sellerId]
  );

  const rows = useMemo<ShippingCostTableRow[]>(() => {
    if (view === 'DATE') {
      return [
        {
          key: 'total',
          label: '전체',
          level: 'total',
          counts: sumShippingCostCounts(dateRows.map((r) => r.counts)),
          unknownScope: { from, to, sellerId, accountId },
        },
        ...dateRows.map<ShippingCostTableRow>((r) => ({
          key: `date:${r.period}`,
          label: r.period,
          level: 'item',
          counts: r.counts,
          unknownScope: { ...unknownPeriodRange(r.period, unit, from, to), sellerId, accountId },
        })),
      ];
    }
    if (!byChannel) return [];
    return [
      {
        key: 'total',
        label: '전체',
        level: 'total',
        counts: byChannel.total,
        unknownScope: { from, to, sellerId: null, accountId: null },
      },
      ...byChannel.sellers.flatMap<ShippingCostTableRow>((seller) => [
        {
          key: `seller:${seller.sellerId}`,
          label: seller.sellerName,
          level: 'group',
          counts: seller.counts,
          unknownScope: { from, to, sellerId: seller.sellerId, accountId: null },
        },
        ...seller.channels.map<ShippingCostTableRow>((channel) => ({
          key: `channel:${seller.sellerId}:${channel.accountId}`,
          label: salesChannelLabel(channel.platform, channel.accountAlias),
          level: 'item',
          counts: channel.counts,
          unknownScope: { from, to, sellerId: seller.sellerId, accountId: channel.accountId },
        })),
      ]),
    ];
  }, [view, byChannel, dateRows, from, to, unit, sellerId, accountId]);

  const invalidRange = Boolean(from && to && from > to);
  const isEmpty = view === 'DATE' ? false : sellers.length === 0;

  return (
    <PageContainer title="택배비 내역">
      <div className="flex items-center gap-2 max-md:flex-wrap">
        <button
          type="button"
          disabled={isLoading}
          onClick={() => {
            setView('CHANNEL');
            setUnknownTarget(null);
          }}
          className={chipClass(view === 'CHANNEL')}
        >
          판매자 · 채널별
        </button>
        <button
          type="button"
          disabled={isLoading}
          onClick={() => {
            setView('DATE');
            setUnknownTarget(null);
          }}
          className={chipClass(view === 'DATE')}
        >
          날짜별
        </button>
      </div>

      <PeriodFilter
        from={from}
        to={to}
        isLoading={isLoading}
        onChange={handlePeriodChange}
        startLabel="시작일"
        endLabel="종료일"
      >
        {view === 'DATE' && (
          <>
            <div className="flex items-center gap-2 max-md:flex-wrap">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => pickUnit('DAY')}
                className={chipClass(unit === 'DAY')}
              >
                일별
              </button>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => pickUnit('MONTH')}
                className={chipClass(unit === 'MONTH')}
              >
                월별
              </button>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">판매자</label>
              <select
                value={sellerId ?? ''}
                disabled={isLoading}
                onChange={(e) => pickSeller(Number(e.target.value) || null)}
                className={SELECT_CLASS}
              >
                <option value="">전체 판매자</option>
                {sellers.map((seller) => (
                  <option key={seller.sellerId} value={seller.sellerId}>
                    {seller.sellerName}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">채널</label>
              <select
                value={accountId ?? ''}
                disabled={isLoading}
                onChange={(e) => {
                  setAccountId(Number(e.target.value) || null);
                  setUnknownTarget(null);
                }}
                className={SELECT_CLASS}
              >
                <option value="">전체 채널</option>
                {channelOptions.map((channel) => (
                  <option key={channel.accountId} value={channel.accountId}>
                    {salesChannelLabel(channel.platform, channel.accountAlias)}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </PeriodFilter>

      <p className="text-sm text-gray-500">
        {shippingCostRuleText(setting?.carrierVat !== false)}
      </p>
      {setting?.payerDesignated && (
        <p className="text-sm text-amber-700">{SHIPPING_COST_DIFF_NOTICE}</p>
      )}

      {invalidRange && (
        <div className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 text-sm text-red-700">
          시작일이 종료일보다 뒤입니다.
        </div>
      )}

      <ShippingCostTable
        rows={rows}
        firstColumn={view === 'DATE' ? '날짜' : '판매자 · 채널'}
        isLoading={isLoading}
        isEmpty={isEmpty}
        error={error}
        onOpenUnknown={(row) => {
          if (invalidRange || !from || !to) return;
          setUnknownTarget({ label: row.label, scope: row.unknownScope });
        }}
      />

      {unknownTarget && (
        <UnknownAmountPanel
          key={`${unknownTarget.scope.from}|${unknownTarget.scope.to}|${unknownTarget.scope.sellerId ?? ''}|${unknownTarget.scope.accountId ?? ''}`}
          title={unknownTarget.label}
          scope={unknownTarget.scope}
          useCase={useCase}
          onClose={() => setUnknownTarget(null)}
          onChanged={() => void load()}
        />
      )}
    </PageContainer>
  );
}
