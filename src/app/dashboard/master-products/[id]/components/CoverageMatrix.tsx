'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageContainer } from '@/presentation/components/PageContainer';
import { Spinner } from '@/presentation/components/Spinner';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import { ROUTES } from '@/config/routes';
import { listReturnHref } from '@/infrastructure/utils/listReturn';
import { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import { MasterProductRepositoryImpl } from '@/infrastructure/repositories/MasterProductRepositoryImpl';
import { ListingRegistrationUseCase } from '@/application/usecases/ListingRegistrationUseCase';
import { ListingRegistrationRepositoryImpl } from '@/infrastructure/repositories/ListingRegistrationRepositoryImpl';
import { ShippingUseCase } from '@/application/usecases/ShippingUseCase';
import { ShippingRepositoryImpl } from '@/infrastructure/repositories/ShippingRepositoryImpl';
import { MarketplaceAccountUseCase } from '@/application/usecases/MarketplaceAccountUseCase';
import { MarketplaceAccountRepositoryImpl } from '@/infrastructure/repositories/MarketplaceAccountRepositoryImpl';
import type { MarketplaceAccount, TemplateOption } from '@/domain/entities/MarketplaceAccountEntity';
import { EditChannelModal } from '@/app/dashboard/sellers/list/components/EditChannelModal';
import { FixedCostUseCase } from '@/application/usecases/FixedCostUseCase';
import { FixedCostRepositoryImpl } from '@/infrastructure/repositories/FixedCostRepositoryImpl';
import type { PlatformFixedCost } from '@/domain/entities/FixedCost';
import { CarrierRateUseCase } from '@/application/usecases/CarrierRateUseCase';
import { CarrierRateRepositoryImpl } from '@/infrastructure/repositories/CarrierRateRepositoryImpl';
import { PackageUseCase } from '@/application/usecases/PackageUseCase';
import { PackageRepositoryImpl } from '@/infrastructure/repositories/PackageRepositoryImpl';
import { ThumbnailTemplateUseCase } from '@/application/usecases/ThumbnailTemplateUseCase';
import { ThumbnailTemplateRepositoryImpl } from '@/infrastructure/repositories/ThumbnailTemplateRepositoryImpl';
import { CategoryUseCase } from '@/application/usecases/CategoryUseCase';
import { CategoryRepositoryImpl } from '@/infrastructure/repositories/CategoryRepositoryImpl';
import { CategoryMappingUseCase } from '@/application/usecases/CategoryMappingUseCase';
import { CategoryMappingRepositoryImpl } from '@/infrastructure/repositories/CategoryMappingRepositoryImpl';
import { CategoryLookupUseCase } from '@/application/usecases/CategoryLookupUseCase';
import { CategoryLookupRepositoryImpl } from '@/infrastructure/repositories/CategoryLookupRepositoryImpl';
import type { CategoryMapping } from '@/domain/entities/CategoryMappingEntity';
import { CategoryLookupPickerModal } from '@/app/dashboard/costs/category/components/CategoryLookupPickerModal';
import { DetailContentUseCase } from '@/application/usecases/DetailContentUseCase';
import { DetailContentRepositoryImpl } from '@/infrastructure/repositories/DetailContentRepositoryImpl';
import { ProductImageUseCase } from '@/application/usecases/ProductImageUseCase';
import { ProductImageRepositoryImpl } from '@/infrastructure/repositories/ProductImageRepositoryImpl';
import type {
  MatrixCell,
  MatrixRow,
  ListingMatrixResponse,
  MasterCategoryResponse,
  MasterChannelOptionCell,
  MasterOptionResponse,
  MasterPlatformCategory,
  MasterProductResponse,
  MasterStockResult,
} from '@/domain/entities/MasterProductEntity';
import type { CarrierRate } from '@/domain/entities/CarrierRateEntity';
import type { Package } from '@/domain/entities/PackageEntity';
import type {
  GeneratedProductResponse,
  ChannelSyncPreview,
  ChannelSyncChannel,
  ListingOptionSummary,
} from '@/domain/entities/ListingRegistrationEntity';
import { resolveThumbUrl } from '@/infrastructure/utils/thumbUrl';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { toast } from '@/infrastructure/stores/toastStore';
import {
  ChannelPreviewModal,
  type ChannelPreviewData,
} from '@/presentation/components/DetailHtmlPreview';
import { MasterOptionEditor } from '../../components/MasterOptionEditor';
import { ProductRelationPanel } from '../../components/ProductRelationPanel';
import {
  MasterImagePool,
  type ImageField,
  type ImageFieldFilter,
} from '../../components/MasterImagePool';
import { deriveMasterImageFields } from '../../components/masterImageFields';
import {
  activeLookupPlatformsOf,
  asLookupPlatform,
  categoryBlockReason,
  pickerReferencesOf,
  platformCategoryRowsOf,
  standardCategoryPathOf,
  type LookupPlatform,
} from '../../components/platformCategory';
import { DetailImageGroupUseCase } from '@/application/usecases/DetailImageGroupUseCase';
import { DetailImageGroupRepositoryImpl } from '@/infrastructure/repositories/DetailImageGroupRepositoryImpl';
import { submitNoticeGroup } from './categoryMetaValidation';
import { MasterSectionTabs, type MasterSectionKey } from './MasterSectionTabs';
import { ChannelOptionTable } from './ChannelOptionTable';
import { MasterCategoryPanel } from './MasterCategoryPanel';
import { CategoryMetaPanel } from './CategoryMetaPanel';
import { MasterBasicInfoPanel } from './MasterBasicInfoPanel';
import { MasterFieldValuesPanel } from './MasterFieldValuesPanel';
import { CollageStagesPanel } from './CollageStagesPanel';
import { isCollageMaster } from '@/domain/collage/collageGeometry';
import { MasterNoticeTextPanel } from './MasterNoticeTextPanel';
import { NOTICE_TEXT_KEYS } from '@/domain/entities/ElevenstNoticeText';
import { MasterDefaultCostPanel, carrierLabel, packageLabel } from './MasterDefaultCostPanel';
import { MasterTagsPanel } from './MasterTagsPanel';
import { MasterRegistrationSuffixPanel } from './MasterRegistrationSuffixPanel';
import { MasterShippingOverridePanel } from './MasterShippingOverridePanel';
import { ImportCoupangProductModal } from './ImportCoupangProductModal';
import { DetachedListingPickerModal } from './DetachedListingPickerModal';
import { ListingOptionPickerDialog, isCoupangOneOption } from './ListingOptionPickerDialog';
import { ListingRow, STATUS_LABEL, cellActionCount, cellStatus } from './ListingRow';
import {
  BulkApprovalRefreshDialog,
  REFRESHABLE_PLATFORMS,
  REFRESHABLE_STATUSES,
  bulkRefreshResultLine,
  bulkRefreshSummaryText,
  type BulkRefreshCandidate,
} from './BulkApprovalRefreshDialog';
import { MARKET_OPTION_LOCK_REASON } from './ListingDetailPanel';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import {
  isStockStateChanged,
  ORDER_CANCEL_REQUESTED_TAG,
  releaseActionLabel,
  SALE_STOPPED_MESSAGE,
  STOCK_STALE_ALERT,
  type StockStaleAction,
} from '@/app/dashboard/master-products/masterStock';
import { MasterStockResultList } from '../../components/MasterStockResultList';
import { MasterStockPanel } from './MasterStockPanel';
import { ReleaseModeDialog, type ReleaseModeChoice } from './ReleaseModeDialog';
import { SoldOutConfirmDialog } from '../../components/SoldOutConfirmDialog';
import { SaleStopConfirmDialog } from '@/app/dashboard/master-products/components/SaleStopConfirmDialog';
import { ActualStockPickDialog } from './ActualStockPickDialog';
import { ActualStockOnDialog } from '@/app/dashboard/master-products/components/ActualStockOnDialog';
import { ReleaseConfirmDialog } from '../../components/ReleaseConfirmDialog';
import { Button } from '@/presentation/components/ui/Button';
import { platformDisplayName, platformName } from '@/config/platforms';
import { ELEVENST_KEYS } from '@/domain/entities/ElevenstShipping';
import { esmShippingUnset } from '@/domain/entities/EsmShipping';
import { lotteonShippingUnset } from '@/domain/entities/LotteonShipping';

interface CoverageMatrixProps {
  id: string;
}

/**
 * Master detail = the channel checklist (account × listing) + unregistered batch / per-row registration + propagation
 * wiring + the 「전체 승인 새로고침」 of picked listings (FEATURE_2610_38).
 * File: src/app/dashboard/master-products/[id]/components/CoverageMatrix.tsx
 *
 * Channels (seller × platform) are defined on the sales-channel screen → not picked again here.
 * The matrix rows are the tenant's whole channel list (registered flag). Unregistered rows are registered by checking
 * them in a batch or with the per-row one-click [등록] (Coupang, 11st, ESM and LotteON accounts take [마켓에 올리기] —
 * create the line, then the option picker confirm, 2609_77/D43 · FEATURE_2610_13 / D9 ③ · FEATURE_2610_26 / D2 ·
 * FEATURE_2610_24).
 * On channel add every option is copied (15); the options to upload are picked in the one `ListingOptionPickerDialog`
 * window (2609_77/D57).
 *
 * ⚠️ The far right of the header has [마스터 삭제] (hard delete, 2609_72). On success this screen is gone, so it
 * **`replace`s to the list state the user came from** (`listReturnHref`) — a failure stays here with a banner.
 * FEATURE_2612_03 · 2612_04 · 2612_17: left of it sit the sold-out button ([품절 해제] when sold out, else [품절 처리]) and [판매 중지]; a stopped master shows [판매 재개] alone (D11). [마스터 삭제] stays last.
 */
/**
 * Why a channel cannot be made for a seller without outbound/return places (user decision 2026-08-28) — the same
 * text for an ESM account with one of its six shipping values unset (FEATURE_2610_26 / D36) and a LotteON account with
 * one of its three unset (FEATURE_2610_24 / D42). Every channel of such a
 * seller would carry no shipping info, so creation itself is blocked and the seller's shipping settings come first.
 */
/**
 * Platforms whose account header offers [마켓에 올리기] (2609_77/D43 · FEATURE_2610_13 / D9 ③ · FEATURE_2610_26 / D2 ·
 * FEATURE_2610_24).
 */
const UPLOAD_PLATFORMS = ['COUPANG', 'ELEVENST', 'ESM', 'LOTTEON'];
/** Platforms whose row shows [마켓 상품 추가하기] (FEATURE_2611_12 R11 — ESM is excluded, D40 · LotteON FEATURE_2610_24). */
const IMPORT_PLATFORMS = ['COUPANG', 'ELEVENST', 'LOTTEON'];

const SHIPPING_BLOCK_REASON =
  '이 판매자의 출고지·반품지가 지정되지 않아 채널을 만들 수 없습니다. 판매채널 [수정] > 「배송」 탭에서 출고지·반품지를 먼저 지정하세요.';

/**
 * 채널 반영 요약 줄(90). 배너와 확인 모달이 **같은 문구**를 쓰도록 여기서 한 번만 만든다 —
 * 두 곳에 복붙하지 말 것. 0 인 항목은 생략한다.
 *
 * ⚠️ `marketChannelOnlyOptions` 는 반영이 손대지 않으므로(89 규칙) 여기 건수에 포함하지 않는다.
 */
const syncSummaryLines = (preview: ChannelSyncPreview): string[] => {
  const t = preview.totals;
  const lines: string[] = [];
  if (t.missingOptions > 0) lines.push(`채널에 없는 옵션 ${t.missingOptions}`);
  if (t.channelOnlyOptions > 0) lines.push(`마스터에 없는 옵션 ${t.channelOnlyOptions}`);
  if (t.quantityMismatch > 0) lines.push(`수량이 다른 옵션 ${t.quantityMismatch}`);
  return lines;
};

/** 배너 건수 = 옵션 건수 합(채널 수가 아니다 — 버튼 배지가 채널 수). */
const syncOptionCount = (preview: ChannelSyncPreview): number =>
  preview.totals.missingOptions + preview.totals.channelOnlyOptions + preview.totals.quantityMismatch;

/** 한 채널 줄의 `{항목 라벨}: {옵션명, 옵션명}` 조각들(0 인 항목 생략). 회색 안내 항목은 제외. */
const channelDiffText = (c: ChannelSyncChannel): string => {
  const parts: string[] = [];
  if (c.missingOptions.length > 0) parts.push(`채널에 없는 옵션: ${c.missingOptions.join(', ')}`);
  if (c.channelOnlyOptions.length > 0) parts.push(`마스터에 없는 옵션: ${c.channelOnlyOptions.join(', ')}`);
  if (c.quantityMismatchOptions.length > 0)
    parts.push(`수량이 다른 옵션: ${c.quantityMismatchOptions.join(', ')}`);
  return parts.join(' · ');
};

/**
 * 한 계정 행이 가진 **모든** 채널 셀. 매트릭스의 모든 조회·표시는 이 목록 하나만 본다.
 *
 * 🔴 한 계정(판매자×플랫폼)이 같은 마스터로 쿠팡 상품페이지를 여러 개 가질 수 있다
 * (2026-09-19 편입 가드 완화, 실측 139건). 첫 셀(`row.cell`)만 보면 두 번째 페이지의 썸네일·
 * 상태·판매가·액션이 화면에 아예 없는 것처럼 된다.
 * ⚠️ `cells` 는 optional 이므로(프론트가 백엔드보다 먼저 배포될 수 있다) 첫 셀 호환 필드로 폴백한다.
 * ⚠️ `row.cell` 은 백엔드 계약이라 타입·응답에서 지우지 않는다 — 화면 로직만 이 함수를 지난다.
 */
const rowCellsOf = (row: MatrixRow): MatrixCell[] => row.cells ?? (row.cell ? [row.cell] : []);

/**
 * 셀 하나를 가리키는 **모달·확인창용** 꼬리표. 미전송 셀은 마켓 ID 가 없으므로 상태 문구로 대신한다.
 * ⚠️ 목록 안에서는 쓰지 않는다 — 판매상품 행의 보조줄이 상품 ID 를 이미 보여준다.
 */
const cellTag = (cell: MatrixCell): string => cell.platformProductId ?? '미전송';

/**
 * 「조치가 필요한 항목이 먼저」(2026-09-26): 조치 칩이 있는 판매상품을 앞으로. 동점은 응답 순서 유지
 * (`Array.prototype.sort` 는 안정 정렬). ⚠️ 복사본을 정렬한다 — 응답 배열을 건드리지 않는다.
 */
const sortedCells = (cells: MatrixCell[]): MatrixCell[] =>
  [...cells].sort((a, b) => cellActionCount(b) - cellActionCount(a));

const rowActionCount = (row: MatrixRow): number =>
  rowCellsOf(row).reduce((sum, c) => sum + cellActionCount(c), 0);

export function CoverageMatrix({ id }: CoverageMatrixProps) {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';
  const masterId = Number(id);

  const masterUseCase = useMemo(
    () => new MasterProductUseCase(new MasterProductRepositoryImpl()),
    [],
  );
  const listingUseCase = useMemo(
    () => new ListingRegistrationUseCase(new ListingRegistrationRepositoryImpl()),
    [],
  );
  // Shipping lookup (outbound/return) for the channel override modal and shipping read / save for the 「배송」 tab of
  // the 「판매채널 수정」 modal (FEATURE_2610_16 / D29) — parent-owned, injected into CellActions and that modal
  // (never created inside a modal).
  const shippingUseCase = useMemo(() => new ShippingUseCase(new ShippingRepositoryImpl()), []);
  // 2609_77/S6: the account object for a blocked account's [배송 설정하기] (looked up in the seller's list).
  // FEATURE_2610_11 / D17: also the tenant-wide list for the switched-on lookup platforms.
  const marketplaceUseCase = useMemo(
    () => new MarketplaceAccountUseCase(new MarketplaceAccountRepositoryImpl()),
    [],
  );
  // Carrier/box candidates + template fields for the inline detail panels (83A), the thumbnail template list of
  // the 「판매채널 수정」 modal (FEATURE_2610_16 / D29) and the thumbnail template groups of the [이미지] section's
  // fields (FEATURE_2610_33 D14) — parent-owned and injected, so a panel never re-fetches what this container
  // already holds.
  const carrierRateUseCase = useMemo(
    () => new CarrierRateUseCase(new CarrierRateRepositoryImpl()),
    [],
  );
  const packageUseCase = useMemo(() => new PackageUseCase(new PackageRepositoryImpl()), []);
  const templateUseCase = useMemo(
    () => new ThumbnailTemplateUseCase(new ThumbnailTemplateRepositoryImpl()),
    [],
  );
  // FEATURE_2610_16 / D29: the fixed-cost catalog of the 「판매채널 수정」 modal opened by [배송 설정하기].
  const fixedCostUseCase = useMemo(() => new FixedCostUseCase(new FixedCostRepositoryImpl()), []);
  // Category tree + per-platform mappings for the 「표준 카테고리」 section (83B), the channel rows' category block
  // (FEATURE_2610_11) and the standard category path on that block's picker (FEATURE_2610_14 / D30) — parent-owned,
  // injected.
  const categoryUseCase = useMemo(() => new CategoryUseCase(new CategoryRepositoryImpl()), []);
  const mappingUseCase = useMemo(
    () => new CategoryMappingUseCase(new CategoryMappingRepositoryImpl()),
    [],
  );
  // FEATURE_2610_11 · 2610_12: platform category picker for the [카테고리 선택하기] buttons, the missing-platform
  // popup and the 「표준 카테고리」 block's [변경] (D50).
  const lookupUseCase = useMemo(
    () => new CategoryLookupUseCase(new CategoryLookupRepositoryImpl()),
    [],
  );
  // Image pool + its field derivation (83B), and the detail template list of the 「판매채널 수정」 modal
  // (FEATURE_2610_16 / D29). The pool commits straight to the server in edit mode.
  const detailUseCase = useMemo(
    () => new DetailContentUseCase(new DetailContentRepositoryImpl()),
    [],
  );
  const groupUseCase = useMemo(
    () => new DetailImageGroupUseCase(new DetailImageGroupRepositoryImpl()),
    [],
  );
  const productImageUseCase = useMemo(
    () => new ProductImageUseCase(new ProductImageRepositoryImpl()),
    [],
  );
  const [matrix, setMatrix] = useState<ListingMatrixResponse | null>(null);
  // The full master (83A): `load()` already fetches it, so keeping it here feeds every inline panel
  // and the collapsed-section summaries from ONE getById instead of one call per panel.
  const [master, setMaster] = useState<MasterProductResponse | null>(null);
  // FEATURE_2612_12 / D30 · R7: accounts with a seller cancel the order sync has not read yet — kept apart from master (a panel save response carries none).
  const [cancelRequestedAccountIds, setCancelRequestedAccountIds] = useState<number[]>([]);
  const [carrierRates, setCarrierRates] = useState<CarrierRate[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [options, setOptions] = useState<MasterOptionResponse[]>([]);
  // Standard category SSOT for the whole detail page (83B): loaded once in `load()` and replaced in
  // place by MasterCategoryPanel's onCategoryChanged. 카테고리 메타 섹션과 옵션 섹션이 같은 값을 쓴다.
  const [category, setCategory] = useState<MasterCategoryResponse | null>(null);
  // FEATURE_2610_11: mapping rows of the master's standard category (D6/D19 account-row block · the channel rows'
  // picker reference lines, FEATURE_2610_14 / D29). null = no category / not loaded / failed → nothing is blocked
  // (an unknown state never blocks) and the reference lines show no mapping (D31).
  const [categoryMappings, setCategoryMappings] = useState<CategoryMapping[] | null>(null);
  // Bumped after a mapping save here → MasterCategoryPanel re-reads its own mappings (D11).
  const [mappingsVersion, setMappingsVersion] = useState(0);
  // FEATURE_2610_12 / D41: the master's own platform categories (「개별 지정」) — an own row counts as a category
  // for the account-row block and shows as 「(개별 지정)」 on the channel rows' picker reference lines
  // (FEATURE_2610_14 / D29). null = not loaded / failed → nothing is blocked (an unknown state never blocks) and
  // the reference lines show no own row (D31).
  const [platformCategories, setPlatformCategories] = useState<MasterPlatformCategory[] | null>(null);
  // Bumped after a [변경] / [기준으로 되돌리기] in the 「표준 카테고리」 block → the category meta re-reads (D45).
  const [platformCategoriesVersion, setPlatformCategoriesVersion] = useState(0);
  // Lookup platforms with a switched-on account (D17). Empty until loaded; a failure keeps it empty.
  const [activeLookupPlatforms, setActiveLookupPlatforms] = useState<LookupPlatform[]>([]);
  // Platform whose picker the [카테고리 선택하기] buttons opened (null = closed, D21).
  const [rowPickerPlatform, setRowPickerPlatform] = useState<LookupPlatform | null>(null);
  // Bumped by the category meta section after a save → re-fetches the option editor's inherit baseline.
  // ⚠️ A meta save and a platform category change (platformCategoriesVersion, FEATURE_2610_12) reach the
  // baseline only through these bumps: the tabs (MasterSectionTabs) do not remount when you leave and come
  // back, so they never heal on their own.
  const [metaVersion, setMetaVersion] = useState(0);
  // 옵션 override diff 의 기준값 = **서버에 저장된** 마스터 카테고리 메타(쿠팡).
  const [masterAttrValues, setMasterAttrValues] = useState<Record<string, string>>({});
  const [masterNoticeValues, setMasterNoticeValues] = useState<Record<string, string>>({});
  // 옵션 고시 노출·검증 범위 = 마스터가 저장/선택한 실효 품목군(submitNoticeGroup 단일 해석).
  const [masterNoticeGroup, setMasterNoticeGroup] = useState<string | null>(null);
  const [metaBaseError, setMetaBaseError] = useState('');
  // MasterImagePool field derivation (cover photo + thumbnail template groups + detail image group catalog).
  const [imageFields, setImageFields] = useState<ImageField[]>([]);
  const [imageFieldFilters, setImageFieldFilters] = useState<ImageFieldFilter[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  // Read-only preview gallery: per-channel generated assets (thumbnail image +
  // detail-page HTML). undefined = still loading, null = fetch failed.
  const [generated, setGenerated] = useState<Record<number, GeneratedProductResponse | null>>({});
  const [genLoading, setGenLoading] = useState(false);

  // Accounts whose outbound/return places are unset (an ESM account: one of its six shipping values —
  // FEATURE_2610_26 / D36 · a LotteON account: one of its three — FEATURE_2610_24 / D42), keyed by accountId. Channel creation is BLOCKED for them (user decision 2026-08-28):
  // every channel of such a seller would carry no shipping info at all, so the seller's shipping settings have to
  // come first. Missing key = unknown (fetch failed) → never blocks, so a lookup outage can't dead-end the screen.
  // ⚠️ This checks the outbound/return places only (the six values on an ESM account, the three on a LotteON one); the
  // authority on *market*
  // registerability stays the backend `shippingReady` (78 guard on the cell). Do not grow this into a client-side
  // ShippingReadiness mirror.
  const [placesUnset, setPlacesUnset] = useState<Record<number, boolean>>({});
  // 2609_77/S6 · FEATURE_2610_16 / D29: the channel whose 「판매채널 수정」 modal is open on the 「배송」 tab (null =
  // closed), with its seller name and the template lists the modal offers · the row whose channel is being loaded.
  const [shippingEdit, setShippingEdit] = useState<{
    account: MarketplaceAccount;
    sellerName: string;
    thumbTemplates: TemplateOption[];
    detailTemplates: TemplateOption[];
  } | null>(null);
  const [shippingLoadingId, setShippingLoadingId] = useState<number | null>(null);
  // The fixed-cost catalog of that modal, read on every open (same states as SellerChannelSection).
  const [fixedCosts, setFixedCosts] = useState<PlatformFixedCost[]>([]);
  const [fixedCostsLoading, setFixedCostsLoading] = useState(false);
  const [fixedCostsError, setFixedCostsError] = useState('');
  const [preview, setPreview] = useState<ChannelPreviewData | null>(null);

  // Open the tabbed preview modal for a channel cell, on the given initial tab.
  // ⚠️ `title` 은 호출부가 만든다 — 한 계정에 셀이 여럿이면 판매자·플랫폼만으로는 어느 쿠팡
  // 페이지의 미리보기인지 구분되지 않아 그 셀의 상품 ID 를 붙여야 한다.
  const openPreview = (
    gen: GeneratedProductResponse | null,
    title: string,
    initialTab: 'image' | 'detail',
  ) => {
    setPreview({
      imageSrc: gen?.thumbnailUrl ? resolveThumbUrl(gen.thumbnailUrl) : null,
      html: gen?.detailHtml ?? null,
      title,
      initialTab,
    });
  };

  // Selection of unregistered channels, keyed by accountId.
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [isBatchAdding, setIsBatchAdding] = useState(false);
  const [rowBusyId, setRowBusyId] = useState<number | null>(null);
  // `failures` = the lines under the summary: the failed channels of the batch add, or every picked listing of the
  // 「전체 승인 새로고침」 (FEATURE_2610_38 / D5).
  const [batchSummary, setBatchSummary] = useState<
    { text: string; tone: 'green' | 'amber'; failures: string[] } | null
  >(null);

  // Propagate (A-layer) summary banner
  const [isPropagating, setIsPropagating] = useState(false);
  const [banner, setBanner] = useState<{ text: string; tone: 'green' | 'amber' } | null>(null);
  // FEATURE_2610_38 / D12: the 「전체 승인 새로고침」 picking window (mounted only while open) and its run.
  const [bulkRefreshOpen, setBulkRefreshOpen] = useState(false);
  const [isBulkRefreshing, setIsBulkRefreshing] = useState(false);
  // 생성 페이지가 "마스터는 만들어졌지만 후속 저장 일부가 실패" 로 보낼 때 `?notice=` 로 사유를 넘긴다.
  // state 로 옮기지 않고 URL 에서 바로 파생한다 — 이펙트 안 setState 는 렌더를 한 번 더 돌리고,
  // 이 값은 URL 이 이미 단일 출처다. 이 화면이 스스로 만든 `banner` 가 있으면 그쪽이 이긴다(최신 동작).
  const searchParams = useSearchParams();
  const createNotice = searchParams.get('notice');
  const shownBanner = banner ?? (createNotice ? { text: createNotice, tone: 'amber' as const } : null);
  // 2609_78/D50·D52 🔁·D69: [상품 관계 한눈에 보기] — 기본은 닫힘(= 지금 화면 그대로). 판매상품 마스터 등록에서 방금
  // 만들고 넘어온 경우(`?overview=1`)만 **처음 한 번** 열린 채로 시작한다. 그 뒤 켜고 끄는 것은 이 화면 상태다.
  // ⚠️ URL 은 다시 쓰지 않는다(그 주소로 새로고침하면 다시 열린 채로 시작한다 — 수용).
  const [overviewOpen, setOverviewOpen] = useState(() => searchParams.get('overview') === '1');
  // 한 번 연 물품 패널은 닫아도 마운트를 유지한다(`hidden`) — 검색 결과·보던 상세가 끄고 켜기만으로 사라지지 않게.
  const [panelMounted, setPanelMounted] = useState(overviewOpen);
  if (overviewOpen && !panelMounted) setPanelMounted(true);
  // 반영 전 미리보기(90). null = 미로드/조회 중/실패/비-ADMIN → 아무것도 주장하지 않는다
  // (배너 숨김 + 버튼은 기존대로 활성). 로딩 전용 스피너를 두지 않는 이유이기도 하다.
  const [syncPreview, setSyncPreview] = useState<ChannelSyncPreview | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // 2609_77/D43: the listing line just created by [마켓에 올리기] of a Coupang, 11st, ESM or LotteON account header.
  // null = closed.
  const [uploadTarget, setUploadTarget] = useState<{
    listingId: number;
    channelLabel: string;
    platform: string;
  } | null>(null);
  // 2609_61: 옵션×채널 표 → 「상품 기본 정보 > 옵션」 이동. `sectionOpenTab` 은 바깥 탭을 고르는 신호,
  // `focusOption` 은 옵션 에디터가 반응할 대상이다. ⚠️ 초기값 undefined — 객체를 처음부터 넘기면 마운트
  // 때 그 탭이 켜진다(기본 = 첫 탭).
  const [sectionOpenTab, setSectionOpenTab] = useState<
    { key: MasterSectionKey; nonce: number } | undefined
  >(undefined);
  const [focusOption, setFocusOption] = useState<{ optionId: number; nonce: number } | undefined>(
    undefined,
  );
  // 2609_61: 마스터의 **모든** 셀 + 그 셀의 옵션. 한 번에 받아 두 곳이 나눠 쓴다 —
  // 판매상품 행 펼침의 옵션 표(`ListingDetailPanel`)과 「채널별 옵션」 표(`ChannelOptionTable`).
  // 🔴 셀마다 옵션을 조회하지 말 것(D6). null = 미로드/조회 중, `channelOptionError` = 실패.
  const [channelOptionCells, setChannelOptionCells] = useState<MasterChannelOptionCell[] | null>(
    null,
  );
  const [channelOptionError, setChannelOptionError] = useState('');

  // 2609_22: 쿠팡 상품 가져오기 대상 행(모달 mount). null = 닫힘.
  // 2609_74: initialProductId 가 있으면 미연결 판매상품을 골라 들어온 것이다.
  const [importTarget, setImportTarget] = useState<{
    sellerId: number;
    platform: string;
    sellerName: string;
    initialProductId?: string;
  } | null>(null);
  // 2609_74/D14: 미연결 판매상품을 고를 계정 줄. null = 닫힘.
  const [detachedTarget, setDetachedTarget] = useState<{
    sellerId: number;
    platform: string;
    sellerName: string;
  } | null>(null);
  // 2609_22/D4: [옵션명 일괄 적용] 확인 모달 + 재진입 가드.
  const [applyNamesOpen, setApplyNamesOpen] = useState(false);
  const [isApplyingNames, setIsApplyingNames] = useState(false);

  // 2609_72: 마스터 삭제 확인창. 목록의 [삭제]와 같은 흐름이지만, 여기서는 보고 있던 대상이
  // 사라지므로 성공하면 이 화면을 떠난다(아래 `handleDelete`).
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // FEATURE_2612_03 · 2612_04 · 2612_17: the header stock buttons of this master (D11) and the release-mode chooser (D6).
  const [stockBusy, setStockBusy] = useState(false);
  const [stockResults, setStockResults] = useState<MasterStockResult[] | null>(null);
  const [soldOutOpen, setSoldOutOpen] = useState(false);
  const [releaseConfirmOpen, setReleaseConfirmOpen] = useState(false);
  const [releaseTurnOff, setReleaseTurnOff] = useState(false);
  const [releaseModeOpen, setReleaseModeOpen] = useState(false);
  const [saleStopOpen, setSaleStopOpen] = useState(false);
  const [staleAction, setStaleAction] = useState<StockStaleAction | null>(null);
  // FEATURE_2612_12 / D12 · D13: the header [실제 재고로 관리] → pick → turn-on; its result shows in the stock panel.
  const [actualPickOpen, setActualPickOpen] = useState(false);
  const [actualOnIds, setActualOnIds] = useState<number[] | null>(null);
  const [actualStockResults, setActualStockResults] = useState<MasterStockResult[] | null>(null);

  // Fetch per-channel generated assets (thumbnail + detail HTML) in one call each,
  // N calls total, without blocking the table render. Each failure is absorbed as
  // null so one bad channel never stalls the rest.
  // 🔴 계정이 아니라 **셀** 단위로 돈다 — 종전엔 첫 셀 id 만 모아서, 두 번째 셀은 썸네일·상세·
  // 판매가(옵션가)·태그·배송설정·shippingReady 가 애초에 조회되지 않았다(렌더를 고쳐도 빈칸).
  // `generated` 는 listingId 키라 per-cell 로 그대로 동작한다.
  // Only the latest request lands (FEATURE_2612_18 / D20).
  const generatedRequestRef = useRef(0);
  // A tag save that finishes after a reload must read the current rows (FEATURE_2612_18 / D12 · D20).
  const matrixRef = useRef<ListingMatrixResponse | null>(null);
  useEffect(() => {
    matrixRef.current = matrix;
  }, [matrix]);
  const fetchGenerated = useCallback(
    async (m: ListingMatrixResponse) => {
      const request = ++generatedRequestRef.current;
      const registered = m.rows.flatMap((r) => rowCellsOf(r)).map((c) => c.productListingId);
      setGenLoading(true);
      const entries = await Promise.all(
        registered.map(async (lid) => {
          try {
            return [lid, await listingUseCase.getGenerated(lid)] as const;
          } catch {
            return [lid, null] as const;
          }
        }),
      );
      if (request !== generatedRequestRef.current) return;
      setGenerated(Object.fromEntries(entries));
      setGenLoading(false);
    },
    [listingUseCase],
  );

  // Per-account outbound/return place presence (an ESM account: its six shipping values, a LotteON account: its three)
  // for rows with no cell yet (a
  // not-yet-created channel has no override, so places resolve to the account default alone). Registered rows already carry the
  // backend's shippingReady, so they are skipped. Fire-and-forget; each failure is simply unknown.
  const fetchPlaces = useCallback(
    async (m: ListingMatrixResponse) => {
      const targets = m.rows.filter((r) => !r.registered || rowCellsOf(r).length === 0);
      const entries = await Promise.all(
        targets.map(async ({ accountId, platform }) => {
          try {
            // FEATURE_2610_13 / D84: an 11st account keeps its address numbers in its own settings map.
            if (platform === 'ELEVENST') {
              const { settings } = await shippingUseCase.getElevenstConfig(accountId);
              const unset =
                !settings[ELEVENST_KEYS.outboundSeq]?.trim() || !settings[ELEVENST_KEYS.returnSeq]?.trim();
              return [accountId, unset] as const;
            }
            // FEATURE_2610_26 / D36: an ESM account is unset while one of its six shipping values is empty.
            if (platform === 'ESM') {
              const { settings } = await shippingUseCase.getEsmConfig(accountId);
              return [accountId, esmShippingUnset(settings)] as const;
            }
            // FEATURE_2610_24 / D42: a LotteON account is unset while one of its three shipping values is empty.
            if (platform === 'LOTTEON') {
              const { settings } = await shippingUseCase.getLotteonConfig(accountId);
              return [accountId, lotteonShippingUnset(settings)] as const;
            }
            const cfg = await shippingUseCase.getConfig(accountId);
            const unset =
              !cfg.outboundShippingPlaceCode?.trim() || !cfg.returnCenterCode?.trim();
            return [accountId, unset] as const;
          } catch {
            return null;
          }
        }),
      );
      setPlacesUnset(Object.fromEntries(entries.filter((e) => e !== null)));
    },
    [shippingUseCase],
  );

  // 반영할 항목 미리보기(90). fire-and-forget — 매트릭스 렌더를 막지 않는다.
  // 🔴 89 는 /api/admin/** 이고 이 페이지는 비-ADMIN 도 열 수 있으므로 ADMIN 에서만 조회한다
  // (게이트가 없으면 로드마다 403 이 난다).
  const fetchSyncPreview = useCallback(async () => {
    if (!isAdmin) {
      setSyncPreview(null);
      return;
    }
    setSyncPreview(await listingUseCase.getChannelSyncPreview(masterId));
  }, [listingUseCase, masterId, isAdmin]);

  // 2609_61: 채널 옵션 집계(D6 — 셀 수와 무관하게 호출 1번).
  // 🔴 `/api/admin/**` 이라 ADMIN 에서만 부른다(`fetchSyncPreview` 와 같은 이유).
  // fire-and-forget — 매트릭스 렌더를 막지 않는다. 실패해도 표 본체는 그대로 그려진다.
  const fetchChannelOptions = useCallback(async () => {
    if (!isAdmin) {
      setChannelOptionCells(null);
      setChannelOptionError('');
      return;
    }
    setChannelOptionError('');
    try {
      const res = await masterUseCase.getChannelOptions(masterId);
      setChannelOptionCells(res.cells ?? []);
    } catch (e: unknown) {
      setChannelOptionCells(null);
      setChannelOptionError(extractErrorMessage(e, '채널별 옵션을 불러오지 못했습니다.'));
    }
  }, [masterUseCase, masterId, isAdmin]);

  // FEATURE_2610_11: mapping rows of the standard category. Fire-and-forget; a failure = unknown (null).
  // Only the latest request lands — a category change can overtake an earlier read.
  const mappingRequestRef = useRef(0);
  const fetchCategoryMappings = useCallback(
    async (cat: MasterCategoryResponse | null) => {
      const request = ++mappingRequestRef.current;
      if (cat == null) {
        setCategoryMappings(null);
        return;
      }
      try {
        const next = await mappingUseCase.getMappings(cat.categoryId);
        if (request === mappingRequestRef.current) setCategoryMappings(next);
      } catch {
        if (request === mappingRequestRef.current) setCategoryMappings(null);
      }
    },
    [mappingUseCase],
  );

  // FEATURE_2610_12 / D41: the master's own platform categories. Fire-and-forget; a failure = unknown (null).
  // Only the latest request lands — same guard as the mapping read above.
  const platformCategoryRequestRef = useRef(0);
  const fetchPlatformCategories = useCallback(async () => {
    const request = ++platformCategoryRequestRef.current;
    try {
      const next = await masterUseCase.getPlatformCategories(masterId);
      if (request === platformCategoryRequestRef.current) setPlatformCategories(next);
    } catch {
      if (request === platformCategoryRequestRef.current) setPlatformCategories(null);
    }
  }, [masterUseCase, masterId]);

  // FEATURE_2610_11: re-read the channel rows only (cell categoryCode = the unsent-row block, D19).
  // 🔴 Not `load()` — the whole detail is not re-read for a mapping or category change (D11).
  const reloadChannelRows = useCallback(async () => {
    try {
      setMatrix(await masterUseCase.getMatrix(masterId));
    } catch {
      // Keep the rows on screen; the next load() refreshes them.
    }
  }, [masterUseCase, masterId]);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const [m, master, cat] = await Promise.all([
        masterUseCase.getMatrix(masterId),
        masterUseCase.getById(masterId),
        masterUseCase.getCategory(masterId).catch(() => null),
      ]);
      setMatrix(m);
      setMaster(master);
      setCancelRequestedAccountIds(master.cancelRequestedAccountIds ?? []);
      setOptions(master.options);
      setCategory(cat);
      setSelected(new Set());
      void fetchGenerated(m); // fire-and-forget; table draws immediately, previews fill in after
      void fetchPlaces(m); // ditto — the 배송 설정 warning on unregistered rows fills in after
      void fetchSyncPreview().catch(() => setSyncPreview(null)); // ditto — banner fills in after
      // 2609_61: 옵션·가격·재고가 바뀌는 경로는 전부 이 재조회를 지나므로 채널 옵션 갱신도 여기 한 곳에서.
      void fetchChannelOptions(); // ditto — 채널 행의 옵션 목록과 표가 뒤이어 채워진다
      void fetchCategoryMappings(cat); // ditto — the category block on account rows fills in after
      void fetchPlatformCategories(); // ditto — own rows count for the same block (2610_12 / D41)
    } catch {
      setError('커버리지 매트릭스를 불러오지 못했습니다.');
    } finally {
      setIsLoading(false);
    }
  }, [
    masterUseCase,
    masterId,
    fetchGenerated,
    fetchPlaces,
    fetchSyncPreview,
    fetchChannelOptions,
    fetchCategoryMappings,
    fetchPlatformCategories,
  ]);

  useEffect(() => {
    void (async () => {
      await load();
    })();
  }, [load]);

  // Carrier/box candidates for the 기본 택배/상자 panel (and, later, the option editor). Loaded once
  // here so the panels never re-fetch; a failure only disables that panel's editing, never the matrix.
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [rates, boxes] = await Promise.all([
          carrierRateUseCase.getCarrierRates(),
          // 🔴 판매가 계산용 상자 후보 = 구매 상자만(PLAN 2609_40 D21).
          packageUseCase.getPackages('PURCHASED'),
        ]);
        if (!alive) return;
        setCarrierRates(rates);
        setPackages(boxes);
      } catch {
        // Secondary data — the matrix must still render.
      }
    })();
    return () => {
      alive = false;
    };
  }, [carrierRateUseCase, packageUseCase]);

  // FEATURE_2610_11 / D17: lookup platforms with a switched-on account (tenant-wide list). ADMIN only
  // (`/api/admin/**`). A failure keeps the list empty → the popup does not ask Coupang (11st is still asked,
  // FEATURE_2610_12 / D35).
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    void (async () => {
      try {
        const accounts = await marketplaceUseCase.getAll();
        if (!alive) return;
        setActiveLookupPlatforms(activeLookupPlatformsOf(accounts));
      } catch {
        // Unknown → ask nothing.
      }
    })();
    return () => {
      alive = false;
    };
  }, [isAdmin, marketplaceUseCase]);

  // A detail panel saved its own fields (83A): merge the response into the master we hold and, for the
  // name, patch the page header in place. ⚠️ Never reload the matrix here — a one-line name save would
  // otherwise re-run getMatrix + N getGenerated + fetchPlaces and re-flash every thumbnail.
  const handlePanelSaved = useCallback((patched: MasterProductResponse) => {
    setMaster((prev) => (prev ? { ...prev, ...patched } : patched));
    setMatrix((prev) => (prev ? { ...prev, masterName: patched.name } : prev));
  }, []);

  // Master tags change the tags of the listing rows → re-read the cell values only, never `load()`
  // (FEATURE_2612_18 / D12).
  const handleTagsSaved = useCallback(
    (patched: MasterProductResponse) => {
      handlePanelSaved(patched);
      if (matrixRef.current) void fetchGenerated(matrixRef.current);
    },
    [handlePanelSaved, fetchGenerated],
  );

  // FEATURE_2610_11: the standard category changed in MasterCategoryPanel → its mappings and the channel
  // rows both follow (the block judgements read them, D19).
  // FEATURE_2610_12 / D42: a different category also drops the own rows on the server → re-read them.
  const handleCategoryChanged = (next: MasterCategoryResponse | null) => {
    setCategory(next);
    void fetchCategoryMappings(next);
    void fetchPlatformCategories();
    void reloadChannelRows();
    // Re-picking the same leaf keeps the category id, so the popup's 「개별 지정」 picks reach the category meta
    // and the option baseline only through this bump (D45).
    setPlatformCategoriesVersion((v) => v + 1);
  };

  // FEATURE_2610_12 / D50: a [변경] / [기준으로 되돌리기] in the 「표준 카테고리」 block → the mappings, the own rows,
  // the channel rows and the category meta follow (the category itself did not change).
  const handlePlatformCategoryChanged = () => {
    setPlatformCategoriesVersion((v) => v + 1);
    void fetchCategoryMappings(category);
    void fetchPlatformCategories();
    void reloadChannelRows();
  };

  // FEATURE_2610_11 / D11: a mapping was saved from this page → re-read the panel and the channel rows.
  const handleMappingsSaved = () => {
    setMappingsVersion((v) => v + 1);
    void fetchCategoryMappings(category);
    void reloadChannelRows();
  };

  // FEATURE_2610_11 / D21: [카테고리 선택하기] picked a platform category → save it as the mapping.
  // A failure closes the picker too and shows the server message (D10).
  const handleRowPickerSelect = async (
    platform: LookupPlatform,
    sel: { platformCategoryId: string; name: string; namePath: string },
  ) => {
    if (category == null) return;
    try {
      await mappingUseCase.upsertMapping(category.categoryId, {
        platform,
        platformCategoryId: sel.platformCategoryId,
        platformCategoryName: sel.namePath || sel.name,
      });
      setRowPickerPlatform(null);
      handleMappingsSaved();
    } catch (e: unknown) {
      setRowPickerPlatform(null);
      toast.error(extractErrorMessage(e, '매핑 저장에 실패했습니다.'));
    }
  };

  /**
   * 2609_61: 옵션×채널 표의 [옵션 수정] — 「상품 기본 정보」 탭을 고르고 그 옵션의 수정 폼으로 보낸다.
   * 🔴 `router.push` 를 쓰지 말 것 — 페이지가 다시 렌더되며 매트릭스 상태(선택·배너·썸네일)가 날아간다.
   * 해시는 새로고침·뒤로가기에도 "어디로 갔었는지" 가 남도록 `replaceState` 로만 바꾼다.
   */
  const handleEditMasterOption = useCallback((masterOptionId: number) => {
    // nonce = 같은 옵션을 다시 눌러도 에디터가 또 반응하게 하는 값.
    // 하이라이트(focusOption)와 탭 전환이 한 번의 클릭으로 묶이도록 같은 값을 쓴다.
    // 옵션 블록은 「상품 기본 정보」 탭 안에 펼쳐져 있어 에디터의 scrollIntoView 가 그 위치로 보낸다.
    const nonce = Date.now();
    setSectionOpenTab({ key: 'basic', nonce });
    setFocusOption({ optionId: masterOptionId, nonce });
    window.history.replaceState(null, '', `#master-option-${masterOptionId}`);
  }, []);

  // Mixed composition = 2+ component kinds (backend 63 mirror). Read by the option picker (FEATURE_2610_36 / D14);
  // the Coupang attribute fields no longer hide on it (FEATURE_2610_37 / D17).
  const isBundle = (master?.components.length ?? 0) >= 2;
  const categoryId = category?.categoryId ?? null;

  // 옵션 택배/상자 select 의 "마스터 기본값" 기준. ⚠️ 비우면 normalizeOptionPayload 의 "마스터 기본값과
  // 같으면 omit(상속)" 규칙이 깨져 옵션마다 택배/상자가 명시 저장되고 마스터 기본값 변경이 반영되지 않는다.
  const optionMasterDefaults = useMemo(
    () => ({
      deliveryId: master?.defaultDeliveryId ?? undefined,
      packageId: master?.defaultPackageId ?? undefined,
    }),
    [master?.defaultDeliveryId, master?.defaultPackageId],
  );

  // 2609_78: 왼쪽 물품 패널의 구성상품 id. `master` 로드 전에는 null(패널이 「불러오는 중」을 그린다).
  const relationComponentIds = useMemo(
    () => (master ? master.components.map((c) => c.productId) : null),
    [master],
  );

  // 이미지 풀의 "제품 이미지" 탭 소스 = 이 마스터의 구성상품(BOM).
  const sourceProducts = useMemo(
    () => (master?.components ?? []).map((c) => ({ id: c.productId, name: c.productName })),
    [master],
  );

  // The option override diff baseline (the master category meta saved on the server). Re-read only on a category
  // change, a meta save (metaVersion) or a platform category change (platformCategoriesVersion, FEATURE_2610_12 /
  // D45 — the notice group follows the schema). ⚠️ CategoryMetaPanel reads the same values with its own useCase;
  // both reads are read-only, so they do not clash.
  useEffect(() => {
    let alive = true;
    // Inline async IIFE defers setState past the sync effect body (set-state-in-effect lint).
    void (async () => {
      if (categoryId == null) {
        if (!alive) return;
        setMasterAttrValues({});
        setMasterNoticeValues({});
        setMasterNoticeGroup(null);
        setMetaBaseError('');
        return;
      }
      try {
        const meta = await masterUseCase.getCategoryMeta(masterId, 'COUPANG');
        if (!alive) return;
        setMasterAttrValues(meta.values.attributes ?? {});
        setMasterNoticeValues(meta.values.notices ?? {});
        setMasterNoticeGroup(
          submitNoticeGroup(meta.notices, meta.values.notices ?? {}, meta.values.noticeGroup ?? null),
        );
        setMetaBaseError('');
      } catch {
        if (!alive) return;
        setMasterAttrValues({});
        setMasterNoticeValues({});
        setMasterNoticeGroup(null);
        setMetaBaseError(
          '카테고리 메타를 불러오지 못해 옵션의 상속 기준값이 비어 있습니다. 옵션에 입력한 값이 그대로 저장됩니다.',
        );
      }
    })();
    return () => {
      alive = false;
    };
  }, [masterUseCase, masterId, categoryId, metaVersion, platformCategoriesVersion]);

  // FEATURE_2610_14 / D30: full path of the standard category — the 「기준 카테고리」 reference line of the channel
  // rows' picker. Re-read whenever the standard category changes. Keyed by the category id it was read for, so a
  // path read for an earlier category is not shown: until the path lands the line shows the category name, and a
  // failed read yields the category name too (`standardCategoryPathOf`).
  const categoryName = category?.categoryName ?? null;
  const [standardPath, setStandardPath] = useState<{ id: number; path: string } | null>(null);
  useEffect(() => {
    if (categoryId == null || categoryName == null) return;
    let alive = true;
    void (async () => {
      const path = await standardCategoryPathOf(categoryUseCase, categoryId, categoryName);
      if (alive) setStandardPath({ id: categoryId, path });
    })();
    return () => {
      alive = false;
    };
  }, [categoryId, categoryName, categoryUseCase]);

  // Image fields (cover photo + one group per thumbnail template + the image group catalog). Same derivation
  // helper as the create form.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const { fields, fieldFilters } = await deriveMasterImageFields(
        detailUseCase,
        groupUseCase,
        templateUseCase,
      );
      if (!alive) return;
      setImageFields(fields);
      setImageFieldFilters(fieldFilters);
    })();
    return () => {
      alive = false;
    };
  }, [detailUseCase, groupUseCase, templateUseCase]);

  const unregisteredRows = useMemo(
    () => matrix?.rows.filter((r) => !r.registered) ?? [],
    [matrix],
  );

  // Registered cells = the force-apply selection list (79). Same label as the channel modal header.
  // `override` (81) lets the panel tell which channels hold their own settings and so would not
  // receive a master save. ⚠️ `generated` must stay in the deps — it fills in after the table renders,
  // and without it every channel would stay `undefined` (= unknown) and the hint could never appear.
  // 🔴 계정당 첫 셀이 아니라 **모든 셀**이다 — 빠진 셀은 [전 채널 강제 적용] 목록에 없어서
  // 배송 설정이 조용히 반영되지 않는다. 셀이 여럿인 계정은 라벨에 그 셀의 상품 ID 를 붙인다.
  const forceApplyChannels = useMemo(
    () =>
      (matrix?.rows ?? []).flatMap((r) => {
        const cells = rowCellsOf(r);
        return cells.map((c) => ({
          listingId: c.productListingId,
          label: `${r.sellerName} · ${platformDisplayName(r.platform)}${cells.length > 1 ? ` · ${cellTag(c)}` : ''}`,
          // undefined = not loaded yet / fetch failed → excluded from the hint (never over-report).
          override: generated[c.productListingId]?.shippingOverride,
          usesMarketShipping: c.usesMarketShipping === true,
        }));
      }),
    [matrix, generated],
  );
  // Collapsed-section summaries (83A): one line of current value per section, drawn from the master
  // this container already holds — no extra fetch, and they update as soon as a panel saves.
  const filledFieldCount = Object.entries(master?.fieldValues ?? {}).filter(
    ([k, v]) => !NOTICE_TEXT_KEYS.includes(k) && v.trim() !== '',
  ).length;
  const categorySummary = category ? category.categoryName : '미지정';
  const metaFilledCount =
    Object.values(masterAttrValues).filter((v) => v.trim() !== '').length +
    Object.values(masterNoticeValues).filter((v) => v.trim() !== '').length;
  // 그룹 요약 = 이름 + 카테고리 + 필수속성 수 + 옵션 수 + 대표사진 유무(접힌 채로 그룹 안 다섯
  // 블록 상태를 읽게). ⚠️ 위 세 파생값은 여기서 즉시 읽히므로 반드시 basicSummary **앞**에 둔다.
  const basicSummary = master
    ? `${master.name} · ${categorySummary} · 필수속성 ${
        metaFilledCount
      }개 · 옵션 ${options.length}개 · ${
        master.sourceImageUrl ? '대표사진 있음' : '대표사진 없음'
      }`
    : undefined;
  // 2609_61: 리스팅 id → 그 셀의 옵션. 채널 행 아래 인라인 목록이 이걸로 자기 옵션만 집는다.
  const channelOptionsByListingId = useMemo(() => {
    const map = new Map<number, ListingOptionSummary[]>();
    for (const cell of channelOptionCells ?? []) map.set(cell.productListingId, cell.options);
    return map;
  }, [channelOptionCells]);

  // 2609_61 표 요약 = 옵션 수 · 채널 셀 수. ⚠️ 계정 수가 아니라 셀 수다(한 계정에 셀이 여럿일 수 있다).
  const channelCellCount = (matrix?.rows ?? []).reduce(
    (sum, row) => sum + rowCellsOf(row).length,
    0,
  );
  const channelOptionSummary = `옵션 ${options.length}개 · 채널 ${channelCellCount}개`;
  const fieldValuesSummary = filledFieldCount > 0 ? `${filledFieldCount}개 입력됨` : '입력 없음';
  const summaryCarrier = carrierRates.find((r) => r.id === master?.defaultDeliveryId);
  const summaryPackage = packages.find((p) => p.id === master?.defaultPackageId);
  const defaultCostSummary = `${summaryCarrier ? carrierLabel(summaryCarrier) : '미지정'} · ${
    summaryPackage ? packageLabel(summaryPackage) : '미지정'
  }`;
  const tagsSummary = `태그 ${(master?.tags ?? []).length}개`;
  const shippingOverrideCount = Object.keys(master?.shippingOverride ?? {}).length;
  const shippingSummary =
    shippingOverrideCount > 0 ? `${shippingOverrideCount}개 항목 지정` : '기본값 사용';
  // A seller without outbound/return places (an ESM account: one of its six shipping values, a LotteON account: one of
  // its three) = no channel creation.
  // Strict true → an unknown (failed lookup) never blocks.
  const isShippingBlocked = (accountId: number) => placesUnset[accountId] === true;
  // FEATURE_2610_11 / D19·D24 · 2610_12 / D41: no mapping row and no own row for that platform → its upload
  // buttons are hidden. Only Coupang · 11st · ESM · LotteON (D20 · FEATURE_2610_26 / D45 · FEATURE_2610_24) and only
  // with a standard category (D18 (f)); unknown mappings or own rows never block.
  const isCategoryBlocked = (platform: string) => {
    const lookup = asLookupPlatform(platform);
    return (
      lookup != null &&
      category != null &&
      categoryMappings != null &&
      platformCategories != null &&
      !categoryMappings.some((m) => m.platform === lookup) &&
      !platformCategories.some((o) => o.platform === lookup)
    );
  };
  const isRowBlocked = (accountId: number) => {
    const row = unregisteredRows.find((r) => r.accountId === accountId);
    return isShippingBlocked(accountId) || (row != null && isCategoryBlocked(row.platform));
  };
  const selectableRows = unregisteredRows.filter((r) => !isRowBlocked(r.accountId));
  // Selection may hold rows that became blocked once placesUnset or the category mappings arrived →
  // derive the effective set instead of pruning state in an effect (set-state-in-effect is banned).
  const effectiveSelected = [...selected].filter((id) => !isRowBlocked(id));
  const allSelected = selectableRows.length > 0 && effectiveSelected.length === selectableRows.length;

  const toggleOne = (accountId: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(accountId)) next.delete(accountId);
      else next.add(accountId);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected(allSelected ? new Set() : new Set(selectableRows.map((r) => r.accountId)));
  };

  const handleBatchAdd = async () => {
    // Blocked rows are excluded here too: the flag can land after a row was already checked.
    const targets = unregisteredRows
      .filter((r) => selected.has(r.accountId) && !isRowBlocked(r.accountId))
      .map((r) => ({ sellerId: r.sellerId, platform: r.platform }));
    if (targets.length === 0) {
      setError('등록할 채널이 없습니다. 출고지·반품지가 지정되지 않은 판매자는 채널을 만들 수 없습니다.');
      return;
    }
    setIsBatchAdding(true);
    setBatchSummary(null);
    setError('');
    try {
      const res = await listingUseCase.addChannelsBatch(masterId, { targets });
      const failures = res.results
        .filter((r) => !r.success)
        .map((r) => {
          const name = matrix?.rows.find(
            (row) => row.sellerId === r.sellerId && row.platform === r.platform,
          )?.sellerName;
          return `${name ?? r.sellerId}/${platformDisplayName(r.platform)} — ${r.errorMessage ?? '실패'}`;
        });
      setBatchSummary({
        text: `요청 ${res.requested} · 등록 ${res.succeeded} · 실패 ${res.failed}`,
        tone: res.failed > 0 ? 'amber' : 'green',
        failures,
      });
      await load();
    } catch (e: unknown) {
      setError(extractErrorMessage(e, '일괄 등록에 실패했습니다.'));
    } finally {
      setIsBatchAdding(false);
    }
  };

  // FEATURE_2610_38 / D12 · D13: the picked listings → one server call → the result box, then one reload. A failed
  // request shows the server message (or the fallback) in the same box.
  const handleBulkRefresh = async (listingIds: number[]) => {
    setBulkRefreshOpen(false);
    setIsBulkRefreshing(true);
    setBatchSummary(null);
    try {
      const res = await listingUseCase.fetchMasterStatus(masterId, { productListingIds: listingIds });
      const sellerNameOf = (listingId: number) =>
        matrix?.rows.find((row) => rowCellsOf(row).some((c) => c.productListingId === listingId))?.sellerName;
      setBatchSummary({
        text: bulkRefreshSummaryText(res),
        tone: res.failed > 0 ? 'amber' : 'green',
        failures: res.results.map((r) =>
          bulkRefreshResultLine(sellerNameOf(r.productListingId) ?? String(r.productListingId), r),
        ),
      });
      await load();
    } catch (e: unknown) {
      setBatchSummary({
        text: extractErrorMessage(e, '전체 승인 새로고침에 실패했습니다.'),
        tone: 'amber',
        failures: [],
      });
    } finally {
      setIsBulkRefreshing(false);
    }
  };

  const handleRowAdd = async (accountId: number, sellerId: number, platform: string) => {
    setRowBusyId(accountId);
    setError('');
    try {
      await listingUseCase.addChannel(masterId, { sellerId, platform });
      await load();
    } catch (e: unknown) {
      // 2609_74/D7: 400 의 원인은 카테고리 말고도 있다(마진 설정 없음·옵션 없는 마스터·이미 등록된 채널).
      // 고정 안내문을 앞에 붙이면 엉뚱한 곳을 고치게 된다.
      setError(extractErrorMessage(e, '채널 등록에 실패했습니다.'));
    } finally {
      setRowBusyId(null);
    }
  };

  // 2609_77/D43: [마켓에 올리기] of a Coupang, 11st, ESM or LotteON account = create the listing line (prices
  // calculated) → open the option picker confirm. 🔴 Nothing is sent to the market at this step — the confirm's [올리기] sends it (D29).
  const handleRowUpload = async (
    accountId: number,
    sellerId: number,
    platform: string,
    channelLabel: string,
  ) => {
    setRowBusyId(accountId);
    try {
      const res = await listingUseCase.addChannel(masterId, { sellerId, platform });
      await load();
      setUploadTarget({ listingId: res.productListingId, channelLabel, platform });
    } catch (e: unknown) {
      toast.error(extractErrorMessage(e, '판매상품 줄을 만들지 못했습니다.'));
    } finally {
      setRowBusyId(null);
    }
  };

  // FEATURE_2610_16 / D29: the fixed-cost catalog of the 「판매채널 수정」 modal — the same read and wording as
  // SellerChannelSection's loadFixedCosts (a failure keeps the error; it is never shown as "no items").
  const loadFixedCosts = async () => {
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
  };

  // 2609_77/S6 · FEATURE_2610_16 / D29: an account blocked for lack of outbound/return places → open that channel's
  // 「판매채널 수정」 modal on the 「배송」 tab right here. The modal takes an account object, so it is looked up in
  // that seller's account list (there is no single-account read API). The two template lists and the fixed-cost
  // catalog are read with it, the same values the seller screen passes (a template list failure = an empty list).
  const openShippingConfig = async (accountId: number, sellerId: number, sellerName: string) => {
    setShippingLoadingId(accountId);
    try {
      const [accounts, thumbTemplates, detailTemplates] = await Promise.all([
        marketplaceUseCase.getBySeller(sellerId),
        templateUseCase.list().catch((err) => {
          console.error('썸네일 템플릿 목록 조회 실패', err);
          return [] as TemplateOption[];
        }),
        detailUseCase.listTemplates().catch((err) => {
          console.error('상세 템플릿 목록 조회 실패', err);
          return [] as TemplateOption[];
        }),
        loadFixedCosts(),
      ]);
      const account = accounts.find((a) => a.id === accountId);
      if (!account) {
        toast.error('판매채널 정보를 찾지 못했습니다.');
        return;
      }
      setShippingEdit({ account, sellerName, thumbTemplates, detailTemplates });
    } catch (e: unknown) {
      toast.error(extractErrorMessage(e, '판매채널 정보를 불러오지 못했습니다.'));
    } finally {
      setShippingLoadingId(null);
    }
  };

  // [채널에 반영하기] = 확인 모달만 연다. ConfirmDialog 은 선언형이라 window.confirm 처럼
  // 한 줄로 치환할 수 없어 핸들러를 열기/실행 둘로 쪼갠다.
  const handlePropagateClick = () => setConfirmOpen(true);

  const handlePropagateConfirm = async () => {
    // ⚠️ ConfirmDialog 에 isLoading 을 넘기지 않는다 → 재진입 가드는 호출부 책임
    // (ChannelShippingOverrideModal 선례).
    if (isPropagating) return;
    setConfirmOpen(false);
    setIsPropagating(true);
    setBanner(null);
    try {
      const res = await listingUseCase.propagate(masterId);
      const extra =
        (res.skipped > 0 ? ` · 반영 대상이 아닌 채널 ${res.skipped}개` : '') +
        (res.failed > 0 ? ` · 실패 ${res.failed}개` : '');
      setBanner({
        text: `${res.propagated}개 채널에 반영했습니다.${extra} — 마켓 반영은 반영/승인 콘솔에서 진행하세요.`,
        tone: res.failed > 0 ? 'amber' : 'green',
      });
      await load(); // 미리보기도 여기서 새로 받는다 — 추가 호출 금지
    } catch {
      setBanner({ text: '채널 반영에 실패했습니다.', tone: 'amber' });
    } finally {
      setIsPropagating(false);
    }
  };

  // 2609_63: 연결 해제·미전송 삭제 성공 → 상단 배너 + 재조회. 성공 문구를 셀 안에서 띄우면
  // 재조회로 그 액션 영역이 사라져 문구도 같이 사라진다 → 알림은 부모(매트릭스)가 소유한다.
  const handleCellRemoved = async (message: string) => {
    setBanner({ text: message, tone: 'green' });
    await load();
  };

  // 2609_22: 가져오기 성공 → 매트릭스 재조회 + 커밋에서 처음 온 카테고리 경고를 그대로 노출.
  // The toast names the platform of the row that opened the dialog (FEATURE_2611_12 R10).
  const handleImportDone = async (platform: string, categoryWarning: string | null) => {
    toast.success(`${platformName(platform)} 상품을 가져왔습니다.`);
    setBanner(categoryWarning ? { text: categoryWarning, tone: 'amber' } : null);
    await load();
  };

  // [옵션명 일괄 적용](2609_22/D4): 채널이 따로 지정한 옵션명을 마스터 기준으로 되돌린다.
  const handleApplyNamesConfirm = async () => {
    // ⚠️ ConfirmDialog 에 isLoading 을 넘기지 않는다 → 재진입 가드는 호출부 책임.
    if (isApplyingNames) return;
    setApplyNamesOpen(false);
    setIsApplyingNames(true);
    setBanner(null);
    try {
      const res = await listingUseCase.applyMasterOptionNames(masterId);
      // ⚠️ `warnings` 는 이미 완성된 안내 문장이다(셀 id 배열 아님) — 그대로 이어 붙인다.
      // 구버전 응답(필드 없음)에서도 렌더 에러가 나지 않게 `?? []`.
      const warnings = res.warnings ?? [];
      setBanner({
        text:
          `${res.updatedCells}개 채널 · ${res.updatedOptions}개 옵션의 이름을 마스터 기준으로 되돌렸습니다.` +
          (warnings.length > 0 ? ` — ${warnings.join(' · ')}` : ''),
        tone: warnings.length > 0 ? 'amber' : 'green',
      });
      await load();
    } catch (e: unknown) {
      setBanner({ text: extractErrorMessage(e, '옵션명 일괄 적용에 실패했습니다.'), tone: 'amber' });
    } finally {
      setIsApplyingNames(false);
    }
  };

  /**
   * 마스터 삭제(2609_72 하드 삭제). 호출·확인 문구는 목록의 [삭제]와 같지만 **끝이 다르다** —
   * 보고 있던 대상이 사라지므로 이 화면에 남아 있을 수 없다.
   *
   * 🔴 성공하면 사용자가 왔던 **목록 상태(페이지·검색어)로** 돌아간다(`listReturnHref`).
   *    그냥 1페이지로 튕기면 지우려던 다음 항목을 다시 찾아 들어가야 한다.
   * 🔴 `replace` 를 쓴다 — 삭제된 상세가 뒤로가기 스택에 남으면 빈 화면으로 되돌아간다.
   * ⚠️ 실패(마켓에 올린 채널이 남음 등)는 **이 화면에 머물며** 서버 문구를 그대로 배너에 띄운다.
   *    창 위에 창을 겹치지 않도록 확인창은 닫는다.
   */
  const handleDelete = async () => {
    // ⚠️ ConfirmDialog 은 선언형이라 재진입 가드는 호출부 책임.
    if (isDeleting) return;
    setIsDeleting(true);
    setError('');
    try {
      await masterUseCase.remove(masterId);
      setDeleteOpen(false);
      // 이동 중에도 버튼이 눌리지 않게 `isDeleting` 은 되돌리지 않는다(성공 경로엔 finally 없음).
      router.replace(listReturnHref(ROUTES.MASTER_PRODUCTS, searchParams));
    } catch (e: unknown) {
      setIsDeleting(false);
      setDeleteOpen(false);
      setError(extractErrorMessage(e, '삭제에 실패했습니다.'));
    }
  };

  // FEATURE_2612_13 / D51 · R16: an ALWAYS_STOCKED master releases at once (E2); an ACTUAL master picks 「실제 재고」 (E2) or 「상시 입고」 (turn its actual products off, E11). A stopped master takes the same path through resumeSale (FEATURE_2612_17 / D19).
  const handleReleaseAlways = async () => {
    if (master === null || stockBusy) return;
    setStockBusy(true);
    setError('');
    try {
      const res = saleStopped
        ? await masterUseCase.resumeSale([masterId], false)
        : await masterUseCase.releaseSoldOut([masterId], false);
      setStockResults(res.results);
      void load();
    } catch (e: unknown) {
      if (isStockStateChanged(e)) setStaleAction(saleStopped ? 'RESUME' : 'RELEASE');
      else setError(extractErrorMessage(e, `${releaseActionLabel(saleStopped)}에 실패했습니다.`));
    } finally {
      setStockBusy(false);
    }
  };

  const handlePickReleaseMode = (choice: ReleaseModeChoice) => {
    setReleaseModeOpen(false);
    setReleaseTurnOff(choice === 'TURN_OFF');
    setReleaseConfirmOpen(true);
  };

  const masterSoldOut = master !== null && master.stockState === 'SOLD_OUT';
  const saleStopped = master !== null && master.stockState === 'STOPPED';

  // Channel shipping override saved (75): patch just this cell's generated data in
  // place (holds the new shippingOverride) — no full reload, so thumbnails don't reflash.
  const handleShippingSaved = (listingId: number, updated: GeneratedProductResponse) => {
    setGenerated((prev) => ({ ...prev, [listingId]: updated }));
  };

  // Display name saved from the upload dialog: patch just that cell's name in
  // place (cell + cells together) — a full load() would unmount the rows and close the dialog.
  const handleNameSaved = (listingId: number, name: string) => {
    const patch = (c: MatrixCell): MatrixCell => (c.productListingId === listingId ? { ...c, name } : c);
    setMatrix((prev) =>
      prev
        ? {
            ...prev,
            rows: prev.rows.map((r) => ({
              ...r,
              cell: r.cell ? patch(r.cell) : r.cell,
              cells: r.cells ? r.cells.map(patch) : r.cells,
            })),
          }
        : prev,
    );
  };

  // FEATURE_2610_38 / D12: the 「전체 승인 새로고침」 run counts as busy too — it and the buttons
  // gated on `busy` block each other.
  const busy = isBatchAdding || rowBusyId !== null || isBulkRefreshing;

  // 조치가 필요한 계정이 먼저(있다/없다 두 무리, 무리 안은 응답 순서).
  const sortedRows = [...(matrix?.rows ?? [])].sort(
    (a, b) => Number(rowActionCount(b) > 0) - Number(rowActionCount(a) > 0),
  );

  // FEATURE_2610_38 / D3 · D6 · D16 · D19: the listings the 「전체 승인 새로고침」 can pick, in table order.
  const refreshCandidates: BulkRefreshCandidate[] = sortedRows.flatMap((row) =>
    REFRESHABLE_PLATFORMS.includes(row.platform)
      ? sortedCells(rowCellsOf(row))
          .filter((c) => REFRESHABLE_STATUSES.includes(cellStatus(c)))
          .map((c) => ({
            productListingId: c.productListingId,
            label: `${row.sellerName}/${platformName(row.platform)} — ${STATUS_LABEL[cellStatus(c)]}`,
            status: cellStatus(c),
          }))
      : [],
  );

  /* 2609_73: 순서 = 보기(채널 매트릭스 표 · 채널별 옵션) → 편집(상품 기본 정보 + 섹션 5개).
     이 페이지의 본체가 매트릭스 표이므로, 편집 섹션 6개를 지나야 표가 나오던 순서를 뒤집었다
     (사용자 결정 2026-09-25). 머리말은 지금처럼 맨 위 그대로이고 고정도 거기 걸린다.
     ⚠️ 블록 순서만 바꾼 것이고 조건·props·조회 시점은 무변경이다. 특히 훅·파생값 선언 구역은
     손대지 않았다 — `categorySummary`/`metaFilledCount` 는 `basicSummary` 앞에 있어야 한다. */
  return (
    <PageContainer>
      {/* 2609_73: 머리말 한 줄(← 목록 · 마스터 이름 · 주요 버튼)을 화면 맨 위에 고정한다 — 아래로
          길게 스크롤해도 어떤 마스터를 보고 있는지와 버튼이 손에 닿는다(사용자 지시 2026-09-25).
          🔴 `bg-page` 가 없으면 지나가는 내용이 글자 뒤로 비친다(`PageContainer` 와 같은 배경 토큰).
          🔴 `z-20` = 표의 고정 머리(z-10)보다 위, 알림 말풍선(z-40)·`ui/Modal`(z-50) 아래.
          z-50·z-[60]·fixed inset-0 은 `npm run lint:ui`(HAND_ROLLED_POPUP)가 error 로 막는다.
          🔴 좌우 음수 마진 = 컨테이너 안쪽 여백만큼 번져 나가야 옆으로 새는 내용이 안 보인다.
          ⚠️ 탭 바(`MasterSectionTabs`)는 고정하지 않는다 — 겹겹이 쌓이면 볼 내용이 줄어든다.
          ⚠️ 이 고정은 `dashboard/layout.tsx` 의 `<main>` 이 `overflow-x-clip` 이어야 동작한다
          (`auto` 면 세로축까지 스크롤 영역으로 계산돼 sticky 가 죽는다). */}
      <div className="sticky top-0 z-20 -mx-4 flex flex-wrap items-center justify-between gap-2 bg-page px-4 py-2 md:-mx-6 md:px-6">
        <div className="flex items-center gap-3 max-md:flex-wrap">
          <button
            type="button"
            onClick={() => router.push(listReturnHref(ROUTES.MASTER_PRODUCTS, searchParams))}
            className="rounded border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            ← 목록
          </button>
          <h1 className="text-xl font-semibold text-gray-900 max-md:min-w-0 max-md:truncate">
            {matrix ? matrix.masterName : '커버리지 매트릭스'}
          </h1>
          <Button
            size="sm"
            variant={overviewOpen ? 'primary' : 'secondary'}
            aria-pressed={overviewOpen}
            onClick={() => setOverviewOpen((open) => !open)}
          >
            상품 관계 한눈에 보기
          </Button>
        </div>
        {isAdmin && (
          <div className="flex gap-2 max-md:flex-wrap">
            <button
              type="button"
              onClick={handleBatchAdd}
              disabled={effectiveSelected.length === 0 || busy}
              className="flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isBatchAdding ? (
                <Spinner label="등록 중..." />
              ) : (
                `선택 채널 일괄 등록${effectiveSelected.length > 0 ? ` (${effectiveSelected.length})` : ''}`
              )}
            </button>
            <button
              type="button"
              onClick={handlePropagateClick}
              // ⚠️ `=== true` 엄격 비교: 미리보기가 null(미로드/실패)이면 막지 않는다.
              disabled={isPropagating || syncPreview?.inSync === true}
              title={syncPreview?.inSync === true ? '반영할 변경이 없습니다' : undefined}
              className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              {isPropagating ? (
                <Spinner label="반영 중..." />
              ) : (
                `채널에 반영하기${
                  syncPreview && !syncPreview.inSync
                    ? ` (${syncPreview.totals.affectedChannels})`
                    : ''
                }`
              )}
            </button>
            <button
              type="button"
              onClick={() => setBulkRefreshOpen(true)}
              disabled={busy || refreshCandidates.length === 0}
              className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              {isBulkRefreshing ? (
                <Spinner label="새로고침 중..." />
              ) : (
                `전체 승인 새로고침 (${refreshCandidates.length})`
              )}
            </button>
            {syncPreview?.inSync && (
              <span className="self-center text-sm text-gray-500">모든 채널이 최신입니다</span>
            )}
            {master !== null && master.components.some((c) => !c.actualStock) && (
              <button
                type="button"
                onClick={() => setActualPickOpen(true)}
                disabled={stockBusy || busy}
                className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                실제 재고로 관리
              </button>
            )}
            {saleStopped && <span className="self-center text-sm text-gray-500">{SALE_STOPPED_MESSAGE}</span>}
            <button
              type="button"
              onClick={
                masterSoldOut || saleStopped
                  ? master.stockMode === 'ALWAYS_STOCKED'
                    ? () => void handleReleaseAlways()
                    : () => setReleaseModeOpen(true)
                  : () => setSoldOutOpen(true)
              }
              disabled={master === null || stockBusy || busy}
              title={master === null ? '마스터를 불러오는 중입니다' : undefined}
              className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              {stockBusy ? (
                <Spinner label="처리 중..." />
              ) : masterSoldOut || saleStopped ? (
                releaseActionLabel(saleStopped)
              ) : (
                '품절 처리'
              )}
            </button>
            {!saleStopped && (
              <button
                type="button"
                onClick={() => setSaleStopOpen(true)}
                disabled={master === null || stockBusy || busy}
                title={master === null ? '마스터를 불러오는 중입니다' : undefined}
                className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                판매 중지
              </button>
            )}
            {/* 마스터 삭제(2609_72) — 물품 상세와 같은 자리다: 상세 머리말 오른쪽 끝, 파괴적 액션이
                맨 마지막. 🔴 이 화면의 삭제 버튼은 이 하나뿐이다(섹션마다 두 번째 삭제를 만들지 말 것).
                ⚠️ `master` 가 실리기 전에는 누르지 못한다 — 확인창이 옵션·구성상품 **건수**를 말해야
                무엇이 함께 사라지는지 알 수 있다. */}
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              disabled={master === null || isDeleting || busy}
              title={master === null ? '마스터를 불러오는 중입니다' : undefined}
              className="rounded-lg border border-red-300 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
            >
              {isDeleting ? <Spinner label="삭제 중..." /> : '마스터 삭제'}
            </button>
          </div>
        )}
      </div>

      {stockResults && <MasterStockResultList results={stockResults} onClose={() => setStockResults(null)} />}

      {batchSummary && (
        <div
          className={`rounded px-3 py-2 text-sm ${
            batchSummary.tone === 'green' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'
          }`}
        >
          <p>{batchSummary.text}</p>
          {batchSummary.failures.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-xs">
              {batchSummary.failures.map((f, i) => (
                <li key={i}>{f}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {shownBanner && (
        <p
          className={`rounded px-3 py-2 text-sm ${
            shownBanner.tone === 'green' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'
          }`}
        >
          {shownBanner.text}
        </p>
      )}

      {/* 반영 전 요약(90): 무엇이 반영되는지 누르기 전에 보여준다. ⚠️ marketChannelOnlyOptions 만 있는
          채널도 목록에 오지만 건수 문장에는 넣지 않는다(반영이 손대지 않는 항목). */}
      {syncPreview && !syncPreview.inSync && (
        <div className="rounded bg-blue-50 px-3 py-2 text-sm text-blue-800">
          <p>
            채널에 반영할 변경이 {syncOptionCount(syncPreview)}건 있습니다
            {syncSummaryLines(syncPreview).length > 0 &&
              ` — ${syncSummaryLines(syncPreview).join(' · ')}`}
          </p>
          <ul className="mt-1 list-disc pl-5 text-xs">
            {/* 순서는 89 응답 그대로(sellerName→platform) — 프론트에서 재정렬 금지. */}
            {syncPreview.channels.slice(0, 5).map((c) => (
              <li key={c.listingId}>
                {channelDiffText(c) && (
                  <span>
                    {c.sellerName} · {platformDisplayName(c.platform)} — {channelDiffText(c)}
                    {c.onMarket && <span className="text-gray-500"> (반영 후 재등록 필요)</span>}
                  </span>
                )}
                {c.marketChannelOnlyOptions.length > 0 && (
                  <span className="text-gray-500">
                    {channelDiffText(c) ? ' ' : `${c.sellerName} · ${platformDisplayName(c.platform)} — `}
                    마스터에 없는데 판매 중: {c.marketChannelOnlyOptions.join(', ')} (WING에서 직접 중지)
                  </span>
                )}
              </li>
            ))}
          </ul>
          {syncPreview.channels.length > 5 && (
            <p className="mt-1 text-xs">외 {syncPreview.channels.length - 5}개 채널</p>
          )}
        </div>
      )}

      {/* inSync 인데 마켓 고아만 남은 경우: 배너 없이 이 안내만(버튼은 비활성 유지). */}
      {syncPreview?.inSync &&
        syncPreview.channels.some((c) => c.marketChannelOnlyOptions.length > 0) && (
          <ul className="list-disc rounded px-3 py-2 pl-8 text-xs text-gray-500">
            {syncPreview.channels
              .filter((c) => c.marketChannelOnlyOptions.length > 0)
              .slice(0, 5)
              .map((c) => (
                <li key={c.listingId}>
                  {c.sellerName} · {platformDisplayName(c.platform)} — 마스터에 없는데 판매 중:{' '}
                  {c.marketChannelOnlyOptions.join(', ')} (WING에서 직접 중지)
                </li>
              ))}
          </ul>
        )}

      {error && <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {/* 반영 확인(90): 기존 공통 모달 재사용 — 신규 확인 모달을 만들지 말 것(82 선례). */}
      <ConfirmDialog
        isOpen={confirmOpen}
        title="채널에 반영"
        message={
          <div>
            <p>마스터 변경분을 연결된 채널에 반영합니다.</p>
            {syncPreview && !syncPreview.inSync && (
              <ul className="mt-2 list-disc pl-5 text-base">
                {syncSummaryLines(syncPreview).map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        }
        confirmText="반영하기"
        onConfirm={handlePropagateConfirm}
        onCancel={() => setConfirmOpen(false)}
      />

      {bulkRefreshOpen && (
        <BulkApprovalRefreshDialog
          candidates={refreshCandidates}
          onClose={() => setBulkRefreshOpen(false)}
          onConfirm={(listingIds) => void handleBulkRefresh(listingIds)}
        />
      )}

      {/* 옵션명 일괄 적용 확인(2609_22/D4). 기존 공통 모달 재사용 — 신규 확인 모달을 만들지 말 것. */}
      <ConfirmDialog
        isOpen={applyNamesOpen}
        title="옵션명 일괄 적용"
        message="채널에서 따로 지정한 옵션명이 마스터 옵션명으로 되돌아갑니다. 진행할까요?"
        confirmText="적용하기"
        onConfirm={handleApplyNamesConfirm}
        onCancel={() => setApplyNamesOpen(false)}
      />

      {/* 마스터 삭제 확인(2609_72). 문구는 목록의 확인창과 같은 것을 쓴다 — 하드 삭제라 무엇이
          함께 사라지는지 숫자와 함께 말해야 한다. ⚠️ 이번 범위에서는 목록 쪽을 손대지 않으므로
          문구가 두 곳에 있다(공통화는 하지 않는다). */}
      <ConfirmDialog
        isOpen={deleteOpen}
        title="마스터 삭제"
        confirmText="삭제"
        isDangerous
        isLoading={isDeleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteOpen(false)}
        message={
          <div className="space-y-2 text-left">
            <p>
              <span className="font-medium">{master?.name ?? matrix?.masterName}</span> 을(를)
              삭제합니다.
              <span className="text-red-600"> 되돌릴 수 없습니다.</span>
            </p>
            <ul className="list-disc pl-5 text-sm text-gray-600">
              <li>
                옵션 {master?.options.length}개 · 구성상품 {master?.components.length}개와 사진이 함께
                삭제됩니다
              </li>
              <li>마켓에 올리지 않은 채널은 함께 삭제됩니다</li>
              <li>마켓에 올린 채널이 있으면 삭제되지 않습니다 — 먼저 [연결 해제] 하세요</li>
              <li>
                연결 해제한 판매상품이 이 마스터의 사진을 쓰고 있었다면 상세 이미지가 깨질 수 있습니다
              </li>
            </ul>
          </div>
        }
      />

      {master && (
        <ActualStockPickDialog
          isOpen={actualPickOpen}
          master={master}
          onNext={(ids) => {
            setActualPickOpen(false);
            setActualOnIds(ids);
          }}
          onClose={() => setActualPickOpen(false)}
        />
      )}
      <ActualStockOnDialog
        isOpen={actualOnIds !== null}
        productIds={actualOnIds ?? []}
        currentMasterId={masterId}
        useCase={masterUseCase}
        onDone={(res) => {
          setActualStockResults(res);
          setActualOnIds(null);
          void load();
        }}
        onClose={() => setActualOnIds(null)}
      />

      <SoldOutConfirmDialog
        isOpen={soldOutOpen}
        masters={master ? [master] : []}
        showRelated
        useCase={masterUseCase}
        onDone={(results) => {
          setStockResults(results);
          setSoldOutOpen(false);
          void load();
        }}
        onError={(message) => {
          setSoldOutOpen(false);
          setError(message);
        }}
        onClose={() => setSoldOutOpen(false)}
      />

      <SaleStopConfirmDialog
        isOpen={saleStopOpen}
        masters={master ? [master] : []}
        useCase={masterUseCase}
        onDone={(results) => {
          setStockResults(results);
          setSaleStopOpen(false);
          void load();
        }}
        onStale={() => {
          setSaleStopOpen(false);
          setStaleAction('STOP');
        }}
        onError={(message) => {
          setSaleStopOpen(false);
          setError(message);
        }}
        onClose={() => setSaleStopOpen(false)}
      />

      <ReleaseModeDialog
        isOpen={releaseModeOpen}
        resume={saleStopped}
        onPick={handlePickReleaseMode}
        onClose={() => setReleaseModeOpen(false)}
      />

      <ReleaseConfirmDialog
        isOpen={releaseConfirmOpen}
        masters={master ? [master] : []}
        turnOffActualProducts={releaseTurnOff}
        resume={saleStopped}
        useCase={masterUseCase}
        onDone={(results) => {
          setStockResults(results);
          setReleaseConfirmOpen(false);
          void load();
        }}
        onStale={() => {
          setReleaseConfirmOpen(false);
          setStaleAction(saleStopped ? 'RESUME' : 'RELEASE');
        }}
        onError={(message) => {
          setReleaseConfirmOpen(false);
          setError(message);
        }}
        onClose={() => setReleaseConfirmOpen(false)}
      />

      <ConfirmDialog
        isOpen={staleAction !== null}
        title={STOCK_STALE_ALERT[staleAction ?? 'RELEASE'].title}
        message={STOCK_STALE_ALERT[staleAction ?? 'RELEASE'].message}
        confirmText="새로 불러오기"
        onConfirm={() => {
          setStaleAction(null);
          void load();
        }}
      />

      {/* 2609_78/D50·D52: [상품 관계 한눈에 보기]가 켜지면 3단 = 왼쪽 물품 패널 · 가운데 마스터(편집 탭) ·
          오른쪽 판매채널(아래 채널 목록). 꺼져 있으면 지금과 같다(채널 목록 → 편집 탭, 위아래).
          🔴 켜고 꺼도 채널 목록·편집 탭이 **다시 마운트되지 않게** 트리 모양을 그대로 두고 클래스·order 만 바꾼다
             (`MasterSectionTabs` 가 본 탭을 마운트 유지해 지키는 미저장 입력이 날아가지 않게).
          🔴 3단 배치는 **컨테이너 폭** 기준(`@container` + `@5xl:`) — 도구 패널이 열려 본문이 좁아지면 위아래로 쌓인다.
          ⚠️ 칸에 overflow 를 걸지 말 것 — ⋯ 메뉴(z-30 드롭다운)가 잘린다.
          ⚠️ `@container` 는 켜졌을 때만 붙인다 — 레이아웃 격리(쌓임 맥락)가 생기므로 꺼져 있을 때는 지금과 똑같게 둔다. */}
      <div className={overviewOpen ? '@container' : undefined}>
        <div
          className={
            overviewOpen
              ? 'grid grid-cols-1 gap-4 @5xl:grid-cols-[18rem_minmax(0,1fr)_20rem]'
              : 'space-y-6'
          }
        >
          {panelMounted && (
            <div hidden={!overviewOpen} className="min-w-0 @5xl:order-1">
              <ProductRelationPanel
                mode="view"
                componentIds={relationComponentIds}
                masterId={masterId}
              />
            </div>
          )}
          <div className={overviewOpen ? 'min-w-0 space-y-2 @5xl:order-3' : 'space-y-6'}>
      {/* 채널 매트릭스 = **계정 헤더 + 판매상품 행(기본 접힘)** 목록(2026-09-26). 종전 표(계정 × 셀 행,
          10열)는 가로 스크롤이 생기고 행마다 판매자·플랫폼·계정이 반복됐다.
          🔴 폭을 고정하는 칸이 없다 — 가로 스크롤을 만들지 말 것(`list-table-scroll`·min-width 금지).
          ⚠️ 조치가 필요한 계정·판매상품이 먼저 온다(`sortedRows`·`sortedCells`, 나머지는 응답 순서 그대로). */}
      <div className="rounded-lg bg-white shadow">
        {isLoading ? (
          <div className="flex min-h-32 items-center justify-center">
            <Spinner size={24} label="불러오는 중..." />
          </div>
        ) : !matrix || matrix.rows.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-gray-500">
            등록된 판매채널 계정이 없습니다.
          </p>
        ) : (
          <div>
            {isAdmin && unregisteredRows.length > 0 && (
              <div className="flex items-center border-b border-gray-200 px-4 py-2">
                <label className="flex items-center gap-2 text-xs text-gray-600">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={toggleAll}
                    disabled={busy || selectableRows.length === 0}
                  />
                  미등록 계정 전체 선택
                </label>
              </div>
            )}
            {sortedRows.map((row) => {
              const rowCells = sortedCells(rowCellsOf(row));
              const multiCell = rowCells.length > 1;
              // 모달·확인창 제목용 라벨. 셀이 여럿이면 어느 쿠팡 페이지인지 꼬리표를 붙인다.
              const cellLabel = (c: MatrixCell) =>
                `${row.sellerName} · ${platformDisplayName(row.platform)}${multiCell ? ` · ${cellTag(c)}` : ''}`;
              const canRegister = !row.registered || rowCells.length === 0;
              const lookupPlatform = asLookupPlatform(row.platform);
              const categoryBlocked = isCategoryBlocked(row.platform);
              const actionCount = rowCells.reduce((sum, c) => sum + cellActionCount(c), 0);
              return (
                <section
                  key={row.accountId}
                  className="border-b border-gray-200 last:border-b-0"
                >
                  {/* Account header: platform · account / seller / listing count / right: 「주문 취소 요청 완료」 (FEATURE_2612_12 / D30) · 「조치 필요 N」 + account actions. */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-gray-50 px-4 py-2.5">
                    {isAdmin && canRegister && !categoryBlocked && (
                      // 체크박스 일괄 등록은 **계정 단위**다.
                      <input
                        type="checkbox"
                        checked={selected.has(row.accountId) && !isShippingBlocked(row.accountId)}
                        onChange={() => toggleOne(row.accountId)}
                        disabled={busy || isShippingBlocked(row.accountId)}
                        title={isShippingBlocked(row.accountId) ? SHIPPING_BLOCK_REASON : undefined}
                        aria-label={`${row.sellerName} ${platformDisplayName(row.platform)} 선택`}
                      />
                    )}
                    <span className="min-w-0 truncate text-sm font-semibold text-gray-900">
                      {platformDisplayName(row.platform)} · {row.accountLabel}
                    </span>
                    <span className="min-w-0 truncate text-sm text-gray-600">{row.sellerName}</span>
                    {rowCells.length > 0 ? (
                      <span className="text-xs text-gray-500">판매상품 {rowCells.length}개</span>
                    ) : (
                      <span className="rounded bg-gray-200 px-1.5 py-0.5 text-[11px] text-gray-600">
                        미등록
                      </span>
                    )}
                    <div className="ml-auto flex flex-wrap items-center gap-2">
                      {cancelRequestedAccountIds.includes(row.accountId) && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          {ORDER_CANCEL_REQUESTED_TAG}
                        </span>
                      )}
                      {actionCount > 0 && (
                        <span
                          className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800"
                          title="변경 미반영 · 카테고리 불일치 칩의 합"
                        >
                          조치 필요 {actionCount}
                        </span>
                      )}
                      {isAdmin && canRegister && !categoryBlocked && UPLOAD_PLATFORMS.includes(row.platform) && (
                        // 2609_77/D43 · FEATURE_2610_13 / D9 ③ · FEATURE_2610_26 / D2 · FEATURE_2610_24: Coupang, 11st,
                        // ESM and LotteON merge [등록] + [마켓 등록] — create the line, then open the option picker
                        // confirm. 🔴 Unregistered accounts only (one cell per account, 409).
                        <button
                          type="button"
                          onClick={() =>
                            handleRowUpload(
                              row.accountId,
                              row.sellerId,
                              row.platform,
                              `${row.sellerName} · ${platformDisplayName(row.platform)}`,
                            )
                          }
                          disabled={busy || isShippingBlocked(row.accountId)}
                          title={isShippingBlocked(row.accountId) ? SHIPPING_BLOCK_REASON : undefined}
                          className="flex items-center gap-1 rounded border border-blue-300 bg-white px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                        >
                          {rowBusyId === row.accountId ? (
                            <Spinner size={12} label="만드는 중" />
                          ) : (
                            '마켓에 올리기'
                          )}
                        </button>
                      )}
                      {isAdmin && canRegister && !categoryBlocked && !UPLOAD_PLATFORMS.includes(row.platform) && (
                        // 🔴 [등록] = 채널 셀 **생성**이라 미등록 계정 전용이다(계정당 1셀 가드 409).
                        <button
                          type="button"
                          onClick={() => handleRowAdd(row.accountId, row.sellerId, row.platform)}
                          disabled={busy || isShippingBlocked(row.accountId)}
                          title={isShippingBlocked(row.accountId) ? SHIPPING_BLOCK_REASON : undefined}
                          className="flex items-center gap-1 rounded border border-blue-300 bg-white px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                        >
                          {rowBusyId === row.accountId ? (
                            <Spinner size={12} label="등록 중" />
                          ) : (
                            '등록'
                          )}
                        </button>
                      )}
                      {/* 2609_22: 이미 마켓에 올라간 상품을 이 계정의 셀로 편입. 셀을 지목하지 않는
                          계정 단위 액션이라 헤더에 둔다(등록된 계정에도 — 두 번째 쿠팡 페이지의 입구).
                          ⚠️ 출고지 가드를 걸지 않는다 — 이미 팔고 있는 상품이다. */}
                      {/* Shown on Coupang · 11st rows only (FEATURE_2611_12 R11). */}
                      {isAdmin && IMPORT_PLATFORMS.includes(row.platform) && (
                        <button
                          type="button"
                          onClick={() =>
                            setImportTarget({
                              sellerId: row.sellerId,
                              platform: row.platform,
                              sellerName: row.sellerName,
                            })
                          }
                          disabled={busy}
                          className="rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                        >
                          마켓 상품 추가하기
                        </button>
                      )}
                      {/* 2609_74/D14: 마스터 연결이 끊긴 판매상품을 이 계정 범위에서 찾아 다시 붙인다. */}
                      {isAdmin && row.platform === 'COUPANG' && (
                        <button
                          type="button"
                          onClick={() =>
                            setDetachedTarget({
                              sellerId: row.sellerId,
                              platform: row.platform,
                              sellerName: row.sellerName,
                            })
                          }
                          disabled={busy}
                          className="rounded border border-gray-300 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                        >
                          미연결 판매상품 연결
                        </button>
                      )}
                    </div>
                    {/* FEATURE_2610_11 / D24·D26: the hidden upload buttons' place — category notice above the
                        shipping notice. [카테고리 선택하기] opens that platform's picker right here (D21 ①). */}
                    {isAdmin && canRegister && categoryBlocked && lookupPlatform != null && (
                      <div className="flex basis-full flex-wrap items-center gap-2">
                        <p className="text-[11px] text-amber-700">{categoryBlockReason(lookupPlatform)}</p>
                        <button
                          type="button"
                          onClick={() => setRowPickerPlatform(lookupPlatform)}
                          disabled={rowPickerPlatform !== null}
                          className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                        >
                          카테고리 선택하기
                        </button>
                      </div>
                    )}
                    {isAdmin && canRegister && isShippingBlocked(row.accountId) && (
                      <div className="flex basis-full flex-wrap items-center gap-2">
                        <p className="text-[11px] text-amber-700" title={SHIPPING_BLOCK_REASON}>
                          배송 설정 필요 — 판매채널 [수정] &gt; 「배송」 탭에서 출고지·반품지를 먼저 지정하세요.
                        </p>
                        {/* 2609_77/S6 · FEATURE_2610_16 / D29: opens this channel's 「판매채널 수정」 modal on the
                            「배송」 tab right here, without leaving for another menu. */}
                        <button
                          type="button"
                          onClick={() => openShippingConfig(row.accountId, row.sellerId, row.sellerName)}
                          disabled={shippingLoadingId !== null}
                          className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                        >
                          {shippingLoadingId === row.accountId ? (
                            <Spinner size={10} label="여는 중" />
                          ) : (
                            '배송 설정하기'
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                  {rowCells.map((cell) => (
                    <ListingRow
                      key={cell.productListingId}
                      masterId={masterId}
                      cell={cell}
                      gen={generated[cell.productListingId]}
                      genLoading={genLoading}
                      channelOptions={channelOptionsByListingId.get(cell.productListingId)}
                      channelOptionsLoading={channelOptionCells == null && !channelOptionError}
                      masterOptions={options}
                      isAdmin={isAdmin}
                      channelLabel={cellLabel(cell)}
                      accountId={row.accountId}
                      platform={row.platform}
                      onEditMasterOption={handleEditMasterOption}
                      onReload={load}
                      onNameSaved={handleNameSaved}
                      onPreview={openPreview}
                      shippingUseCase={shippingUseCase}
                      onShippingSaved={handleShippingSaved}
                      masterCategoryName={matrix.masterCategoryName ?? null}
                      onCellRemoved={handleCellRemoved}
                      hasMasterCategory={category != null}
                      onPickPlatformCategory={setRowPickerPlatform}
                      oneOption={isCoupangOneOption(row.platform, cell, isBundle)}
                      stockMode={master?.stockMode ?? null}
                      saleStopped={saleStopped}
                    />
                  ))}
                </section>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-[11px] text-amber-700">
        {`${MARKET_OPTION_LOCK_REASON} 옵션 추가는 언제든 가능합니다.`}
      </p>
          </div>
          <div className={overviewOpen ? 'min-w-0 @5xl:order-2' : undefined}>

      {/* 목록 아래 편집 섹션 = 탭(`MasterSectionTabs`). 예전엔 `DetailSection` 토글 7개를 세로로 쌓았다.
          탭 4개 = 상품 기본 정보 | 이미지 | 배송 설정 | 채널별 옵션 설정 (사용자 결정 2026-09-26).
          처음 여는 탭만 마운트되고(lazy), 본 탭은 `hidden` 으로 남아 미저장 입력을 지킨다.
          🔴 전부 ADMIN 전용 — 「채널별 옵션 설정」의 `channel-options` 는 `/api/admin/**` 이다(비-ADMIN 은 403).
          ⚠️ 탭은 `master` 로드 뒤에만 나타난다. 마스터 편집 지점은 이 상세 페이지 하나다(모달은 생성 전용).
          「상품 기본 정보」 = 기본 정보 · 표준 카테고리 · 필수속성/고시 · 옵션을 **한 탭에 세로로 펼친다**(안쪽 탭 없음).
          「이미지」 = 이미지 풀 + 템플릿 필드값, 「배송 설정」 = 기본 택배/상자 + 전 채널 배송,
          「채널별 옵션 설정」 = 채널별 옵션 표 + 등록상품명·태그 + 등록상품명 추가 문구. */}
      {isAdmin && (
        <MasterSectionTabs
          openTab={sectionOpenTab}
          tabs={
            master
              ? [
                  {
                    key: 'basic' as const,
                    label: '상품 기본 정보',
                    summary: basicSummary,
                    content: (
                      <div className="divide-y divide-gray-200">
                        <StackedBlock title="기본 정보">
                          <MasterBasicInfoPanel
                            master={master}
                            useCase={masterUseCase}
                            onSaved={handlePanelSaved}
                          />
                        </StackedBlock>
                        <StackedBlock title="표준 카테고리">
                          <MasterCategoryPanel
                            masterId={masterId}
                            useCase={masterUseCase}
                            categoryUseCase={categoryUseCase}
                            mappingUseCase={mappingUseCase}
                            onCategoryChanged={handleCategoryChanged}
                            lookupUseCase={lookupUseCase}
                            activePlatforms={activeLookupPlatforms}
                            mappingsVersion={mappingsVersion}
                            onPlatformCategoryChanged={handlePlatformCategoryChanged}
                          />
                        </StackedBlock>
                        <StackedBlock title="필수속성 · 고시">
                          <CategoryMetaPanel
                            key={platformCategoriesVersion}
                            masterId={masterId}
                            categoryCode={category ? String(category.categoryId) : null}
                            onSaved={() => setMetaVersion((v) => v + 1)}
                            elevenstActive={activeLookupPlatforms.includes('ELEVENST')}
                            esmActive={activeLookupPlatforms.includes('ESM')}
                            lotteonActive={activeLookupPlatforms.includes('LOTTEON')}
                          />
                        </StackedBlock>
                        <div className="space-y-2 p-4">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-gray-900">옵션 (수량조합)</h3>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setApplyNamesOpen(true)}
                                disabled={options.length === 0 || isApplyingNames}
                                className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                              >
                                옵션명 일괄 적용
                              </button>
                            </div>
                          </div>
                          <p className="text-[11px] text-gray-500">
                            옵션의 카테고리 필수속성은 저장된 마스터 값을 기준으로 상속 여부를 판단합니다.
                            위 [필수속성 · 고시]에서 저장한 뒤 입력하세요.
                          </p>
                          {metaBaseError && (
                            <p className="rounded bg-amber-50 px-3 py-2 text-xs text-amber-700">
                              {metaBaseError}
                            </p>
                          )}
                          {master && (
                            <MasterStockPanel
                              master={master}
                              results={actualStockResults}
                              onCloseResults={() => setActualStockResults(null)}
                            />
                          )}
                          <MasterOptionEditor
                            master={master}
                            useCase={masterUseCase}
                            carrierRates={carrierRates}
                            packages={packages}
                            masterDefaults={optionMasterDefaults}
                            categoryId={categoryId}
                            platformCategoryCode={
                              platformCategories?.find((o) => o.platform === 'COUPANG')?.platformCategoryId ??
                              null
                            }
                            masterAttrValues={masterAttrValues}
                            masterNoticeValues={masterNoticeValues}
                            masterNoticeGroup={masterNoticeGroup}
                            onChanged={load}
                            focusOption={focusOption}
                            truncateNames={false}
                          />
                        </div>
                      </div>
                    ),
                  },
                  {
                    key: 'images' as const,
                    label: '이미지',
                    summary: fieldValuesSummary,
                    content: (
                      <div className="divide-y divide-gray-200">
                        <div className="space-y-2 p-4">
                          <h3 className="text-sm font-semibold text-gray-900">이미지</h3>
                          <p className="text-[11px] text-gray-500">변경 즉시 저장됩니다.</p>
                          <MasterImagePool
                            masterId={masterId}
                            detailUseCase={detailUseCase}
                            fields={imageFields}
                            fieldFilters={imageFieldFilters}
                            productImageUseCase={productImageUseCase}
                            sourceProducts={sourceProducts}
                          />
                        </div>
                        <StackedBlock title="템플릿 필드값">
                          <MasterFieldValuesPanel
                            master={master}
                            useCase={masterUseCase}
                            templateUseCase={templateUseCase}
                            onSaved={handlePanelSaved}
                          />
                        </StackedBlock>
                        {isAdmin && master && isCollageMaster(master) && (
                          <StackedBlock title="썸네일 콜라주">
                            <CollageStagesPanel masterId={masterId} />
                          </StackedBlock>
                        )}
                      </div>
                    ),
                  },
                  {
                    key: 'shipping' as const,
                    label: '배송 설정',
                    summary: `${defaultCostSummary} · ${shippingSummary}`,
                    content: (
                      <div className="divide-y divide-gray-200">
                        <StackedBlock title="기본 택배/상자">
                          <MasterDefaultCostPanel
                            master={master}
                            useCase={masterUseCase}
                            carrierRates={carrierRates}
                            packages={packages}
                            onSaved={handlePanelSaved}
                          />
                        </StackedBlock>
                        <MasterShippingOverridePanel
                          masterId={masterId}
                          useCase={masterUseCase}
                          channels={forceApplyChannels}
                          onSaved={load}
                          activePlatforms={activeLookupPlatforms}
                        />
                        <StackedBlock title="A/S · 반품/교환 안내">
                          <MasterNoticeTextPanel master={master} useCase={masterUseCase} onSaved={handlePanelSaved} />
                        </StackedBlock>
                      </div>
                    ),
                  },
                  {
                    key: 'channelOptions' as const,
                    label: '채널별 옵션 설정',
                    summary: `${channelOptionSummary} · ${tagsSummary}`,
                    content: (
                      <div className="divide-y divide-gray-200">
                        <ChannelOptionTable
                          rows={matrix?.rows ?? []}
                          masterOptions={options}
                          cells={channelOptionCells}
                          error={channelOptionError}
                          onEditMasterOption={handleEditMasterOption}
                        />
                        <StackedBlock title="등록상품명 · 태그">
                          <MasterTagsPanel master={master} useCase={masterUseCase} onSaved={handleTagsSaved} />
                        </StackedBlock>
                        <div className="p-4">
                          <MasterRegistrationSuffixPanel
                            masterId={masterId}
                            useCase={masterUseCase}
                            onSaved={load}
                          />
                        </div>
                      </div>
                    ),
                  },
                ]
              : []
          }
        />
      )}
          </div>
        </div>
      </div>

      {detachedTarget && (
        <DetachedListingPickerModal
          masterId={masterId}
          sellerId={detachedTarget.sellerId}
          platform={detachedTarget.platform}
          sellerName={detachedTarget.sellerName}
          onClose={() => setDetachedTarget(null)}
          onPick={(platformProductId) => {
            setImportTarget({ ...detachedTarget, initialProductId: platformProductId });
            setDetachedTarget(null);
          }}
        />
      )}

      {uploadTarget && (
        <ListingOptionPickerDialog
          mode="upload"
          listingId={uploadTarget.listingId}
          channelLabel={uploadTarget.channelLabel}
          oneOption={isCoupangOneOption(uploadTarget.platform, null, isBundle)}
          displayName={
            matrix?.rows
              .flatMap(rowCellsOf)
              .find((c) => c.productListingId === uploadTarget.listingId)?.name ?? ''
          }
          onNameSaved={(name) => handleNameSaved(uploadTarget.listingId, name)}
          onClose={() => {
            setUploadTarget(null);
            // D43 대가: 취소해도 만든 줄은 「미전송」으로 남는다 — 사라진 게 아님을 알린다.
            toast.success('판매상품 줄을 만들었습니다. 아직 마켓에 올리지 않았습니다.');
          }}
          onDone={() => {
            setUploadTarget(null);
            void load();
          }}
        />
      )}

      {importTarget && (
        <ImportCoupangProductModal
          masterId={masterId}
          sellerId={importTarget.sellerId}
          platform={importTarget.platform}
          sellerName={importTarget.sellerName}
          masterOptions={options}
          initialProductId={importTarget.initialProductId}
          onClose={() => setImportTarget(null)}
          onDone={(categoryWarning) => handleImportDone(importTarget.platform, categoryWarning)}
        />
      )}

      {/* 2609_77/S6 · FEATURE_2610_16 / D29: the seller screen's 「판매채널 수정」 modal, opened on the 「배송」 tab. Save
          and cancel both end in onClose, so it re-reads on every close — once the outbound / return places are
          filled, the [마켓에 올리기] block lifts. onSuccess runs right after onClose on a save, so it adds nothing. */}
      <EditChannelModal
        isOpen={shippingEdit !== null}
        channel={shippingEdit?.account ?? null}
        sellerName={shippingEdit?.sellerName ?? ''}
        initialTab="shipping"
        onClose={() => {
          setShippingEdit(null);
          void load();
        }}
        onSuccess={() => Promise.resolve()}
        thumbTemplates={shippingEdit?.thumbTemplates ?? []}
        detailTemplates={shippingEdit?.detailTemplates ?? []}
        templatesLoading={false}
        fixedCostUseCase={fixedCostUseCase}
        fixedCosts={fixedCosts}
        fixedCostsLoading={fixedCostsLoading}
        fixedCostsError={fixedCostsError}
        onReloadFixedCosts={loadFixedCosts}
        shippingUseCase={shippingUseCase}
      />

      {/* FEATURE_2610_11 / D21: one picker for the [카테고리 선택하기] buttons of the channel rows (the 「표준 카테고리」
          block has its own for [변경] and the missing-platform popup — 2610_12 / D50). */}
      {rowPickerPlatform && (
        <CategoryLookupPickerModal
          open={rowPickerPlatform !== null}
          platform={rowPickerPlatform}
          lookupUseCase={lookupUseCase}
          references={pickerReferencesOf(
            rowPickerPlatform,
            standardPath?.id === categoryId ? standardPath.path : categoryName,
            platformCategoryRowsOf(categoryMappings ?? [], platformCategories ?? [], activeLookupPlatforms),
          )}
          onSelect={(sel) => void handleRowPickerSelect(rowPickerPlatform, sel)}
          onClose={() => setRowPickerPlatform(null)}
        />
      )}

      <ChannelPreviewModal data={preview} onClose={() => setPreview(null)} />
    </PageContainer>
  );
}

/**
 * 한 탭 안에 세로로 펼친 블록의 제목 + 본문. 패널들은 스스로 제목을 그리지 않는다(탭 시절 규칙)라
 * 여기서 붙인다. 구분선은 부모의 `divide-y` 가 긋는다 — 여기서 `border-t` 를 더하지 말 것.
 */
function StackedBlock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="px-4 pt-4 text-sm font-semibold text-gray-900">{title}</h3>
      {children}
    </section>
  );
}
