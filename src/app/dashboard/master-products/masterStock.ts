import type {
  ChannelPauseLine,
  MasterComponent,
  MasterOptionResponse,
  MasterProductResponse,
  MasterStockMode,
  MasterStockFailure,
  MasterStockResult,
  MasterStockState,
  PausedOptionView,
  SalePause,
  SoldOutChannelLine,
  StockWarningLine,
} from '@/domain/entities/MasterProductEntity';
import { platformName } from '@/config/platforms';
import axios from 'axios';

/**
 * Master stock helpers (FEATURE_2612_03) — the one place for sold-out state, mode labels, actual stock texts and result lines (FEATURE_2612_03 · 2612_13) (web).
 *
 * **Purpose**: the list badges, the bulk sold-out confirm lines and the result lines of every master stock action.
 * **File**: src/app/dashboard/master-products/masterStock.ts
 * **Mobile twin**: the same rules and texts (PLAN §3-7).
 *
 * **Usage**:
 * ```ts
 * masterSoldOutState(master.options); // 'SOLD_OUT' | 'PARTIAL' | null
 * soldOutConfirmLines(selectedMasters); // confirm dialog lines, first line = summary
 * masterStockResultLines(res.results); // result box lines
 * ```
 *
 * ⚠️ Pure functions only (no React) — the list and the detail screen both call these.
 * ❌ Do not recompute the sold-out state, the mode labels or the result texts in a screen.
 */

export type MasterSoldOutState = 'SOLD_OUT' | 'PARTIAL' | null;

/** R2: no option = null · every option 0 = sold out · at least one 0 = partial · otherwise null. */
export function masterSoldOutState(options: MasterOptionResponse[]): MasterSoldOutState {
  if (options.length === 0) return null;
  const zero = options.filter((o) => o.stockQuantity === 0).length;
  if (zero === options.length) return 'SOLD_OUT';
  if (zero > 0) return 'PARTIAL';
  return null;
}

export const STOCK_MODE_LABEL: Record<MasterStockMode, string> = {
  ALWAYS_STOCKED: '상시 입고',
  ACTUAL: '실제 재고',
};

export const STOCK_MODE_LONG_LABEL: Record<MasterStockMode, string> = {
  ALWAYS_STOCKED: '상시 입고 모드',
  ACTUAL: '실제 재고 모드',
};

/** FEATURE_2612_13 / D23 · FEATURE_2612_16 / D20 · FEATURE_2612_17 / D8: the computed state of a master. */
export const STOCK_STATE_LABEL: Record<MasterStockState, string> = {
  IN_STOCK: '판매 중',
  PARTIAL: '일부 품절',
  SOLD_OUT: '품절',
  STOPPED: '판매 중지',
};

/** FEATURE_2612_16 / D6: the sold-out channels of a list row, e.g. 「품절 채널: 쿠팡 · 판매자A (옵션 3개 중 1개)」; null when there is none. */
export function soldOutChannelsText(lines: SoldOutChannelLine[] | null | undefined): string | null {
  if (!lines || lines.length === 0) return null;
  const parts = lines.map(
    (l) => `${platformName(l.platform)} · ${l.sellerName} (옵션 ${l.optionCount}개 중 ${l.soldOutOptionCount}개)`
  );
  return `품절 채널: ${parts.join(', ')}`;
}

/** FEATURE_2612_13 / T3: the state text of a channel option of an ACTUAL master. */
export const SALE_PAUSE_LABEL: Record<SalePause, string> = {
  MASTER_SOLD_OUT: '마스터 품절',
  CHANNEL: '이 채널 일시 정지',
};

export const SELLING_LABEL = '판매 중';

/** FEATURE_2612_13 / T11: the stock mode of one component row. */
export function componentStockModeLabel(c: MasterComponent): string {
  if (!c.actualStock) return '상시 입고';
  return c.perSeller ? '실제 재고 · 판매자별' : '실제 재고 · 판매자 통합';
}

/** FEATURE_2612_13 / T18: the actual stock number text of one component; null when not actual. */
export function componentStockText(c: MasterComponent): string | null {
  if (!c.actualStock) return null;
  if (!c.perSeller) return `${c.unitStock ?? 0}개`;
  const sellers = c.sellerStocks ?? [];
  if (sellers.length === 0) return '0개';
  return sellers.map((s) => `${s.sellerName} ${s.unitStock}개`).join(' · ');
}

