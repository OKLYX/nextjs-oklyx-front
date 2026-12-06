import type {
  MasterOptionResponse,
  MasterProductResponse,
  MasterStockMode,
  MasterStockResult,
} from '@/domain/entities/MasterProductEntity';
import { platformName } from '@/config/platforms';
import axios from 'axios';

/**
 * Master stock helpers (FEATURE_2612_03) — the one place for sold-out state, mode labels and result lines (web).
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

/** Lines of the bulk sold-out confirm dialog — [0] is the summary, then one line per mode present. */
export function soldOutConfirmLines(masters: MasterProductResponse[]): string[] {
  const optionCount = masters.reduce((sum, m) => sum + m.options.length, 0);
  const lines = [`고른 마스터 ${masters.length}개 · 옵션 ${optionCount}개를 품절로 바꾸고 마켓에 바로 보냅니다`];
  if (masters.some((m) => m.stockMode === 'ALWAYS_STOCKED')) {
    lines.push('상시 입고 모드 마스터는 [품절 해제] 한 번으로 9999개로 돌아갑니다');
  }
  if (masters.some((m) => m.stockMode === 'ACTUAL')) {
    lines.push('실제 재고 모드 마스터는 낱개 재고가 0 으로 바뀝니다');
  }
  return lines;
}

/** Lines of the bulk release confirm dialog (FEATURE_2612_04 / D4 · D17) — [0] is the summary. */
export function releaseConfirmLines(masters: MasterProductResponse[]): string[] {
  const lines = [`고른 마스터 ${masters.length}개를 9999개로 마켓에 바로 보냅니다`];
  const actual = masters.filter((m) => m.stockMode === 'ACTUAL').length;
  if (actual > 0) {
    lines.push(`실제 재고 마스터 ${actual}개가 상시 입고로 바뀝니다`);
  }
  return lines;
}

/** FEATURE_2612_04 / D25: the alert after a release refused with 409. */
export const STOCK_STATE_CHANGED_MESSAGE =
  '그 사이 품절 상태가 바뀐 마스터가 있어 아무것도 바꾸지 않았습니다. 새로 불러온 뒤 다시 골라 주세요.';

/** FEATURE_2612_04 / R5: a release refused because the sold-out state moved (409). */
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
      const head = [f.sellerName, f.platform ? platformName(f.platform) : null, f.optionName].filter(Boolean).join(' · ');
      lines.push({
        key: `${r.masterId}-${i + 1}`,
        text: f.message ? head + ' — ' + f.message : head,
        tone: 'error',
      });
    });
  });
  return lines;
}
