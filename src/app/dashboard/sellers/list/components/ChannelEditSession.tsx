'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MarketplaceAccountRepositoryImpl } from '@/infrastructure/repositories/MarketplaceAccountRepositoryImpl';
import { MarketplaceAccountUseCase } from '@/application/usecases/MarketplaceAccountUseCase';
import type { MarketplaceAccount, TemplateOption } from '@/domain/entities/MarketplaceAccountEntity';
import type { UpdateMarketplaceAccountForm } from '@/application/dto/MarketplaceAccountDTOs';
import type { ElevenstNoticesRequest } from '@/domain/repositories/MarketplaceAccountRepository';
import type { OptionCheckSuffixConfig } from '@/domain/entities/OptionCheckSuffix';
import type {
  AccountFixedCost,
  AccountFixedCostRequestItem,
  PlatformFixedCost,
} from '@/domain/entities/FixedCost';
import type { EsmChoice } from '@/domain/entities/EsmShipping';
import { recalcFailureNote } from '@/domain/entities/ElevenstShipping';
import type { FixedCostUseCase } from '@/application/usecases/FixedCostUseCase';
import type { ShippingUseCase } from '@/application/usecases/ShippingUseCase';
import { ChannelEditForm, type ChannelShippingChange } from './ChannelEditForm';
import type { ChannelTabKey } from './ChannelModalTabs';
import { loadChannelShipping, type ChannelShippingData } from './ChannelShippingSummary';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';

/**
 * One sales channel edit session — the state, the loading and the save order of a single channel edit in one place
 * (FEATURE_2612_11 D19).
 * File: src/app/dashboard/sellers/list/components/ChannelEditSession.tsx
 *
 * Used by: `EditChannelModal` (the modal — master detail [배송 설정하기]) · `ChannelEditCard` (seller detail panel card, FEATURE_2612_11 D10).
 *
 * Save order: channel PATCH → platform defaults PUT → fixed-cost PUT → shipping PUT only when changed. When an
 * 11st, ESM or LotteON shipping save could not re-price some listings, the 「배송 설정 저장」 notice comes first and
 * closing it runs `onSaved`.
 *
 * @example
 * const edit = useChannelEdit({ channel, fixedCostUseCase, shippingUseCase, onReloadFixedCosts, onSaved });
 * <ChannelEditBody edit={edit} channel={channel} … />
 * // the shell's [저장]
 * <Button type="submit" form={CHANNEL_EDIT_FORM_ID} disabled={!edit.formValid} isLoading={edit.isLoading} />
 *
 * ❌ Do not write the save order again in each shell — every shell goes through `useChannelEdit`.
 */
export interface UseChannelEditParams {
  channel: MarketplaceAccount;
  fixedCostUseCase: FixedCostUseCase;
  shippingUseCase: ShippingUseCase;
  onReloadFixedCosts: () => Promise<void>;
  onSaved: () => Promise<void>;
}

export interface ChannelEditState {
  isLoading: boolean;
  formValid: boolean;
  setFormValid: (valid: boolean) => void;
  fixedCostLinks: AccountFixedCost[];
  linksLoading: boolean;
  linksError: string;
  shipping: ChannelShippingData | null;
  shippingLoading: boolean;
  shippingError: string;
  recalcNotice: string;
  retryFixedCosts: () => void;
  loadShipping: () => Promise<void>;
  loadEsmBundles: (placeNo: string) => Promise<EsmChoice[]>;
  handleSubmit: (
    data: UpdateMarketplaceAccountForm,
    suffixConfig: OptionCheckSuffixConfig,
    notices: ElevenstNoticesRequest,
    fixedCostItems: AccountFixedCostRequestItem[] | null,
    shippingChange: ChannelShippingChange | null,
  ) => Promise<void>;
  closeAfterSave: () => Promise<void>;
}

