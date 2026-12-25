'use client';

import { Fragment, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Spinner } from '@/presentation/components/Spinner';
import { TagChipsInput } from '@/presentation/components/TagChipsInput';
import { ListingRegistrationUseCase } from '@/application/usecases/ListingRegistrationUseCase';
import { ListingRegistrationRepositoryImpl } from '@/infrastructure/repositories/ListingRegistrationRepositoryImpl';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { toast } from '@/infrastructure/stores/toastStore';
import type { GeneratedProductResponse, OptionMargin } from '@/domain/entities/ListingRegistrationEntity';
import { CopyIdButton } from './CopyIdButton';
import { DataCard, DataCardSwitch } from '@/presentation/components/DataCard';
import { MarginBreakdown, MarginSummary } from './ListingMargin';
import { MarketOptionLinkModal } from './MarketOptionLinkModal';

const CHANNEL_ONLY_REASON = '마스터 옵션이 없는 채널 전용 옵션입니다';
const OPTION_LINK_UNKNOWN_REASON = '채널별 옵션을 불러오지 못해 연결된 마스터 옵션을 알 수 없습니다';
/**
 * FEATURE_2610_13 / D128 · D130, FEATURE_2610_26 / D41 and FEATURE_2610_24 / D32: platforms whose [마켓 옵션 연결] is
 * disabled, and why.
 */
const OPTION_LINK_UNSUPPORTED_REASONS: Record<string, string> = {
  ELEVENST: '11번가 옵션 연결은 아직 지원하지 않습니다',
  ESM: 'G마켓 · 옥션 옵션 연결은 아직 지원하지 않습니다',
  LOTTEON: '롯데ON 옵션 연결은 아직 지원하지 않습니다',
};
const OPTION_ID_PENDING_HINT = '승인 후 부여';
/** FEATURE_2611_11 / D19 · FEATURE_2610_24 / D53: platforms whose listing has no 「등록상품명」 line. */
const NO_REGISTRATION_NAME_PLATFORMS = new Set(['ELEVENST', 'ESM', 'LOTTEON']);

/**
 * 마켓에 이미 올라간 옵션은 끌 수 없는 이유(사용자 결정 2026-08-29). 승인된 마켓 옵션은 물리적으로
 * 삭제되지 않아 백엔드(87)가 해제를 400 으로 막는다 → 올릴 옵션 고르기 창(`ListingOptionPickerDialog`)이
 * 체크를 먼저 잠근다.
 */
export const MARKET_OPTION_LOCK_REASON = '마켓에 등록된 옵션은 뺄 수 없습니다.';

const TAG_LOADING_TEXT = '태그 확인 중';
const TAG_UNREAD_TEXT = '태그를 읽지 못했습니다';
const TAG_NOT_ACCEPTED_SUMMARY = '태그 안 받는 마켓';
const TAG_NOT_ACCEPTED_NOTICE = '이 마켓은 검색 태그를 받지 않습니다.';
const TAG_LOCKED_SUMMARY = '태그는 판매자센터에서 관리';
const TAG_LOCKED_NOTICE =
  '롯데ON은 처음 올릴 때만 태그를 보냅니다. 올린 뒤에는 판매자센터에서 고쳐 주세요.';
const TAG_EDIT_HINT = '마스터 태그는 자동으로 함께 보냅니다. 이 상품에만 더할 태그를 넣으세요.';
const TAG_MARKET_NOTE = '마스터 태그는 붙지 않습니다.';
const TAG_MARKET_EDIT_HINT = '마켓에서 가져온 태그를 고칩니다. 마스터 태그는 붙지 않습니다.';

/** What the tag area of a listing shows (FEATURE_2612_18 / D3 · D20). */
type ListingTagView =
  | { kind: 'LOADING' | 'UNREAD' | 'NOT_ACCEPTED' | 'LOCKED' }
  | {
      kind: 'MARKET' | 'MERGED';
      tags: string[];
      masterTags: string[];
      sentTags: string[];
      cutTags: string[];
      tagLimit: number;
    };

