'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Spinner } from '@/presentation/components/Spinner';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { TagChipsInput } from '@/presentation/components/TagChipsInput';
import { ConfirmDialog } from '@/presentation/components/ui/ConfirmDialog';
import { getImageUrl } from '@/infrastructure/utils/imageUrl';
import { isEnterKey } from '@/infrastructure/utils/isEnterKey';
import { EMPTY_SHIPPING_OVERRIDE, type ShippingOverride } from '@/domain/entities/ShippingEntity';
import { tierError, type ElevenstShippingMap } from '@/domain/entities/ElevenstShipping';
import { elevenstOwnNotices } from '@/domain/entities/ElevenstNotice';
import { esmOwnNotices } from '@/domain/entities/EsmNotice';
import { lotteonOwnNotices } from '@/domain/entities/LotteonNotice';
import {
  NOTICE_TEXT_FIELDS,
  NOTICE_TEXT_KEYS,
  NOTICE_TEXT_TOO_LONG_MESSAGE,
  noticeTextTooLong,
} from '@/domain/entities/ElevenstNoticeText';
import {
  ALL_SHIPPING_TAB,
  MasterShippingTabs,
  masterShippingMapOf,
  shippingPlatformsOf,
  type MasterShippingTab,
} from '../../[id]/components/MasterShippingTabs';
import type { MasterProductUseCase } from '@/application/usecases/MasterProductUseCase';
import type { GetProductsUseCase } from '@/application/usecases/GetProductsUseCase';
import type { CarrierRateUseCase } from '@/application/usecases/CarrierRateUseCase';
import type { PackageUseCase } from '@/application/usecases/PackageUseCase';
import type { ThumbnailTemplateUseCase } from '@/application/usecases/ThumbnailTemplateUseCase';
import type { DetailContentUseCase } from '@/application/usecases/DetailContentUseCase';
import type { ProductImageUseCase } from '@/application/usecases/ProductImageUseCase';
import type { CategoryUseCase } from '@/application/usecases/CategoryUseCase';
import type { Category } from '@/domain/entities/CategoryEntity';
import type {
  MasterOptionRequest,
  MasterComponent,
  MasterProductByComponents,
  MasterPlatformCategoryRequest,
  CategoryAttribute,
  CategoryNotice,
} from '@/domain/entities/MasterProductEntity';
import type { CategoryMapping } from '@/domain/entities/CategoryMappingEntity';
import { purchasePlaceNames, type Product } from '@/domain/entities/Product';
import type { CarrierRate } from '@/domain/entities/CarrierRateEntity';
import type { Package } from '@/domain/entities/PackageEntity';
import { BUILTIN_FIELD_KEYS, type TemplateField } from '@/domain/entities/ThumbnailEntity';
import { CategoryTreeColumns } from '@/presentation/components/CategoryTreeColumns';
import { ROUTES } from '@/config/routes';
import { MasterOptionEditor } from '../../components/MasterOptionEditor';
import { ProductRelationPanel } from '../../components/ProductRelationPanel';
import {
  MasterImagePool,
  type ImageField,
  type ImageFieldFilter,
  type MasterImageBuffer,
} from '../../components/MasterImagePool';
import { deriveMasterImageFields } from '../../components/masterImageFields';
import { commitMasterImageBuffer } from '../../components/masterImageCommit';
import { DetailImageGroupUseCase } from '@/application/usecases/DetailImageGroupUseCase';
import { DetailImageGroupRepositoryImpl } from '@/infrastructure/repositories/DetailImageGroupRepositoryImpl';
import { GetProductDetailUseCase } from '@/application/usecases/GetProductDetailUseCase';
import { ProductRepositoryImpl } from '@/infrastructure/repositories/ProductRepositoryImpl';
import { MetaPlatformTabs } from '../../[id]/components/MetaPlatformTabs';
import {
  CategoryMetaCreateFields,
  EMPTY_META_VALUE,
  type CategoryMetaCreateValue,
} from '../../[id]/components/CategoryMetaCreateFields';
import {
  computeMissingRequired,
  noticesToSubmit,
  submitNoticeGroup,
} from '../../[id]/components/categoryMetaValidation';
import { Input } from '@/presentation/components/ui/Input';
import { Card } from '@/presentation/components/ui/Card';
import { DataCard, DataCardSwitch } from '@/presentation/components/DataCard';
import { NameText } from '@/presentation/components/NameText';
import { useShowCards } from '@/presentation/hooks/useShowCards';
import { Modal } from '@/presentation/components/ui/Modal';
import { Button } from '@/presentation/components/ui/Button';
import { ListingRegistrationUseCase } from '@/application/usecases/ListingRegistrationUseCase';
import { ListingRegistrationRepositoryImpl } from '@/infrastructure/repositories/ListingRegistrationRepositoryImpl';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import { CategoryMappingUseCase } from '@/application/usecases/CategoryMappingUseCase';
import { CategoryMappingRepositoryImpl } from '@/infrastructure/repositories/CategoryMappingRepositoryImpl';
import { CategoryLookupUseCase } from '@/application/usecases/CategoryLookupUseCase';
import { CategoryLookupRepositoryImpl } from '@/infrastructure/repositories/CategoryLookupRepositoryImpl';
import { MarketplaceAccountUseCase } from '@/application/usecases/MarketplaceAccountUseCase';
import { MarketplaceAccountRepositoryImpl } from '@/infrastructure/repositories/MarketplaceAccountRepositoryImpl';
import { MissingPlatformCategoryModal } from '../../components/MissingPlatformCategoryModal';
import { CategoryScopeDialog } from '../../components/CategoryScopeDialog';
import { PlatformCategoryRows } from '../../components/PlatformCategoryRows';
import { CategoryLookupPickerModal } from '@/app/dashboard/costs/category/components/CategoryLookupPickerModal';
import {
  activeLookupPlatformsOf,
  asLookupPlatform,
  missingPlatformsOf,
  platformCategoryRowsOf,
  pickerReferencesOf,
  promptPlatformsOf,
  standardCategoryPathOf,
  type LookupPlatform,
  type PlatformCategoryRow,
} from '../../components/platformCategory';
import {
  MARKET_ATTACH_FAIL_PREFIX,
  MARKET_NOT_ATTACHED_SUFFIX,
  MARKET_OPTION_RESET_MESSAGE,
  importOptionsOf,
  marketOptionsOf,
  type MarketSource,
} from './marketSource';

// Per-platform create-mode meta: user values + the loaded schema (for the submit gate).
type MetaEntry = { attributes: CategoryAttribute[]; notices: CategoryNotice[] } & CategoryMetaCreateValue;
const EMPTY_META_ENTRY: MetaEntry = { attributes: [], notices: [], ...EMPTY_META_VALUE };

const formatWon = (v: number | null | undefined) =>
  v == null ? '—' : `${v.toLocaleString('ko-KR')}원`;

// Cap category name-search results (client filter over the full list) — bounds the render.
const CATEGORY_SEARCH_LIMIT = 50;

// Option-reset confirm text of a category change — the standard category and, since FEATURE_2610_12 / D52, the
// three platform category changes ([이 상품만 개별 지정] · [기준 카테고리 연결을 바꾸기] · [기준으로 되돌리기]).
const CATEGORY_RESET_MESSAGE = '카테고리를 변경할 경우 기존에 추가한 옵션을 제거됩니다. 계속하시겠습니까?';

type PickerSelection = { platformCategoryId: string; name: string; namePath: string };