export function useChannelEdit({
  channel,
  fixedCostUseCase,
  shippingUseCase,
  onReloadFixedCosts,
  onSaved,
}: UseChannelEditParams): ChannelEditState {
  const [isLoading, setIsLoading] = useState(false);
  const [fixedCostLinks, setFixedCostLinks] = useState<AccountFixedCost[]>([]);
  const [linksLoading, setLinksLoading] = useState(false);
  const [linksError, setLinksError] = useState('');
  const [shipping, setShipping] = useState<ChannelShippingData | null>(null);
  const [shippingLoading, setShippingLoading] = useState(true);
  const [shippingError, setShippingError] = useState('');
  const [recalcNotice, setRecalcNotice] = useState('');
  // FEATURE_2610_16 / D34: the form validity, reported by ChannelEditForm, gates the shell's [저장] (modal footer or card actions).
  const [formValid, setFormValid] = useState(false);
  const channelId = channel.id;

  const loadLinks = useCallback(async () => {
    setLinksLoading(true);
    setLinksError('');
    try {
      setFixedCostLinks(await fixedCostUseCase.listForAccount(channelId));
    } catch {
      setLinksError('고정비 목록을 불러오지 못했습니다.');
      setFixedCostLinks([]);
    } finally {
      setLinksLoading(false);
    }
  }, [channelId, fixedCostUseCase]);

  const loadShipping = useCallback(async () => {
    setShippingLoading(true);
    setShippingError('');
    try {
      setShipping(await loadChannelShipping(shippingUseCase, channel));
    } catch {
      setShipping(null);
      setShippingError('배송 설정을 불러오지 못했습니다.');
    } finally {
      setShippingLoading(false);
    }
  }, [channel, shippingUseCase]);

  // Inline async IIFE — the project convention for not calling setState synchronously in an effect body.
  useEffect(() => {
    void (async () => {
      await Promise.all([loadLinks(), loadShipping()]);
    })();
  }, [loadLinks, loadShipping]);

  const retryFixedCosts = () => {
    void Promise.all([onReloadFixedCosts(), loadLinks()]);
  };

  const useCase = useMemo(() => {
    const repository = new MarketplaceAccountRepositoryImpl();
    return new MarketplaceAccountUseCase(repository);
  }, []);

  // FEATURE_2610_26 / D37: the ESM 「배송」 tab asks for the chosen place's bundle-fee policies (stable reference).
  const loadEsmBundles = useCallback(
    (placeNo: string) => shippingUseCase.listEsmBundlePolicies(channelId, placeNo),
    [shippingUseCase, channelId],
  );

  const closeAfterSave = async () => {
    await onSaved();
  };

  const handleSubmit = async (
    data: UpdateMarketplaceAccountForm,
    suffixConfig: OptionCheckSuffixConfig,
    notices: ElevenstNoticesRequest,
    fixedCostItems: AccountFixedCostRequestItem[] | null,
    shippingChange: ChannelShippingChange | null,
  ) => {
    try {
      setIsLoading(true);
      await useCase.update(channel.id, {
        sellerId: channel.sellerId,
        platform: data.platform,
        accountAlias: data.accountAlias,
        // FEATURE_2610_13 / D5 · FEATURE_2610_26 / D4: a channel fills only its own platform's fields → the blank
        // ones are omitted.
        vendorId: data.vendorId || undefined,
        vendorUserId: data.vendorUserId || undefined,
        accessKey: data.accessKey || undefined,
        esmMasterId: data.esmMasterId || undefined,
        gmarketSellerId: data.gmarketSellerId || undefined,
        auctionSellerId: data.auctionSellerId || undefined,
        // Blank secretKey / apiKey / esmSecretKey is omitted → backend keeps the existing key.
        secretKey: data.secretKey ? data.secretKey : undefined,
        apiKey: data.apiKey ? data.apiKey : undefined,
        esmSecretKey: data.esmSecretKey ? data.esmSecretKey : undefined,
        // Blank template id = omitted → backend keeps existing (no clearing to
        // default); a value = replace.
        thumbnailTemplateId: data.thumbnailTemplateId ? Number(data.thumbnailTemplateId) : undefined,
        detailTemplateId: data.detailTemplateId ? Number(data.detailTemplateId) : undefined,
      });
      // The platform defaults join the same sequential save (FEATURE_2610_16 / D3 · D7): Coupang sends the
      // suffix, 11st sends the two notices and never the suffix, ESM and LotteON send nothing (FEATURE_2610_26 / D57 ·
      // FEATURE_2610_24 / D55). On
      // partial failure (an earlier step saved, this one failed) this throws → ChannelEditForm shows a banner and
      // the shell (modal or card) stays open; retry re-runs every step in the same order (each PUT is a replace).
      if (channel.platform === 'ELEVENST') {
        await useCase.updateElevenstNotices(channel.id, notices);
      } else if (channel.platform !== 'ESM' && channel.platform !== 'LOTTEON') {
        await useCase.updateRegistrationNameSuffix(channel.id, {
          enabled: suffixConfig.optionCheckSuffixEnabled,
          suffix: suffixConfig.optionCheckSuffix,
        });
      }
      // The fixed-cost links join the same sequential save (idempotent replace). null = the section is not ready, so it is left alone — a replace built from a list that was never read would cut the existing links.
      if (fixedCostItems !== null) {
        await fixedCostUseCase.setForAccount(channel.id, fixedCostItems);
      }
      // FEATURE_2610_16 / D22: shipping goes last and only when the 「배송」 tab changed. An 11st, ESM or LotteON
      // save re-prices the listings (FEATURE_2610_26 / D65 · FEATURE_2610_24 / D66).
      let recalcFailedCount = 0;
      if (shippingChange?.kind === 'elevenst') {
        const saved = await shippingUseCase.upsertElevenstConfig(channel.id, shippingChange.settings);
        recalcFailedCount = saved.priceRecalcFailedCount ?? 0;
      } else if (shippingChange?.kind === 'esm') {
        const saved = await shippingUseCase.upsertEsmConfig(channel.id, shippingChange.settings);
        recalcFailedCount = saved.priceRecalcFailedCount ?? 0;
      } else if (shippingChange?.kind === 'lotteon') {
        const saved = await shippingUseCase.upsertLotteonConfig(channel.id, shippingChange.settings);
        recalcFailedCount = saved.priceRecalcFailedCount ?? 0;
      } else if (shippingChange?.kind === 'coupang') {
        await shippingUseCase.upsertConfig(channel.id, shippingChange.config);
      }
      const note = recalcFailureNote(recalcFailedCount);
      if (note) {
        setRecalcNotice(note);
        return;
      }
      await closeAfterSave();
    } catch (err) {
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  return {
    isLoading,
    formValid,
    setFormValid,
    fixedCostLinks,
    linksLoading,
    linksError,
    shipping,
    shippingLoading,
    shippingError,
    recalcNotice,
    retryFixedCosts,
    loadShipping,
    loadEsmBundles,
    handleSubmit,
    closeAfterSave,
  };
}

export interface ChannelEditBodyProps {
  edit: ChannelEditState;
  channel: MarketplaceAccount;
  thumbTemplates: TemplateOption[];
  detailTemplates: TemplateOption[];
  templatesLoading: boolean;
  fixedCosts: PlatformFixedCost[];
  fixedCostsLoading: boolean;
  fixedCostsError: string;
  initialTab?: ChannelTabKey;
}

export function ChannelEditBody({
  edit,
  channel,
  thumbTemplates,
  detailTemplates,
  templatesLoading,
  fixedCosts,
  fixedCostsLoading,
  fixedCostsError,
  initialTab,
}: ChannelEditBodyProps) {
  return (
    <>
      <ChannelEditForm
        channel={channel}
        isLoading={edit.isLoading}
        onSubmit={edit.handleSubmit}
        onValidityChange={edit.setFormValid}
        thumbTemplates={thumbTemplates}
        detailTemplates={detailTemplates}
        templatesLoading={templatesLoading}
        fixedCosts={fixedCosts}
        fixedCostLinks={edit.fixedCostLinks}
        fixedCostsLoading={fixedCostsLoading || edit.linksLoading}
        fixedCostsError={fixedCostsError || edit.linksError}
        onRetryFixedCosts={edit.retryFixedCosts}
        shipping={edit.shipping}
        shippingLoading={edit.shippingLoading}
        shippingError={edit.shippingError}
        onRetryShipping={() => void edit.loadShipping()}
        loadEsmBundles={edit.loadEsmBundles}
        initialTab={initialTab}
      />

      <ConfirmDialog
        isOpen={!!edit.recalcNotice}
        title="배송 설정 저장"
        message={edit.recalcNotice}
        onConfirm={() => void edit.closeAfterSave()}
        nested
      />
    </>
  );
}
