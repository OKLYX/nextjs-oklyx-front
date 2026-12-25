// Channel registration / approval-sync / 2-layer propagation domain types.
// SSOT = backend contract (prompt 10/12). All endpoints are /api/admin/** (ADMIN),
// responses unwrapped from ResponseDTO<T> (response.data.data) in the Impl.
import type { SalePause } from './MasterProductEntity';

export type ListingStatus = 'DRAFT' | 'SUBMITTED' | 'SELLING' | 'REJECTED' | 'SUSPENDED';
export type ApprovalStatus = 'APPROVED' | 'NOT_APPROVED';
// FEATURE_2611_11 / D7 · D23: 'MARKET' = taken from the market (thumbnail 「마켓 이미지」 · detail 「마켓 상세」).
// Only `source` / `thumbnailSource` carry it — a price or an option name never does.
export type GeneratedSource = 'AUTO' | 'MANUAL_OVERRIDE' | 'MARKET';
// FEATURE_2611_27 / D20: one group of market values a listing can switch back to the master values.
export type ListingMarketValueGroup = 'ATTRIBUTES' | 'TAGS' | 'SHIPPING';

// Channel add (15): category·delivery·box live on the master and every option is
// copied, so the channel-add payload only identifies the target channel.
export interface ChannelAddRequest {
  sellerId: number;
  platform: string;
}

// Batch channel add (15): register many unregistered channels at once. Partial
// success is normal — `results` reports per-target outcome.
export interface BatchChannelAddRequest {
  targets: { sellerId: number; platform: string }[];
}

export interface BatchChannelAddResult {
  sellerId: number;
  platform: string;
  success: boolean;
  productListingId?: number;
  errorMessage?: string;
}

export interface BatchChannelAddResponse {
  requested: number;
  succeeded: number;
  failed: number;
  results: BatchChannelAddResult[];
}

export interface OptionPrice {
  optionId: number;
  // Channel option display name (matches the master option name). Prefer this over resolving
  // optionId against master options — the ids are in different spaces. Legacy responses omit it.
  optionName?: string | null;
  sellingPrice: number;
  // Per-channel active flag (42/43): only active options are pushed to the market.
  // Toggled inline in the matrix price column; undefined (legacy) is treated as active.
  active?: boolean;
  // Backend-computed (87): the option physically exists on the market, so it can't be removed
  // (approved marketplace options can't be deleted). undefined (legacy) = not on the market.
  onMarket?: boolean;
  // 102: per-channel stock override; null = inherit the master option's stock.
  stockQuantity: number | null;
  // 102/D5: upper bound for this option's channel stock = master stock ?? 9999; also the
  // effective value while stockQuantity is null. Backend is the SSOT — never recompute it.
  maxStock: number;
  // 2609_19/D1: 'AUTO' = 자동계산가, 'MANUAL_OVERRIDE' = 이 채널만 사용자가 정한 값.
  // 레거시 응답은 undefined → AUTO 로 취급한다.
  priceSource?: 'AUTO' | 'MANUAL_OVERRIDE';
  // 2609_22/D3: 'MANUAL_OVERRIDE' = 이 채널에서 정한 옵션명. 레거시 응답 undefined → AUTO 취급.
  optionNameSource?: 'AUTO' | 'MANUAL_OVERRIDE';
  // 2609_22/D2: 마스터에 대응 옵션이 없는 채널 전용 옵션.
  channelOnly?: boolean;
  // FEATURE_2610_26 / D50: on a Gmarket · Auction (ESM) listing `sellingPrice` is the Gmarket price and this is the Auction
  // price; null / absent on every other platform.
  auctionSellingPrice?: number | null;
  // FEATURE_2610_26 / D53 ②: origin of `auctionSellingPrice` ('AUTO' / 'MANUAL_OVERRIDE'); null / absent elsewhere.
  auctionPriceSource?: 'AUTO' | 'MANUAL_OVERRIDE' | null;
}

