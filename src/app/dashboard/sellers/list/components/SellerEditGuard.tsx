'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { useUnsavedInputs } from '@/presentation/hooks/useUnsavedInputs';

/**
 * Edit guard of the 「판매자 관리」 screen.
 *
 * **Purpose**: only one input area of the seller screen is open at a time, and moving somewhere else while it
 * holds unsaved changes asks first (FEATURE_2612_11 D17 · D22~D24).
 * **Lifetime**: `SellerContainer` creates it with `useSellerEditGuard()` and hands it down through
 * `SellerEditGuardContext`. Leaving the screen drops it.
 * **File**: src/app/dashboard/sellers/list/components/SellerEditGuard.tsx
 *
 * ⚠️ The change judgement is `useUnsavedInputs` — the same rule as the popup close confirm.
 * ⚠️ `hasUnsavedChanges` = `editorUnsaved || payerUnsaved` — the open input area's change and the filled
 *    「배송비 대납」 start month, each re-measured on every `input` · `change`. The narrow-screen popup turns its own
 *    judgement off and takes this value as `isDirty` (D26 · D27).
 * ⚠️ The shipping payer row is watched separately through `payerRef` — never attach `editorRef` to it as well (D27).
 * ❌ The left menu navigation is not blocked (D22).
 */
export type SellerEditTarget = { kind: 'seller' } | { kind: 'channel'; id: number } | { kind: 'card'; id: number };

export interface SellerEditGuard {
  target: SellerEditTarget | null;
  isEditTarget: (target: SellerEditTarget) => boolean;
  requestEdit: (target: SellerEditTarget) => void;
  requestLeave: (action: () => void, clearsPayerRow: boolean) => void;
  endEdit: () => void;
  editorRef: (node: HTMLElement | null) => (() => void) | undefined;
  payerRef: (node: HTMLElement | null) => (() => void) | undefined;
  hasUnsavedChanges: boolean;
  leavePending: boolean;
  confirmLeave: () => void;
  cancelLeave: () => void;
}

export function useSellerEditGuard(): SellerEditGuard {
  const [target, setTarget] = useState<SellerEditTarget | null>(null);
  const [leavePending, setLeavePending] = useState(false);
  const [editorUnsaved, setEditorUnsaved] = useState(false);
  const [payerUnsaved, setPayerUnsaved] = useState(false);
  const hasUnsavedChanges = editorUnsaved || payerUnsaved;
  const payerNodeRef = useRef<HTMLElement | null>(null);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const { attach: attachInputs, isDirty: inputsDirty } = useUnsavedInputs();

  // Open input area (R19 · D26): the value comparison listeners first, then the re-measure listeners on the same
  // node and phase, so "touched" is already on when the comparison runs.
  const editorRef = useCallback(
    (node: HTMLElement | null) => {
      const detach = attachInputs(node);
      if (!node) {
        setEditorUnsaved(false);
        return undefined;
      }
      const sync = () => setEditorUnsaved(inputsDirty());
      node.addEventListener('input', sync, true);
      node.addEventListener('change', sync, true);
      return () => {
        node.removeEventListener('input', sync, true);
        node.removeEventListener('change', sync, true);
        detach?.();
        setEditorUnsaved(false);
      };
    },
    [attachInputs, inputsDirty],
  );

  // The 「시작 월」 field of the shipping payer row (the only `type="month"` input of `ShippingPayerEditor`) is
  // filled (D27 · D29). The 「대신 내 주는 판매자」 field is not looked at.
  const payerRowFilled = useCallback(
    () => (payerNodeRef.current?.querySelector<HTMLInputElement>('input[type="month"]')?.value ?? '') !== '',
    [],
  );

  // Shipping payer row (D27) — watched apart from `editorRef` and `useUnsavedInputs`.
  const payerRef = useCallback(
    (node: HTMLElement | null) => {
      if (!node) return undefined;
      payerNodeRef.current = node;
      const sync = () => setPayerUnsaved(payerRowFilled());
      node.addEventListener('input', sync, true);
      node.addEventListener('change', sync, true);
      return () => {
        node.removeEventListener('input', sync, true);
        node.removeEventListener('change', sync, true);
        payerNodeRef.current = null;
        setPayerUnsaved(false);
      };
    },
    [payerRowFilled],
  );

  const isEditTarget = (t: SellerEditTarget): boolean => {
    if (target === null || target.kind !== t.kind) return false;
    if ('id' in t && 'id' in target) return target.id === t.id;
    return true;
  };

  const requestLeave = (action: () => void, clearsPayerRow: boolean) => {
    const editorDirty = target !== null && inputsDirty();
    const payerDirty = clearsPayerRow && payerRowFilled();
    if (!editorDirty && !payerDirty) {
      setTarget(null);
      action();
      return;
    }
    pendingActionRef.current = action;
    setLeavePending(true);
  };

  const requestEdit = (t: SellerEditTarget) => {
    if (isEditTarget(t)) return;
    requestLeave(() => setTarget(t), false);
  };

  const confirmLeave = () => {
    setLeavePending(false);
    setTarget(null);
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    action?.();
  };

  const cancelLeave = () => {
    setLeavePending(false);
    pendingActionRef.current = null;
  };

  const endEdit = () => {
    setTarget(null);
  };

  // Reload · tab close (D22 · D28): the browser's own warning.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if ((target !== null && inputsDirty()) || payerRowFilled()) e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [target, inputsDirty, payerRowFilled]);

  return {
    target,
    isEditTarget,
    requestEdit,
    requestLeave,
    endEdit,
    editorRef,
    payerRef,
    hasUnsavedChanges,
    leavePending,
    confirmLeave,
    cancelLeave,
  };
}

export const SellerEditGuardContext = createContext<SellerEditGuard | null>(null);

/** The guard of the seller screen. Throws outside `SellerEditGuardContext.Provider`. */
export function useSellerEditGuardContext(): SellerEditGuard {
  const guard = useContext(SellerEditGuardContext);
  if (guard === null) throw new Error('SellerEditGuardContext is missing');
  return guard;
}

/** The leave warning shown when the guard holds a pending move (D24). `nested` = above the narrow-screen popup. */
export function SellerEditLeaveDialog({ guard, nested }: { guard: SellerEditGuard; nested: boolean }) {
  return (
    <ConfirmDialog
      isOpen={guard.leavePending}
      title="저장되지 않은 변경사항"
      message="저장되지 않은 변경사항이 있습니다. 나가면 고친 내용이 사라집니다."
      cancelText="계속 수정"
      confirmText="나가기"
      onCancel={guard.cancelLeave}
      onConfirm={guard.confirmLeave}
      isDangerous
      nested={nested}
    />
  );
}
