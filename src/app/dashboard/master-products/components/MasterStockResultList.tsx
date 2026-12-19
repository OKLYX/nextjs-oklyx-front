'use client';

import type { MasterStockResult } from '@/domain/entities/MasterProductEntity';
import { Button } from '@/presentation/components/ui/Button';
import { masterStockResultLines, orderCancelSoldOutResultLines, type MasterStockResultLine } from '../masterStock';

interface MasterStockResultListProps {
  results: MasterStockResult[];
  onClose: () => void;
  /** 'order' = the order detail result text (FEATURE_2612_12 / D9); default 'master'. */
  variant?: 'master' | 'order';
}

const TONE_CLASS: Record<MasterStockResultLine['tone'], string> = {
  info: 'rounded bg-gray-50 px-3 py-2 text-sm text-gray-700',
  notice: 'rounded bg-amber-50 px-3 py-2 text-sm text-amber-800',
  error: 'rounded bg-red-50 px-3 py-2 text-sm text-red-700',
};

/**
 * Result box of a master stock action (FEATURE_2612_03): one line per `masterStockResultLines` entry (`orderCancelSoldOutResultLines` with `variant="order"`) and [닫기].
 *
 * **Purpose**: list and detail both use this — bulk sold-out / release, actual stock turn-on / turn-off, channel release.
 * **File**: src/app/dashboard/master-products/components/MasterStockResultList.tsx
 *
 * **Usage**:
 * ```tsx
 * {results && <MasterStockResultList results={results} onClose={() => setResults(null)} />}
 * ```
 *
 * ⚠️ Display only — it never calls the API or a use case.
 * ❌ Do not draw the result lines by hand in a screen.
 */
export function MasterStockResultList({ results, onClose, variant = 'master' }: MasterStockResultListProps) {
  return (
    <div className="space-y-1">
      {(variant === 'order' ? orderCancelSoldOutResultLines(results) : masterStockResultLines(results)).map((line) => (
        <p key={line.key} className={TONE_CLASS[line.tone]}>
          {line.text}
        </p>
      ))}
      <div className="flex justify-end">
        <Button size="sm" variant="secondary" onClick={onClose}>
          닫기
        </Button>
      </div>
    </div>
  );
}