// Auto-generated (or overridden) product assets for one channel/listing.
export interface GeneratedProductResponse {
  productListingId: number;
  thumbnailUrl: string | null;
  detailHtml: string | null;
  // Detail-HTML override state (detail badge). Distinct from thumbnailSource below.
  source: GeneratedSource;
  // Thumbnail override state (thumbnail badge, prompt 25/26). Kept separate from
  // `source` — never conflate the two.
  thumbnailSource: GeneratedSource;
  // Per-channel field-value override (prompt 12). Empty {} -> reserved keys render
  // from the product value, custom keys from the template defaultValue.
  fieldValues: Record<string, string>;
  // Channel raw tags (prompt 33). Filled by the same mapper on GET and PATCH; may be
  // null when the cell is ungenerated, so treat as [] in the UI.
  tags: string[];
  // FEATURE_2612_18 / D4 · D20: computed by the server — the screen never merges tags or applies the limit again.
  // No `sentTags` = a response of an older server → treated as not read.
  masterTags?: string[];
  sentTags?: string[];
  cutTags?: string[];
  tagLimit?: number;
  tagsLockedOnMarket?: boolean;
  optionPrices: OptionPrice[];
  // Channel (listing) shipping override (75). Backend key→string map; null = none.
  shippingOverride?: Record<string, string> | null;
  // Backend-resolved shipping readiness (77) — SSOT for the [마켓 등록] guard.
  // false = 배송 설정 미완료(등록 차단). null/undefined = 미지원 플랫폼·레거시 응답 → 가드 안 함.
  // ⚠️ 프론트에서 재계산하지 말 것.
  shippingReady?: boolean | null;
  // 이 셀에 지정된 상세 템플릿 id(2609_20/D12). null|undefined = 계정/테넌트 기본 상속.
  detailTemplateId?: number | null;
  // FEATURE_2610_13 / D120 · FEATURE_2610_26 / D65: 1 when this 11st or ESM listing's re-price failed after a
  // shipping save, else 0.
  priceRecalcFailedCount?: number;
}

export interface ChannelAddResponse {
  productListingId: number;
  status: ListingStatus;
  generated: GeneratedProductResponse;
  // 2609_22/D15: 커밋은 쿠팡을 재조회하므로 미리보기에 없던 경고가 여기서 처음 올 수 있다.
  // 버리지 말고 가져오기 성공 배너로 그대로 띄운다(채널 추가 응답에는 없음 → undefined).
  categoryWarning?: string | null;
}

// Register (push, 3c)
export interface ListingRegisterResponse {
  productListingId: number;
  status: ListingStatus;
  platformProductId: string | null;
  /** FEATURE_2610_34 / D9 · D18: one line for the upload success notice; null unless sent without 총 수량. */
  grandTotalNotice?: string | null;
}

// FEATURE_2611_25 / D21: Coupang update-request item keys (one per comparable item).
export type ListingUpdateItemKey =
  | 'REGISTRATION_NAME'
  | 'DISPLAY_NAME'
  | 'CATEGORY'
  | 'OPTION_NAME'
  | 'PRICE'
  | 'STOCK'
  | 'IMAGES'
  | 'DETAIL'
  | 'SEARCH_TAGS'
  | 'ATTRIBUTES'
  | 'NOTICES'
  | 'SHIPPING';

// FEATURE_2611_25 / D3: one differing option of an option-level item.
export interface ListingUpdatePreviewOption {
  productListingOptionId: number;
  optionName: string;
  coupangValue: string;
  oclyxValue: string;
}

// FEATURE_2611_25 / D3 · D15: one item whose Coupang value differs from the oclyx value.
export interface ListingUpdatePreviewLine {
  key: ListingUpdateItemKey;
  label: string;
  selectable: boolean;
  unavailableReason: string | null;
  coupangValue: string | null;
  oclyxValue: string | null;
  options: ListingUpdatePreviewOption[];
}

// FEATURE_2611_25 / D24 · D29 · D31: one option row shown in the update window.
export interface ListingUpdateOptionLine {
  productListingOptionId: number;
  optionName: string;
  checked: boolean;
}

// FEATURE_2611_25: GET /product-listings/{id}/update-request/preview
export interface ListingUpdatePreview {
  productListingId: number;
  items: ListingUpdatePreviewLine[];
  approvalPending: boolean;
  mixedBundle: boolean;
  optionLines: ListingUpdateOptionLine[];
}

