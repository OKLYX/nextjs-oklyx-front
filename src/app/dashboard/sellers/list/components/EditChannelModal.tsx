'use client';

import type { MarketplaceAccount, TemplateOption } from '@/domain/entities/MarketplaceAccountEntity';
import type { PlatformFixedCost } from '@/domain/entities/FixedCost';
import type { FixedCostUseCase } from '@/application/usecases/FixedCostUseCase';
import type { ShippingUseCase } from '@/application/usecases/ShippingUseCase';
import { CHANNEL_EDIT_FORM_ID } from './ChannelEditForm';
import type { ChannelTabKey } from './ChannelModalTabs';
import { ChannelEditBody, useChannelEdit } from './ChannelEditSession';
import { Button } from '@/presentation/components/ui/Button';
import { Modal } from '@/presentation/components/ui/Modal';

interface EditChannelModalProps {
  isOpen: boolean;
  channel: MarketplaceAccount | null;
  sellerName: string;
  onClose: () => void;
  onSuccess: () => Promise<void>;
  thumbTemplates: TemplateOption[];
  detailTemplates: TemplateOption[];
  templatesLoading: boolean;
  /**
   * Fixed-cost catalog (FEATURE_2609_33). The caller (SellerChannelSection · CoverageMatrix) owns the useCase and
   * injects it.
   */
  fixedCostUseCase: FixedCostUseCase;
  fixedCosts: PlatformFixedCost[];
  fixedCostsLoading: boolean;
  fixedCostsError: string;
  onReloadFixedCosts: () => Promise<void>;
  /**
   * Shipping read / save for the 「배송」 tab (FEATURE_2610_16 / D19 · D22). Owned by the caller
   * (SellerChannelSection · CoverageMatrix).
   */
  shippingUseCase: ShippingUseCase;
  /**
   * Tab shown on open — 「기본 정보」 when omitted; the master detail [배송 설정하기] passes 'shipping'
   * (FEATURE_2610_16 / D29).
   */
  initialTab?: ChannelTabKey;
}

/**
 * Edit modal for a single sales channel (MarketplaceAccount).
 *
 * Pre-fills ChannelEditForm from the passed channel (the caller already holds it — the seller screen's channel list, or the master detail [배송 설정하기] lookup, FEATURE_2610_16 / D29). This is the modal shell of `useChannelEdit` + `ChannelEditBody` (ChannelEditSession.tsx, FEATURE_2612_11 D19): the save order (channel PATCH → platform defaults PUT → fixed-cost PUT → shipping PUT only when changed), the fixed-cost / shipping loading and the 「배송 설정 저장」 notice (closing it closes this modal) live there. This file owns only the modal, its footer [취소] [저장] and the props of its callers.
 */
export function EditChannelModal(props: EditChannelModalProps) {
  if (!props.isOpen || !props.channel) {
    return null;
  }
  return <EditChannelModalContent {...props} channel={props.channel} />;
}

function EditChannelModalContent({
  channel,
  sellerName,
  onClose,
  onSuccess,
  thumbTemplates,
  detailTemplates,
  templatesLoading,
  fixedCostUseCase,
  fixedCosts,
  fixedCostsLoading,
  fixedCostsError,
  onReloadFixedCosts,
  shippingUseCase,
  initialTab,
}: EditChannelModalProps & { channel: MarketplaceAccount }) {
  const edit = useChannelEdit({
    channel,
    fixedCostUseCase,
    shippingUseCase,
    onReloadFixedCosts,
    onSaved: async () => {
      onClose();
      await onSuccess();
    },
  });

  // FEATURE_2610_16 / D32 · D34: fixed height, so a tab switch keeps the modal size and the body scrolls instead;
  // [취소] [저장] sit in the footer, and [저장] submits the form through its id.
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`판매채널 수정 — ${sellerName}`}
      disableClose={edit.isLoading}
      fullHeight
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={edit.isLoading}>
            취소
          </Button>
          <Button
            type="submit"
            form={CHANNEL_EDIT_FORM_ID}
            disabled={!edit.formValid}
            isLoading={edit.isLoading}
            loadingText="저장 중..."
          >
            저장
          </Button>
        </>
      }
    >
      <ChannelEditBody
        edit={edit}
        channel={channel}
        thumbTemplates={thumbTemplates}
        detailTemplates={detailTemplates}
        templatesLoading={templatesLoading}
        fixedCosts={fixedCosts}
        fixedCostsLoading={fixedCostsLoading}
        fixedCostsError={fixedCostsError}
        initialTab={initialTab}
      />
    </Modal>
  );
}
