'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import axios from 'axios';
import { MoreHorizontal } from 'lucide-react';
import { Spinner } from '@/presentation/components/Spinner';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { ROUTES } from '@/config/routes';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { ListingRegistrationUseCase } from '@/application/usecases/ListingRegistrationUseCase';
import { ListingRegistrationRepositoryImpl } from '@/infrastructure/repositories/ListingRegistrationRepositoryImpl';
import { ChannelFieldValuesModal } from './ChannelFieldValuesModal';
import { ChannelStockModal } from './ChannelStockModal';
import { ChannelPriceModal } from './ChannelPriceModal';
import { ChannelOptionNameModal } from './ChannelOptionNameModal';
import { ChannelShippingOverrideModal } from './ChannelShippingOverrideModal';
import { ElevenstChannelShippingModal } from './ElevenstChannelShippingModal';
import { EsmChannelShippingModal } from './EsmChannelShippingModal';
import { LotteonChannelShippingModal } from './LotteonChannelShippingModal';
import { ListingOptionPickerDialog, SHIPPING_BLOCKED_REASON } from './ListingOptionPickerDialog';
import { CoupangUpdateRequestModal } from './CoupangUpdateRequestModal';
import { asLookupPlatform, categoryBlockReason } from '../../components/platformCategory';
import type { MasterOptionResponse, MasterStockMode } from '@/domain/entities/MasterProductEntity';
import { masterSoldOutState } from '../../masterStock';
import type {
  ListingStatus,
  ListingStatusResponse,
  GeneratedProductResponse,
  ListingMarketValueGroup,
} from '@/domain/entities/ListingRegistrationEntity';
import type { ShippingUseCase } from '@/application/usecases/ShippingUseCase';

interface CellListing {
  id: number;
  status: ListingStatus;
  /** Display name — initial value of the name field in the upload dialog. */
  name: string;
}

/**
 * 해제·삭제 대상이 되는 셀 한 줄(2609_63/D10-1). 매트릭스의 `MatrixCell` 중 이 컴포넌트가 쓰는 두 값만 받는다.
 */
interface CellRef {
  productListingId: number;
  platformProductId: string | null;
}

interface CellActionsProps {
  masterId: number;
  listing: CellListing;
  options: MasterOptionResponse[];
  onReload: () => void;
  /** After a display-name save: patch this cell's name in place (no reload, so the dialog stays open). */
  onNameSaved: (name: string) => void;
  // Channel shipping override (75): the cell's account + current override for the modal.
  accountId: number;
  platform: string;
  channelLabel: string;
  shippingOverride: Record<string, string> | null | undefined;
  // Backend-resolved shipping readiness (77). false = [마켓 등록] 가드(비활성 + 사유).
  // null/undefined(미지원 플랫폼·레거시) = 가드 안 함 — 백엔드 400 이 최종 방어.
  shippingReady: boolean | null | undefined;
  shippingUseCase: ShippingUseCase; // parent-owned lookup (outbound/return)
  onShippingSaved: (updated: GeneratedProductResponse) => void;
  // 채널 카테고리(2609_45/D13). 서버 판정 그대로 — false 면 버튼을 렌더하지 않는다(되돌리는 방향은 400).
  usesOwnCategory: boolean;
  // FEATURE_2611_27 / D20: server judgement, PLAN §3-2 — false hides that [마스터 값으로 바꾸기] item.
  usesMarketAttributes: boolean;
  usesMarketTags: boolean;
  usesMarketShipping: boolean;
  channelCategoryLabel: string | null; // categoryName ?? categoryCode (둘 다 없으면 null)
  masterCategoryName: string | null;
  /**
   * 이 계정의 **모든** 셀(2609_63/D10-1). 상품 ID 열(`CoverageMatrix.tsx`)이 나열하는 것과 같은 목록이다.
   * 🔴 해제·삭제만 이것을 읽는다 — 나머지 액션은 첫 셀(`listing`) 계약 그대로다(2609_61/D5).
   *    첫 셀에만 해제 버튼을 달면 잘못 붙은 게 두 번째 셀일 때 영영 떼지 못한다.
   */
  cells: CellRef[];
  /** 해제·삭제 성공 시 부모가 배너를 띄우고 다시 읽는다(두 동작 공용). */
  onCellRemoved: (message: string) => void;
  /** 로컬 변경이 마켓에 아직 안 갔다(`MatrixCell.needsMarketSync === true`) → [수정 요청]이 주 버튼. */
  needsMarketSync: boolean;
  /** Unsent row without a resolvable category (FEATURE_2610_11 / D19) → upload button hidden + notice. */
  categoryBlocked: boolean;
  /** [카테고리 선택하기] in that notice — the parent opens the picker (D21 ②). */
  onPickCategory: () => void;
  /** FEATURE_2610_36 / D12 · D14: the option picker of this listing allows one option only (`isCoupangOneOption`). */
  oneOption: boolean;
  /** FEATURE_2612_03: the master's stock mode; null while the master is loading (the stock item is disabled). */
  stockMode: MasterStockMode | null;
  /** FEATURE_2612_17 / D12: the master is stopped — the stock window hides its top button. */
  saleStopped: boolean;
}