// FEATURE_2611_25 / D21 · D31: POST /product-listings/{id}/update-request body.
export interface ListingUpdateSelectionRequest {
  overwrite: ListingUpdateItemKey[];
  addOptions: number[];
}

// Approval refresh (fetch-status)
export interface ListingStatusOption {
  optionId: number;
  approvalStatus: ApprovalStatus;
  platformOptionId: string | null;
}

export interface ListingStatusResponse {
  productListingId: number;
  status: ListingStatus;
  options: ListingStatusOption[];
  // 2609_74/D9: 심사 사유. 서버가 저장하지 않는 값이라 [승인 새로고침] 응답에만 실려 온다.
  // 조회하지 않았거나 받지 못했으면 null. 구버전 응답(필드 없음)은 undefined.
  reviewNote?: string | null;
  // null/undefined = 이 상태에서는 조회하지 않았다(반려·부분 승인이 아니다).
  reviewNoteState?: 'FOUND' | 'NOT_FOUND' | 'FAILED' | null;
}

// FEATURE_2610_38 / D9: body of POST /api/admin/master-products/{id}/fetch-status — the listings picked in the window.
export interface MasterApprovalRefreshRequest {
  productListingIds: number[];
}

/**
 * FEATURE_2610_38 / D10: one picked listing's line. `status` · `reviewNote*` are filled on REFRESHED only, `message` on
 * SKIPPED · FAILED only. The seller name is not sent — the screen finds it in its matrix by `productListingId`.
 */
export interface MasterApprovalRefreshResult {
  productListingId: number;
  platform: string;
  outcome: 'REFRESHED' | 'SKIPPED' | 'FAILED';
  status: ListingStatus | null;
  reviewNote: string | null;
  reviewNoteState: 'FOUND' | 'NOT_FOUND' | 'FAILED' | null;
  message: string | null;
}

/** FEATURE_2610_38 / D10: `requested` = ids received; `results` = one line per id, in the order received. */
export interface MasterApprovalRefreshResponse {
  requested: number;
  refreshed: number;
  skipped: number;
  failed: number;
  results: MasterApprovalRefreshResult[];
}

// Batch summaries
export interface ListingSyncResponse {
  swept: number;
  promotedToSelling: number;
  stillPending: number;
  failed: number;
}

export interface PropagateResponse {
  propagated: number;
  skipped: number;
  failed: number;
}

/**
 * Master ↔ channel difference preview (89, GET /api/admin/master-products/{id}/channel-sync-preview).
 * Read-only: it answers "what would [채널에 반영하기] change?" before the button is pressed.
 *
 * ⚠️ `marketChannelOnlyOptions` is NOT counted in `totals` / `inSync` — a propagation run leaves those
 * options alone (the operator must stop them on the marketplace), so counting them would keep the
 * banner up forever. Never use it for the badge count or the disabled check.
 */
export interface ChannelSyncPreview {
  inSync: boolean;
  totals: ChannelSyncTotals;
  channels: ChannelSyncChannel[];
}

/** Option-count sums across all channels — except `affectedChannels`, which counts cells. */
export interface ChannelSyncTotals {
  affectedChannels: number;
  missingOptions: number;
  channelOnlyOptions: number;
  quantityMismatch: number;
}

export interface ChannelSyncChannel {
  listingId: number;
  sellerName: string;
  platform: string;
  /** Already on the marketplace → needs a re-register after the change is applied. */
  onMarket: boolean;
  missingOptions: string[];
  channelOnlyOptions: string[];
  /** Informational only (see ChannelSyncPreview) — excluded from totals/inSync. */
  marketChannelOnlyOptions: string[];
  quantityMismatchOptions: string[];
}

// Pending market-sync (dirty) rows
export interface PendingSyncResponse {
  productListingId: number;
  masterProductName: string;
  seller: string;
  platform: string;
  status: ListingStatus;
}

export interface PushSyncRequest {
  listingIds: number[];
}

export interface PushSyncResponse {
  requested: number;
  pushed: number;
  skipped: number;
  failed: number;
}