interface MasterProductCreateFormProps {
  useCase: MasterProductUseCase;
  productsUseCase: GetProductsUseCase;
  carrierRateUseCase: CarrierRateUseCase;
  packageUseCase: PackageUseCase;
  thumbnailTemplateUseCase: ThumbnailTemplateUseCase;
  detailUseCase: DetailContentUseCase;
  productImageUseCase: ProductImageUseCase;
  // Create-mode standard-category step: miller-columns tree drilldown (browseTree).
  categoryUseCase: CategoryUseCase;
  /** 생성 성공 시 호출 — 새 마스터 id 를 넘긴다. 다음 화면(알림 + 상세 `?overview=1`)은 호출부가 정한다. */
  onCreated: (masterId: number) => void;
  /** 폼을 떠날 때(취소). 호출부가 목록으로 보낸다. */
  onCancel: () => void;
  /** 후속 저장 일부가 실패해 "생성은 됐지만 미완" 인 경우. 상세로 직행시킨다. */
  onCreatedWithWarning: (masterId: number, warning: string) => void;
  /**
   * 처음부터 구성상품으로 골라 둘 물품 id 목록(2609_77/D44 물품 등록 완료 창 · 2609_78/D49 마스터 바구니).
   * 골라 두기만 한다 — [설정 적용]은 사용자가 누른다(같은 조합 중복 확인이 거기 있다).
   * 🔴 호출부가 memo 한 배열을 넘긴다(아래 후보 로드 effect 의 의존성이다).
   */
  initialProductIds?: number[];
  /** [상품 관계 한눈에 보기]가 켜졌는지(2609_78 / UX D50·D52). 켜지면 폼 왼쪽에 물품 패널을 그린다. */
  overviewOpen?: boolean;
  /**
   * 2609_79 / UX D70·D71·D77: the starting product of [새 마스터로] on the 「마켓 상품으로 등록」 page. When set, the
   * name · category · options · required attributes/notices are filled with market values (photos excluded), option
   * add · delete · rename are blocked, and the listing is attached after saving.
   * 🔴 Read as the initial value only — the caller draws this form after the lookup ends.
   */
  market?: MarketSource;
  /**
   * FEATURE_2610_35 / D14: called with `hasInput` (name not blank or any component picked) on mount and whenever it
   * changes — the page's [마켓 상품으로 등록] asks before leaving while it is true.
   */
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * 판매상품 마스터 **생성 전용** 마법사 폼 (83B).
 * File: src/app/dashboard/master-products/new/components/MasterProductCreateForm.tsx
 *
 * ⚠️ **수정은 이 폼이 하지 않는다** — 이름·구성상품·카테고리·필수속성·필드값·태그·기본 택배/상자·
 * 옵션·이미지·배송 설정 전부 **마스터 상세 페이지의 토글 섹션**에서 수정한다(편집 지점 단일화, 83A/83B).
 * 여기에 수정 분기를 다시 추가하지 말 것 — 같은 값을 두 곳에서 편집하게 된다.
 *
 * ⚠️ 2026-09-11: 모달에서 **페이지(`/dashboard/master-products/new`)로 옮겼다.** 폼이 1200줄이 넘어
 * 모달 안에서 스크롤로만 다루기 어려웠다. 폼 내용은 그대로이고 바깥 껍데기만 `PageContainer`/`Card` 다.
 * 모달로 되돌리지 말 것.
 *
 * 생성은 한 화면에서 끝난다(단일 마법사): create 로 마스터+옵션을 원자 생성한 뒤 카테고리 지정 →
 * 카테고리 메타 → 배송 설정 → 태그 → 이미지 풀 업로드·매핑을 순차 적용한다(각 단계 실패는 graceful
 * 배너, 롤백 없음 — 마스터는 이미 존재하므로 상세에서 이어서 채운다).
 *
 * ⚠️ 후속 단계가 실패하면 `onCreatedWithWarning` 으로 **상세 페이지에 직행**시켜 배너(`?notice=`)로 알린다 —
 * 무엇을 마저 채워야 하는지 알 수 있는 곳이 상세뿐이다. (완료 화면은 2609_78 / UX S3 에서 없어졌다.)
 */
export function MasterProductCreateForm({
  useCase,
  productsUseCase,
  carrierRateUseCase,
  packageUseCase,
  thumbnailTemplateUseCase,
  detailUseCase,
  productImageUseCase,
  categoryUseCase,
  onCreated,
  onCancel,
  onCreatedWithWarning,
  initialProductIds,
  overviewOpen = false,
  market,
  onDirtyChange,
}: MasterProductCreateFormProps) {
  // 이미지 그룹 카탈로그(공용 목록)는 이 모달이 직접 만든다 — 부모 props 계약을 넓히지 않는다.
  const groupUseCase = useMemo(
    () => new DetailImageGroupUseCase(new DetailImageGroupRepositoryImpl()),
    [],
  );
  // 2609_77/D44: 골라 둘 물품이 첫 1000개 목록 밖이면 단건으로 가져온다(부모 props 계약은 넓히지 않는다).
  const productDetailUseCase = useMemo(
    () => new GetProductDetailUseCase(new ProductRepositoryImpl()),
    [],
  );
  // 2609_79 / UX D70: 저장 뒤 판매상품 붙이기(기존 마스터에 붙이기와 같은 처리).
  const listingUseCase = useMemo(
    () => new ListingRegistrationUseCase(new ListingRegistrationRepositoryImpl()),
    [],
  );
  // FEATURE_2610_11 / D8: the missing-platform popup after [설정적용] (the parent props contract stays as is).
  const mappingUseCase = useMemo(
    () => new CategoryMappingUseCase(new CategoryMappingRepositoryImpl()),
    [],
  );
  const lookupUseCase = useMemo(
    () => new CategoryLookupUseCase(new CategoryLookupRepositoryImpl()),
    [],
  );
  const marketplaceUseCase = useMemo(
    () => new MarketplaceAccountUseCase(new MarketplaceAccountRepositoryImpl()),
    [],
  );
  // The popup and its lookups are `/api/admin/**` → ADMIN only (D12).
  const user = useAuthStore((state) => state.user);
  const isAdmin = user?.role === 'ADMIN';
  const showCards = useShowCards();
  // 2609_79 / UX D71: 마켓 모드의 옵션 원형(이름 = 마켓 옵션명, 구성 수량 비움). 초기화도 이 값으로 돌아간다.
  const marketOptions = useMemo(() => (market ? marketOptionsOf(market.preview) : null), [market]);
  const [name, setName] = useState(
    market ? (market.preview.suggestedMasterName ?? market.preview.productName ?? '') : '',
  );
  const [selectedIds, setSelectedIds] = useState<number[]>([]);

  // As a modal it closed only with ✕; as a page it can also be left by browser back · the address bar · closing
  // the tab. So that a 1200-line form does not vanish silently, a browser warning is shown while there is input.
  const hasInput = name.trim() !== '' || selectedIds.length > 0;
  // [취소] 확인 — 작성 흔적이 없으면 묻지 않고 바로 나간다.
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  useEffect(() => {
    if (!hasInput) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [hasInput]);
  // FEATURE_2610_35 / D14: report the input state to the page (same shape as `ProductRegistrationForm`).
  useEffect(() => {
    onDirtyChange?.(hasInput);
  }, [hasInput, onDirtyChange]);

  // Create mode: options are entered in the wizard and created atomically with the master.
  const [options, setOptions] = useState<MasterOptionRequest[]>(() => marketOptions ?? []);
  // 옵션을 버려야 하는 순간(구성상품·카테고리 변경): 보통 = 전부 삭제, 마켓 모드 = 옵션은 남기고 원형으로 되돌림(수량 비움 · 옵션 속성 = 마켓 값).
  const discardOptions = useCallback(() => setOptions(marketOptions ?? []), [marketOptions]);
  // 버릴 입력이 있는가 — 마켓 모드의 옵션은 처음부터 있으므로 구성 수량이 들어간 옵션이 있을 때만 확인한다.
  const hasOptionInput = marketOptions
    ? options.some((opt) => opt.items.length > 0)
    : options.length > 0;
  // Confirm dialog (replaces window.confirm): the pending action runs on confirm.
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);
  // True while the option add/edit form is open → component selection is locked.
  const [optionFormOpen, setOptionFormOpen] = useState(false);

  // Create mode: a leaf standard category must be picked (miller-columns drilldown) before
  // save (assigned via setCategory right after create). Edit mode uses MasterCategoryPanel.
  // 2609_79 / UX D77: 마켓 카테고리를 역조회로 찾았으면 채우고 [설정적용]까지 끝난 상태로 연다.
  const marketCategoryId =
    market?.preview.categoryResolved && market.preview.suggestedCategoryId != null
      ? market.preview.suggestedCategoryId
      : null;
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | ''>(marketCategoryId ?? '');
  const [selectedCategoryName, setSelectedCategoryName] = useState(
    marketCategoryId != null ? (market?.preview.suggestedCategoryName ?? '') : '',
  );
  // FEATURE_2610_12 / D38 · D53: 「개별 지정」 picks per platform — held here, saved after create + setCategory.
  const [ownPicks, setOwnPicks] = useState<Partial<Record<LookupPlatform, MasterPlatformCategoryRequest>>>({});
  // Mapping rows of the locked category for the platform lines (D50). Tagged with the category id so a line
  // never shows another category's rows while a re-read is in flight. null = not loaded / failed / not ADMIN.
  const [createMappings, setCreateMappings] = useState<{
    categoryId: number;
    mappings: CategoryMapping[];
  } | null>(null);
  // Bumped after a mapping save on this screen (popup · [기준 카테고리 연결을 바꾸기]) → the lines re-read.
  const [createMappingsVersion, setCreateMappingsVersion] = useState(0);
  // [변경] → picker platform, then the pick waiting for 「적용 범위 선택」 (D51).
  const [pickerPlatform, setPickerPlatform] = useState<LookupPlatform | null>(null);
  // Full path of the locked standard category — the [변경] picker's reference line (null = not loaded).
  const [standardPath, setStandardPath] = useState<{ id: number; path: string } | null>(null);
  useEffect(() => {
    if (selectedCategoryId === '') return;
    const id = selectedCategoryId;
    let alive = true;
    void (async () => {
      const path = await standardCategoryPathOf(categoryUseCase, id, selectedCategoryName);
      if (alive) setStandardPath({ id, path });
    })();
    return () => {
      alive = false;
    };
  }, [selectedCategoryId, selectedCategoryName, categoryUseCase]);
  const [scopePick, setScopePick] = useState<{ platform: LookupPlatform; sel: PickerSelection } | null>(null);
  // Stable browse reference so CategoryTreeColumns' mount effect doesn't re-run every render.
  const browseTree = useCallback(
    (parentId?: number) => categoryUseCase.browseTree(parentId),
    [categoryUseCase],
  );

  // Form-level error banner (declared early so the category-search handlers below can use it).
  const [error, setError] = useState('');

  // Category name search → results list → expand the tree to the picked node (and auto-select
  // when it's a leaf). Full list is fetched once and cached; filtering is client-side.
  const [catSearchInput, setCatSearchInput] = useState('');
  // Each result carries its ancestor breadcrumb (e.g. "스낵/시리얼 > 스낵 > 기타스낵"), built
  // client-side from the cached full list — no extra API calls.
  const [catResults, setCatResults] = useState<{ cat: Category; path: string }[]>([]);
  const [catSearching, setCatSearching] = useState(false);
  const [catHasSearched, setCatHasSearched] = useState(false);
  const [catTotalMatches, setCatTotalMatches] = useState(0);
  const [catExpandChain, setCatExpandChain] = useState<number[] | null>(null);
  // Once applied, the category is frozen (search + tree hidden) until 수정 is pressed.
  const [categoryLocked, setCategoryLocked] = useState(marketCategoryId != null);
  const allCategoriesRef = useRef<Category[] | null>(null);

  const runCategorySearch = useCallback(
    async (query: string) => {
      setCatSearching(true);
      try {
        if (allCategoriesRef.current == null) {
          allCategoriesRef.current = await categoryUseCase.getCategories();
        }
        const all = allCategoriesRef.current;
        // Build the ancestor breadcrumb from the cached list (climb parentId via an id map).
        const byId = new Map(all.map((c) => [c.id, c]));
        const pathOf = (c: Category): string => {
          const names: string[] = [];
          let cur: Category | undefined = c;
          let guard = 0;
          while (cur && guard < 20) {
            names.unshift(cur.name);
            cur = cur.parentId != null ? byId.get(cur.parentId) : undefined;
            guard += 1;
          }
          return names.join(' > ');
        };
        const lower = query.trim().toLowerCase();
        const filtered = all.filter((c) => c.name.toLowerCase().includes(lower));
        setCatResults(filtered.slice(0, CATEGORY_SEARCH_LIMIT).map((c) => ({ cat: c, path: pathOf(c) })));
        setCatTotalMatches(filtered.length);
        setCatHasSearched(true);
      } catch (e) {
        setError(extractErrorMessage(e, '카테고리 검색에 실패했습니다.'));
        setCatResults([]);
        setCatTotalMatches(0);
      } finally {
        setCatSearching(false);
      }
    },
    [categoryUseCase],
  );

  const handleCategorySearch = (term?: string) => {
    const query = term ?? catSearchInput;
    if (!query.trim()) return;
    void runCategorySearch(query);
  };

  // Climb parentId to build the root→…→target ancestor id chain (drives the tree's expandTo).
  const buildCategoryChain = useCallback(
    async (cat: Category): Promise<number[]> => {
      const ids = [cat.id];
      let pid = cat.parentId ?? null;
      let guard = 0;
      while (pid != null && guard < 20) {
        ids.unshift(pid);
        const parent = await categoryUseCase.getCategoryById(pid);
        pid = parent.parentId ?? null;
        guard += 1;
      }
      return ids;
    },
    [categoryUseCase],
  );

  // Select a category; in create mode a change discards existing options (they are built for a
  // specific component+category context).
  const chooseCategory = useCallback(
    (id: number, name: string) => {
      const doSelect = () => {
        // FEATURE_2610_12 / D42 · D53: another standard category drops the 「개별 지정」 picks.
        if (selectedCategoryId !== id) setOwnPicks({});
        setSelectedCategoryId(id);
        setSelectedCategoryName(name);
      };
      if (selectedCategoryId !== id && hasOptionInput) {
        setConfirmDialog({
          message: market ? MARKET_OPTION_RESET_MESSAGE : CATEGORY_RESET_MESSAGE,
          onConfirm: () => {
            discardOptions();
            doSelect();
          },
        });
        return;
      }
      doSelect();
    },
    [selectedCategoryId, hasOptionInput, market, discardOptions],
  );

  // Freeze the picked category: clear the search UI and lock the section ([수정] to reopen).
  const lockCategory = () => {
    setCatSearchInput('');
    setCatResults([]);
    setCatHasSearched(false);
    setCatTotalMatches(0);
    setCategoryLocked(true);
  };

  // FEATURE_2610_11 / D1·D17 · 2610_12 / D35: 11st (always) and a switched-on Coupang that have neither a mapping
  // nor a row in `present` (the 「개별 지정」 picks kept for this category, D41). A failed lookup asks nothing
  // (empty list) — the category still locks.
  // `current` = every platform's state for this category, shown in the popup next to the missing rows.
  const findMissingPlatforms = useCallback(
    async (
      categoryId: number,
      categoryName: string,
      present: MasterPlatformCategoryRequest[],
    ): Promise<{ platforms: LookupPlatform[]; current: PlatformCategoryRow[]; path: string }> => {
      if (!isAdmin) return { platforms: [], current: [], path: categoryName };
      try {
        const [accounts, mappings, path] = await Promise.all([
          marketplaceUseCase.getAll(),
          mappingUseCase.getMappings(categoryId),
          standardCategoryPathOf(categoryUseCase, categoryId, categoryName),
        ]);
        const active = activeLookupPlatformsOf(accounts);
        return {
          platforms: missingPlatformsOf(promptPlatformsOf(active), [...mappings, ...present]),
          current: platformCategoryRowsOf(mappings, present, active),
          path,
        };
      } catch {
        return { platforms: [], current: [], path: categoryName };
      }
    },
    [isAdmin, marketplaceUseCase, mappingUseCase, categoryUseCase],
  );
  // Open missing-platform popup (null = closed). Closing it (pick or skip) locks the category (D8).
  const [missingPrompt, setMissingPrompt] = useState<{
    categoryId: number;
    categoryName: string;
    platforms: LookupPlatform[];
    current: PlatformCategoryRow[];
    path: string;
  } | null>(null);
  const [isCheckingCategory, setIsCheckingCategory] = useState(false);

  // [설정적용]: ask for missing platform categories first (D8), then lock.
  const applyCategory = async () => {
    if (selectedCategoryId === '') return;
    setIsCheckingCategory(true);
    const { platforms, current, path } = await findMissingPlatforms(
      Number(selectedCategoryId),
      selectedCategoryName,
      Object.values(ownPicks).filter((o): o is MasterPlatformCategoryRequest => o != null),
    );
    setIsCheckingCategory(false);
    if (platforms.length > 0) {
      setMissingPrompt({
        categoryId: Number(selectedCategoryId),
        categoryName: selectedCategoryName,
        platforms,
        current,
        path,
      });
      return;
    }
    lockCategory();
  };

  // Popup closed → keep its 「개별 지정」 picks (saved after create, D53), re-read the mappings it may have saved,
  // lock. After the market-mode check on open the category is already locked, so this re-lock changes nothing
  // there.
  const handleMissingClose = (picks: MasterPlatformCategoryRequest[]) => {
    setMissingPrompt(null);
    setOwnPicks((prev) => {
      const next = { ...prev };
      for (const pick of picks) {
        const platform = asLookupPlatform(pick.platform);
        if (platform) next[platform] = pick;
      }
      return next;
    });
    setCreateMappingsVersion((v) => v + 1);
    lockCategory();
  };

  // D18 (e): market mode opens with the category already locked → check once on open.
  useEffect(() => {
    if (marketCategoryId == null) return;
    let alive = true;
    void (async () => {
      const marketCategoryName = market?.preview.suggestedCategoryName ?? '';
      const { platforms, current, path } = await findMissingPlatforms(marketCategoryId, marketCategoryName, []);
      if (!alive || platforms.length === 0) return;
      setMissingPrompt({
        categoryId: marketCategoryId,
        categoryName: marketCategoryName,
        platforms,
        current,
        path,
      });
    })();
    return () => {
      alive = false;
    };
  }, [marketCategoryId, market, findMissingPlatforms]);

  // FEATURE_2610_12 / D52: a platform category change runs through the same option-reset confirm as a standard
  // category change (no options = no confirm).
  const runWithOptionReset = useCallback(
    (apply: () => void) => {
      if (!hasOptionInput) {
        apply();
        return;
      }
      setConfirmDialog({
        message: market ? MARKET_OPTION_RESET_MESSAGE : CATEGORY_RESET_MESSAGE,
        onConfirm: () => {
          discardOptions();
          apply();
        },
      });
    },
    [hasOptionInput, market, discardOptions],
  );

  // Unlock the category for editing; if options exist, confirm they will be discarded.
  const editCategory = () => {
    if (hasOptionInput) {
      setConfirmDialog({
        message: market
          ? MARKET_OPTION_RESET_MESSAGE
          : '카테고리를 수정할 경우 기존에 추가한 옵션을 제거됩니다. 계속하시겠습니까?',
        onConfirm: () => {
          discardOptions();
          setCategoryLocked(false);
        },
      });
      return;
    }
    setCategoryLocked(false);
  };

  // FEATURE_2610_12 / D50: the locked category's mapping rows feed the platform lines. ADMIN only
  // (`/api/admin/**`); a failure leaves the lines hidden.
  useEffect(() => {
    if (!categoryLocked || selectedCategoryId === '' || !isAdmin) return;
    const categoryId = Number(selectedCategoryId);
    let alive = true;
    void (async () => {
      try {
        const mappings = await mappingUseCase.getMappings(categoryId);
        if (alive) setCreateMappings({ categoryId, mappings });
      } catch {
        if (alive) setCreateMappings(null);
      }
    })();
    return () => {
      alive = false;
    };
  }, [categoryLocked, selectedCategoryId, isAdmin, mappingUseCase, createMappingsVersion]);

  const handlePlatformPicked = (platform: LookupPlatform, sel: PickerSelection) => {
    setPickerPlatform(null);
    setScopePick({ platform, sel });
  };

  // [이 상품만 개별 지정] (D51 · D52) — held until create, then saved after setCategory (D53).
  const handleOwnPick = () => {
    if (!scopePick) return;
    const { platform, sel } = scopePick;
    setScopePick(null);
    runWithOptionReset(() =>
      setOwnPicks((prev) => ({
        ...prev,
        [platform]: {
          platform,
          platformCategoryId: sel.platformCategoryId,
          platformCategoryName: sel.namePath || sel.name,
        },
      })),
    );
  };

  // [기준 카테고리 연결을 바꾸기] (D51 · D52) — the mapping is saved now (2610_11 D18 (g): it stays even if the
  // master is never saved).
  const saveBaseMapping = async (platform: LookupPlatform, sel: PickerSelection) => {
    if (selectedCategoryId === '') return;
    try {
      await mappingUseCase.upsertMapping(Number(selectedCategoryId), {
        platform,
        platformCategoryId: sel.platformCategoryId,
        platformCategoryName: sel.namePath || sel.name,
      });
      setCreateMappingsVersion((v) => v + 1);
    } catch (e) {
      setError(extractErrorMessage(e, '매핑 저장에 실패했습니다.'));
    }
  };
  const handleBasePick = () => {
    if (!scopePick) return;
    const { platform, sel } = scopePick;
    setScopePick(null);
    runWithOptionReset(() => void saveBaseMapping(platform, sel));
  };

  // [기준으로 되돌리기] (D52) — drop the held pick.
  const handleRevertOwn = (platform: LookupPlatform) => {
    runWithOptionReset(() =>
      setOwnPicks((prev) => {
        const next = { ...prev };
        delete next[platform];
        return next;
      }),
    );
  };

  // The 「개별 지정」 code of a meta tab / the option editor's platform (D45). null = read by the category id.
  const ownCodeOf = (platform: string): string | null => {
    const lookup = asLookupPlatform(platform);
    return lookup ? (ownPicks[lookup]?.platformCategoryId ?? null) : null;
  };

  // Re-expand the tree to the currently selected category (after browsing elsewhere).
  const revealSelectedCategory = useCallback(async () => {
    if (selectedCategoryId === '') return;
    try {
      const cat = await categoryUseCase.getCategoryById(Number(selectedCategoryId));
      setCatExpandChain(await buildCategoryChain(cat));
    } catch (e) {
      setError(extractErrorMessage(e, '카테고리를 여는 데 실패했습니다.'));
    }
  }, [selectedCategoryId, categoryUseCase, buildCategoryChain]);

  // Pick a search result: expand the tree to it; if it's a leaf, select it directly.
  const handleSelectCategoryResult = useCallback(
    async (cat: Category) => {
      try {
        setCatExpandChain(await buildCategoryChain(cat));
        const siblings = await browseTree(cat.parentId ?? undefined);
        if (siblings.find((n) => n.id === cat.id)?.leaf) {
          chooseCategory(cat.id, cat.name);
        }
      } catch (e) {
        setError(extractErrorMessage(e, '카테고리를 여는 데 실패했습니다.'));
      }
    },
    [buildCategoryChain, browseTree, chooseCategory],
  );

  // Create mode: per-platform category required-attributes/notices (58). Values + loaded
  // schema are buffered here; saved (COUPANG only) after create via setCategoryAttributes.
  // 2609_79 / UX D77: 마켓의 공통 속성·고시·품목군을 입력칸에 미리 채운다(사람이 확인·수정).
  const [metaByPlatform, setMetaByPlatform] = useState<Record<string, MetaEntry>>(() =>
    market
      ? {
          [market.platform]: {
            ...EMPTY_META_ENTRY,
            attrValues: { ...market.preview.commonAttributes },
            noticeValues: { ...market.preview.notices },
            noticeGroup: market.preview.noticeGroup,
          },
        }
      : {},
  );
  // 옵션 고시 노출·검증 범위 = 마스터가 전송할 품목군과 같은 값(submitNoticeGroup 단일 해석).
  const coupangMetaEntry = metaByPlatform['COUPANG'];
  const masterNoticeGroup = coupangMetaEntry
    ? submitNoticeGroup(
        coupangMetaEntry.notices,
        coupangMetaEntry.noticeValues,
        coupangMetaEntry.noticeGroup ?? null,
      )
    : null;
  const handleMetaChange = useCallback((platform: string, next: CategoryMetaCreateValue) => {
    setMetaByPlatform((prev) => ({ ...prev, [platform]: { ...(prev[platform] ?? EMPTY_META_ENTRY), ...next } }));
  }, []);
  const handleMetaSchemaLoad = useCallback(
    (platform: string, attributes: CategoryAttribute[], notices: CategoryNotice[]) => {
      setMetaByPlatform((prev) => ({
        ...prev,
        [platform]: { ...(prev[platform] ?? EMPTY_META_ENTRY), attributes, notices },
      }));
    },
    [],
  );

  // Image fields = cover photo (always first) + one group per thumbnail template + the whole detail image group
  // catalog (FEATURE_2610_33 D14) — the union every template a channel resolves to can use.
  const [imageFields, setImageFields] = useState<ImageField[]>([]);
  // Filter-only grouping (cover photo + per template); the render order is always `imageFields`.
  const [imageFieldFilters, setImageFieldFilters] = useState<ImageFieldFilter[]>([]);
  // Zones the default template requires (create-mode validation only — not the full union above).
  const [requiredZoneKeys, setRequiredZoneKeys] = useState<string[]>([]);

  // Default carrier/box for the price engine (options may override individually). 생성 시 **필수**
  // (83B): 값 없는 마스터가 생기지 않게 하고, 필수라 해제 경로가 없어 PATCH "null=유지" 계약과 정합.
  // 초기값은 아래 후보 로드 IIFE 에서 isDefault 항목으로 프리셀렉트한다.
  const [defaultDeliveryId, setDefaultDeliveryId] = useState<number | ''>('');
  const [defaultPackageId, setDefaultPackageId] = useState<number | ''>('');

  // Create mode only: pool uploads + field mappings buffered here (single source),
  // applied after create() (sequential upload → mapping).
  const [imageBuffer, setImageBuffer] = useState<MasterImageBuffer>({ files: [], assignments: {} });

  const [fields, setFields] = useState<TemplateField[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});