/** The order of the checks matters — the first match wins (FEATURE_2612_18 / D6 · D7 · D11 · D13). */
function listingTagView(
  gen: GeneratedProductResponse | null | undefined,
  usesMarketTags: boolean,
): ListingTagView {
  if (gen === undefined) return { kind: 'LOADING' };
  if (gen === null || gen.sentTags === undefined) return { kind: 'UNREAD' };
  if (gen.tagLimit === 0) return { kind: 'NOT_ACCEPTED' };
  if (gen.tagsLockedOnMarket === true) return { kind: 'LOCKED' };
  return {
    kind: usesMarketTags ? 'MARKET' : 'MERGED',
    tags: gen.tags ?? [],
    masterTags: gen.masterTags ?? [],
    sentTags: gen.sentTags,
    cutTags: gen.cutTags ?? [],
    tagLimit: gen.tagLimit ?? 0,
  };
}

/** Tag part of the fold line. */
function tagSummaryText(view: ListingTagView): string {
  switch (view.kind) {
    case 'LOADING':
      return TAG_LOADING_TEXT;
    case 'UNREAD':
      return TAG_UNREAD_TEXT;
    case 'NOT_ACCEPTED':
      return TAG_NOT_ACCEPTED_SUMMARY;
    case 'LOCKED':
      return TAG_LOCKED_SUMMARY;
    default:
      return `태그 ${view.sentTags.length}개`;
  }
}

/** Unfolded text of the states that show no tag list. */
const TAG_NOTICES: Record<'LOADING' | 'UNREAD' | 'NOT_ACCEPTED' | 'LOCKED', string> = {
  LOADING: TAG_LOADING_TEXT,
  UNREAD: TAG_UNREAD_TEXT,
  NOT_ACCEPTED: TAG_NOT_ACCEPTED_NOTICE,
  LOCKED: TAG_LOCKED_NOTICE,
};

interface TagGroupProps {
  title: string;
  tags: string[];
  /** Tags the market does not get → dimmed text. */
  faded?: boolean;
  action?: ReactNode;
  note?: string;
  /** While editing: drawn in place of the chips and the note. */
  editor?: ReactNode;
}

/** One titled tag list of the unfolded tag area. */
function TagGroup({ title, tags, faded = false, action, note, editor }: TagGroupProps) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`text-xs ${faded ? 'text-gray-400' : 'text-gray-500'}`}>{title}</span>
        {action}
      </div>
      {editor ? (
        editor
      ) : (
        <>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {tags.length > 0 ? (
              tags.map((tag, i) => (
                <span
                  key={`${tag}-${i}`}
                  className={`rounded bg-gray-100 px-2 py-0.5 text-xs ${faded ? 'text-gray-400' : 'text-gray-800'}`}
                >
                  {tag}
                </span>
              ))
            ) : (
              <span className="text-xs text-gray-400">없음</span>
            )}
          </div>
          {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
        </>
      )}
    </div>
  );
}

export const formatWon = (v: number) => `${v.toLocaleString('ko-KR')}원`;

/**
 * One option's price text (FEATURE_2610_26 / D48 W36): 「G {G마켓 price} · 옥션 {옥션 price}」 on a Gmarket · Auction (ESM)
 * option (`auctionSellingPrice != null`), otherwise `formatWon(sellingPrice)`.
 */
export const formatSitePrices = (sellingPrice: number, auctionSellingPrice?: number | null): string =>
  auctionSellingPrice == null
    ? formatWon(sellingPrice)
    : `G ${formatWon(sellingPrice)} · 옥션 ${formatWon(auctionSellingPrice)}`;

/**
 * 판매상품 옵션 한 줄의 화면용 모양. 두 조회를 합친 것이다 —
 * `generated[].optionPrices`(활성·마켓 잠금·가격·재고, 모든 사용자) 와
 * `channel-options`(옵션 ID·연결된 마스터 옵션, ADMIN 전용).
 */
export interface ListingOptionView {
  optionId: number;
  name: string;
  sellingPrice: number;
  /** FEATURE_2610_26 / D50: the Auction price of an ESM option (`sellingPrice` = Gmarket); null elsewhere. */
  auctionSellingPrice: number | null;
  /** 2609_19: 자동계산가가 아니라 사람이 정한 값. */
  priceManual: boolean;
  /** 실효 재고 = 채널 값 ?? 마스터 상한(103/D5, 백엔드 SSOT). */
  stock: number;
  /** 채널 값이 없어 마스터 값을 따르는 중 → 회색. */
  stockInherited: boolean;
  active: boolean;
  /** 마켓에 올라가 있고 켜져 있다 → 끌 수 없다(87). */
  lockedOff: boolean;
  platformOptionId: string | null;
  /** null = 채널 전용 옵션, undefined = 채널별 옵션 조회 전/실패(연결을 모른다). */
  masterOptionId: number | null | undefined;
}