// Field-value override save (prompt 12)
export interface FieldValuesUpdateRequest {
  fieldValues: Record<string, string>;
}

// Display-name (노출상품명) save (prompt 35). Backend responds ResponseDTO<Void>
// (no body) — 저장은 로컬만; 마켓 반영은 [수정 요청](109) 필요. Caller refetches the matrix.
export interface DisplayNameUpdateRequest {
  name: string;
}

// FEATURE_2611_11 / D5: PATCH /{id}/registration-name. A typed name is stored for this listing;
// null (or blank) clears it = [자동 이름으로 되돌리기]. Backend returns no body -> void.
export interface RegistrationNameUpdateRequest {
  registrationName: string | null;
}

// FEATURE_2611_11 / D9 · D11 · D35: POST /{id}/market-sync — 「마켓 기준으로 맞추기」 result.
export interface MarketSyncResponse {
  // 「노출상품명」 after the sync.
  name: string;
  // Stored 「등록상품명」 after the sync; null = the automatic name is used.
  registrationName: string | null;
  // Why the photos were left as they were (e.g. 「11번가 사진을 가져오지 못했습니다」); null = no notice.
  imageNotice: string | null;
}

// Per-channel option activation (prompt 42/43). A channel cell copies the master's
// full option set; each option is toggled active/inactive per channel, and only the
// active subset is pushed to the market on register/regenerate.
export interface ListingOptionSummary {
  optionId: number;
  optionName: string;
  sellingPrice: number;
  active: boolean;
  approvalStatus: ApprovalStatus; // DRAFT (unpushed) cells come back NOT_APPROVED.
  // 102: per-channel stock override; null = inherit the master option's stock.
  stockQuantity: number | null;
  // 102/D5: upper bound (master stock ?? 9999); also the inherited value. Backend SSOT.
  maxStock: number;
  // 2609_19/D1: 'AUTO' = 자동계산가, 'MANUAL_OVERRIDE' = 이 채널만 사용자가 정한 값.
  // 레거시 응답은 undefined → AUTO 로 취급한다.
  priceSource?: 'AUTO' | 'MANUAL_OVERRIDE';
  // 2609_22/D3: 'MANUAL_OVERRIDE' = 이 채널에서 정한 옵션명. 레거시 응답 undefined → AUTO 취급.
  optionNameSource?: 'AUTO' | 'MANUAL_OVERRIDE';
  // 2609_22/D2: 마스터에 대응 옵션이 없는 채널 전용 옵션.
  channelOnly?: boolean;
  // 2609_61: 쿠팡 vendorItemId(화면 용어 「옵션 ID」). 승인 후에만 값이 있다(미승인·DRAFT = null).
  // 값이 없는 것은 오류가 아니다 — 경고색으로 그리지 말 것(2609_61/D2).
  platformOptionId?: string | null;
  // 2609_61: 연결된 마스터 옵션 id. null = 채널 전용 옵션(2609_22/D2) = 마스터에 고칠 곳이 없다.
  masterOptionId?: number | null;
  // FEATURE_2610_26 / D50: the Auction price of an ESM option (`sellingPrice` = Gmarket); null / absent elsewhere.
  auctionSellingPrice?: number | null;
  // FEATURE_2610_26 / D53 ②: origin of `auctionSellingPrice`; null / absent elsewhere.
  auctionPriceSource?: 'AUTO' | 'MANUAL_OVERRIDE' | null;
  // FEATURE_2612_13 / D62: sale pause of a linked option of an ACTUAL master; null = selling.
  salePause?: SalePause | null;
}

export interface ListingOptionsResponse {
  productListingId: number;
  status: ListingStatus;
  options: ListingOptionSummary[];
  // true on the set-active, name and stock PUT responses when the listing is already pushed (not DRAFT) -> the change
  // needs [수정 요청]; false on GET and the price PUT, and on the stock PUT of a Coupang, LotteON, 11st or ESM listing
  // (that stock is sent right away — FEATURE_2611_19 / D7).
  needsResync?: boolean;
  // PUT response only (67/68): registration name recomputed from the new active option
  // set. Used to patch just this cell's registrationName without a full matrix reload.
  registrationName?: string;
}