  // Master tag pool (backend 33). Not part of the create/update DTO, so it is saved
  // via a separate updateTags PATCH after the master exists.
  const [tags, setTags] = useState<string[]>([]);

  // 전 채널 공통 배송 설정(사용자 결정 2026-08-28). 마스터를 만든 뒤 상세로 들어가야만 지정할 수 있던
  // 값을 생성 단계로 끌어올린 것 — 저장 경로는 상세 패널과 같은 updateShippingOverride.
  const [shippingOverride, setShippingOverride] =
    useState<ShippingOverride>(EMPTY_SHIPPING_OVERRIDE);
  // FEATURE_2610_13 / D104: the 11st part of the same master map, and the 「통합」 / per-platform tab.
  const [elevenstShipping, setElevenstShipping] = useState<ElevenstShippingMap>({});
  const [shippingTab, setShippingTab] = useState<MasterShippingTab>(ALL_SHIPPING_TAB);
  // D98: platforms with a switched-on sales channel (tenant-wide, ADMIN only) — Coupang alone until it loads.
  const [activePlatforms, setActivePlatforms] = useState<LookupPlatform[]>([]);
  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    void (async () => {
      try {
        const accounts = await marketplaceUseCase.getAll();
        if (alive) setActivePlatforms(activeLookupPlatformsOf(accounts));
      } catch {
        // Unknown → the Coupang fields alone.
      }
    })();
    return () => {
      alive = false;
    };
  }, [isAdmin, marketplaceUseCase]);

  const [products, setProducts] = useState<Product[]>([]);
  const [carrierRates, setCarrierRates] = useState<CarrierRate[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [productFilter, setProductFilter] = useState('');
  // Search runs on 검색 버튼/Enter only — same flow as the category search. Results come from the server
  // (`GET /api/products?search=`), not from `products`: that list is only the newest 1000.
  const [productHasSearched, setProductHasSearched] = useState(false);
  const [productSearchHits, setProductSearchHits] = useState<Product[]>([]);
  const [productSearchTotal, setProductSearchTotal] = useState(0);
  const [productSearching, setProductSearching] = useState(false);
  const [productSearchError, setProductSearchError] = useState('');
  // Drops a late response of an earlier search.
  const productSearchSeq = useRef(0);
  // Once applied, the component set is frozen (search + add/remove disabled) until 수정 is pressed.
  // 2609_46: 잠긴 상태 = "이 조합으로 만들어도 된다는 확인이 끝났다" → 나머지 입력이 열린다.
  const [componentsLocked, setComponentsLocked] = useState(false);
  // 같은 조합으로 이미 있는 마스터. 비어 있지 않으면 잠그지 않고 차단한다.
  const [duplicateMasters, setDuplicateMasters] = useState<MasterProductByComponents[]>([]);
  // [설정 적용] per-action 스피너 + 조회 실패 안내(실패하면 잠그지 않는다).
  const [checkingComponents, setCheckingComponents] = useState(false);
  const [componentsError, setComponentsError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Component-product detail popup (data already loaded — no extra fetch).
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [prod, rates, boxes] = await Promise.all([
          productsUseCase.getProducts({ page: 0, size: 1000 }),
          carrierRateUseCase.getCarrierRates(),
          // 🔴 판매가 계산용 상자 후보 = 구매 상자만(PLAN 2609_40 D21). 재활용 상자는 비용 0 이라
          // 기본 상자로 뽑히면 원가 0 으로 판매가가 계산된다.
          packageUseCase.getPackages('PURCHASED'),
        ]);
        if (!alive) return;
        // 2609_77/D44 · 2609_78/D49: 완료 창·마스터 바구니에서 들어왔으면 그 물품들을 구성상품으로 골라 둔다.
        // 🔴 목록은 첫 1000개뿐이라 없는 물품이 있을 수 있다 → 없는 것만 단건 조회로 앞에 붙인다.
        let productList = prod.content;
        const wanted = initialProductIds ?? [];
        const missing = wanted.filter((id) => !productList.some((p) => p.id === id));
        if (missing.length > 0) {
          const fetched = await Promise.all(
            missing.map((id) => productDetailUseCase.getProduct(id).catch(() => null)),
          );
          if (!alive) return;
          // 못 가져온 물품은 골라 두지 않는다(나머지는 그대로 골라 둔다).
          productList = [...fetched.filter((p): p is Product => p != null), ...productList];
        }
        setProducts(productList);
        const preselected = wanted.filter((id) => productList.some((p) => p.id === id));
        if (preselected.length > 0) setSelectedIds(preselected);
        setCarrierRates(rates);
        setPackages(boxes);
        // 기본 택배/상자 프리셀렉트(83B): isDefault 항목이 있으면 초기 선택값. 없으면 미선택으로 두고
        // 사용자가 고르게 한다(임의로 첫 항목을 고르지 않는다). ⚠️ 별도 useEffect + setState 는
        // react-hooks/set-state-in-effect 위반이라 이 IIFE 안에서 세팅한다.
        setDefaultDeliveryId(rates.find((r) => r.isDefault)?.id ?? '');
        setDefaultPackageId(boxes.find((b) => b.isDefault)?.id ?? '');
      } catch {
        if (alive) setError('구성상품·택배/박스 후보를 불러오지 못했습니다.');
      }
      // Template fields are a secondary input — a load failure must not block the form.
      try {
        const templates = await thumbnailTemplateUseCase.list();
        // FEATURE_2610_13 / D74: the notice texts are listed on their own — never twice.
        const templateFields = templates.find((t) => t.isDefault)?.fields ?? [];
        if (alive) setFields(templateFields.filter((f) => !NOTICE_TEXT_KEYS.includes(f.key)));
      } catch {
        if (alive) setFields([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [
    productsUseCase,
    carrierRateUseCase,
    packageUseCase,
    thumbnailTemplateUseCase,
    initialProductIds,
    productDetailUseCase,
  ]);

  /**
   * [설정 적용] — 구성상품 조합을 확정한다 (2609_46).
   *
   * 마스터의 정체성은 구성상품 조합이므로, 잠그기 전에 같은 조합의 마스터가 이미 있는지 먼저 본다.
   * - 이미 있음 → **잠그지 않고 차단**한다. 새로 만드는 대신 그 마스터에 옵션을 추가해야 한다.
   * - 조회 실패 → 역시 **잠그지 않는다**(확인되지 않은 채로 나머지 입력을 열면 저장에서 400 을 맞는다).
   * - 없음 → 잠그고 나머지 폼 전체를 연다.
   */
  const applyComponents = async () => {
    if (selectedIds.length === 0) return;
    setComponentsError('');
    setDuplicateMasters([]);
    setCheckingComponents(true);
    try {
      const existing = await useCase.findByComponents(selectedIds);
      if (existing.length > 0) {
        setDuplicateMasters(existing);
        return;
      }
      setProductFilter('');
      productSearchSeq.current += 1;
      setProductHasSearched(false);
      setProductSearchHits([]);
      setComponentsLocked(true);
    } catch (e) {
      setComponentsError(
        extractErrorMessage(e, '같은 구성상품의 마스터가 있는지 확인하지 못했습니다. 다시 시도하세요.'),
      );
    } finally {
      setCheckingComponents(false);
    }
  };

  // Unlock components for editing; if options exist, confirm they will be discarded.
  // 잠금이 풀리면 나머지 폼은 다시 비활성 상태로 돌아간다(중복 확인이 무효가 되므로).
  const unlockComponents = useCallback(() => {
    setComponentsLocked(false);
    setDuplicateMasters([]);
    setComponentsError('');
  }, []);

  const editComponents = () => {
    if (hasOptionInput) {
      setConfirmDialog({
        message: market
          ? MARKET_OPTION_RESET_MESSAGE
          : '구성상품을 수정할 경우 기존에 추가한 옵션을 제거됩니다. 계속하시겠습니까?',
        onConfirm: () => {
          discardOptions();
          unlockComponents();
        },
      });
      return;
    }
    unlockComponents();
  };

  const toggleProduct = (id: number) => {
    // Locked while an option is being added/edited, or after the set has been applied (수정 to reopen).
    if (optionFormOpen || componentsLocked) return;
    const doToggle = () => {
      // 조합이 바뀌면 직전 중복 확인 결과는 더 이상 이 조합의 답이 아니다.
      setDuplicateMasters([]);
      setComponentsError('');
      setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };
    // Editing the component set invalidates existing options → confirm before dropping them.
    if (hasOptionInput) {
      setConfirmDialog({
        message: market
          ? MARKET_OPTION_RESET_MESSAGE
          : '구성상품을 변경할 경우 기존에 추가한 옵션을 제거됩니다. 계속하시겠습니까?',
        onConfirm: () => {
          discardOptions();
          doToggle();
        },
      });
      return;
    }
    doToggle();
  };

  // 2609_78: 한 번 연 물품 패널은 닫아도 마운트를 유지한다(`hidden`) — 패널 안 [새 물품 등록]에 쓰던 내용이
  // [상품 관계 한눈에 보기]를 끄는 것만으로 사라지지 않게(UX D32 — 저장 전 입력을 말없이 버리지 않는다).
  const [panelMounted, setPanelMounted] = useState(false);
  if (overviewOpen && !panelMounted) setPanelMounted(true);

  /**
   * 왼쪽 물품 패널의 [구성상품에 넣기] · [새 물품 등록] 저장 직후(2609_78 / UX D67).
   * 이미 [설정 적용]으로 잠겼으면 잠금을 풀고 넣는다(조합이 바뀌면 중복 확인을 다시 해야 한다).
   * 옵션이 있으면 가운데 [수정]·✕ 와 같은 「옵션 삭제 확인」을 거친다(UX S9 — 확인창 유지).
   */
  const addComponent = (product: Product) => {
    if (optionFormOpen || selectedIds.includes(product.id)) return;
    const doAdd = () => {
      // 첫 1000개 목록 밖의 물품(검색·새로 등록)도 가운데 목록·옵션 수량 행에 이름이 보이게 앞에 붙인다.
      setProducts((prev) => (prev.some((p) => p.id === product.id) ? prev : [product, ...prev]));
      unlockComponents();
      setSelectedIds((prev) => (prev.includes(product.id) ? prev : [...prev, product.id]));
    };
    if (hasOptionInput) {
      setConfirmDialog({
        message: market
          ? MARKET_OPTION_RESET_MESSAGE
          : '구성상품을 변경할 경우 기존에 추가한 옵션을 제거됩니다. 계속하시겠습니까?',
        onConfirm: () => {
          discardOptions();
          doAdd();
        },
      });
      return;
    }
    doAdd();
  };

  const PRODUCT_SEARCH_LIMIT = 50;

  const handleProductSearch = async (term?: string) => {
    const q = (term ?? productFilter).trim();
    if (!q) return;
    const seq = ++productSearchSeq.current;
    setProductHasSearched(true);
    setProductSearching(true);
    setProductSearchError('');
    try {
      // Fetch enough to still fill the list after the already-selected rows are dropped.
      const page = await productsUseCase.getProducts({
        page: 0,
        size: PRODUCT_SEARCH_LIMIT + selectedIds.length,
        search: q,
      });
      if (seq !== productSearchSeq.current) return;
      setProductSearchHits(page.content);
      setProductSearchTotal(page.totalElements);
    } catch (e) {
      if (seq !== productSearchSeq.current) return;
      setProductSearchHits([]);
      setProductSearchTotal(0);
      setProductSearchError(extractErrorMessage(e, '물품을 검색하지 못했습니다. 다시 시도하세요.'));
    } finally {
      if (seq === productSearchSeq.current) setProductSearching(false);
    }
  };

  // Search results = matches excluding already-selected items (they show in the list below).
  const searchMatches = useMemo(() => {
    const selected = new Set(selectedIds);
    return productSearchHits.filter((p) => !selected.has(p.id));
  }, [productSearchHits, selectedIds]);
  const searchResults = searchMatches.slice(0, PRODUCT_SEARCH_LIMIT);
  // Server total minus the selected rows that came back in this page.
  const searchMatchCount = productSearchTotal - (productSearchHits.length - searchMatches.length);

  // A search hit may be outside the preloaded list — add it there so the picked rows can show it.
  const pickSearchResult = (product: Product) => {
    setProducts((prev) => (prev.some((p) => p.id === product.id) ? prev : [product, ...prev]));
    toggleProduct(product.id);
  };

  // The picked component set as full product rows (thumbnail/name/brand/price).
  const selectedProducts = useMemo(
    () =>
      selectedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => p != null),
    [selectedIds, products],
  );

  const renderThumb = (p: Product) => {
    const src = getImageUrl(p.imageUrl, p.id);
    return src ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={p.productName} className="h-10 w-10 rounded border border-gray-200 object-cover" />
    ) : (
      <div className="flex h-10 w-10 items-center justify-center rounded border border-gray-200 bg-gray-100 text-[10px] text-gray-400">
        없음
      </div>
    );
  };

  // Master defaults feed the option editor's carrier/box prefill (SSOT = this form's state,
  // so changing a default here updates option prefill live).
  const masterDefaults = useMemo(
    () => ({
      deliveryId: defaultDeliveryId === '' ? undefined : Number(defaultDeliveryId),
      packageId: defaultPackageId === '' ? undefined : Number(defaultPackageId),
    }),
    [defaultDeliveryId, defaultPackageId],
  );

  // 2609_78/S4: 저장 차단 사유 = **필수 항목 전부**를 저장 순서대로 검사해 **첫 번째로 빠진 것 하나**.
  // 있으면 [저장] disabled + 버튼 옆 글자(2609_78 / UX S4).
  // 🔴 handleSubmit 도 이 값 하나로 막는다 — 검사 순서·문구를 두 곳에 두지 않는다.
  // 2609_46: 구성상품 확정이 첫 관문 — 확정 전에는 나머지 입력 자체가 비활성이다.
  const missingZoneKey = requiredZoneKeys.find(
    (zoneKey) =>
      (imageBuffer.assignments[zoneKey]?.length ?? 0) +
        (imageBuffer.productAssignments?.[zoneKey]?.length ?? 0) <
      1,
  );
  // 2609_78/S7: 구역 코드 대신 이미지 칸 제목과 같은 구역 이름(카탈로그 이름). 카탈로그에 없으면 코드.
  const missingZoneLabel =
    missingZoneKey == null
      ? null
      : (imageFields.find((f) => f.key === missingZoneKey)?.label ?? missingZoneKey);
  const coupangMetaForGate = metaByPlatform['COUPANG'];
  const saveBlockReason = !componentsLocked
    ? '구성상품을 먼저 선택하고 [설정 적용]을 누르세요.'
    : !name.trim()
      ? '이름을 입력하세요.'
      : selectedCategoryId === ''
        ? '세부 카테고리를 선택하세요.'
        : computeMissingRequired(
              coupangMetaForGate?.attributes ?? [],
              coupangMetaForGate?.attrValues ?? {},
              coupangMetaForGate?.notices ?? [],
              coupangMetaForGate?.noticeValues ?? {},
              false,
              coupangMetaForGate?.noticeGroup ?? null,
            )
          ? '필수 카테고리 속성을 입력하세요.'
          : options.length === 0
            ? '저장하려면 옵션을 1개 이상 추가하세요.'
            : options.some((opt) => !opt.name.trim())
              ? '옵션 이름을 입력하세요.'
              : options.some((opt) => opt.items.length === 0)
                ? '각 옵션에 구성상품 수량을 입력하세요.'
                : defaultDeliveryId === '' || defaultPackageId === ''
                  ? '기본 택배비와 기본 상자비를 선택하세요.'
                  : missingZoneLabel != null
                    ? `상세 이미지(${missingZoneLabel})를 1장 이상 넣어 주세요.`
                    : null;

  // BOM components → { id, name } for the reference-import picker (backend 40).
  // Empty (no components selected) → import button stays hidden (graceful degrade).
  const sourceProducts = useMemo(
    () =>
      selectedIds
        .map((id) => products.find((p) => p.id === id))
        .filter((p): p is Product => p != null)
        .map((p) => ({ id: p.id, name: p.productName })),
    [selectedIds, products],
  );

  // The option editor renders a quantity row per selected component.
  // ⚠️ netContent/netContentUnit 도 함께 실어 보낸다 — 옵션의 `개당 중량/용량` 을 물품에서
  // 도출하는 소스다(101). edit 모드는 백엔드 master.components 가 같은 필드를 채워 내려준다.
  const createComponents = useMemo<MasterComponent[]>(
    () =>
      selectedIds.map((id) => {
        const p = products.find((x) => x.id === id);
        return {
          productId: id,
          productName: p?.productName ?? `#${id}`,
          netContent: p?.netContent ?? null,
          netContentUnit: p?.netContentUnit ?? null,
        };
      }),
    [selectedIds, products],
  );

  // Image fields = cover photo + one group per thumbnail template + the shared detail image group catalog.
  // The derivation rules belong to the helper shared with the detail page (deriveMasterImageFields).
  useEffect(() => {
    let alive = true;
    (async () => {
      const derived = await deriveMasterImageFields(
        detailUseCase,
        groupUseCase,
        thumbnailTemplateUseCase,
      );
      if (!alive) return;
      setImageFields(derived.fields);
      setImageFieldFilters(derived.fieldFilters);
      setRequiredZoneKeys(derived.requiredZoneKeys);
    })();
    return () => {
      alive = false;
    };
  }, [detailUseCase, groupUseCase, thumbnailTemplateUseCase]);

  const handleSubmit = async () => {
    setError('');
    // [저장] 이 이미 disabled 지만, 막힌 상태의 저장이 새어나가지 않게 같은 사유로 한 번 더 막는다(S4).
    // (서버도 같은 조합의 마스터가 있으면 400 으로 거절한다 — 화면은 최종 방어선이 아니다.)
    if (saveBlockReason != null) {
      setError(saveBlockReason);
      return;
    }
    // FEATURE_2610_13 / D106: unchained 11st quantity tiers stop the save before the master is created.
    const tierMessage = tierError(elevenstShipping);
    if (tierMessage) {
      setError(tierMessage);
      return;
    }
    // D78: a notice text over the 11st limit stops the save the same way.
    if (noticeTextTooLong(fieldValues)) {
      setError(NOTICE_TEXT_TOO_LONG_MESSAGE);
      return;
    }
    setIsSubmitting(true);
    // Omit blank values so the backend falls back to defaults: product / template values for the template fields,
    // the 11st sales channel default for the two notice texts (FEATURE_2610_16 / D5).
    const cleaned: Record<string, string> = {};
    for (const [k, v] of Object.entries(fieldValues)) {
      if (v.trim() !== '') cleaned[k] = v;
    }
    // 2609_79 / UX D70: 마켓 모드에서 판매상품을 붙이기 전에 멈추면 그 사실을 배너 끝에 덧붙인다.
    const warnBeforeAttach = (masterId: number, warning: string) =>
      onCreatedWithWarning(masterId, market ? `${warning}${MARKET_NOT_ATTACHED_SUFFIX}` : warning);
    try {
      // Create the master first to obtain an id, then upload the image override.
      const created = await useCase.create({
        name: name.trim(),
        componentProductIds: selectedIds,
        fieldValues: Object.keys(cleaned).length ? cleaned : undefined,
        defaultDeliveryId: Number(defaultDeliveryId),
        defaultPackageId: Number(defaultPackageId),
        options,
      });
      // Assign the picked standard category right after create (validation guarantees a value).
      // Graceful: the master already exists → a failure surfaces a distinct banner, no rollback.
      try {
        await useCase.setCategory(created.id, { categoryId: Number(selectedCategoryId) });
      } catch {
        warnBeforeAttach(created.id, '마스터는 생성되었습니다. 카테고리 지정에 실패했습니다(상세에서 재지정).');
        setIsSubmitting(false);
        return;
      }
      // FEATURE_2610_12 / D53: the 「개별 지정」 picks go in after the category (setCategory would drop them).
      try {
        for (const pick of Object.values(ownPicks)) {
          if (pick) await useCase.setPlatformCategory(created.id, pick);
        }
      } catch {
        warnBeforeAttach(created.id, '마스터는 생성되었습니다. 개별 지정 카테고리 저장에 실패했습니다(상세에서 재지정).');
        setIsSubmitting(false);
        return;
      }
      // Category required-attributes/notices: the COUPANG meta map, which also carries the 11st-only
      // ELEVENST:{code}, the Gmarket · Auction-only ESM:{code} and the LotteON-only LOTTEON:{item} notice values
      // (FEATURE_2610_13 / D101 · FEATURE_2610_26 / D17 · FEATURE_2610_24 / D68). Other platforms' attributes are
      // follow-up.
      const coupangMeta = metaByPlatform['COUPANG'];
      if (coupangMeta) {
        try {
          // 상세 패널과 같은 규칙: 실효 그룹을 한 번 계산해 전송값·전송 그룹이 같은 값에서 나오게 한다.
          const group = submitNoticeGroup(
            coupangMeta.notices,
            coupangMeta.noticeValues,
            coupangMeta.noticeGroup ?? null,
          );
          await useCase.setCategoryAttributes(created.id, {
            attributes: coupangMeta.attrValues,
            // Send only the selected notice group's notices (user picks one group) + the 11st-only, Gmarket ·
            // Auction-only and LotteON-only values under their ELEVENST:{code}, ESM:{code} and LOTTEON:{item} keys
            // (FEATURE_2610_13 / D101 · FEATURE_2610_26 / D17 · FEATURE_2610_24 / D68).
            notices: {
              ...noticesToSubmit(coupangMeta.notices, coupangMeta.noticeValues, group),
              ...elevenstOwnNotices(coupangMeta.noticeValues),
              ...esmOwnNotices(coupangMeta.noticeValues),
              ...lotteonOwnNotices(coupangMeta.noticeValues),
            },
            noticeGroup: group,
          });
        } catch {
          warnBeforeAttach(created.id, '마스터는 생성되었습니다. 카테고리 속성 저장에 실패했습니다(상세에서 재입력).');
          setIsSubmitting(false);
          return;
        }
      }
      // 전 채널 공통 배송 설정 — 상세 패널과 같은 PATCH. Graceful: 마스터는 이미 생성됨.
      const shippingMap = masterShippingMapOf(shippingOverride, elevenstShipping);
      if (Object.keys(shippingMap).length > 0) {
        try {
          await useCase.updateShippingOverride(created.id, { override: shippingMap });
        } catch {
          warnBeforeAttach(created.id, '마스터는 생성되었습니다. 배송 설정 저장에 실패했습니다(상세에서 재지정).');
          setIsSubmitting(false);
          return;
        }
      }
      if (tags.length > 0) await useCase.updateTags(created.id, { tags });
      // 버퍼 → 마스터 반영(업로드 순서·매핑 규칙은 공용 헬퍼가 소유).
      // The master already exists → a failure surfaces a distinct banner.
      try {
        await commitMasterImageBuffer(detailUseCase, created.id, imageBuffer);
      } catch {
        warnBeforeAttach(created.id, '마스터·옵션은 생성되었습니다. 이미지 일부 업로드/매핑에 실패했습니다.');
        setIsSubmitting(false);
        return;
      }
      // 2609_79 / UX D70: 마스터를 다 만든 뒤(사진 반영까지 — 붙이기가 자동생성을 돌린다) 판매상품을 붙인다.
      // 실패해도 마스터는 남긴다 — 상세 배너가 사유와 다시 붙이는 곳을 알린다.
      if (market) {
        try {
          const attached = await listingUseCase.importListing(created.id, {
            sellerId: market.sellerId,
            platform: market.platform,
            platformProductId: market.platformProductId,
            options: importOptionsOf(market.preview, options),
          });
          if (attached.categoryWarning) {
            onCreatedWithWarning(created.id, attached.categoryWarning);
            setIsSubmitting(false);
            return;
          }
        } catch (e) {
          onCreatedWithWarning(
            created.id,
            `${MARKET_ATTACH_FAIL_PREFIX}${extractErrorMessage(e, '알 수 없는 오류')} — 판매채널 줄의 [마켓 상품 추가하기]로 다시 붙이세요.`,
          );
          setIsSubmitting(false);
          return;
        }
      }
      onCreated(created.id);
    } catch (e: unknown) {
      // 2609_74/D7: 같은 구성의 마스터가 이미 있다 · 옵션이 구성상품을 다 담지 않았다 등 서버 사유를 그대로.
      setError(extractErrorMessage(e, '저장에 실패했습니다.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {/* 2609_78/D50·D52: [상품 관계 한눈에 보기]가 켜지면 왼쪽 = 물품 패널, 가운데 = 이 폼.
          새로 만들 때는 오른쪽 판매채널 패널이 없다(UX D69 — 저장 뒤 상세에서 열린 채로 이어진다).
          🔴 켜고 꺼도 폼(Card)이 다시 마운트되지 않게 트리 모양을 그대로 둔다. 한 번 연 패널은 닫혀도 `hidden` 으로 남는다.
          🔴 두 칸 배치는 **컨테이너 폭** 기준(`@container` + `@4xl:`) — 오른쪽 도구 패널이 열려 본문이
          좁아지면 위아래로 쌓인다(화면 폭 기준 `xl:` 을 쓰면 가운데가 0 폭으로 찌그러진다).
          ⚠️ `@container` 는 켜졌을 때만 붙인다 — 레이아웃 격리(쌓임 맥락)가 생기므로 꺼져 있을 때는 지금과 똑같게 둔다. */}
      <div className={overviewOpen ? '@container' : undefined}>
        <div
          className={
            overviewOpen ? 'grid grid-cols-1 gap-4 @4xl:grid-cols-[20rem_minmax(0,1fr)]' : undefined
          }
        >
          {panelMounted && (
            <div hidden={!overviewOpen}>
              <ProductRelationPanel
                mode="create"
                componentIds={selectedIds}
                onAddComponent={addComponent}
                addBlockedReason={
                  optionFormOpen
                    ? '옵션을 추가하는 동안에는 구성상품을 넣을 수 없습니다. 옵션 편집을 닫은 뒤 넣으세요.'
                    : null
                }
              />
            </div>
          )}
          <div className="min-w-0">
      {/* Narrow-screen card view: the box is not drawn so the picked-product cards run edge to edge (FEATURE_2610_31
          D30). */}
      <Card bare={showCards}>
        {error && <p className="mb-4 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        {/* 2609_46: 구성상품이 폼의 첫 항목이다 — 조합이 곧 마스터의 정체성이라, 조합을 확정하고
            중복이 아님이 확인되기 전에는 이름을 포함한 나머지 입력이 전부 비활성이다. */}
        <div className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              구성상품 ({selectedIds.length}개 선택)
            </label>
            {/* 검색 = 버튼/Enter 로 실행, 결과는 아래 목록(카테고리 검색과 동일한 형식). 클릭 시 추가. */}
            <div className="mb-2 flex gap-2 max-md:flex-wrap">
              <input
                className="flex-1 rounded border border-gray-300 px-2 py-1.5 text-sm text-gray-900 disabled:cursor-not-allowed disabled:bg-gray-100"
                placeholder="상품명 · 바코드 · 물품번호로 검색"
                value={productFilter}
                disabled={optionFormOpen || componentsLocked}
                onChange={(e) => setProductFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (isEnterKey(e)) {
                    e.preventDefault();
                    void handleProductSearch(e.currentTarget.value);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => void handleProductSearch()}
                disabled={optionFormOpen || componentsLocked || productFilter.trim() === '' || productSearching}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
              >
                검색
              </button>
              {componentsLocked ? (
                <button
                  type="button"
                  onClick={editComponents}
                  className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
                >
                  수정
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void applyComponents()}
                  disabled={optionFormOpen || selectedIds.length === 0 || checkingComponents}
                  className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                >
                  {checkingComponents ? <Spinner label="확인 중..." /> : '설정적용'}
                </button>
              )}
            </div>

            {!componentsLocked && productHasSearched && (
              <div className="mb-2 max-h-40 overflow-y-auto rounded border border-gray-200">
                {productSearching ? (
                  <div className="px-3 py-2">
                    <Spinner label="검색 중..." />
                  </div>
                ) : productSearchError ? (
                  <p className="px-3 py-2 text-sm text-red-600">{productSearchError}</p>
                ) : searchResults.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-gray-500">검색 결과가 없습니다.</p>
                ) : (
                  <ul className="divide-y divide-gray-100">
                    {searchResults.map((p) => (
                      <li key={p.id}>
                        {/* Row click adds the product (same affordance as the category search list). */}
                        <button
                          type="button"
                          onClick={() => pickSearchResult(p)}
                          disabled={optionFormOpen}
                          className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {renderThumb(p)}
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm text-gray-800">{p.productName}</span>
                            <span className="block truncate text-[11px] text-gray-400">
                              {p.brand || '—'} · {formatWon(p.price)}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {!productSearching && !productSearchError && searchMatchCount > searchResults.length && (
                  <p className="border-t border-gray-100 px-3 py-1.5 text-[11px] text-gray-400">
                    {searchMatchCount}개 중 {searchResults.length}개 표시 — 더 구체적으로 검색하세요.
                  </p>
                )}
              </div>
            )}

            <p className="mb-1 text-[11px] text-gray-500">
              검색 결과에서 선택하면 아래 목록에 추가됩니다. 제품명을 클릭하면 상세 정보를 볼 수 있습니다.
            </p>
            {optionFormOpen && (
              <p className="mb-1 text-[11px] text-amber-700">
                옵션을 추가하는 동안에는 구성상품을 수정할 수 없습니다. 옵션 편집을 닫은 뒤 수정하세요.
              </p>
            )}
            {!optionFormOpen && hasOptionInput && (
              <p className="mb-1 text-[11px] text-amber-700">
                {market
                  ? '구성상품을 수정하면 옵션별 구성 수량이 지워집니다.'
                  : '구성상품을 수정하면 기존에 추가한 옵션이 모두 삭제됩니다.'}
              </p>
            )}

            {/* 선택된 구성상품만 목록으로. */}
            <DataCardSwitch
              placement="page"
              ready={selectedProducts.length > 0}
              className="max-h-64 overflow-y-auto rounded border border-gray-200"
              listClassName="max-h-64 overflow-y-auto"
              renderCards={() =>
                // Narrow-screen cards (FEATURE_2610_31 D14 · D30): the app's picked-product card — photo, the name
                // (opens the product detail), 「브랜드」 · 「가격」 lines and ✕ at the bottom.
                selectedProducts.map((p) => (
                  <DataCard
                    key={p.id}
                    image={renderThumb(p)}
                    title={
                      <button
                        type="button"
                        onClick={() => setDetailProduct(p)}
                        className="text-left font-semibold text-blue-600 hover:underline"
                      >
                        <NameText kind="product" name={p.productName} />
                      </button>
                    }
                    body={
                      <div className="text-sm text-gray-500">
                        <p>브랜드: {p.brand || '—'}</p>
                        <p>가격: {formatWon(p.price)}</p>
                      </div>
                    }
                    actions={
                      <button
                        type="button"
                        onClick={() => toggleProduct(p.id)}
                        disabled={optionFormOpen || componentsLocked}
                        className="rounded px-1.5 py-0.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                        aria-label="구성상품 제거"
                      >
                        ✕
                      </button>
                    }
                  />
                ))
              }
            >
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-gray-100 border-b border-gray-200 text-xs text-gray-500">
                  <tr>
                    <th className="px-2 py-1.5 text-left font-medium">이미지</th>
                    <th className="px-2 py-1.5 text-left font-medium">제품명</th>
                    <th className="px-2 py-1.5 text-left font-medium">브랜드</th>
                    <th className="px-2 py-1.5 text-right font-medium">가격</th>
                    <th className="w-10 px-2 py-1.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {selectedProducts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-3 py-2 text-sm text-gray-500">
                        선택된 상품이 없습니다.
                      </td>
                    </tr>
                  ) : (
                    selectedProducts.map((p) => (
                      <tr key={p.id} className="border-t border-gray-100">
                        <td className="px-2 py-1.5">{renderThumb(p)}</td>
                        <td className="px-2 py-1.5 text-gray-900">
                          <button
                            type="button"
                            onClick={() => setDetailProduct(p)}
                            className="text-left text-blue-600 hover:underline"
                          >
                            <NameText kind="product" name={p.productName} inTable />
                          </button>
                        </td>
                        <td className="px-2 py-1.5 text-gray-600">{p.brand || '—'}</td>
                        <td className="px-2 py-1.5 text-right text-gray-900">
                          {formatWon(p.price)}
                        </td>
                        <td className="px-2 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() => toggleProduct(p.id)}
                            disabled={optionFormOpen || componentsLocked}
                            className="rounded px-1.5 py-0.5 text-xs font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label="구성상품 제거"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </DataCardSwitch>

            {componentsError && (
              <p className="mt-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">
                {componentsError}
              </p>
            )}

            {/* 같은 구성상품 조합의 마스터가 이미 있으면 여기서 멈춘다 — 새로 만드는 대신 그 마스터에
                옵션을 추가하면 된다(수량 차이는 같은 마스터의 옵션이다). */}
            {duplicateMasters.length > 0 && (
              <div className="mt-2 rounded border border-amber-300 bg-amber-50 px-3 py-2">
                <p className="text-sm font-medium text-amber-900">
                  이 구성상품으로 만든 마스터가 이미 있습니다. 새로 만드는 대신 해당 마스터에 옵션을
                  추가하세요.
                </p>
                <ul className="mt-2 space-y-1">
                  {duplicateMasters.map((m) => (
                    <li key={m.id} className="text-sm text-amber-900">
                      <a
                        href={ROUTES.MASTER_PRODUCT_DETAIL(m.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="font-medium text-blue-600 hover:underline"
                      >
                        {m.name}
                      </a>
                      <span className="ml-1 text-amber-800">
                        (옵션 {m.optionCount}개)
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11px] text-amber-800">
                  수량만 다른 상품(예: 1개 / 5개 묶음)은 새 마스터가 아니라 위 마스터의 옵션으로
                  만듭니다.
                </p>
              </div>
            )}

            {!componentsLocked && duplicateMasters.length === 0 && (
              <p className="mt-2 text-[11px] text-gray-500">
                구성상품을 고르고 [설정적용]을 누르면 나머지 항목을 입력할 수 있습니다.
              </p>
            )}
          </div>
        </div>

        {/* 구성상품이 확정되기 전에는 나머지 입력 전체가 잠긴다. `fieldset[disabled]` 이 내부
            입력·버튼을 실제로 비활성화하고, `pointer-events-none` 이 드래그·클릭 핸들러까지 막는다. */}
        <fieldset
          disabled={!componentsLocked}
          className={componentsLocked ? 'min-w-0' : 'min-w-0 opacity-60 pointer-events-none'}
        >
          <div className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">마스터 이름 *</label>
              <Input size="sm" value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                카테고리 *
              </label>
              {selectedCategoryId !== '' && (
                <p className="mb-2 flex items-center gap-2 text-sm text-gray-900">
                  <span>
                    선택된 카테고리: <span className="font-medium">{selectedCategoryName}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void revealSelectedCategory()}
                    className="rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                  >
                    선택 카테고리로 이동
                  </button>
                </p>
              )}
              {/* FEATURE_2610_12 / D50: the platform lines appear once [설정적용] locked the category. */}
              {categoryLocked && createMappings != null && createMappings.categoryId === selectedCategoryId && (
                <div className="mb-2">
                  <PlatformCategoryRows
                    rows={platformCategoryRowsOf(
                      createMappings.mappings,
                      Object.values(ownPicks).filter((o): o is MasterPlatformCategoryRequest => o != null),
                      activePlatforms,
                    )}
                    onChange={setPickerPlatform}
                    onRevert={handleRevertOwn}
                    disabled={isSubmitting}
                  />
                </div>
              )}

              {/* 이름 검색 → 결과 클릭 시 트리를 그 위치로 펼치고(leaf 면 바로 선택). */}
              <div className="mb-2 flex gap-2 max-md:flex-wrap">
                <input
                  className="flex-1 rounded border border-gray-300 px-2 py-1.5 text-sm text-gray-900 disabled:cursor-not-allowed disabled:bg-gray-100"
                  placeholder="카테고리 이름으로 검색"
                  value={catSearchInput}
                  disabled={categoryLocked}
                  onChange={(e) => setCatSearchInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (isEnterKey(e)) {
                      e.preventDefault();
                      handleCategorySearch(e.currentTarget.value);
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => handleCategorySearch()}
                  disabled={categoryLocked || catSearching || !catSearchInput.trim()}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {catSearching ? <Spinner label="검색 중..." /> : '검색'}
                </button>
                {categoryLocked ? (
                  <button
                    type="button"
                    onClick={editCategory}
                    className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-100"
                  >
                    수정
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void applyCategory()}
                    disabled={selectedCategoryId === '' || isCheckingCategory}
                    className="rounded-lg bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                  >
                    설정적용
                  </button>
                )}
              </div>
              {!categoryLocked && catHasSearched && (
                <div className="mb-2 max-h-40 overflow-y-auto rounded border border-gray-200">
                  {catResults.length === 0 ? (
                    <p className="px-3 py-2 text-sm text-gray-500">검색 결과가 없습니다.</p>
                  ) : (
                    <ul className="divide-y divide-gray-100">
                      {catResults.map((r) => (
                        <li key={r.cat.id}>
                          <button
                            type="button"
                            onClick={() => void handleSelectCategoryResult(r.cat)}
                            title={r.path}
                            className="block w-full px-3 py-1.5 text-left hover:bg-blue-50"
                          >
                            <span className="block text-sm text-gray-800">{r.cat.name}</span>
                            <span className="block break-words text-[11px] text-gray-400">{r.path}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {catTotalMatches > catResults.length && (
                    <p className="border-t border-gray-100 px-3 py-1.5 text-[11px] text-gray-400">
                      {catTotalMatches}개 중 {catResults.length}개 표시 — 더 구체적으로 검색하세요.
                    </p>
                  )}
                </div>
              )}

              {/* Locked: keep the tree browsable/scrollable but freeze leaf selection (no-op). */}
              <CategoryTreeColumns
                browse={browseTree}
                selectedId={selectedCategoryId === '' ? null : selectedCategoryId}
                expandTo={catExpandChain}
                onSelectLeaf={
                  categoryLocked ? () => {} : (leaf) => chooseCategory(leaf.id, leaf.name)
                }
              />
              {!categoryLocked && (
                <p className="mt-1 text-[11px] text-gray-500">
                  카테고리가 없으면{' '}
                  <a
                    href={ROUTES.COSTS_CATEGORY}
                    className="text-blue-600 hover:underline"
                  >
                    카테고리 관리
                  </a>
                  에서 추가하세요.
                </p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                필수속성 / 상품정보제공고시
              </label>
              {/* FEATURE_2610_13 / D109 (a) · FEATURE_2610_26 / D45 · FEATURE_2610_24 / D38: with a switched-on 11st,
                  Gmarket · Auction or LotteON channel the fields bring their own 「통합」 · 「쿠팡」 · platform tabs, so the
                  single-platform tab bar is left out. */}
              {activePlatforms.includes('ELEVENST') ||
              activePlatforms.includes('ESM') ||
              activePlatforms.includes('LOTTEON') ? (
                <CategoryMetaCreateFields
                  categoryId={selectedCategoryId === '' ? null : selectedCategoryId}
                  platform="COUPANG"
                  platformCategoryCode={ownCodeOf('COUPANG')}
                  value={metaByPlatform['COUPANG'] ?? EMPTY_META_VALUE}
                  onChange={(next) => handleMetaChange('COUPANG', next)}
                  onSchemaLoad={(attrs, notices) => handleMetaSchemaLoad('COUPANG', attrs, notices)}
                  elevenstActive={activePlatforms.includes('ELEVENST')}
                  esmActive={activePlatforms.includes('ESM')}
                  lotteonActive={activePlatforms.includes('LOTTEON')}
                />
              ) : (
                <MetaPlatformTabs>
                  {(platform) => (
                    <CategoryMetaCreateFields
                      key={platform}
                      categoryId={selectedCategoryId === '' ? null : selectedCategoryId}
                      platform={platform}
                      platformCategoryCode={ownCodeOf(platform)}
                      value={metaByPlatform[platform] ?? EMPTY_META_VALUE}
                      onChange={(next) => handleMetaChange(platform, next)}
                      onSchemaLoad={(attrs, notices) => handleMetaSchemaLoad(platform, attrs, notices)}
                    />
                  )}
                </MetaPlatformTabs>
              )}
            </div>

            {/* FEATURE_2610_13 / D74: shown even without template fields — the notice texts are always there. */}
            {(
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">
                  템플릿 필드값 (선택)
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {fields.map((f) => (
                    <div key={f.key}>
                      <label className="mb-1 block text-xs font-medium text-gray-600">{f.label}</label>
                      <Input
                        size="sm"
                        value={fieldValues[f.key] ?? ''}
                        placeholder={
                          (BUILTIN_FIELD_KEYS as readonly string[]).includes(f.key)
                            ? '등록상품값 사용'
                            : '템플릿 기본값 사용'
                        }
                        onChange={(e) =>
                          setFieldValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                        }
                      />
                    </div>
                  ))}
                  {NOTICE_TEXT_FIELDS.map((f) => (
                    <div key={f.key} className="col-span-2">
                      <label className="mb-1 block text-xs font-medium text-gray-600">{f.label}</label>
                      <textarea
                        rows={4}
                        value={fieldValues[f.key] ?? ''}
                        placeholder="판매채널 기본값 사용"
                        onChange={(e) =>
                          setFieldValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                        }
                        className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm text-gray-900"
                      />
                    </div>
                  ))}
                </div>
                <p className="mt-1 text-[11px] text-gray-500">
                  비우면 예약 필드는 등록상품 정보, 커스텀 필드는 템플릿 기본값으로 채워집니다. 채널마다
                  다르게 하려면 등록 후 셀의 [필드값 편집]에서 조정하세요.
                </p>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">태그 (선택)</label>
              <TagChipsInput tags={tags} onChange={setTags} disabled={isSubmitting} />
              <p className="mt-1 text-[11px] text-gray-500">
                Enter 또는 콤마로 추가하세요.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-600">
                이미지 (대표사진 + 상세페이지)
              </label>
              <MasterImagePool
                masterId={null}
                detailUseCase={detailUseCase}
                fields={imageFields}
                fieldFilters={imageFieldFilters}
                buffer={imageBuffer}
                onBufferChange={setImageBuffer}
                productImageUseCase={productImageUseCase}
                sourceProducts={sourceProducts}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">기본 택배비 *</label>
                <select
                  className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm text-gray-900"
                  value={defaultDeliveryId}
                  onChange={(e) => setDefaultDeliveryId(e.target.value ? Number(e.target.value) : '')}
                >
                  {carrierRates.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.carrier} {r.type} · {formatWon(r.cost)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-600">기본 상자비 *</label>
                <select
                  className="w-full rounded border border-gray-300 px-2 py-1.5 text-sm text-gray-900"
                  value={defaultPackageId}
                  onChange={(e) => setDefaultPackageId(e.target.value ? Number(e.target.value) : '')}
                >
                  {packages.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.type} · {formatWon(p.cost)}
                    </option>
                  ))}
                </select>
              </div>
              <p className="col-span-2 text-[11px] text-gray-500">
                옵션에서 개별 지정하지 않으면 이 값이 모든 옵션 판매가 계산에 쓰입니다.
              </p>
            </div>

            <div className="space-y-2 rounded border border-gray-200 p-3">
              <h3 className="text-sm font-semibold text-gray-900">배송 설정 (전 채널 공통)</h3>
              <p className="text-[11px] text-gray-500">
                비우면 판매채널의 기본 배송 설정을 그대로 씁니다. 채워두면 이 마스터의 모든 채널에
                적용되고, 채널마다 다르게 하려면 나중에 [채널 배송 설정]에서 바꿉니다. 출고지·반품지는
                판매채널마다 달라야 해서 여기서 지정하지 않습니다.
              </p>
              <MasterShippingTabs
                platforms={shippingPlatformsOf(activePlatforms)}
                tab={shippingTab}
                onTabChange={setShippingTab}
                coupang={shippingOverride}
                onCoupangChange={setShippingOverride}
                elevenst={elevenstShipping}
                onElevenstChange={setElevenstShipping}
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="mt-6 border-t border-gray-200 pt-6">
            <MasterOptionEditor
              components={createComponents}
              options={options}
              onOptionsChange={setOptions}
              carrierRates={carrierRates}
              packages={packages}
              masterDefaults={masterDefaults}
              categoryId={selectedCategoryId === '' ? null : selectedCategoryId}
              platformCategoryCode={ownCodeOf('COUPANG')}
              masterAttrValues={metaByPlatform['COUPANG']?.attrValues ?? {}}
              masterNoticeValues={metaByPlatform['COUPANG']?.noticeValues ?? {}}
              masterNoticeGroup={masterNoticeGroup}
              onFormOpenChange={setOptionFormOpen}
              marketLocked={market != null}
            />
          </div>
        </fieldset>

        <div className="mt-6 flex items-center justify-end gap-2 border-t border-gray-200 pt-6 max-md:flex-wrap">
          {saveBlockReason && (
            <span className="mr-auto text-[11px] text-amber-700">{saveBlockReason}</span>
          )}
          <Button
            variant="secondary"
            onClick={() => (hasInput ? setLeaveConfirmOpen(true) : onCancel())}
            disabled={isSubmitting}
          >
            취소
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={saveBlockReason != null}
            isLoading={isSubmitting}
            loadingText="저장 중..."
          >
            저장
          </Button>
        </div>
      </Card>
          </div>
        </div>
      </div>

      {detailProduct && (
        <Modal
          isOpen
          onClose={() => setDetailProduct(null)}
          title="상품 상세"
          nested
          closeOnOverlayClick
        >
            <div className="flex gap-4">
              <div className="shrink-0">
                {(() => {
                  const src = getImageUrl(detailProduct.imageUrl, detailProduct.id);
                  return src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={src}
                      alt={detailProduct.productName}
                      className="h-24 w-24 rounded border border-gray-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-24 w-24 items-center justify-center rounded border border-gray-200 bg-gray-100 text-xs text-gray-400">
                      이미지 없음
                    </div>
                  );
                })()}
              </div>
              <dl className="flex-1 space-y-1.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-gray-500">제품명</dt>
                  <dd className="text-right text-gray-900">{detailProduct.productName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-gray-500">브랜드</dt>
                  <dd className="text-right text-gray-900">{detailProduct.brand || '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-gray-500">가격</dt>
                  <dd className="text-right text-gray-900">{formatWon(detailProduct.price)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-gray-500">구매처</dt>
                  <dd className="text-right text-gray-900">{purchasePlaceNames(detailProduct) || '—'}</dd>
                </div>
                {detailProduct.barcodeId && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-gray-500">바코드</dt>
                    <dd className="text-right text-gray-900">{detailProduct.barcodeId}</dd>
                  </div>
                )}
                {detailProduct.netContentUnit && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-gray-500">단위</dt>
                    <dd className="text-right text-gray-900">{detailProduct.netContentUnit}</dd>
                  </div>
                )}
                {detailProduct.netContent && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-gray-500">내용물 양</dt>
                    <dd className="text-right text-gray-900">{detailProduct.netContent}</dd>
                  </div>
                )}
              </dl>
            </div>
            {detailProduct.description && (
              <div className="mt-4 border-t border-gray-200 pt-3">
                <p className="mb-1 text-xs font-medium text-gray-500">설명</p>
                <p className="whitespace-pre-wrap text-sm text-gray-700">
                  {detailProduct.description}
                </p>
              </div>
            )}
        </Modal>
      )}

      <ConfirmDialog
        isOpen={confirmDialog != null}
        title={market ? '구성 수량 지우기 확인' : '옵션 삭제 확인'}
        message={confirmDialog?.message ?? ''}
        confirmText={market ? '지우고 계속' : '삭제하고 계속'}
        cancelText="취소"
        isDangerous
        onConfirm={() => {
          confirmDialog?.onConfirm();
          setConfirmDialog(null);
        }}
        onCancel={() => setConfirmDialog(null)}
        nested
      />

      {missingPrompt && (
        <MissingPlatformCategoryModal
          categoryId={missingPrompt.categoryId}
          categoryName={missingPrompt.categoryName}
          categoryPath={missingPrompt.path}
          platforms={missingPrompt.platforms}
          current={missingPrompt.current}
          mappingUseCase={mappingUseCase}
          lookupUseCase={lookupUseCase}
          confirmChange={runWithOptionReset}
          onClose={handleMissingClose}
        />
      )}

      {pickerPlatform && (
        <CategoryLookupPickerModal
          open={pickerPlatform !== null}
          platform={pickerPlatform}
          lookupUseCase={lookupUseCase}
          references={pickerReferencesOf(
            pickerPlatform,
            standardPath?.id === selectedCategoryId ? standardPath.path : selectedCategoryName || null,
            platformCategoryRowsOf(
              createMappings?.categoryId === selectedCategoryId ? createMappings.mappings : [],
              Object.values(ownPicks).filter((o): o is MasterPlatformCategoryRequest => o != null),
              activePlatforms,
            ),
          )}
          onSelect={(sel) => handlePlatformPicked(pickerPlatform, sel)}
          onClose={() => setPickerPlatform(null)}
        />
      )}

      {scopePick && (
        <CategoryScopeDialog
          platform={scopePick.platform}
          path={scopePick.sel.namePath || scopePick.sel.name}
          onOwn={handleOwnPick}
          onBase={handleBasePick}
          onCancel={() => setScopePick(null)}
        />
      )}

      <ConfirmDialog
        isOpen={leaveConfirmOpen}
        title="작성 취소"
        message="작성 중인 내용이 저장되지 않고 사라집니다. 나가시겠습니까?"
        confirmText="나가기"
        cancelText="계속 작성"
        isDangerous
        onConfirm={onCancel}
        onCancel={() => setLeaveConfirmOpen(false)}
      />
    </>
  );
}
