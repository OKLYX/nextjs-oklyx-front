'use client';

import { useEffect, useMemo, useState } from 'react';
import { StockLotUseCase } from '@/application/usecases/StockLotUseCase';
import { StockLotRepositoryImpl } from '@/infrastructure/repositories/StockLotRepositoryImpl';
import {
  ATTACH_LOT_LABEL,
  CORRECTION_NOTE_LABEL,
  COUNT_ERROR_MESSAGE,
  COUNT_LABEL,
  FIELD_CANCEL_LABEL,
  FIELD_EDIT_LABEL,
  FILL_BUTTON_LABEL,
  MEMO_NEEDS_COUNT_MESSAGE,
  NO_SOURCE_MESSAGE,
  RECEIPT_SHARE_DATE_MESSAGE,
  PHOTO_RECEIPT_CORRECTION_MESSAGE,
  PICK_PLACEHOLDER,
  SOURCE_FIXED_MESSAGE,
  attachLotText,
  correctedCountText,
  currentCount,
  editCountText,
  formatWonOrUnknown,
  goToIntakeLabel,
  movedMessage,
  unitPriceText,
  type CorrectionLot,
  type StockDailyRow,
} from '@/domain/entities/StockLotEntity';
import { toast } from '@/infrastructure/stores/toastStore';
import { openFillFlow } from '@/infrastructure/stores/fillFlowStore';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { Button } from '@/presentation/components/ui/Button';
import { Modal } from '@/presentation/components/ui/Modal';
import { DateEditHistory } from './DateEditHistory';
import { RowDetails } from './RowDetails';

/**
 * The 「날짜 바꾸기」 window of 「일별 입출고 내역」 (FEATURE_2611_21 D9 · D17 · D20 · D21 · D24) — a row without a row
 * popup (order outbound · return · disposal · adjust − · undecided intake).
 *
 * - Read only: 「주문번호」 (order outbound) · 「상품」 · 「단가」 · 「금액」; 「개수」 shows the count as text with [수정]
 *   (FEATURE_2612_08 D8 · D10). 「새 날짜」 starts at the screen day; [저장] with the same day closes the window without
 *   a request.
 * - An undecided row with a share on a receipt with its photo: the field is off with `RECEIPT_SHARE_DATE_MESSAGE` (D13).
 * - An outgoing row: with a lot → 「○월 ○일 입고로 이동」 (`onGoToIntake`), plus `SOURCE_FIXED_MESSAGE` when that lot has no
 *   value to fix · without a lot → `NO_SOURCE_MESSAGE` (D20) · [입고로 채우기] (`onFill`) whenever the row is `fillable`,
 *   with or without a lot (FEATURE_2611_22 D3 ② · D27 · FEATURE_2612_06 D36).
 * - FEATURE_2612_06 D3 · D12 · D34: [수정] on 「개수」 opens the count field with [취소] and 「메모」 under it
 *   (FEATURE_2612_08 D10); a changed count corrects the row (`correctRow`, with the new day when it moved) and a 「메모」
 *   with the count kept is refused with `MEMO_NEEDS_COUNT_MESSAGE` (FEATURE_2612_08 D7 · D13). An older adjust − picks
 *   「고친 입고」 instead (`attachRow`), which closes the count field, drops what was typed and turns the other fields
 *   off (FEATURE_2612_08 D11). A raised incoming row opens the 「채울까요?」 flow.
 * - The row's corrections and lot pieces (`RowDetails`), then its day corrections below (D24).
 */

const FORM_ID = 'date-move-form';
const LABEL_CLASS = 'block text-sm font-medium text-gray-700 mb-1';

interface DateMoveModalProps {
  /** The row; null = closed. A new object on every click resets the field. */
  row: StockDailyRow | null;
  /** The screen day — the row's day now. */
  date: string;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
  /** 「○월 ○일 입고로 이동」 (D19): the lot and its day. */
  onGoToIntake: (movementId: number, day: string) => void;
  /** [입고로 채우기] (FEATURE_2611_22 D3 ②): the row to fill. */
  onFill: (row: StockDailyRow) => void;
}