export interface ActiveOptionsRequest {
  activeOptionIds: number[];
}

// Per-channel option stock (102). Partial update, NOT a whole-set replace: only the
// listed options are touched. stockQuantity null = clear the override (inherit master).
export interface OptionStocksRequest {
  stocks: { optionId: number; stockQuantity: number | null }[];
}

// Partial update of channel option selling prices (2609_19). sellingPrice null = back to the calculated price (D3).
// FEATURE_2610_26 / D53 ②: an ESM option also sends `auctionSellingPrice` (null = back to the calculated Auction price);
// other platforms leave it out.
export interface OptionPricesRequest {
  prices: { optionId: number; sellingPrice: number | null; auctionSellingPrice?: number | null }[];
}

// 저장 + 마켓 반영 결과(D5·D6). 부분 성공이 정상 경로다.
// ⚠️ 저장 후 옵션 목록은 `listing` 안에 있다(`options` 가 아니다 — 백엔드 D14).
export interface ChannelPriceUpdateResponse {
  listing: ListingOptionsResponse;
  pushed: number; // 마켓에 실제 반영된 옵션 수
  // Saved locally, not sent: no market number yet (unapproved / DRAFT), a whole-product market (11st · ESM) still
  // missing a market number on an active option, or a switched-off option (FEATURE_2611_19 / D18 · D25).
  skipped: string[];
  failed: { optionName: string; message: string }[]; // 마켓 실패 → 저장되지 않은 옵션
}

// FEATURE_2611_19 / D7: the channel stock save — the same shape as `ChannelPriceUpdateResponse`, but `failed` means the
// stock IS saved and the market refused it (the next [수정 요청] sends it again). On a platform without a stock push all
// three are empty / 0 and `listing.needsResync` keeps its old meaning.
export interface ChannelStockUpdateResponse {
  listing: ListingOptionsResponse;
  pushed: number; // options the market took
  skipped: string[]; // saved, not sent — no market number yet (this option, or another active option of an ESM listing), or switched off
  failed: { optionName: string; message: string }[]; // market refused — the stock stays saved
}

// ── 쿠팡 상품 가져오기 (2609_22) ─────────────────────────────────────────────
// 이미 마켓에 올라가 있는 상품을 마스터의 채널 셀로 편입한다. 읽기 전용 편입이라
// 가져오기 자체는 마켓에 아무것도 쓰지 않는다.

// 2609_22: 미리보기 요청. 판매자·플랫폼은 행에서 받는다(모달에 선택 UI 없음).
export interface ImportPreviewRequest {
  sellerId: number;
  platform: string;
  platformProductId: string;
}

// 2609_22: 가져오기 미리보기(쓰기 없음). components = 수량을 채워야 하는 마스터 구성품 줄(D9).
export interface ImportPreviewResponse {
  productName: string;
  status: string;
  categoryCode: string;
  categoryMatched: boolean;
  categoryWarning: string | null; // D15 문구. 그대로 출력한다(가공 금지)
  channelTags: string[];
  // 2609_63/D11: true = 마스터 연결이 끊긴 기존 판매상품을 재사용한다(새 판매상품을 만들지 않는다).
  // 주문·고객문의·정산 기록이 그대로 따라오므로 사용자에게 반드시 알린다.
  reusesExistingListing: boolean;
  components: { productId: number; brand?: string; productName: string }[];
  options: {
    itemName: string;
    vendorItemId: string | null;
    sellerProductItemId: string | null;
    salePrice: number;
    stockQuantity: number | null;
  }[];
}

export interface ImportOptionSpec {
  vendorItemId: string | null; // 미승인 옵션은 null → 서버가 itemName 으로 매칭
  itemName: string;
  masterOptionName: string; // 기본값 = itemName (D11)
  components: { productId: number; quantity: number }[];
}

// 커밋. 가격·재고·옵션 id 는 보내지 않는다 — 서버가 쿠팡 재조회로 확정한다.
export interface ImportRequest extends ImportPreviewRequest {
  options: ImportOptionSpec[];
}