interface MenuItem {
  key: string;
  label: string;
  onClick?: () => void;
  /** 있으면 새 탭 링크로 연다(onClick 무시). */
  href?: string;
  /** FEATURE_2611_27 / D35: when set, the item cannot be clicked and this text shows under its label. */
  disabledReason?: string;
}

interface MenuGroup {
  label: string;
  items: MenuItem[];
}

/**
 * [쿠팡에서 보기] = WING 의 판매자 상품 화면. `platformProductId` 는 쿠팡 sellerProductId 다
 * (구매자용 상품 페이지 id 가 아니다 — 그 값은 저장하지 않는다).
 * ⚠️ 주소 형식은 실계정으로 확인하지 않았다 — 틀리면 이 함수 한 곳만 고친다.
 */
const coupangWingUrl = (sellerProductId: string) =>
  `https://wing.coupang.com/tenants/seller-web/vendor-inventory/modify?vendorInventoryId=${encodeURIComponent(
    sellerProductId,
  )}`;

type Busy =
  | 'register'
  | 'fetch'
  | 'regenerate'
  | 'update'
  | 'category-source'
  | 'apply-names'
  | 'unlink'
  | 'delete-cell'
  | 'master-values'
  | null;

// FEATURE_2611_27 / D20 · R15: menu labels and confirm text per group (same text as mobile).
const MASTER_VALUES_LABEL: Record<ListingMarketValueGroup, string> = {
  ATTRIBUTES: '마스터 값으로 바꾸기: 속성·고시',
  TAGS: '마스터 값으로 바꾸기: 검색어',
  SHIPPING: '마스터 값으로 바꾸기: 배송',
};

const MASTER_VALUES_MESSAGE: Record<ListingMarketValueGroup, string> = {
  ATTRIBUTES:
    '이 채널의 속성·고시를 마켓에서 가져온 값 대신 마스터 값으로 바꿉니다. 마켓에서 가져온 속성·고시 값은 지워집니다.',
  TAGS: '이 채널의 검색어를 마켓에서 가져온 값 대신 마스터 검색어로 바꿉니다. 마켓에서 가져온 검색어는 지워집니다.',
  SHIPPING:
    '이 채널의 배송 설정을 마켓에서 가져온 값 대신 마스터 · 계정 기본값으로 바꿉니다. 이 채널에 넣어 둔 배송 값은 모두 지워지고, 출고지·반품지는 계정 기본값으로 돌아갑니다.',
};

/**
 * Actions of one listing (cell) row = **one primary button + ⋯ menu**.
 * File: src/app/dashboard/master-products/[id]/components/CellActions.tsx
 *
 * - Primary: unsent (DRAFT) = Coupang · 11st · ESM · LotteON [마켓에 올리기] (option picker confirm, 2609_77/D43 ·
 *   FEATURE_2610_13 / D9 ③ · FEATURE_2610_26 / D2 · FEATURE_2610_24) · other platforms [마켓 등록] · unsynced changes (`needsMarketSync`) = [수정 요청] · otherwise none. An unsent
 *   row whose category the server could not resolve (`categoryBlocked`) shows no primary button — the
 *   category notice + [카테고리 선택하기] take its place (FEATURE_2610_11 / D24).
 * - ⋯ menu: 「편집」 (field values · detail · price · stock · option names · shipping · options to upload) /
 *   「동기화」 (update request · approval refresh · regenerate) / 「연결」 ([쿠팡에서 보기] · back to the
 *   master category) / red [마스터 연결 해제] · [채널 삭제] under a divider.
 * - Result notices (success · failure · approval result) show as one line under the row (`basis-full`) —
 *   the parent row must be flex-wrap.
 *
 * Market calls are async (they return at once) — approval is checked later with [승인 새로고침].
 * [수정 요청](109): force re-push of a registered cell's (not DRAFT) current values → re-review (SUBMITTED). Coupang opens `CoupangUpdateRequestModal` (FEATURE_2611_25 / D12)
 * ⚠️ Behaviour (handlers · confirms · modals) is the same as in the button-row days — only the placement
 *    and grouping changed.
 */