export function DateMoveModal({ row, date, onClose, onSaved, onGoToIntake, onFill }: DateMoveModalProps) {
  const lotUseCase = useMemo(() => new StockLotUseCase(new StockLotRepositoryImpl()), []);
  const [movedOn, setMovedOn] = useState(date);
  const [count, setCount] = useState('');
  const [note, setNote] = useState('');
  const [attachLots, setAttachLots] = useState<CorrectionLot[]>([]);
  // '' = no lot picked.
  const [attachLotId, setAttachLotId] = useState('');
  const [countOpen, setCountOpen] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Every opening starts from the screen day and the row's count, and loads the lots an older adjust − may be tied to.
  // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
  useEffect(() => {
    if (!row) return;
    void (async () => {
      setMovedOn(date);
      setCount(String(currentCount(row.quantity, row.correctedQuantity)));
      setNote('');
      setAttachLots([]);
      setAttachLotId('');
      setCountOpen(false);
      setError('');
      if (row.attachable) {
        try {
          setAttachLots(await lotUseCase.attachLots(row.movementId));
        } catch (e) {
          setError(extractErrorMessage(e, '입고를 불러오지 못했습니다.'));
          setAttachLots([]);
        }
      }
    })();
  }, [row, date, lotUseCase]);

  if (!row) return null;

  const locked =
    row.undecidedLeft !== null && row.shares.some((share) => share.receiptKind === 'RECEIPT');
  const sourceMovementId = row.sourceMovementId;
  const sourceMovedOn = row.sourceMovedOn;
  const startCount = currentCount(row.quantity, row.correctedQuantity);
  const attaching = attachLotId !== '';
  const correctedNote = correctedCountText(row);

  const openCountField = () => {
    setCountOpen(true);
  };

  const cancelCountField = () => {
    setCountOpen(false);
    setCount(String(startCount));
    setNote('');
  };

  const pickAttachLot = (value: string) => {
    setAttachLotId(value);
    if (value !== '') {
      setCountOpen(false);
      setCount(String(startCount));
      setNote('');
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (countOpen && !/^\d+$/.test(count.trim())) {
      setError(COUNT_ERROR_MESSAGE);
      return;
    }
    const countChanged = !attaching && Number(count) !== startCount;
    const dateChanged = movedOn !== date;
    if (note.trim() !== '' && !countChanged) {
      setError(MEMO_NEEDS_COUNT_MESSAGE);
      return;
    }
    if (!attaching && !countChanged && !dateChanged) {
      onClose();
      return;
    }
    setIsSubmitting(true);
    try {
      if (attaching) {
        await lotUseCase.attachRow({ movementId: row.movementId, lotId: Number(attachLotId) });
        toast.success('저장했습니다.');
      } else if (countChanged) {
        await lotUseCase.correctRow({
          movementId: row.movementId,
          quantity: Number(count),
          ...(note.trim() !== '' ? { note: note.trim() } : {}),
          ...(dateChanged ? { newMovedOn: movedOn } : {}),
        });
        toast.success(dateChanged ? movedMessage(movedOn) : '저장했습니다.');
        // FEATURE_2612_06 D11 · D34: a raised incoming row may fill outbound rows without a lot.
        if (row.quantity > 0 && row.movementType !== 'RETURN_IN' && Number(count) > startCount) {
          openFillFlow([row.movementId]);
        }
      } else {
        await lotUseCase.moveDate({ movementId: row.movementId, newMovedOn: movedOn });
        toast.success(movedMessage(movedOn));
      }
      await onSaved();
    } catch (err) {
      setError(extractErrorMessage(err, '저장하지 못했습니다.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="날짜 바꾸기"
      disableClose={isSubmitting}
      // The day lives in component state — tell the modal directly.
      isDirty={
        movedOn !== date ||
        count !== String(currentCount(row.quantity, row.correctedQuantity)) ||
        note !== '' ||
        attachLotId !== ''
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            취소
          </Button>
          <Button type="submit" form={FORM_ID} isLoading={isSubmitting} loadingText="저장 중...">
            저장
          </Button>
        </>
      }
    >
      <form id={FORM_ID} onSubmit={(e) => void submit(e)} className="space-y-4">
        {error && (
          <div className="p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
            {error}
          </div>
        )}

        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {row.orderNumber !== null && (
            <>
              <dt className="text-gray-500">주문번호</dt>
              <dd className="text-gray-900">{row.orderNumber}</dd>
            </>
          )}
          <dt className="text-gray-500">상품</dt>
          <dd className="text-gray-900">{row.productName}</dd>
          <dt className="text-gray-500">{COUNT_LABEL}</dt>
          <dd className="text-gray-900">
            <div className="flex flex-wrap items-center gap-2">
              {!countOpen ? (
                <>
                  <span className="text-base font-semibold text-gray-900">
                    {editCountText(row.quantity, row.correctedQuantity)}
                  </span>
                  {row.correctable && (
                    <Button size="sm" variant="secondary" disabled={isSubmitting || attaching} onClick={openCountField}>
                      {FIELD_EDIT_LABEL}
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={count}
                    onChange={(e) => setCount(e.target.value)}
                    disabled={isSubmitting}
                    className="w-24 px-2 py-1 border border-gray-300 rounded text-sm text-right focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <Button size="sm" variant="secondary" disabled={isSubmitting} onClick={cancelCountField}>
                    {FIELD_CANCEL_LABEL}
                  </Button>
                </>
              )}
            </div>
            {correctedNote !== null && <p className="text-xs text-gray-500">{correctedNote}</p>}
            {!row.correctable && <p className="text-xs text-gray-500">{PHOTO_RECEIPT_CORRECTION_MESSAGE}</p>}
          </dd>
          {countOpen && (
            <>
              <dt className="text-gray-500">{CORRECTION_NOTE_LABEL}</dt>
              <dd>
                <input
                  type="text"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={isSubmitting}
                  className="w-full px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </dd>
            </>
          )}
          <dt className="text-gray-500">단가</dt>
          <dd className="text-gray-900">{unitPriceText(row.unitPrices)}</dd>
          <dt className="text-gray-500">금액</dt>
          <dd className="text-gray-900">{formatWonOrUnknown(row.amount)}</dd>
        </dl>

        <div>
          <label className={LABEL_CLASS}>새 날짜</label>
          <input
            type="date"
            value={movedOn}
            onChange={(e) => {
              if (e.target.value) setMovedOn(e.target.value);
            }}
            disabled={isSubmitting || locked || attaching}
            className="px-2 py-1 border border-gray-300 rounded text-sm focus:outline-none focus:ring-1 focus:ring-blue-500"
          />
          {locked && <p className="text-xs text-gray-500 mt-1">{RECEIPT_SHARE_DATE_MESSAGE}</p>}
        </div>

        {row.attachable && (
          <div>
            <label className={LABEL_CLASS}>{ATTACH_LOT_LABEL}</label>
            <select
              value={attachLotId}
              onChange={(e) => pickAttachLot(e.target.value)}
              disabled={isSubmitting}
              className="px-2 py-1 border border-gray-300 rounded text-sm bg-white focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="">{PICK_PLACEHOLDER}</option>
              {attachLots.map((lot) => (
                <option key={lot.lotId} value={lot.lotId}>
                  {attachLotText(lot)}
                </option>
              ))}
            </select>
          </div>
        )}

        {row.quantity < 0 && (
          <div className="space-y-1">
            {sourceMovementId !== null && sourceMovedOn !== null && (
              <>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={isSubmitting}
                  onClick={() => onGoToIntake(sourceMovementId, sourceMovedOn)}
                >
                  {goToIntakeLabel(sourceMovedOn)}
                </Button>
                {!row.sourcePriceEditable && (
                  <p className="text-xs text-gray-500">{SOURCE_FIXED_MESSAGE}</p>
                )}
              </>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {sourceMovementId === null && <p className="text-xs text-gray-500">{NO_SOURCE_MESSAGE}</p>}
              {row.fillable && (
                <Button size="sm" variant="secondary" disabled={isSubmitting} onClick={() => onFill(row)}>
                  {FILL_BUTTON_LABEL}
                </Button>
              )}
            </div>
          </div>
        )}

        <RowDetails row={row} />
        <DateEditHistory edits={row.dateEdits} />
      </form>
    </Modal>
  );
}