// ── 미연결 판매상품 검색 (2609_74/D1·D14) ────────────────────────────────────
/** 마스터 연결이 끊긴 판매상품 한 건. 같은 판매자·플랫폼의 것만 온다(서버가 거른다). */
export interface DetachedListing {
  productListingId: number;
  platformProductId: string;
  name: string;
  status: string;
}

export interface DetachedListingQuery {
  sellerId: number;
  platform: string;
  /** 이름 부분일치 또는 쿠팡 상품 ID 완전일치. 생략 = 최근 20건. */
  keyword?: string;
}

// ── 쿠팡 옵션 직접 잇기 (2609_74/D13) ──────────────────────────────────────
/** 쿠팡에 지금 있는 옵션 한 건. */
export interface MarketOption {
  itemName: string | null;
  /** 쿠팡 옵션 ID. 승인 전이면 null — 이을 수 없다. */
  vendorItemId: string | null;
  sellerProductItemId: string | null;
  salePrice: number | null;
  /** 이 쿠팡 옵션 ID 를 이미 갖고 있는 우리 채널 옵션. 없으면 null. */
  linkedOptionId: number | null;
  linkedOptionName: string | null;
}

export interface MarketLinkRequest {
  vendorItemId: string;
}

// 채널 옵션명 부분 갱신(2609_22/D3). optionName null = 마스터 옵션명으로 복귀(AUTO).
// 부분 저장이다(재고·판매가와 같은 규칙): 목록에 없는 옵션은 손대지 않는다.
export interface OptionNamesRequest {
  names: { optionId: number; optionName: string | null }[];
}

// [옵션명 일괄 적용] 결과(2609_22/D4).
// ⚠️ `warnings` = 건너뛴 셀·옵션의 **사람이 읽는 문장**이다 — 이름 중복으로 통째로 건너뛴 셀
// (`옵션명 중복으로 건너뜀: listingId=12`) · 이름이 잠긴 옵션(`심사 중이라 건너뜀: listingId=12, option=…`, 2609_74/D32).
// id 배열이 아니므로 파싱하지 말고 그대로 나열한다. 구버전 응답 대비 화면에서는 `?? []` 로 읽는다.
export interface ApplyOptionNamesResponse {
  updatedCells: number;
  updatedOptions: number;
  warnings: string[];
}

/** 2609_74/D15: 채널 단위 「마스터 옵션명 반영」 결과. */
export interface ChannelApplyOptionNamesResponse {
  updatedOptions: number;
  /** 이름이 잠겨 건너뛴 옵션의 현재 채널 옵션명(쿠팡에 올렸고 옵션 ID 없음 · 판매상품이 승인반려 아님 — D32·D33). */
  skippedAwaitingId: string[];
}

// ── 「마켓 상품으로 등록」 preview (2609_45 → 2609_79) ─────────────────────────────
// Reads options · category · attributes from one market product id before a master exists (0 writes).
// 🔁 2609_79 / UX D70: the 「마스터 + 옵션 + 셀 한 번에 만들기」 commit is gone — for 「새 마스터」 the 3-pane page
// creates the master, then attaches the listing with the import above (importListing).
// 🔴 Names · paths are platform neutral (D17). The Coupang name remains only in screen texts.

export interface MasterFromChannelPreviewRequest {
  sellerId: number;
  platform: string;
  platformProductId: string;
}

/** 마켓 옵션 하나의 현재 모습(미리보기). 가격·재고는 표시 전용 — 커밋 때 서버가 재조회해 확정한다. */
export interface MasterFromChannelOption {
  itemName: string;
  platformOptionId: string | null;
  sellerProductItemId: string | null;
  salePrice: number;
  stockQuantity: number | null;
  /** D4-1: 이 옵션 고유 속성(= commonAttributes 와 값이 다른 항목만). 마스터 옵션에 저장된다. */
  attributes: Record<string, string>;
}

