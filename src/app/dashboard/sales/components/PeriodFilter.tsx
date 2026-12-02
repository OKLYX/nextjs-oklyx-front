'use client';

/**
 * Shared period filter of the sales screens (FEATURE_2609_30 / 04 Step 3).
 *
 * **Purely controlled**: the parent (Container) owns `from`/`to`; this component holds no state.
 * Each of the three tabs (「통합 매출 조회」 · 「채널별 매출」 · 「상품별 매출」) keeps its own period — do not lift it
 * into a global store.
 *
 * ⚠️ This filter is on the <b>sale-date</b> axis, and every sales amount follows it, 「정산 추정 금액」 included
 * (FEATURE_2611_05 D6). The one cash-basis value is 「지급확정」, and its own small line 「기간 내 입금」 says so.
 *
 * The 「택배비 내역」 screen passes 「시작일」 · 「종료일」 as `startLabel` · `endLabel` (FEATURE_2611_35).
 */

/** `yyyy-MM-dd` (로컬 기준). `toISOString()` 은 UTC 로 밀려 하루가 어긋난다. */
export function toDateInput(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** 기본 기간 = 이번 달 1일 ~ 오늘. */
export function currentMonthRange(): { from: string; to: string } {
  const today = new Date();
  return {
    from: toDateInput(new Date(today.getFullYear(), today.getMonth(), 1)),
    to: toDateInput(today),
  };
}

export function lastMonthRange(): { from: string; to: string } {
  const today = new Date();
  return {
    from: toDateInput(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
    to: toDateInput(new Date(today.getFullYear(), today.getMonth(), 0)),
  };
}

export function recentDaysRange(days: number): { from: string; to: string } {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1));
  return { from: toDateInput(start), to: toDateInput(today) };
}

/** January 1st of this year ~ today (FEATURE_2611_35 D24). Not a preset button. */
export function currentYearRange(): { from: string; to: string } {
  const today = new Date();
  return {
    from: toDateInput(new Date(today.getFullYear(), 0, 1)),
    to: toDateInput(today),
  };
}

const PRESETS: { label: string; range: () => { from: string; to: string } }[] = [
  { label: '이번 달', range: currentMonthRange },
  { label: '지난 달', range: lastMonthRange },
  { label: '최근 7일', range: () => recentDaysRange(7) },
];

interface PeriodFilterProps {
  from: string;
  to: string;
  isLoading: boolean;
  onChange: (from: string, to: string) => void;
  /** 오른쪽에 붙는 추가 컨트롤(판매자 select · 채널 교차 토글 등). */
  children?: React.ReactNode;
  /** Label of the start date — default 「판매일 시작」. */
  startLabel?: string;
  /** Label of the end date — default 「판매일 종료」. */
  endLabel?: string;
}

export function PeriodFilter({
  from,
  to,
  isLoading,
  onChange,
  children,
  startLabel = '판매일 시작',
  endLabel = '판매일 종료',
}: PeriodFilterProps) {
  const isPresetActive = (preset: (typeof PRESETS)[number]) => {
    const range = preset.range();
    return range.from === from && range.to === to;
  };

  return (
    <div className="bg-white rounded-lg shadow px-6 py-4 flex flex-wrap items-end gap-3">
      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-700">{startLabel}</label>
        <input
          type="date"
          value={from}
          max={to || undefined}
          disabled={isLoading}
          onChange={(e) => onChange(e.target.value, to)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="flex flex-col gap-1">
        <label className="text-sm font-medium text-gray-700">{endLabel}</label>
        <input
          type="date"
          value={to}
          min={from || undefined}
          disabled={isLoading}
          onChange={(e) => onChange(from, e.target.value)}
          className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      <div className="flex items-center gap-2 max-md:flex-wrap">
        {PRESETS.map((preset) => (
          <button
            key={preset.label}
            type="button"
            disabled={isLoading}
            onClick={() => {
              const range = preset.range();
              onChange(range.from, range.to);
            }}
            className={`px-3 py-2 text-sm rounded-lg border disabled:opacity-50 ${
              isPresetActive(preset)
                ? 'bg-blue-600 text-white border-blue-600'
                : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>

      {children && <div className="ml-auto flex flex-wrap items-end gap-3">{children}</div>}
    </div>
  );
}
