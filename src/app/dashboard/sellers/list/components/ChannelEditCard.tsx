'use client';

import { useState, type ReactNode } from 'react';
import type { MarketplaceAccount, TemplateOption } from '@/domain/entities/MarketplaceAccountEntity';
import type { PlatformFixedCost } from '@/domain/entities/FixedCost';
import type { FixedCostUseCase } from '@/application/usecases/FixedCostUseCase';
import type { ShippingUseCase } from '@/application/usecases/ShippingUseCase';
import { DataCard } from '@/presentation/components/DataCard';
import { Button } from '@/presentation/components/ui/Button';
import { CHANNEL_EDIT_FORM_ID } from './ChannelEditForm';
import { ChannelEditBody, useChannelEdit } from './ChannelEditSession';
import { useSellerEditGuardContext } from './SellerEditGuard';

export interface ChannelEditCardProps {
  channel: MarketplaceAccount;
  title: ReactNode;
  trailing: ReactNode;
  thumbTemplates: TemplateOption[];
  detailTemplates: TemplateOption[];
  templatesLoading: boolean;
  fixedCostUseCase: FixedCostUseCase;
  fixedCosts: PlatformFixedCost[];
  fixedCostsLoading: boolean;
  fixedCostsError: string;
  onReloadFixedCosts: () => Promise<void>;
  shippingUseCase: ShippingUseCase;
  onSaved: () => Promise<void>;
}

/**
 * The card shell of `useChannelEdit` + `ChannelEditBody` in the seller detail panel (FEATURE_2612_11 D10 · D19 · R6):
 * the same three tabs and save order as `EditChannelModal`, [취소] [저장] in the card actions · the inputs register
 * with `SellerEditGuard`.
 *
 * The channel is captured when [수정] is pressed, so re-reading the list while the card is open does not reload the
 * edit session (R9).
 */
export function ChannelEditCard({
  channel,
  title,
  trailing,
  thumbTemplates,
  detailTemplates,
  templatesLoading,
  fixedCostUseCase,
  fixedCosts,
  fixedCostsLoading,
  fixedCostsError,
  onReloadFixedCosts,
  shippingUseCase,
  onSaved,
}: ChannelEditCardProps) {
  const guard = useSellerEditGuardContext();
  const [editingChannel] = useState(channel);
  const edit = useChannelEdit({ channel: editingChannel, fixedCostUseCase, shippingUseCase, onReloadFixedCosts, onSaved });

  return (
    <DataCard
      title={title}
      trailing={trailing}
      body={
        <div ref={guard.editorRef}>
          <ChannelEditBody
            edit={edit}
            channel={editingChannel}
            thumbTemplates={thumbTemplates}
            detailTemplates={detailTemplates}
            templatesLoading={templatesLoading}
            fixedCosts={fixedCosts}
            fixedCostsLoading={fixedCostsLoading}
            fixedCostsError={fixedCostsError}
          />
        </div>
      }
      actions={
        <>
          {/* eslint-disable-next-line react-hooks/refs -- the guard holds ref callbacks, so the compiler treats it as ref-like; `endEdit` is a plain state setter. */}
          <Button size="sm" variant="secondary" type="button" onClick={guard.endEdit} disabled={edit.isLoading}>
            취소
          </Button>
          <Button
            size="sm"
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
    />
  );
}