interface ListingDetailPanelProps {
  listingId: number;
  name: string;
  // Registration name (「등록상품명」): the listing's stored name, else the automatic one (67/68 · FEATURE_2611_11 / D5).
  registrationName: string;
  /** FEATURE_2611_11 / D24: true = `registrationName` is the automatic name → 「자동」 badge. */
  registrationNameAuto: boolean;
  /** Generated values of this listing: undefined = still loading, null = could not be read. */
  gen: GeneratedProductResponse | null | undefined;
  /** This listing uses the tags taken from the market — master tags are not added. */
  usesMarketTags: boolean;
  isAdmin: boolean;
  /**
   * 2609_74/D13: this listing is on a market (has a product ID) — a row with an empty option ID shows
   * [마켓 옵션 연결]. The link window is for Coupang listings; on an 11st or ESM listing the button is disabled
   * (FEATURE_2610_13 / D128 · FEATURE_2610_26 / D41).
   */
  onMarket: boolean;
  /**
   * The listing's platform — `'ELEVENST'` and `'ESM'` disable [마켓 옵션 연결] with a reason (FEATURE_2610_13 / D128 ·
   * D130 · FEATURE_2610_26 / D41).
   */
  platform: string;
  options: ListingOptionView[];
  /** 옵션 조회가 아직 안 끝났다 — 빈 목록("옵션 없음")과 구분해 스피너를 보여준다. */
  optionsLoading: boolean;
  /** 옵션 행 [수정] — 지금은 「상품 기본 정보 > 옵션」의 그 옵션으로 보낸다(추후 옵션 상세 페이지). */
  onEditMasterOption: (masterOptionId: number) => void;
  onSaved: () => void;
  /** 한 번 더 접는 「태그 · 이미지 · 상세페이지」 안에 들어갈 썸네일·상세 미리보기(부모가 그린다). */
  thumbnail: ReactNode;
  detailThumb: ReactNode;
}

/**
 * Body of an expanded listing row = name · option table · (folded once more) tags · images · detail page.
 * File: src/app/dashboard/master-products/[id]/components/ListingDetailPanel.tsx
 *
 * - 「노출상품명」: [수정] toggles view ↔ edit (a blank value cannot be saved). Local save only — the market gets it with
 *   [수정 요청].
 * - 「등록상품명」 (67/68 · FEATURE_2611_11 / D5 · D19 · D24): automatic value from the channel's active options unless a
 *   person stored one. 「자동」 badge only for the automatic value; ADMIN [수정] stores a name, [자동 이름으로 되돌리기] clears
 *   it. Not drawn on an 11st or ESM listing.
 * - [마켓 기준으로 맞추기] (FEATURE_2611_11 / D9 · D11 · D35): ADMIN, on a market only — takes the names (and photos ·
 *   detail) from the market. No confirm dialog; the server's `imageNotice` is shown as it came.
 * - Option table: option name / price / (ADMIN) margin / stock / option ID / [수정]. 🔴 **This is the one place that
 *   shows options, prices and stock** (the old matrix 「판매가」 column is gone). 🔴 There is no used/unused checkbox (2609_77/D57) —
 *   the options to upload are picked only in the [마켓에 올리기] confirm · [⋯ > 올릴 옵션 고르기] window; here unused
 *   options are only dimmed + 「(미사용)」. [수정] does not edit the option, it goes to the editing place (2609_61/D7).
 *   When the option ID is empty and the listing is on a market, that cell shows [마켓 옵션 연결] (2609_74/D13) —
 *   disabled with a reason on an 11st or ESM listing (FEATURE_2610_13 / D128 · D130 · FEATURE_2610_26 / D41).
 * - Tags (FEATURE_2612_18 / D3 · D20): the fold line counts the tags the market gets; unfolded = master tags · channel tags ([수정]) · tags to send · tags cut by the limit. All values come from the server (gen) — never merged or cut here.
 * - Margin (FEATURE_2610_27 / D1 · D9 · D10 · D11): ADMIN only. Asked once when this panel opens and again whenever a save
 *   changes a price — never from the market (D13). Clicking the margin (「▸」 closed · 「▾」 open) opens the breakdown
 *   under that option — one formula per site (FEATURE_2610_28 / D4 · D8 · D9).
 *
 * Every save refreshes through the parent reload (onSaved).
 */
