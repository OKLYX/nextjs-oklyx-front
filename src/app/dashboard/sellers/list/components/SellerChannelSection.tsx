'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import { MarketplaceAccountRepositoryImpl } from '@/infrastructure/repositories/MarketplaceAccountRepositoryImpl';
import { MarketplaceAccountUseCase } from '@/application/usecases/MarketplaceAccountUseCase';
import { ThumbnailTemplateRepositoryImpl } from '@/infrastructure/repositories/ThumbnailTemplateRepositoryImpl';
import { ThumbnailTemplateUseCase } from '@/application/usecases/ThumbnailTemplateUseCase';
import { DetailContentRepositoryImpl } from '@/infrastructure/repositories/DetailContentRepositoryImpl';
import { DetailContentUseCase } from '@/application/usecases/DetailContentUseCase';
import { ShippingRepositoryImpl } from '@/infrastructure/repositories/ShippingRepositoryImpl';
import { ShippingUseCase } from '@/application/usecases/ShippingUseCase';
import { FixedCostRepositoryImpl } from '@/infrastructure/repositories/FixedCostRepositoryImpl';
import { FixedCostUseCase } from '@/application/usecases/FixedCostUseCase';
import type { PlatformFixedCost } from '@/domain/entities/FixedCost';
import type { MarketplaceAccount, TemplateOption } from '@/domain/entities/MarketplaceAccountEntity';
import type { CreateMarketplaceAccountForm } from '@/application/dto/MarketplaceAccountDTOs';
import { CreateChannelModal } from './CreateChannelModal';
import { DeleteChannelConfirmation } from './DeleteChannelConfirmation';
import { ChannelEditCard } from './ChannelEditCard';
import { useSellerEditGuardContext } from './SellerEditGuard';
import { platformName } from '@/config/platforms';
import { DataCard, DataCardList } from '@/presentation/components/DataCard';

interface SellerChannelSectionProps {
  sellerId: number;
  sellerName: string;
  inModal: boolean;
}

function channelTitle(channel: MarketplaceAccount): ReactNode {
  return <span className="text-base font-semibold">{platformName(channel.platform)}</span>;
}