/** FEATURE_2612_13 / T2 · D48: the stock-left warning above a sold-out or sale-stop confirm (FEATURE_2612_17 / D15); null when nothing is left. */
export function stockWarningText(
  lines: StockWarningLine[],
  action: 'SOLD_OUT' | 'SALE_STOP' = 'SOLD_OUT',
): string | null {
  if (lines.length === 0) return null;
  const parts = lines.map((l) =>
    l.sellerName ? `${l.productName} (${l.sellerName}) ${l.unitStock}개` : `${l.productName} ${l.unitStock}개`
  );
  const question = action === 'SALE_STOP' ? '그래도 판매를 중지할까요?' : '그래도 품절할까요?';
  return `재고가 남아 있습니다 — ${parts.join(' · ')} ${question}`;
}

/** FEATURE_2612_13 / T5 · D67: the revive question of a release; null when no channel is paused. */
export function channelPauseQuestion(lines: ChannelPauseLine[]): string | null {
  if (lines.length === 0) return null;
  return `그 전부터 정지돼 있던 판매채널(${lines.map((l) => `${l.sellerName} · ${platformName(l.platform)}`).join(', ')})도 되살릴까요?`;
}

/** FEATURE_2612_13 / T6 · D66: the resume question after a save raised a product stock. */
export function pausedOptionsQuestion(options: PausedOptionView[]): string {
  return `이 물품을 쓰는 옵션 중 정지된 것: ${options
    .map((o) => [o.masterName, o.sellerName, platformName(o.platform), o.optionName].join(' · '))
    .join(', ')} — 다시 팔까요?`;
}

/** Lines of the bulk sold-out confirm dialog — [0] is the summary, then one line per mode present. */
export function soldOutConfirmLines(masters: MasterProductResponse[]): string[] {
  const optionCount = masters.reduce((sum, m) => sum + m.options.length, 0);
  const lines = [`고른 마스터 ${masters.length}개 · 옵션 ${optionCount}개를 품절로 바꾸고 마켓에 바로 보냅니다`];
  if (masters.some((m) => m.stockMode === 'ALWAYS_STOCKED')) {
    lines.push('상시 입고 모드 마스터는 [품절 해제] 한 번으로 9999개로 돌아갑니다');
  }
  if (masters.some((m) => m.stockMode === 'ACTUAL')) {
    lines.push('실제 재고 마스터는 장부 재고는 그대로 두고 마켓에만 0 으로 보냅니다');
  }
  return lines;
}

/**
 * Lines of the release confirm dialog (FEATURE_2612_13 / T16 · D52) — [0] is the summary.
 * `turnOffActualProducts` = the D51 ② release: every master counts as ALWAYS_STOCKED.
 * `resume` = the sale resume of stopped masters (FEATURE_2612_17 / D14) — only the first line differs.
 */
export function releaseConfirmLines(
  masters: MasterProductResponse[],
  turnOffActualProducts: boolean,
  resume: boolean,
): string[] {
  const lines = [
    resume
      ? `고른 마스터 ${masters.length}개를 다시 팔고 마켓에 바로 보냅니다`
      : `고른 마스터 ${masters.length}개의 품절을 풀고 마켓에 바로 보냅니다`,
  ];
  const actual = turnOffActualProducts ? 0 : masters.filter((m) => m.stockMode === 'ACTUAL').length;
  const always = masters.length - actual;
  if (always > 0) {
    lines.push(`상시 입고 마스터 ${always}개는 9999개로 나갑니다`);
  }
  if (actual > 0) {
    lines.push(`실제 재고 마스터 ${actual}개는 장부 재고로 다시 팝니다`);
  }
  return lines;
}

/** FEATURE_2612_17 / D14: the button and window title of a release — 「판매 재개」 for stopped masters, else 「품절 해제」. */
export function releaseActionLabel(resume: boolean): string {
  return resume ? '판매 재개' : '품절 해제';
}

/** FEATURE_2612_17 / D14: the body of the sale-stop confirm. */
export function saleStopConfirmText(count: number): string {
  return `고른 마스터 ${count}개의 판매를 중지하고 마켓에 재고 0 을 바로 보냅니다. [판매 재개] 를 누를 때까지 다시 팔리지 않습니다.`;
}

/** FEATURE_2612_17 / D12: shown where the sold-out buttons are hidden on a stopped master. */
export const SALE_STOPPED_MESSAGE = '판매 중지된 상품입니다. [판매 재개] 를 먼저 누르세요.';

/** FEATURE_2612_04 / D25: the alert after a sold-out release refused with 409 (stop and resume = SALE_STATUS_CHANGED_MESSAGE). */
export const STOCK_STATE_CHANGED_MESSAGE =
  '그 사이 품절 상태가 바뀐 마스터가 있어 아무것도 바꾸지 않았습니다. 새로 불러온 뒤 다시 골라 주세요.';

/** FEATURE_2612_17 / D16: the alert after a sale stop or resume refused with 409. */
export const SALE_STATUS_CHANGED_MESSAGE =
  '그 사이 판매 상태가 바뀐 마스터가 있어 아무것도 바꾸지 않았습니다. 새로 불러온 뒤 다시 골라 주세요.';