export function ListingDetailPanel({
  listingId,
  name,
  registrationName,
  registrationNameAuto,
  gen,
  usesMarketTags,
  isAdmin,
  onMarket,
  platform,
  options,
  optionsLoading,
  onEditMasterOption,
  onSaved,
  thumbnail,
  detailThumb,
}: ListingDetailPanelProps) {
  const listingUseCase = useMemo(
    () => new ListingRegistrationUseCase(new ListingRegistrationRepositoryImpl()),
    [],
  );

  // Display name (노출상품명)
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(name);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState('');

  // Registration name (「등록상품명」, FEATURE_2611_11 / D5)
  const [isEditingRegName, setIsEditingRegName] = useState(false);
  const [regNameDraft, setRegNameDraft] = useState(registrationName);
  const [savingRegName, setSavingRegName] = useState(false);
  const [regNameError, setRegNameError] = useState('');

  // [마켓 기준으로 맞추기] (FEATURE_2611_11 / D9 · D11)
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');

  // Channel raw tags
  const [isEditingTags, setIsEditingTags] = useState(false);
  const [tagsDraft, setTagsDraft] = useState<string[]>([]);
  const [savingTags, setSavingTags] = useState(false);
  const [tagsError, setTagsError] = useState('');

  const [extrasOpen, setExtrasOpen] = useState(false);

  // 2609_74/D13: 쿠팡 옵션과 직접 이을 채널 옵션. null = 닫힘.
  const [linkTarget, setLinkTarget] = useState<{ optionId: number; name: string } | null>(null);

  // FEATURE_2610_27: margins by option id (null = not loaded yet) and the options whose breakdown is open.
  const [margins, setMargins] = useState<Record<number, OptionMargin> | null>(null);
  const [marginsError, setMarginsError] = useState('');
  const [openMargins, setOpenMargins] = useState<Set<number>>(new Set());
  // A save reloads the options with new prices → this key changes → the margins are asked again.
  const priceKey = options.map((o) => `${o.optionId}:${o.sellingPrice}:${o.auctionSellingPrice}`).join('|');

  useEffect(() => {
    if (!isAdmin) return;
    let alive = true;
    (async () => {
      setMarginsError('');
      try {
        const res = await listingUseCase.getListingMargins(listingId);
        if (alive) setMargins(Object.fromEntries(res.options.map((m) => [m.optionId, m])));
      } catch (e: unknown) {
        if (alive) setMarginsError(extractErrorMessage(e, '마진을 불러오지 못했습니다.'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [listingUseCase, listingId, isAdmin, priceKey]);

  const toggleMargin = (optionId: number) =>
    setOpenMargins((prev) => {
      const next = new Set(prev);
      if (next.has(optionId)) next.delete(optionId);
      else next.add(optionId);
      return next;
    });

  const marginCell = (optionId: number) => {
    if (marginsError) {
      return (
        <span className="text-gray-400" title={marginsError}>
          –
        </span>
      );
    }
    if (margins == null) return <Spinner size={12} />;
    const m = margins[optionId];
    if (m == null) return <span className="text-gray-400">–</span>;
    return (
      <button
        type="button"
        onClick={() => toggleMargin(optionId)}
        aria-expanded={openMargins.has(optionId)}
        className="flex w-full items-start justify-end gap-1 text-right hover:underline"
      >
        <span>
          <MarginSummary margin={m} />
        </span>
        <span className="text-gray-500">{openMargins.has(optionId) ? '▾' : '▸'}</span>
      </button>
    );
  };

  // The option ID cell and the [수정] button of an option — shared by the table and the narrow-screen cards.
  const optionIdCell = (o: (typeof options)[number]) => (
    <>
      {/* 2609_61/D2: 옵션 ID 는 승인 후에 생긴다 — 없다고 경고색으로 그리지 않는다. */}
      {o.platformOptionId ? (
        <span className="flex min-w-0 items-center gap-1">
          <span className={`truncate font-mono tabular-nums ${o.active ? 'text-gray-600' : 'text-gray-400'}`}>
            {o.platformOptionId}
          </span>
          <CopyIdButton value={o.platformOptionId} />
        </span>
      ) : isAdmin && onMarket && o.masterOptionId !== undefined ? (
        // 2609_74/D13: the listing is on a market but the option ID is empty → a person links it.
        // undefined = channel options not loaded yet / failed — whether an option ID exists is unknown.
        // FEATURE_2610_13 / D128 · D130 · FEATURE_2610_26 / D41: on an 11st or ESM listing the button
        // stays visible but disabled, with the reason in `title`.
        <button
          type="button"
          onClick={() => setLinkTarget({ optionId: o.optionId, name: o.name })}
          disabled={OPTION_LINK_UNSUPPORTED_REASONS[platform] != null}
          title={OPTION_LINK_UNSUPPORTED_REASONS[platform]}
          className="rounded border border-gray-300 px-1.5 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100 disabled:text-gray-400 disabled:hover:bg-transparent"
        >
          마켓 옵션 연결
        </button>
      ) : (
        <span className="text-gray-400" title={OPTION_ID_PENDING_HINT}>
          –
        </span>
      )}
    </>
  );

  const editButton = (o: (typeof options)[number]) => (
    <button
      type="button"
      onClick={o.masterOptionId == null ? undefined : () => onEditMasterOption(o.masterOptionId as number)}
      disabled={o.masterOptionId == null}
      title={
        o.masterOptionId === null
          ? CHANNEL_ONLY_REASON
          : o.masterOptionId === undefined
            ? OPTION_LINK_UNKNOWN_REASON
            : undefined
      }
      className="rounded border border-gray-300 px-1.5 py-0.5 text-[11px] font-medium text-gray-700 hover:bg-gray-100 disabled:text-gray-400 disabled:hover:bg-transparent"
    >
      수정
    </button>
  );

  // Narrow-screen cards (FEATURE_2610_31 D14 · D25): the app's option card — bold name, then 「가격」 · 「마진」 (admin,
  // tap to open the breakdown) · 「재고」 · 「옵션 ID」 lines and [수정] at the bottom. Floating cards — the panel sits inside a
  // matrix row.
  const renderOptionCards = () =>
    options.map((o) => {
      const dim = o.active ? 'text-gray-900' : 'text-gray-400';
      const openMargin = isAdmin && openMargins.has(o.optionId) ? margins?.[o.optionId] : undefined;
      return (
        <DataCard
          key={o.optionId}
          title={
            <span className={dim}>
              {o.name}
              {!o.active && <span className="ml-1 text-[10px]">(미사용)</span>}
            </span>
          }
          body={
            <div className="space-y-0.5 text-xs">
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-gray-500">가격:</span>
                <span className={`tabular-nums ${dim}`}>
                  {formatSitePrices(o.sellingPrice, o.auctionSellingPrice)}
                </span>
                {o.priceManual && (
                  <span className="rounded bg-amber-50 px-1 text-[10px] text-amber-800">수동</span>
                )}
              </div>
              {isAdmin && (
                <div className="flex flex-wrap items-start gap-1">
                  <span className="text-gray-500">마진:</span>
                  {marginCell(o.optionId)}
                </div>
              )}
              {openMargin != null && <MarginBreakdown margin={openMargin} />}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-gray-500">재고:</span>
                <span className={`tabular-nums ${o.active && !o.stockInherited ? 'text-gray-900' : 'text-gray-500'}`}>
                  {o.stock}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-gray-500">옵션 ID:</span>
                {optionIdCell(o)}
              </div>
            </div>
          }
          actions={isAdmin ? editButton(o) : undefined}
        />
      );
    });

  const trimmedName = nameDraft.trim();

  const startEditName = () => {
    setNameDraft(name);
    setNameError('');
    setIsEditingName(true);
  };

  const saveName = async () => {
    if (!trimmedName) return;
    setSavingName(true);
    setNameError('');
    try {
      await listingUseCase.updateDisplayName(listingId, { name: trimmedName });
      setIsEditingName(false);
      onSaved();
    } catch {
      setNameError('노출상품명 저장에 실패했습니다.');
    } finally {
      setSavingName(false);
    }
  };

  const trimmedRegName = regNameDraft.trim();

  const startEditRegName = () => {
    setRegNameDraft(registrationName);
    setRegNameError('');
    setIsEditingRegName(true);
  };

  // null = [자동 이름으로 되돌리기] (clears the stored name).
  const saveRegName = async (value: string | null) => {
    if (value !== null && !value) return;
    setSavingRegName(true);
    setRegNameError('');
    try {
      await listingUseCase.updateRegistrationName(listingId, { registrationName: value });
      setIsEditingRegName(false);
      onSaved();
    } catch {
      setRegNameError('등록상품명 저장에 실패했습니다.');
    } finally {
      setSavingRegName(false);
    }
  };

  const syncFromMarket = async () => {
    setSyncing(true);
    setSyncError('');
    try {
      const res = await listingUseCase.syncFromMarket(listingId);
      // Success goes to the shared toast, before onSaved() reloads the matrix and this panel closes (PLAN R24).
      toast.success('마켓 기준으로 맞췄습니다.');
      if (res.imageNotice) toast.error(res.imageNotice);
      onSaved();
    } catch (e: unknown) {
      setSyncError(extractErrorMessage(e, '마켓 기준으로 맞추지 못했습니다.'));
    } finally {
      setSyncing(false);
    }
  };

  const startEditTags = () => {
    setTagsDraft(gen?.tags ?? []);
    setTagsError('');
    setIsEditingTags(true);
  };

  const saveTags = async () => {
    setSavingTags(true);
    setTagsError('');
    try {
      await listingUseCase.updateTags(listingId, { tags: tagsDraft });
      setIsEditingTags(false);
      onSaved();
    } catch {
      setTagsError('태그 저장에 실패했습니다.');
    } finally {
      setSavingTags(false);
    }
  };

  const tagView = listingTagView(gen, usesMarketTags);

  const tagEditButton = isAdmin && !isEditingTags && (
    <button
      type="button"
      onClick={startEditTags}
      className="rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
    >
      수정
    </button>
  );

  const renderTagEditor = (hint: string) =>
    isEditingTags && (
      <div className="mt-1">
        <TagChipsInput tags={tagsDraft} onChange={setTagsDraft} disabled={savingTags} />
        <p className="mt-1 text-xs text-gray-500">{hint}</p>
        <div className="mt-1 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={saveTags}
            disabled={savingTags}
            className="flex items-center gap-1 rounded border border-blue-300 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
          >
            {savingTags ? <Spinner size={12} label="저장 중" /> : '저장'}
          </button>
          <button
            type="button"
            onClick={() => setIsEditingTags(false)}
            disabled={savingTags}
            className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            취소
          </button>
        </div>
      </div>
    );

  return (
    <div className="space-y-3 border-t border-gray-100 bg-gray-50/70 py-3 pl-12 pr-4">
      {/* 노출상품명 */}
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
        <span className="w-16 shrink-0 text-xs font-semibold text-gray-500">노출상품명</span>
        {isEditingName ? (
          <>
            <input
              type="text"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              disabled={savingName}
              className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-sm"
            />
            <button
              type="button"
              onClick={saveName}
              disabled={savingName || !trimmedName}
              className="flex items-center gap-1 rounded border border-blue-300 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
            >
              {savingName ? <Spinner size={12} label="저장 중" /> : '저장'}
            </button>
            <button
              type="button"
              onClick={() => setIsEditingName(false)}
              disabled={savingName}
              className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
            >
              취소
            </button>
          </>
        ) : (
          <>
            <span className="min-w-0 break-words font-medium text-gray-900">{name}</span>
            {isAdmin && (
              <button
                type="button"
                onClick={startEditName}
                className="rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
              >
                수정
              </button>
            )}
          </>
        )}
        {nameError && <span className="text-xs text-red-600">{nameError}</span>}
      </div>

      {/* 「등록상품명」 (67/68 · FEATURE_2611_11 / D5 · D24): stored name, else automatic. No line on 11st · ESM (D19). */}
      {!NO_REGISTRATION_NAME_PLATFORMS.has(platform) && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
          <span className="w-16 shrink-0 text-xs font-semibold text-gray-500">등록상품명</span>
          {isEditingRegName ? (
            <>
              <input
                type="text"
                value={regNameDraft}
                onChange={(e) => setRegNameDraft(e.target.value)}
                disabled={savingRegName}
                className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-sm"
              />
              <button
                type="button"
                onClick={() => saveRegName(trimmedRegName)}
                disabled={savingRegName || !trimmedRegName}
                className="flex items-center gap-1 rounded border border-blue-300 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 disabled:opacity-50"
              >
                {savingRegName ? <Spinner size={12} label="저장 중" /> : '저장'}
              </button>
              <button
                type="button"
                onClick={() => setIsEditingRegName(false)}
                disabled={savingRegName}
                className="rounded border border-gray-300 px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
              >
                취소
              </button>
            </>
          ) : (
            <>
              <span className="min-w-0 break-words text-gray-900">{registrationName}</span>
              {registrationNameAuto && (
                <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-medium text-gray-600">자동</span>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={startEditRegName}
                  disabled={savingRegName}
                  className="rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                >
                  수정
                </button>
              )}
              {isAdmin && !registrationNameAuto && (
                <button
                  type="button"
                  onClick={() => saveRegName(null)}
                  disabled={savingRegName}
                  className="flex items-center gap-1 rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                >
                  {savingRegName ? <Spinner size={12} label="저장 중" /> : '자동 이름으로 되돌리기'}
                </button>
              )}
            </>
          )}
          {regNameError && <span className="text-xs text-red-600">{regNameError}</span>}
        </div>
      )}

      {/* [마켓 기준으로 맞추기] (FEATURE_2611_11 / D9 · D11): ADMIN, listings on a market only, no confirm dialog. Success = toast (R24). */}
      {isAdmin && onMarket && (
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-700">
          <span className="w-16 shrink-0" aria-hidden />
          <button
            type="button"
            onClick={syncFromMarket}
            disabled={syncing}
            className="flex items-center gap-1 rounded border border-gray-300 px-2 py-0.5 text-xs font-medium text-gray-700 hover:bg-gray-100 disabled:opacity-50"
          >
            {syncing ? <Spinner size={12} label="맞추는 중" /> : '마켓 기준으로 맞추기'}
          </button>
          {syncError && <span className="text-xs text-red-600">{syncError}</span>}
        </div>
      )}

      {/* 옵션 표 — 옵션·가격·재고를 보여주는 유일한 자리.
          ⚠️ 열 폭이 고정이라 좁은 칸([상품 관계 한눈에 보기] 오른쪽 20rem)에서는 옵션명 칸이 눌려 깨진다 →
          표에 최소폭을 주고 이 상자 안에서만 가로 스크롤한다(사용자 결정 2026-10-08). 표 안에 드롭다운 없음. */}
      <DataCardSwitch
        placement="nested"
        renderCards={renderOptionCards}
        ready={options.length > 0}
        className="overflow-x-auto rounded border border-gray-200 bg-white"
      >
        {optionsLoading && options.length === 0 ? (
          <div className="px-3 py-2">
            <Spinner size={12} label="옵션 불러오는 중" />
          </div>
        ) : options.length === 0 ? (
          <p className="px-3 py-2 text-xs text-gray-400">옵션 없음</p>
        ) : (
          <table className={`w-full ${isAdmin ? 'min-w-[43rem]' : 'min-w-[34rem]'} table-fixed text-xs`}>
            <thead className="border-b border-gray-200 bg-gray-100 text-left text-gray-600">
              <tr>
                <th className="px-2 py-1.5 font-medium">옵션명</th>
                <th className="w-28 px-2 py-1.5 text-right font-medium">가격</th>
                {isAdmin && <th className="w-36 px-2 py-1.5 text-right font-medium">마진</th>}
                <th className="w-16 px-2 py-1.5 text-right font-medium">재고</th>
                <th className="w-40 px-2 py-1.5 font-medium">옵션 ID</th>
                {isAdmin && <th className="w-14 px-2 py-1.5" aria-label="수정" />}
              </tr>
            </thead>
            <tbody>
              {options.map((o) => {
                const dim = o.active ? '' : 'text-gray-400';
                const openMargin = isAdmin && openMargins.has(o.optionId) ? margins?.[o.optionId] : undefined;
                return (
                  <Fragment key={o.optionId}>
                  <tr className="border-t border-gray-100">
                    <td className={`truncate px-2 py-1.5 ${o.active ? 'text-gray-900' : dim}`} title={o.name}>
                      {o.name}
                      {!o.active && <span className="ml-1 text-[10px]">(미사용)</span>}
                    </td>
                    <td className={`px-2 py-1.5 text-right tabular-nums ${dim}`}>
                      {formatSitePrices(o.sellingPrice, o.auctionSellingPrice)}
                      {/* 2609_19: 사람이 정한 값 표식. 재고의 '상속=회색' 과는 다른 규칙이다. */}
                      {o.priceManual && (
                        <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] text-amber-700">
                          수동
                        </span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-2 py-1.5 text-right tabular-nums">{marginCell(o.optionId)}</td>
                    )}
                    <td
                      className={`px-2 py-1.5 text-right tabular-nums ${
                        o.active && !o.stockInherited ? '' : 'text-gray-400'
                      }`}
                    >
                      {o.stock}
                    </td>
                    <td className="px-2 py-1.5">{optionIdCell(o)}</td>
                    {isAdmin && <td className="px-2 py-1.5 text-right">{editButton(o)}</td>}
                  </tr>
                  {openMargin != null && (
                    <tr className="border-t border-gray-100 bg-gray-50">
                      <td colSpan={6} className="px-2 py-1.5">
                        <MarginBreakdown margin={openMargin} />
                      </td>
                    </tr>
                  )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </DataCardSwitch>

      {/* 태그·이미지·상세페이지 = 한 번 더 접는다(자주 보지 않는 값). */}
      <div>
        <button
          type="button"
          onClick={() => setExtrasOpen((v) => !v)}
          aria-expanded={extrasOpen}
          className="flex items-center gap-1 text-xs font-medium text-gray-600 hover:text-gray-900"
        >
          {extrasOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          {tagSummaryText(tagView)} · 이미지 · 상세페이지
        </button>
        {extrasOpen && (
          <div className="mt-2 space-y-3 pl-5">
            <div className="flex flex-wrap items-start gap-2 text-sm text-gray-700">
              <span className="w-16 shrink-0 pt-0.5 text-xs font-semibold text-gray-500">태그</span>
              {tagView.kind === 'MARKET' || tagView.kind === 'MERGED' ? (
                <div className="min-w-0 flex-1 space-y-2">
                  {tagView.kind === 'MARKET' ? (
                    <TagGroup
                      title={`마켓에서 가져온 태그 ${tagView.tags.length}개`}
                      tags={tagView.tags}
                      action={tagEditButton}
                      note={TAG_MARKET_NOTE}
                      editor={renderTagEditor(TAG_MARKET_EDIT_HINT)}
                    />
                  ) : (
                    <>
                      <TagGroup title={`마스터 태그 ${tagView.masterTags.length}개`} tags={tagView.masterTags} />
                      <TagGroup
                        title={`채널 추가 ${tagView.tags.length}개`}
                        tags={tagView.tags}
                        action={tagEditButton}
                        editor={renderTagEditor(TAG_EDIT_HINT)}
                      />
                    </>
                  )}
                  <TagGroup title={`마켓에 보낼 태그 ${tagView.sentTags.length}개`} tags={tagView.sentTags} />
                  {tagView.cutTags.length > 0 && (
                    <TagGroup
                      title={`개수 제한(${tagView.tagLimit}개)으로 빠지는 태그 ${tagView.cutTags.length}개`}
                      tags={tagView.cutTags}
                      faded
                    />
                  )}
                  {tagsError && <span className="text-xs text-red-600">{tagsError}</span>}
                </div>
              ) : (
                <span className="min-w-0 flex-1 pt-0.5 text-xs text-gray-500">{TAG_NOTICES[tagView.kind]}</span>
              )}
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <span className="w-16 shrink-0 text-xs font-semibold text-gray-500">이미지</span>
              {thumbnail}
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <span className="w-16 shrink-0 text-xs font-semibold text-gray-500">상세페이지</span>
              {detailThumb}
            </div>
          </div>
        )}
      </div>
      {linkTarget && (
        <MarketOptionLinkModal
          listingId={listingId}
          optionId={linkTarget.optionId}
          optionName={linkTarget.name}
          onClose={() => setLinkTarget(null)}
          onLinked={onSaved}
        />
      )}
    </div>
  );
}