function channelStatusChip(channel: MarketplaceAccount): ReactNode {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        channel.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
      }`}
    >
      {channel.isActive ? '활성' : '비활성'}
    </span>
  );
}

/**
 * Sales-channel (MarketplaceAccount) section of the seller detail panel (SellerDetailPanel — FEATURE_2612_11 D4 · D9 · D10 · D16).
 *
 * Self-manages the channel list query and the create-modal state for its seller.
 * Loads channels via `GET /api/admin/marketplace-account?sellerId=X`.
 */
export function SellerChannelSection({ sellerId, sellerName, inModal }: SellerChannelSectionProps) {
  const guard = useSellerEditGuardContext();
  const [channels, setChannels] = useState<MarketplaceAccount[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isModalLoading, setIsModalLoading] = useState(false);
  const [deleteChannel, setDeleteChannel] = useState<MarketplaceAccount | null>(null);
  const [isDeleteLoading, setIsDeleteLoading] = useState(false);
  const [fixedCosts, setFixedCosts] = useState<PlatformFixedCost[]>([]);
  const [fixedCostsLoading, setFixedCostsLoading] = useState(false);
  const [fixedCostsError, setFixedCostsError] = useState('');
  const [thumbTemplates, setThumbTemplates] = useState<TemplateOption[]>([]);
  const [detailTemplates, setDetailTemplates] = useState<TemplateOption[]>([]);
  const [templatesLoading, setTemplatesLoading] = useState(false);

  const useCase = useMemo(() => {
    const repository = new MarketplaceAccountRepositoryImpl();
    return new MarketplaceAccountUseCase(repository);
  }, []);

  const thumbnailTemplateUseCase = useMemo(
    () => new ThumbnailTemplateUseCase(new ThumbnailTemplateRepositoryImpl()),
    [],
  );
  const detailContentUseCase = useMemo(
    () => new DetailContentUseCase(new DetailContentRepositoryImpl()),
    [],
  );
  const shippingUseCase = useMemo(() => new ShippingUseCase(new ShippingRepositoryImpl()), []);
  const fixedCostUseCase = useMemo(() => new FixedCostUseCase(new FixedCostRepositoryImpl()), []);

  // The fixed-cost catalog is shared by every channel edit card, so the section loads it once and passes it down
  // (모달·폼 안에서 useCase 를 새로 만들지 않는다). 🔴 조회 실패를 "등록된 항목 없음" 으로
  // 흘리지 않도록 에러를 그대로 들고 내려간다 — 이미 등록한 사용자에게 거짓 안내가 된다.
  const loadFixedCosts = useCallback(async () => {
    setFixedCostsLoading(true);
    setFixedCostsError('');
    try {
      setFixedCosts(await fixedCostUseCase.list());
    } catch {
      setFixedCostsError('고정비 목록을 불러오지 못했습니다.');
      setFixedCosts([]);
    } finally {
      setFixedCostsLoading(false);
    }
  }, [fixedCostUseCase]);

  // 인라인 async IIFE — 이펙트 본문에서 setState 를 동기 호출하지 않기 위한 프로젝트 관례.
  useEffect(() => {
    void (async () => {
      await loadFixedCosts();
    })();
  }, [loadFixedCosts]);

  const loadChannels = useCallback(async () => {
    try {
      setIsLoading(true);
      setError('');
      const result = await useCase.getBySeller(sellerId);
      setChannels(result);
    } catch {
      setError('판매채널 조회에 실패했습니다. 다시 시도해주세요.');
      setChannels([]);
    } finally {
      setIsLoading(false);
    }
  }, [useCase, sellerId]);

  useEffect(() => {
    const run = async () => {
      await loadChannels();
    };
    run();
  }, [loadChannels]);

  // Template lists are secondary data: failures degrade the dropdowns to
  // "use default" only (console.error), they never block channel CRUD.
  useEffect(() => {
    let cancelled = false;
    const loadTemplates = async () => {
      setTemplatesLoading(true);
      const [thumb, detail] = await Promise.all([
        thumbnailTemplateUseCase.list().catch((err) => {
          console.error('썸네일 템플릿 목록 조회 실패', err);
          return [] as TemplateOption[];
        }),
        detailContentUseCase.listTemplates().catch((err) => {
          console.error('상세 템플릿 목록 조회 실패', err);
          return [] as TemplateOption[];
        }),
      ]);
      if (!cancelled) {
        setThumbTemplates(thumb);
        setDetailTemplates(detail);
        setTemplatesLoading(false);
      }
    };
    loadTemplates();
    return () => {
      cancelled = true;
    };
  }, [thumbnailTemplateUseCase, detailContentUseCase]);

  const handleCreateSubmit = async (data: CreateMarketplaceAccountForm) => {
    try {
      setIsModalLoading(true);
      await useCase.create({
        sellerId,
        platform: data.platform,
        accountAlias: data.accountAlias,
        // FEATURE_2610_13 / D5 · FEATURE_2610_26 / D4: each platform fills only its own fields; the blank ones
        // are omitted.
        vendorId: data.vendorId || undefined,
        vendorUserId: data.vendorUserId || undefined,
        accessKey: data.accessKey || undefined,
        secretKey: data.secretKey || undefined,
        apiKey: data.apiKey || undefined,
        esmMasterId: data.esmMasterId || undefined,
        esmSecretKey: data.esmSecretKey || undefined,
        gmarketSellerId: data.gmarketSellerId || undefined,
        auctionSellerId: data.auctionSellerId || undefined,
        // '' = unassigned = tenant-default fallback (not sent to backend).
        thumbnailTemplateId: data.thumbnailTemplateId ? Number(data.thumbnailTemplateId) : undefined,
        detailTemplateId: data.detailTemplateId ? Number(data.detailTemplateId) : undefined,
      });
      setIsCreateModalOpen(false);
      await loadChannels();
    } catch (err) {
      throw err;
    } finally {
      setIsModalLoading(false);
    }
  };

  const handleChannelSaved = async () => {
    guard.endEdit();
    await loadChannels();
  };

  const handleDeleteConfirm = async () => {
    if (!deleteChannel) return;
    try {
      setIsDeleteLoading(true);
      await useCase.delete(deleteChannel.id);
      setDeleteChannel(null);
      await loadChannels();
    } finally {
      setIsDeleteLoading(false);
    }
  };

  // Channel cards in every width (FEATURE_2612_11 D9 · D16 · R6): platform and status chip, 「별칭」 · 「벤더 ID」 lines,
  // the 11st / LotteON key warnings, Access Key, and [수정] [삭제] — no tap, no chevron. The card under edit is
  // ChannelEditCard (the edit tabs in place of the summary).
  const renderCards = () =>
    channels.map((channel) =>
      guard.isEditTarget({ kind: 'channel', id: channel.id }) ? (
        <ChannelEditCard
          key={channel.id}
          channel={channel}
          title={channelTitle(channel)}
          trailing={channelStatusChip(channel)}
          thumbTemplates={thumbTemplates}
          detailTemplates={detailTemplates}
          templatesLoading={templatesLoading}
          fixedCostUseCase={fixedCostUseCase}
          fixedCosts={fixedCosts}
          fixedCostsLoading={fixedCostsLoading}
          fixedCostsError={fixedCostsError}
          onReloadFixedCosts={loadFixedCosts}
          shippingUseCase={shippingUseCase}
          onSaved={handleChannelSaved}
        />
      ) : (
        <DataCard
          key={channel.id}
          title={channelTitle(channel)}
          trailing={channelStatusChip(channel)}
          body={
            <div className="text-sm text-gray-500">
              <p>별칭: {channel.accountAlias || '-'}</p>
              <p>벤더 ID: {channel.vendorId || '-'}</p>
              {channel.elevenstKeyRenewalNeeded && (
                <p className="text-xs text-amber-800">11번가 키가 곧 멈춥니다 — 셀러오피스 API 관리에서 갱신하세요</p>
              )}
              {channel.lotteonKeyRenewalNeeded && (
                <p className="text-xs text-amber-800">롯데ON 키 만료가 다가옵니다 — 판매자센터에서 새 키를 받아 넣으세요</p>
              )}
            </div>
          }
          extraFields={[{ label: 'Access Key', value: channel.accessKey || '-' }]}
          actions={
            <>
              <button
                type="button"
                onClick={() => guard.requestEdit({ kind: 'channel', id: channel.id })}
                className="px-2 py-0.5 text-xs border border-gray-300 rounded text-gray-700 hover:bg-gray-100"
              >
                수정
              </button>
              <button
                type="button"
                onClick={() => setDeleteChannel(channel)}
                className="px-2 py-0.5 text-xs border border-gray-300 rounded text-red-600 hover:bg-red-50"
              >
                삭제
              </button>
            </>
          }
        />
      ),
    );

  return (
    <div className="bg-gray-50 px-6 py-4 border-t border-gray-200">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold text-gray-900">판매채널</h4>
        <button
          onClick={() => setIsCreateModalOpen(true)}
          className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-sm font-medium rounded-md hover:bg-blue-700 transition-colors"
        >
          <Plus className="h-4 w-4" />
          판매채널 추가
        </button>
      </div>

      {isLoading && channels.length === 0 ? (
        <div className="space-y-2">
          {[...Array(2)].map((_, i) => (
            <div key={i} className="h-10 bg-gray-200 rounded animate-pulse" />
          ))}
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-md p-3 text-sm text-red-700">
          {error}
        </div>
      ) : channels.length === 0 ? (
        <div className="bg-white border border-gray-200 rounded-md p-4 text-center text-sm text-gray-500">
          등록된 판매채널이 없습니다.
        </div>
      ) : (
        <DataCardList placement="nested">{renderCards()}</DataCardList>
      )}

      <CreateChannelModal
        isOpen={isCreateModalOpen}
        sellerName={sellerName}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={handleCreateSubmit}
        isLoading={isModalLoading}
        thumbTemplates={thumbTemplates}
        detailTemplates={detailTemplates}
        templatesLoading={templatesLoading}
        nested={inModal}
      />

      <DeleteChannelConfirmation
        isOpen={deleteChannel !== null}
        channelLabel={deleteChannel?.accountAlias || deleteChannel?.platform || ''}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteChannel(null)}
        isLoading={isDeleteLoading}
        nested={inModal}
      />
    </div>
  );
}