export function CellActions({
  masterId,
  listing,
  options,
  onReload,
  onNameSaved,
  accountId,
  platform,
  channelLabel,
  shippingOverride,
  shippingReady,
  shippingUseCase,
  onShippingSaved,
  usesOwnCategory,
  usesMarketAttributes,
  usesMarketTags,
  usesMarketShipping,
  channelCategoryLabel,
  masterCategoryName,
  cells,
  onCellRemoved,
  needsMarketSync,
  categoryBlocked,
  onPickCategory,
  oneOption,
  stockMode,
  saleStopped,
}: CellActionsProps) {
  const router = useRouter();
  const useCase = useMemo(
    () => new ListingRegistrationUseCase(new ListingRegistrationRepositoryImpl()),
    [],
  );

  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState('');
  const [statusResult, setStatusResult] = useState<ListingStatusResponse | null>(null);
  // [수정 요청] success notice (109). Cleared whenever another action starts.
  const [pushedBanner, setPushedBanner] = useState('');
  const [showFieldValues, setShowFieldValues] = useState(false);
  const [showShipping, setShowShipping] = useState(false);
  const [showStock, setShowStock] = useState(false);
  const [showPrice, setShowPrice] = useState(false);
  const [showOptionName, setShowOptionName] = useState(false);
  const [showCategorySource, setShowCategorySource] = useState(false);
  // FEATURE_2611_27 / D20: the group whose [마스터 값으로 바꾸기] confirm is open.
  const [masterValuesTarget, setMasterValuesTarget] = useState<ListingMarketValueGroup | null>(null);
  // 2609_77/D43·D57: the [마켓에 올리기] confirm (upload) and [⋯ > 올릴 옵션 고르기] (select) are the same window.
  const [showUpload, setShowUpload] = useState(false);
  const [showOptionPicker, setShowOptionPicker] = useState(false);
  // 2609_74/D15: 「마스터 옵션명 반영」 확인창.
  const [showApplyNames, setShowApplyNames] = useState(false);
  // 2609_77/S10: [수정 요청] 확인창(공용 ConfirmDialog — 예전엔 브라우저 기본 확인창이었다).
  const [showUpdateConfirm, setShowUpdateConfirm] = useState(false);
  // FEATURE_2611_25 / D12: Coupang [수정 요청] = item comparison window instead of the confirm.
  const [showCoupangUpdate, setShowCoupangUpdate] = useState(false);
  // 2609_63: boolean 이 아니라 **대상 셀**을 담는다 — 한 계정에 셀이 여럿일 수 있어(D10-1)
  // "열려 있다"만으로는 어느 셀을 떼는지 알 수 없다.
  const [unlinkTarget, setUnlinkTarget] = useState<CellRef | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CellRef | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  // 바깥 클릭·Esc 로 메뉴를 닫는다. 닫혀 있을 때는 리스너를 걸지 않는다.
  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const optionName = (id: number) => options.find((o) => o.id === id)?.name ?? `옵션 #${id}`;

  const run = async (kind: Exclude<Busy, null>, fn: () => Promise<void>) => {
    setBusy(kind);
    setError('');
    setPushedBanner('');
    try {
      await fn();
    } catch (e: unknown) {
      // 2609_74/D7: 서버·쿠팡이 준 사유를 그대로 보여준다(필수 고시 누락·배송설정 미완료 등).
      setError(extractErrorMessage(e, '요청에 실패했습니다.'));
    } finally {
      setBusy(null);
    }
  };

  const handleRegister = () =>
    run('register', async () => {
      await useCase.register(listing.id);
      onReload();
    });

  // Forced re-push of an already-registered cell (109). 확인은 공용 확인창이 먼저 받는다(2609_77/S10).
  const handleUpdateRequest = async () => {
    setBusy('update');
    setError('');
    setPushedBanner('');
    try {
      await useCase.updateRequest(listing.id); // response unused: the reload is the source of truth
      setShowUpdateConfirm(false);
      setPushedBanner('승인 대기중으로 전환됨');
      setStatusResult(null); // the previous fetch-status result is stale now
      onReload();
    } catch (e) {
      setShowUpdateConfirm(false);
      const msg = axios.isAxiosError(e) ? e.response?.data?.message : undefined;
      setError(msg ?? '수정 요청에 실패했습니다.');
    } finally {
      setBusy(null);
    }
  };

  // FEATURE_2611_25 / D12: Coupang → comparison window · other markets → the existing confirm.
  const openUpdateRequest = () => (platform === 'COUPANG' ? setShowCoupangUpdate(true) : setShowUpdateConfirm(true));

  // Same three effects as the handleUpdateRequest success branch.
  const handleCoupangUpdateDone = () => {
    setShowCoupangUpdate(false);
    setPushedBanner('승인 대기중으로 전환됨');
    setStatusResult(null); // the previous fetch-status result is stale now
    onReload();
  };

  // 채널 카테고리 → 마스터 카테고리(2609_45/D13). handleUpdateRequest 와 같은 이유로 run() 을 타지
  // 않는다: 백엔드가 내려주는 사유(이미 마스터를 따름 / 미지원 등)를 그대로 보여줘야 한다.
  const handleCategorySource = async () => {
    setBusy('category-source');
    setError('');
    setPushedBanner('');
    try {
      await useCase.setCategorySource(listing.id, true);
      setShowCategorySource(false);
      setPushedBanner('마스터 카테고리로 변경했습니다. 다음 수정 요청 때 마켓에 반영됩니다.');
      onReload();
    } catch (e) {
      const msg = axios.isAxiosError(e) ? e.response?.data?.message : undefined;
      setShowCategorySource(false);
      setError(msg ?? '마스터 카테고리로 변경하지 못했습니다.');
    } finally {
      setBusy(null);
    }
  };

  // FEATURE_2611_27 / D20: same shape as handleCategorySource — the server reason is shown as is.
  const handleUseMasterValues = async (group: ListingMarketValueGroup) => {
    setBusy('master-values');
    setError('');
    setPushedBanner('');
    try {
      await useCase.useMasterValues(listing.id, group);
      setMasterValuesTarget(null);
      setPushedBanner('마스터 값으로 바꿨습니다. 다음 수정 요청 때 마켓에 반영됩니다.');
      onReload();
    } catch (e) {
      const msg = axios.isAxiosError(e) ? e.response?.data?.message : undefined;
      setMasterValuesTarget(null);
      setError(msg ?? '마스터 값으로 바꾸지 못했습니다.');
    } finally {
      setBusy(null);
    }
  };

  // 「마스터 옵션명 반영」(2609_74/D15): 이 채널의 옵션명을 마스터 옵션 이름으로 바꾼다.
  // 결과 문구를 직접 만들어야 해서 run() 을 타지 않는다.
  const handleApplyNames = async () => {
    setBusy('apply-names');
    setError('');
    setPushedBanner('');
    try {
      const res = await useCase.applyMasterOptionNamesToListing(listing.id);
      const skipped = res.skippedAwaitingId ?? [];
      const skippedText =
        skipped.length > 0
          ? `옵션 ID 를 받기 전인 옵션 ${skipped.length}개는 건너뛰었습니다(${skipped.join(', ')}).`
          : '';
      const changedText =
        res.updatedOptions > 0
          ? `${res.updatedOptions}개 옵션의 이름을 마스터 기준으로 바꿨습니다.`
          : skipped.length > 0
            ? ''
            : '바꿀 옵션명이 없습니다 — 이미 마스터와 같습니다.';
      setShowApplyNames(false);
      setPushedBanner([changedText, skippedText].filter((t) => t !== '').join(' '));
      onReload();
    } catch (e: unknown) {
      setShowApplyNames(false);
      setError(extractErrorMessage(e, '마스터 옵션명을 반영하지 못했습니다.'));
    } finally {
      setBusy(null);
    }
  };

  // 마스터 연결 해제(2609_63/D3). handleCategorySource 와 같은 이유로 run() 을 타지 않는다:
  // 백엔드 400 사유(이 마스터의 채널이 아닙니다 / 마켓에 등록되지 않은 채널…)를 그대로 보여줘야 한다.
  // 🔴 대상은 `listing.id`(첫 셀)가 아니라 버튼이 넘긴 `cell.productListingId` 다.
  // 성공 문구는 부모가 소유한다 — 다시 읽으면 이 액션 영역 자체가 사라져 여기 띄운 문구도 같이 사라진다.
  const handleUnlink = async (cell: CellRef) => {
    setBusy('unlink');
    setError('');
    setPushedBanner('');
    try {
      await useCase.unlinkChannel(masterId, cell.productListingId);
      setUnlinkTarget(null);
      onCellRemoved(
        '마스터 연결을 해제했습니다. 판매상품 목록의 「마스터 미연결만」에서 볼 수 있습니다.',
      );
    } catch (e) {
      const msg = axios.isAxiosError(e) ? e.response?.data?.message : undefined;
      setUnlinkTarget(null);
      setError(msg ?? '마스터 연결을 해제하지 못했습니다.');
    } finally {
      setBusy(null);
    }
  };

  // 미전송 채널 삭제(2609_63/D13). ⚠️ 해제와 합치지 않는다 — 확인창·문구·백엔드 경로가 다르다.
  const handleDeleteCell = async (cell: CellRef) => {
    setBusy('delete-cell');
    setError('');
    setPushedBanner('');
    try {
      await useCase.deleteDraftChannel(masterId, cell.productListingId);
      setDeleteTarget(null);
      onCellRemoved('채널을 삭제했습니다.');
    } catch (e) {
      const msg = axios.isAxiosError(e) ? e.response?.data?.message : undefined;
      setDeleteTarget(null);
      setError(msg ?? '채널을 삭제하지 못했습니다.');
    } finally {
      setBusy(null);
    }
  };

  const handleFetch = () =>
    run('fetch', async () => {
      const res = await useCase.fetchStatus(listing.id);
      setStatusResult(res);
      onReload();
    });

  const handleRegenerate = () =>
    run('regenerate', async () => {
      await useCase.regenerate(listing.id);
      onReload();
    });

  // The fetch-status result (when present) is fresher than the matrix value until the reload lands.
  const status: ListingStatus = statusResult?.status ?? listing.status;

  // This channel has a stored shipping override → mark the menu item.
  const hasShippingOverride = !!shippingOverride && Object.keys(shippingOverride).length > 0;

  // Guard the register action only (77). Strict false — undefined/null means "not judged" → allow.
  const shippingBlocked = shippingReady === false;

  // **One** primary button by state: unsent = Coupang, 11st, ESM and LotteON take [마켓에 올리기] (2609_77/D43 ·
  // FEATURE_2610_13 / D9 ③ · FEATURE_2610_26 / D2 · FEATURE_2610_24), other platforms [마켓 등록] · unsynced changes = [수정 요청] ·
  // otherwise none. Every other action is in ⋯.
  const primary: 'upload' | 'register' | 'update' | null =
    status === 'DRAFT'
      ? platform === 'COUPANG' || platform === 'ELEVENST' || platform === 'ESM' || platform === 'LOTTEON'
        ? 'upload'
        : 'register'
      : needsMarketSync
        ? 'update'
        : null;

  const menuGroups: MenuGroup[] = [
    {
      label: '편집',
      items: [
        { key: 'fields', label: '필드값 편집', onClick: () => setShowFieldValues(true) },
        {
          key: 'detail',
          label: '상세 편집',
          onClick: () => router.push(ROUTES.MASTER_PRODUCT_DETAIL_EDIT(masterId, listing.id)),
        },
        // 판매가·재고·옵션명은 등록 전에도 정해두는 값이라 DRAFT 를 포함한 모든 셀에서 노출한다
        // (2609_19 / 103/D3 / 2609_22/D23).
        { key: 'price', label: '가격 설정', onClick: () => setShowPrice(true) },
        {
          key: 'stock',
          label: '재고 설정',
          onClick: () => setShowStock(true),
          disabledReason: stockMode === null ? '마스터를 불러오는 중입니다' : undefined,
        },
        { key: 'option-name', label: '옵션명', onClick: () => setShowOptionName(true) },
        {
          key: 'shipping',
          label: `채널 배송 설정${hasShippingOverride ? ' ✓' : ''}`,
          onClick: () => setShowShipping(true),
        },
        // 2609_77/D57: switch options on and off after the upload. An unsent listing picks them in the [마켓에 올리기] confirm.
        ...(status !== 'DRAFT'
          ? [{ key: 'option-picker', label: '올릴 옵션 고르기', onClick: () => setShowOptionPicker(true) }]
          : []),
      ],
    },
    {
      label: '동기화',
      items: [
        ...(status !== 'DRAFT' && primary !== 'update'
          ? [{ key: 'update', label: '수정 요청', onClick: openUpdateRequest }]
          : []),
        // ⚠️ 반려는 막다른 길이 아니라 재확인이 가능해야 한다 → REJECTED 에도 노출.
        ...(status === 'SUBMITTED' || status === 'SELLING' || status === 'REJECTED'
          ? [{ key: 'fetch', label: '승인 새로고침', onClick: handleFetch }]
          : []),
        ...(status === 'SELLING'
          ? [{ key: 'regenerate', label: '재생성', onClick: handleRegenerate }]
          : []),
        // 2609_74/D15: 미전송 채널에도 보인다 — 옵션명은 등록 전에도 정해두는 값이다.
        { key: 'apply-names', label: '마스터 옵션명 반영', onClick: () => setShowApplyNames(true) },
      ],
    },
    {
      label: '연결',
      items: [
        ...cells
          .filter((c) => platform === 'COUPANG' && c.platformProductId)
          .map((c) => ({
            key: `market-${c.productListingId}`,
            label: '쿠팡에서 보기',
            href: coupangWingUrl(c.platformProductId!),
          })),
        // 채널이 자기 카테고리를 쓰는 셀에만(2609_45/D13). 마스터 → 채널 방향은 없다.
        ...(usesOwnCategory
          ? [
              {
                key: 'category-source',
                label: '마스터 카테고리로 변경',
                onClick: () => setShowCategorySource(true),
              },
            ]
          : []),
        // FEATURE_2611_27 / D20 · D35: one item per group that uses the market values.
        ...(usesMarketAttributes
          ? [
              {
                key: 'master-values-attributes',
                label: MASTER_VALUES_LABEL.ATTRIBUTES,
                onClick: () => setMasterValuesTarget('ATTRIBUTES'),
                disabledReason: usesOwnCategory
                  ? '[마스터 카테고리로 변경]을 쓰면 속성·고시도 함께 바뀝니다'
                  : undefined,
              },
            ]
          : []),
        ...(usesMarketTags
          ? [
              {
                key: 'master-values-tags',
                label: MASTER_VALUES_LABEL.TAGS,
                onClick: () => setMasterValuesTarget('TAGS'),
              },
            ]
          : []),
        ...(usesMarketShipping
          ? [
              {
                key: 'master-values-shipping',
                label: MASTER_VALUES_LABEL.SHIPPING,
                onClick: () => setMasterValuesTarget('SHIPPING'),
              },
            ]
          : []),
      ],
    },
  ];

  // 2609_63: 파괴적 조작은 구분선 아래 빨간색. 마켓 상품 ID 가 있으면 [마스터 연결 해제],
  // 없으면(미전송) [채널 삭제] — 한 셀에 둘이 동시에 보이는 일은 없다.
  const dangerItems: MenuItem[] = cells.map((c) =>
    c.platformProductId
      ? {
          key: `unlink-${c.productListingId}`,
          label: `마스터 연결 해제${cells.length > 1 ? ` · ${c.platformProductId}` : ''}`,
          onClick: () => setUnlinkTarget(c),
        }
      : {
          key: `delete-${c.productListingId}`,
          label: `채널 삭제${cells.length > 1 ? ' · 미전송' : ''}`,
          onClick: () => setDeleteTarget(c),
        },
  );

  const runMenuItem = (item: MenuItem) => {
    setMenuOpen(false);
    item.onClick?.();
  };

  const hasFeedback =
    categoryBlocked ||
    (status === 'DRAFT' && shippingBlocked) ||
    !!pushedBanner ||
    !!statusResult ||
    !!error;
  // Label source for the category notice. `categoryBlocked` is only ever true for Coupang · 11st · ESM · LotteON.
  const lookupPlatform = asLookupPlatform(platform);

  return (
    // `contents` = 액션 묶음과 알림 줄이 부모(판매상품 행)의 flex 흐름에 그대로 들어간다 —
    // 액션은 행 오른쪽 끝, 알림 줄은 `basis-full` 로 행 아래 한 줄을 차지한다.
    <div className="contents">
      <div className="flex shrink-0 items-center gap-1.5 max-md:flex-wrap">
        {primary === 'upload' && !categoryBlocked && (
          <button
            type="button"
            onClick={() => setShowUpload(true)}
            disabled={busy !== null || shippingBlocked}
            title={shippingBlocked ? SHIPPING_BLOCKED_REASON : undefined}
            className="flex items-center gap-1 rounded border border-blue-300 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
          >
            마켓에 올리기
          </button>
        )}
        {primary === 'register' && !categoryBlocked && (
          <button
            type="button"
            onClick={handleRegister}
            disabled={busy !== null || shippingBlocked}
            title={shippingBlocked ? SHIPPING_BLOCKED_REASON : undefined}
            className="flex items-center gap-1 rounded border border-blue-300 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
          >
            {busy === 'register' ? <Spinner size={12} label="요청 중..." /> : '마켓 등록'}
          </button>
        )}
        {primary === 'update' && (
          <button
            type="button"
            onClick={openUpdateRequest}
            disabled={busy !== null}
            className="flex items-center gap-1 rounded border border-amber-300 px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-50 disabled:opacity-50"
          >
            {busy === 'update' ? <Spinner size={12} label="요청 중..." /> : '수정 요청'}
          </button>
        )}

        <div ref={menuRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            disabled={busy !== null}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            aria-label="더 보기"
            className="flex h-7 w-7 items-center justify-center rounded border border-gray-300 text-gray-600 hover:bg-gray-100 disabled:opacity-50"
          >
            {busy !== null && busy !== primary ? <Spinner size={12} /> : <MoreHorizontal size={16} />}
          </button>
          {/* 드롭다운은 팝업이 아니다(백드롭·작성 중 확인 없음) → `ui/Modal` 대신 말풍선 층(z-30).
              바깥 클릭·Esc 로 닫는다(`AlertBell` 과 같은 규칙). */}
          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full z-30 mt-1 w-48 rounded-lg border border-gray-200 bg-white py-1 text-left shadow-lg"
            >
              {menuGroups
                .filter((g) => g.items.length > 0)
                .map((group) => (
                  <div key={group.label} className="py-1">
                    <p className="px-3 pb-0.5 text-[10px] font-semibold text-gray-400">
                      {group.label}
                    </p>
                    {group.items.map((item) =>
                      item.href ? (
                        <a
                          key={item.key}
                          role="menuitem"
                          href={item.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setMenuOpen(false)}
                          className="block px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-100"
                        >
                          {item.label} ↗
                        </a>
                      ) : (
                        <button
                          key={item.key}
                          type="button"
                          role="menuitem"
                          onClick={() => runMenuItem(item)}
                          disabled={item.disabledReason !== undefined}
                          className="block w-full px-3 py-1.5 text-left text-xs text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
                        >
                          {item.label}
                          {item.disabledReason && (
                            <span className="block text-[10px] text-gray-400">{item.disabledReason}</span>
                          )}
                        </button>
                      ),
                    )}
                  </div>
                ))}
              {dangerItems.length > 0 && (
                <div className="border-t border-gray-200 py-1">
                  {dangerItems.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      role="menuitem"
                      onClick={() => runMenuItem(item)}
                      className="block w-full px-3 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {hasFeedback && (
        <div className="basis-full space-y-1 pl-9">
          {/* FEATURE_2610_11 / D24·D26: the hidden upload button's place — above the shipping line. */}
          {categoryBlocked && lookupPlatform != null && (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] text-amber-700">{categoryBlockReason(lookupPlatform)}</p>
              <button
                type="button"
                onClick={onPickCategory}
                className="rounded border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-50 disabled:opacity-50"
              >
                카테고리 선택하기
              </button>
            </div>
          )}
          {/* disabled 버튼의 title 은 hover 가 안 뜨는 브라우저가 있어 보이는 안내 1줄을 함께 둔다. */}
          {status === 'DRAFT' && shippingBlocked && (
            <p className="text-[11px] text-gray-500">{SHIPPING_BLOCKED_REASON}</p>
          )}
          {pushedBanner && <p className="text-[11px] text-green-700">{pushedBanner}</p>}
          {statusResult && (
            <div className="flex flex-wrap items-center gap-1">
              {statusResult.status === 'SELLING' && (
                <span className="text-[11px] text-green-700">판매중으로 전환됨</span>
              )}
              {statusResult.options.map((o) => (
                <span
                  key={o.optionId}
                  className={`rounded px-1.5 py-0.5 text-[10px] ${
                    o.approvalStatus === 'APPROVED'
                      ? 'bg-green-100 text-green-700'
                      : 'bg-gray-100 text-gray-500'
                  }`}
                  title={o.platformOptionId ?? undefined}
                >
                  {optionName(o.optionId)}
                </span>
              ))}
            </div>
          )}
          {/* 2609_74/D21: 심사 사유는 저장하지 않는다 — [승인 새로고침]을 누른 직후에만 보인다. */}
          {statusResult?.reviewNoteState === 'FOUND' && (
            <p className="text-[11px] text-amber-700">심사 사유: {statusResult.reviewNote}</p>
          )}
          {statusResult?.reviewNoteState === 'NOT_FOUND' && (
            <p className="text-[11px] text-gray-500">사유 기록을 찾지 못했습니다</p>
          )}
          {statusResult?.reviewNoteState === 'FAILED' && (
            <p className="text-[11px] text-gray-500">사유를 불러오지 못했습니다</p>
          )}
          {error && <p className="text-[11px] text-red-600">{error}</p>}
        </div>
      )}

      {showFieldValues && (
        <ChannelFieldValuesModal
          listingId={listing.id}
          onSaved={() => onReload()}
          onClose={() => setShowFieldValues(false)}
        />
      )}

      {showShipping && (
        platform === 'ELEVENST' ? (
          // FEATURE_2610_13 / D104: an 11st listing edits only the 11st keys.
          <ElevenstChannelShippingModal
            listingId={listing.id}
            accountId={accountId}
            channelLabel={channelLabel}
            initialOverride={shippingOverride}
            shippingUseCase={shippingUseCase}
            listingUseCase={useCase}
            onSaved={onShippingSaved}
            onClose={() => setShowShipping(false)}
          />
        ) : platform === 'ESM' ? (
          // FEATURE_2610_26 / D36: an ESM listing edits only the six esm.* keys.
          <EsmChannelShippingModal
            listingId={listing.id}
            accountId={accountId}
            channelLabel={channelLabel}
            initialOverride={shippingOverride}
            shippingUseCase={shippingUseCase}
            listingUseCase={useCase}
            onSaved={onShippingSaved}
            onClose={() => setShowShipping(false)}
          />
        ) : platform === 'LOTTEON' ? (
          // FEATURE_2610_24 / D42: a LotteON listing edits only the three lotteon.* keys.
          <LotteonChannelShippingModal
            listingId={listing.id}
            accountId={accountId}
            channelLabel={channelLabel}
            initialOverride={shippingOverride}
            shippingUseCase={shippingUseCase}
            listingUseCase={useCase}
            onSaved={onShippingSaved}
            onClose={() => setShowShipping(false)}
          />
        ) : (
          <ChannelShippingOverrideModal
            listingId={listing.id}
            accountId={accountId}
            platform={platform}
            channelLabel={channelLabel}
            initialOverride={shippingOverride}
            shippingUseCase={shippingUseCase}
            listingUseCase={useCase}
            onSaved={onShippingSaved}
            onClose={() => setShowShipping(false)}
          />
        )
      )}

      {showStock && (
        <ChannelStockModal
          listingId={listing.id}
          masterId={masterId}
          stockMode={stockMode ?? 'ALWAYS_STOCKED'}
          masterSoldOut={masterSoldOutState(options) === 'SOLD_OUT'}
          saleStopped={saleStopped}
          channelLabel={channelLabel}
          onSaved={() => onReload()}
          onClose={() => setShowStock(false)}
        />
      )}

      {showPrice && (
        <ChannelPriceModal
          listingId={listing.id}
          channelLabel={channelLabel}
          platform={platform}
          onSaved={() => onReload()}
          onClose={() => setShowPrice(false)}
        />
      )}

      {showCoupangUpdate && (
        <CoupangUpdateRequestModal
          listingId={listing.id}
          onClose={() => setShowCoupangUpdate(false)}
          onDone={handleCoupangUpdateDone}
        />
      )}

      {/* 2609_77/S10: 쿠팡 반영이라 확인창을 둔다(D29). 문구는 브라우저 기본 확인창 시절 그대로. */}
      <ConfirmDialog
        isOpen={showUpdateConfirm}
        title="수정 요청"
        message="수정한 값을 마켓에 다시 보내고 재심사를 요청합니다. 계속하시겠습니까?"
        confirmText="수정 요청"
        onConfirm={handleUpdateRequest}
        onCancel={() => setShowUpdateConfirm(false)}
        isLoading={busy === 'update'}
      />

      {/* 되돌릴 수 있는 조작이고 파괴가 아니라 isDangerous 를 쓰지 않는다(2609_45/D13). */}
      <ConfirmDialog
        isOpen={showCategorySource}
        title="마스터 카테고리로 변경"
        message={
          <>
            이 채널의 카테고리를 마스터 카테고리로 바꿉니다.
            <br />
            <b>
              {channelCategoryLabel ?? '채널 카테고리'} → {masterCategoryName ?? '마스터 카테고리'}
            </b>
            <p>
              지금 마켓에 반영되지는 않습니다. 다음 [수정 요청] 때 함께 전송되며, 그때 마켓에서
              카테고리가 변경되고 재심사에 들어갑니다. 이 카테고리에 맞춰 넣어둔 필수 속성·고시 값은
              지워집니다.
            </p>
          </>
        }
        confirmText="변경"
        onConfirm={handleCategorySource}
        onCancel={() => setShowCategorySource(false)}
        isLoading={busy === 'category-source'}
      />

      {/* FEATURE_2611_27 / D20: same shape as the category confirm — no isDangerous. */}
      <ConfirmDialog
        isOpen={masterValuesTarget !== null}
        title="마스터 값으로 바꾸기"
        message={
          <>
            {masterValuesTarget && MASTER_VALUES_MESSAGE[masterValuesTarget]}
            <p>지금 마켓에 반영되지는 않습니다. 다음 [수정 요청] 때 함께 전송됩니다.</p>
          </>
        }
        confirmText="바꾸기"
        onConfirm={() => masterValuesTarget && handleUseMasterValues(masterValuesTarget)}
        onCancel={() => setMasterValuesTarget(null)}
        isLoading={busy === 'master-values'}
      />

      {/* 2609_74/D15: 되돌릴 수 있는 조작이라 isDangerous 를 쓰지 않는다(채널에서 옵션명을 다시 고치면 된다). */}
      <ConfirmDialog
        isOpen={showApplyNames}
        title="마스터 옵션명 반영"
        message={
          <>
            <b>{channelLabel}</b> 채널의 옵션명을 마스터 옵션 이름으로 바꿉니다.
            <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
              <li>이 채널에서 직접 정했거나 마켓에서 가져온 옵션명이 마스터 이름으로 바뀝니다.</li>
              <li>마켓에 올렸지만 옵션 ID 를 아직 받지 못한 옵션은 건너뜁니다(판매상품이 승인반려 상태면 바꿉니다 — 마지막 [승인 새로고침] 결과 기준).</li>
              <li>
                지금 마켓에 반영되지는 않습니다. 마켓에 올라간 옵션의 이름이 바뀌면 「변경 미반영」이
                표시되고, [수정 요청]을 눌러야 전송됩니다.
              </li>
            </ul>
          </>
        }
        confirmText="반영"
        onConfirm={handleApplyNames}
        onCancel={() => setShowApplyNames(false)}
        isLoading={busy === 'apply-names'}
      />

      {/* 2609_63/D10: 문구는 결과를 그대로 말한다. 지우는 게 아니므로 "삭제"·"편입 취소"로 쓰지 않는다.
          ⚠️ 「마스터 미연결만」은 실제 화면 라벨이다(ProductListingSearchCard) — 바꿔 쓰지 말 것. */}
      <ConfirmDialog
        isOpen={unlinkTarget !== null}
        title="마스터 연결 해제"
        message={
          <>
            <b>{channelLabel}</b> 채널
            {unlinkTarget?.platformProductId ? ` (상품 ID ${unlinkTarget.platformProductId})` : ''}을
            이 마스터에서 떼어냅니다.
            <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
              <li>마켓에는 아무것도 전송하지 않습니다 — 상품은 그대로 팔립니다.</li>
              <li>주문·고객문의·정산 기록은 이 판매상품에 그대로 남습니다.</li>
              <li>해제하면 판매상품 목록의 「마스터 미연결만」에서 볼 수 있습니다.</li>
              <li>
                올바른 마스터에서 [마켓 상품 추가하기] 에 같은 상품 ID 를 넣으면 이 판매상품이 그대로
                다시 붙습니다.
              </li>
            </ul>
          </>
        }
        confirmText="연결 해제"
        isDangerous
        isLoading={busy === 'unlink'}
        onConfirm={() => unlinkTarget && handleUnlink(unlinkTarget)}
        onCancel={() => setUnlinkTarget(null)}
      />

      {/* 지워지는 것은 **이 채널 줄**뿐이다 — 마스터의 옵션·구성상품은 그대로다(2609_63/D13). */}
      <ConfirmDialog
        isOpen={deleteTarget !== null}
        title="채널 삭제"
        message={
          <>
            <b>{channelLabel}</b> 채널 1줄을 지웁니다. 아직 마켓에 보낸 적이 없는 채널입니다.
            <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
              <li>이 채널의 옵션·구성·자동 생성된 썸네일·상세가 함께 지워집니다.</li>
              <li>마켓에는 아무것도 전송하지 않습니다.</li>
              <li>되돌릴 수 없습니다 — 다시 만들려면 [채널 추가] 를 쓰세요.</li>
            </ul>
          </>
        }
        confirmText="삭제"
        isDangerous
        isLoading={busy === 'delete-cell'}
        onConfirm={() => deleteTarget && handleDeleteCell(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
      />

      {showUpload && (
        <ListingOptionPickerDialog
          mode="upload"
          listingId={listing.id}
          channelLabel={channelLabel}
          oneOption={oneOption}
          displayName={listing.name}
          onNameSaved={onNameSaved}
          onClose={() => setShowUpload(false)}
          onDone={() => {
            setShowUpload(false);
            onReload();
          }}
        />
      )}

      {showOptionPicker && (
        <ListingOptionPickerDialog
          mode="select"
          listingId={listing.id}
          channelLabel={channelLabel}
          oneOption={oneOption}
          onClose={() => setShowOptionPicker(false)}
          onDone={() => {
            setShowOptionPicker(false);
            onReload();
          }}
        />
      )}

      {showOptionName && (
        <ChannelOptionNameModal
          listingId={listing.id}
          channelLabel={channelLabel}
          onSaved={() => onReload()}
          onClose={() => setShowOptionName(false)}
        />
      )}
    </div>
  );
}
