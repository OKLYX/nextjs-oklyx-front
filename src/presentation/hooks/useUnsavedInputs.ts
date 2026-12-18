'use client';

import { useCallback, useRef } from 'react';

/**
 * Hook that tells whether the input area's values differ from when it was attached.
 *
 * Purpose: one rule for "is there unsaved input?" — the popup close confirm (`Modal`) and the seller detail
 * panel inline editors' leave warning use the same comparison (FEATURE_2612_11 D17).
 * File: src/presentation/hooks/useUnsavedInputs.ts
 *
 * @example
 * const unsaved = useUnsavedInputs();
 * <Dialog.Content ref={unsaved.attach}>…</Dialog.Content>
 * // on close
 * if (unsaved.isDirty()) setConfirmingClose(true);
 *
 * @example
 * // an inline editor area — the guard hands the hook's attach out as its ref
 * <div ref={guard.editorRef}>…inputs…</div>
 *
 * ⚠️ It compares values, not a change flag: a flag stays on after the user reverts the input ("nothing changed but
 *    it still asks"). A value comparison goes quiet again once the values are back where they started.
 * ⚠️ Until the user first touches an input, the baseline keeps following the current values — edit forms are
 *    pre-filled asynchronously after they mount, and the pre-fill must not count as input.
 * ❌ Do not switch the listeners to React synthetic events (`onInputCapture`) — see `attach`.
 */
export interface UnsavedInputs {
  attach: (node: HTMLElement | null) => (() => void) | undefined;
  isDirty: () => boolean;
}

/**
 * Serializes the current values of the input controls under `root` into one string.
 *
 * Used to judge "is it different from when it was opened" for the close confirm. A change flag
 * (`setHasUpdate(true)`) does **not go back to false when reverted** — so this compares values, not a flag.
 * It is computed **once when closing**, not on every keystroke, so it costs no re-render.
 */
function snapshotInputs(root: HTMLElement | null): string {
  if (!root) return '';
  const parts: string[] = [];
  root.querySelectorAll('input, select, textarea').forEach((el, i) => {
    if (el instanceof HTMLInputElement) {
      // A file input cannot be compared by value, so only "is a file attached" is checked.
      if (el.type === 'file') parts.push(`${i}:file:${el.files?.length ?? 0}`);
      else if (el.type === 'checkbox' || el.type === 'radio') parts.push(`${i}:${el.checked}`);
      else parts.push(`${i}:${el.value}`);
    } else if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
      parts.push(`${i}:${el.value}`);
    }
  });
  return parts.join('\u0001');
}

export function useUnsavedInputs(): UnsavedInputs {
  const panelRef = useRef<HTMLElement | null>(null);
  const baselineRef = useRef('');
  // Until the user touches anything, the baseline keeps being refreshed — edit popups fill their values
  // asynchronously after opening, so a mount-time-only baseline would mistake the pre-fill for "input".
  const touchedRef = useRef(false);

  /**
   * Ref callback — takes the values at attach time as the baseline and watches value changes with **native
   * listeners**.
   *
   * ⚠️ Do not use React synthetic events (`onInputCapture`) — they silently miss changes when a middle component
   * stops propagation or a value is set programmatically (measured 2026-09-12). Capture-phase native listeners
   * never miss a value change inside the area.
   */
  const attach = useCallback((node: HTMLElement | null) => {
    panelRef.current = node;
    touchedRef.current = false;
    baselineRef.current = snapshotInputs(node);
    if (!node) return;

    // Fix the baseline right **before** a value changes (keydown → input, pointerdown → change).
    // It only refreshes while untouched, so values filled asynchronously after opening are absorbed up to here.
    const captureBaseline = () => {
      if (!touchedRef.current) baselineRef.current = snapshotInputs(node);
    };
    // Record "touched" only at the moment a value actually changed.
    const markTouched = () => {
      touchedRef.current = true;
    };

    node.addEventListener('keydown', captureBaseline, true);
    node.addEventListener('pointerdown', captureBaseline, true);
    node.addEventListener('input', markTouched, true);
    node.addEventListener('change', markTouched, true);

    return () => {
      node.removeEventListener('keydown', captureBaseline, true);
      node.removeEventListener('pointerdown', captureBaseline, true);
      node.removeEventListener('input', markTouched, true);
      node.removeEventListener('change', markTouched, true);
      // The inline editors of the seller detail panel attach and detach, so a detached area is no longer dirty.
      panelRef.current = null;
      touchedRef.current = false;
    };
  }, []);

  // ⚠️ When nothing was ever changed, no comparison is made — values filled asynchronously were once mistaken for
  //    "user input" and the confirm showed on an empty popup (bug 2026-09-12).
  const isDirty = useCallback(
    () => touchedRef.current && snapshotInputs(panelRef.current) !== baselineRef.current,
    [],
  );

  return { attach, isDirty };
}