/** FEATURE_2612_17 / D16: the action a 409 refused — decides the reload alert. */
export type StockStaleAction = 'RELEASE' | 'STOP' | 'RESUME';

/** FEATURE_2612_17 / D16: title and text of the reload alert per refused action. */
export const STOCK_STALE_ALERT: Record<StockStaleAction, { title: string; message: string }> = {
  RELEASE: { title: '품절 해제', message: STOCK_STATE_CHANGED_MESSAGE },
  STOP: { title: '판매 중지', message: SALE_STATUS_CHANGED_MESSAGE },
  RESUME: { title: '판매 재개', message: SALE_STATUS_CHANGED_MESSAGE },
};

/** FEATURE_2612_04 / R5 · FEATURE_2612_17 / D16: a release, stop or resume refused because the state moved (409). */
export function isStockStateChanged(e: unknown): boolean {
  return axios.isAxiosError(e) && e.response?.status === 409;
}

/** FEATURE_2612_04 / D18 · D23: the channel window shows [품절 해제] — every active channel stock is 0, or the master is sold out. */
export function channelSoldOut(masterSoldOut: boolean, activeStocks: (number | null)[]): boolean {
  return masterSoldOut || (activeStocks.length > 0 && activeStocks.every((s) => s === 0));
}

/** R23: the shortage text when `units` is above 0, otherwise null (list badge · detail component row). */
export function shortageLabel(units: number | undefined): string | null {
  return units !== undefined && units > 0 ? `재고 부족 ${units}개` : null;
}

export interface MasterStockResultLine {
  key: string;
  text: string;
  tone: 'info' | 'notice' | 'error';
}

/** One failure line: seller · platform · option, then the market message when present. */
function failureLineText(f: MasterStockFailure): string {
  const head = [f.sellerName, f.platform ? platformName(f.platform) : null, f.optionName].filter(Boolean).join(' · ');
  return f.message ? head + ' — ' + f.message : head;
}

/** Result lines per master: the notice alone, or the counts line followed by one line per failure. */
export function masterStockResultLines(results: MasterStockResult[]): MasterStockResultLine[] {
  const lines: MasterStockResultLine[] = [];
  results.forEach((r) => {
    if (r.notice) {
      lines.push({ key: `${r.masterId}-0`, text: `${r.masterName}: ${r.notice}`, tone: 'notice' });
      return;
    }
    lines.push({
      key: `${r.masterId}-0`,
      text: `${r.masterName}: 마켓 반영 ${r.pushedCount}건 · 저장만 ${r.savedOnlyCount}건 · 실패 ${r.failedCount}건(저장은 됨)`,
      tone: 'info',
    });
    r.failures.forEach((f, i) => {
      lines.push({
        key: `${r.masterId}-${i + 1}`,
        text: failureLineText(f),
        tone: 'error',
      });
    });
  });
  return lines;
}

/** FEATURE_2612_12 / R2: the order detail re-read or the master read failed — no confirm opens. */
export const ORDER_CANCEL_SOLD_OUT_READ_FAILED = '마스터 품절 여부를 불러오지 못했습니다.';

/** FEATURE_2612_12 / T1: the question line of the sold-out confirm opened from the order detail. */
export function orderCancelSoldOutQuestion(masterName: string): string {
  return `「${masterName}」 전체를 품절로 할까요?`;
}

/** FEATURE_2612_12 / T3 · D9: the order detail sold-out result lines — the notice alone, or the counts line followed by one line per failure. */
export function orderCancelSoldOutResultLines(results: MasterStockResult[]): MasterStockResultLine[] {
  const lines: MasterStockResultLine[] = [];
  results.forEach((r) => {
    if (r.notice) {
      lines.push({ key: `${r.masterId}-0`, text: `${r.masterName}: ${r.notice}`, tone: 'notice' });
      return;
    }
    const savedOnly = r.savedOnlyCount > 0 ? ` · 마켓에 없는 옵션 ${r.savedOnlyCount}건(저장만)` : '';
    lines.push({
      key: `${r.masterId}-0`,
      text: `${r.masterName}: 마켓 반영 완료 ${r.pushedCount}건 · 마켓 반영 실패 ${r.failedCount}건${savedOnly}`,
      tone: 'info',
    });
    r.failures.forEach((f, i) => {
      lines.push({
        key: `${r.masterId}-${i + 1}`,
        text: failureLineText(f),
        tone: 'error',
      });
    });
  });
  return lines;
}

/** FEATURE_2612_12 / D30 · T7: the tag on a master detail account row with a seller cancel the order sync has not read yet. */
export const ORDER_CANCEL_REQUESTED_TAG = '주문 취소 요청 완료';