/** 미리보기 결과(쓰기 0회). 응답을 캐시하지 않는다 — 가격·재고는 변한다. */
export interface MasterFromChannelPreview {
  productName: string | null;
  suggestedMasterName: string | null;
  status: string;
  categoryCode: string | null;
  suggestedCategoryId: number | null;
  suggestedCategoryName: string | null;
  /** false = 역조회 실패 → 화면이 표준 카테고리 선택을 필수로 만든다(D2). */
  categoryResolved: boolean;
  options: MasterFromChannelOption[];
  /** D4-1: 전 옵션이 같은 키·값으로 갖는 속성 = 마스터로 가는 몫. */
  commonAttributes: Record<string, string>;
  /** D4-2: 고시는 품목군 단위라 옵션에 따라 갈리지 않는다(마스터에만). */
  notices: Record<string, string>;
  noticeGroup: string | null;
  /** 2609_66: 연결이 끊긴 기존 판매상품을 재사용한다(새 셀을 만들지 않는다). */
  reusesExistingListing: boolean;
}


/**
 * FEATURE_2610_27 / D2 · D5 · D11 · D12 and FEATURE_2610_28 / D7 · D12 · D13 · D21 · D22: the margin of one price on one
 * site — server `ListingMarginResponse.SiteMargin`. Every amount is null and `components` is empty when the margin
 * cannot be calculated; `reason` then says why.
 */
export interface SiteMargin {
  /** 'COUPANG' · 'ELEVENST' · 'GMARKET' · 'AUCTION' (FEATURE_2610_28 / D21) · 'LOTTEON' (FEATURE_2610_24). */
  site: string;
  /** KST wall clock 'yyyy-MM-ddTHH:mm:ss…' (D32); null = never confirmed, and always null on a preview. */
  marketPriceAt: string | null;
  /** The price live on the market; null = unknown. */
  marketPrice: number | null;
  systemPrice: number | null;
  /** marketPrice ?? systemPrice (D2); for a preview = the price typed in. */
  judgedPrice: number | null;
  /** true = no market price, the system price was judged (D2). */
  marketPriceMissing: boolean;
  costSum: number | null;
  /** FEATURE_2610_28 / D7 · D14 · D15: the components behind `costSum`, in BOM order. */
  components: CostComponent[];
  delivery: number | null;
  box: number | null;
  /** FEATURE_2610_28 / D12: the sale commission rate with VAT (0.119 = 11.9%). */
  commissionRate: number | null;
  /** FEATURE_2610_28 / D12: the sale commission in won. */
  commissionAmount: number | null;
  /** FEATURE_2610_28 / D12: the 11st · ESM delivery-fee commission in won; 0 on every other site. */
  shippingFeeCommission: number | null;
  /** commissionAmount + shippingFeeCommission. */
  feeAmount: number | null;
  marginAmount: number | null;
  /** 0.1234 = 12.34%. */
  marginRate: number | null;
  breakEvenPrice: number | null;
  /** FEATURE_2610_28 / D13: the margin preset's minimum amount; null = unset. */
  minMarginAmount: number | null;
  /** FEATURE_2610_28 / D13: the margin preset's minimum rate; null = unset. */
  minMarginRate: number | null;
  /** Under the margin preset's minimum amount or rate (D5). */
  below: boolean;
  reason: string | null;
}

/** FEATURE_2610_28 / D7 · D14: one component of `costSum`; `unitPrice` · `amount` null = 「단가 없음」. */
export interface CostComponent {
  productName: string;
  quantity: number;
  unitPrice: number | null;
  amount: number | null;
}

/** FEATURE_2610_27 / D3 · FEATURE_2610_28 / D20: one option of `GET /api/admin/product-listings/{id}/margins`. */
export interface OptionMargin {
  optionId: number;
  optionName: string;
  /** One per site — Gmarket then Auction on an ESM option (FEATURE_2610_28 / D20 · D21). */
  sites: SiteMargin[];
}

export interface ListingMarginResponse {
  listingId: number;
  platform: string;
  options: OptionMargin[];
}

/** FEATURE_2610_27 / D6 · D20: `POST …/options/{optionId}/margin-preview` body. */
export interface MarginPreviewRequest {
  price: number;
  /** FEATURE_2610_28 / D20 · D21: the site the price is for — the listing's platform, or 'GMARKET' · 'AUCTION' on ESM. */
  site: string;
}
