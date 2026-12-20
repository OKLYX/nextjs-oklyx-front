'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Package,
  Boxes,
  Wallet,
  Tags,
  Store,
  ClipboardList,
  ShoppingCart,
  UserCog,
  Settings,
  LayoutTemplate,
  Receipt,
  type LucideIcon,
} from 'lucide-react';
import { useNavigationStore } from '@/infrastructure/stores/navigationStore';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import { ROUTES } from '@/config/routes';
import { useAlertStore } from '@/infrastructure/stores/alertStore';
import { usePurchaseSettingStore } from '@/infrastructure/stores/purchaseSettingStore';
import { SellerUseCase } from '@/application/usecases/SellerUseCase';
import { SellerRepositoryImpl } from '@/infrastructure/repositories/SellerRepositoryImpl';
import { NavbarHeader } from './NavbarHeader';
import { NavBadge } from './NavBadge';

interface MenuGroup {
  icon: LucideIcon;
  label: string;
  open: boolean;
  toggle: () => void;
  /** `adminOnly` 는 그룹뿐 아니라 항목에도 붙는다 — 공개 그룹 안에 ADMIN 전용 화면이 하나 있을 때
      새 그룹을 만들지 않기 위해서다(예: 비용관리 > 채널 고정비 = `/api/admin/fixed-costs`). */
  items: { href: string; label: string; adminOnly?: boolean; badge?: number; title?: string }[];
  /** Hidden from non-ADMIN users. Kept inline so the display order below is the
      real order — an ADMIN-only group can sit between two public ones. */
  adminOnly?: boolean;
}

interface NavbarProps {
  /**
   * Narrow-screen icon rail mode. When true, the sidebar collapses to icons
   * only and reveals labels/submenus on hover (group-hover) — unless pinned.
   * The hovering/width is driven by the wrapping `group` element in layout.tsx.
   */
  collapsible?: boolean;
  /** Pinned open (hamburger click) — keeps labels visible even without hover. */
  pinned?: boolean;
}

export function Navbar({ collapsible = false, pinned = false }: NavbarProps) {
  const isProductsOpen = useNavigationStore((state) => state.isProductsMenuOpen);
  const isStockOpen = useNavigationStore((state) => state.isStockMenuOpen);
  const isCostsOpen = useNavigationStore((state) => state.isCostsMenuOpen);
  const isUsersOpen = useNavigationStore((state) => state.isUsersMenuOpen);
  const isSalesProductsOpen = useNavigationStore((state) => state.isSalesProductsMenuOpen);
  const isSellersOpen = useNavigationStore((state) => state.isSellersMenuOpen);
  const isOrdersOpen = useNavigationStore((state) => state.isOrdersMenuOpen);
  const isPurchaseOpen = useNavigationStore((state) => state.isPurchaseMenuOpen);
  const isSettingsOpen = useNavigationStore((state) => state.isSettingsMenuOpen);
  const isDesignTemplatesOpen = useNavigationStore((state) => state.isDesignTemplatesMenuOpen);
  const isSettlementOpen = useNavigationStore((state) => state.isSettlementMenuOpen);
  const hasHydrated = useNavigationStore((state) => state.hasHydrated);
  // 처리 대기 건수의 단일 창구(FEATURE_2609_49 · 2609_51 Step 2) — 화면이 자기 목록을 세지 않는다.
  // 🔴 폴링은 `dashboard/layout.tsx` 가 한 번만 돈다. 여기서는 store 를 읽기만 한다.
  const alerts = useAlertStore((state) => state.summary);
  const toggleProductsMenu = useNavigationStore((state) => state.toggleProductsMenu);
  const toggleStockMenu = useNavigationStore((state) => state.toggleStockMenu);
  const toggleCostsMenu = useNavigationStore((state) => state.toggleCostsMenu);
  const toggleUsersMenu = useNavigationStore((state) => state.toggleUsersMenu);
  const toggleSalesProductsMenu = useNavigationStore((state) => state.toggleSalesProductsMenu);
  const toggleSellersMenu = useNavigationStore((state) => state.toggleSellersMenu);
  const toggleOrdersMenu = useNavigationStore((state) => state.toggleOrdersMenu);
  const togglePurchaseMenu = useNavigationStore((state) => state.togglePurchaseMenu);
  const toggleSettingsMenu = useNavigationStore((state) => state.toggleSettingsMenu);
  const toggleDesignTemplatesMenu = useNavigationStore((state) => state.toggleDesignTemplatesMenu);
  const toggleSettlementMenu = useNavigationStore((state) => state.toggleSettlementMenu);
  const user = useAuthStore((state) => state.user);
  // Stock link off (or not loaded yet) hides 「재고 조회」 (FEATURE_2610_09 D71 ②).
  const stockLinked = usePurchaseSettingStore((state) => state.stockLinked);
  const loadPurchaseSetting = usePurchaseSettingStore((state) => state.load);

  useEffect(() => {
    if (!useNavigationStore.persist.hasHydrated()) {
      useNavigationStore.persist.rehydrate();
    }
  }, []);

  useEffect(() => {
    void loadPurchaseSetting();
  }, [loadPurchaseSetting]);

  // FEATURE_2610_19 D53 · D148 ②: 「사업자 간 채무」 shows only with two or more sellers. null = not loaded yet (hidden).
  const [sellerCount, setSellerCount] = useState<number | null>(null);
  useEffect(() => {
    if (user?.role !== 'ADMIN') return;
    void new SellerUseCase(new SellerRepositoryImpl())
      .getAll()
      .then((sellers) => setSellerCount(sellers.length))
      .catch(() => setSellerCount(null));
  }, [user?.role]);

  // Display order. ADMIN-only groups are marked and filtered below rather than
  // appended, so this array reads top-to-bottom exactly as the sidebar renders.
  const allMenuGroups: MenuGroup[] = [
    {
      icon: Tags,
      label: '판매상품',
      open: isSalesProductsOpen,
      toggle: toggleSalesProductsMenu,
      items: [
        { href: ROUTES.MASTER_PRODUCTS, label: '판매상품 마스터 조회' },
        { href: ROUTES.MASTER_PRODUCT_NEW, label: '판매상품 마스터 등록' },
        { href: ROUTES.SALES_PRODUCTS_RETRIEVE, label: '판매상품 조회' },
        { href: ROUTES.MARGIN_POLICIES, label: '마진 프리셋' },
        { href: ROUTES.LISTINGS_SYNC, label: '마켓 반영/승인' },
        { href: ROUTES.LISTINGS_REPRICING, label: '판매가 관리' },
      ],
    },
    {
      icon: ClipboardList,
      label: '주문관리',
      open: isOrdersOpen,
      toggle: toggleOrdersMenu,
      items: [
        // 결제완료 주문 수. 종 배지의 새 주문과 같은 주문 단위지만, 이쪽은 기간 상한이 없어
        // 14일이 지난 결제완료 주문이 있으면 더 크게 나온다(2609_51 D7·D8, 2026-09-16 단위 변경).
        { href: ROUTES.ORDERS_SHIPMENT, label: '출고관리', badge: alerts?.paidOrders, title: '결제완료 주문 수' },
        { href: ROUTES.ORDERS_RETRIEVE, label: '주문내역' },
        { href: ROUTES.ORDERS_CLAIMS, label: '반품/교환', badge: alerts?.openClaims },
        { href: ROUTES.ORDERS_INQUIRIES, label: '고객문의', badge: alerts?.unansweredInquiries },
        { href: ROUTES.ORDERS_SETTINGS, label: '주문관리 설정' },
      ],
    },
    {
      icon: ShoppingCart,
      label: '구매관리',
      open: isPurchaseOpen,
      toggle: togglePurchaseMenu,
      items: [
        { href: ROUTES.PURCHASE_LIST, label: '구매목록' },
        { href: ROUTES.PURCHASE_RECEIPTS, label: '영수증' },
        { href: ROUTES.PURCHASE_SETTINGS, label: '구매관리 설정', adminOnly: true },
      ],
    },
    {
      icon: Package,
      label: '상품관리',
      open: isProductsOpen,
      toggle: toggleProductsMenu,
      items: [
        { href: ROUTES.PRODUCTS_REGISTER, label: '상품등록' },
        { href: ROUTES.PRODUCTS_RETRIEVE, label: '상품조회' },
      ],
    },
    {
      icon: Boxes,
      label: '재고관리',
      open: isStockOpen,
      toggle: toggleStockMenu,
      items: [
        { href: ROUTES.STOCK_IN_OUT, label: '입고·조정' },
        { href: ROUTES.STOCK_OUTBOUND, label: '출고 확인' },
        // FEATURE_2610_19 D117 ①: intake work sits before packing — ADMIN only, stock link on only.
        ...(stockLinked === true ? [{ href: ROUTES.STOCK_INTAKE, label: '입고 작업', adminOnly: true }] : []),
        // FEATURE_2611_34 D4: 「출고 작업」 right after 「입고 작업」 — ADMIN only, stock link on only.
        ...(stockLinked === true ? [{ href: ROUTES.STOCK_OUTBOUND_WORK, label: '출고 작업', adminOnly: true }] : []),
        // 포장 콘솔은 `/api/admin/packing` 전용이다 — 일반 사용자에게 보이면 열자마자 403 이 된다.
        { href: ROUTES.STOCK_PACKING, label: '포장 작업', adminOnly: true },
        // FEATURE_2611_03 D28: packing history follows packing work — ADMIN only (`/api/admin/packing/history`).
        { href: ROUTES.STOCK_PACKING_HISTORY, label: '포장 이력', adminOnly: true },
        ...(stockLinked === true ? [{ href: ROUTES.STOCK_SEARCH, label: '재고 조회' }] : []),
        // FEATURE_2610_19 D148 ①: the daily in/out view follows 「재고 조회」 — stock link on only, ADMIN only
        // (`/api/admin/stock/daily`).
        ...(stockLinked === true ? [{ href: ROUTES.STOCK_DAILY, label: '일별 입출고 내역', adminOnly: true }] : []),
      ],
    },
    {
      // 매출·정산은 ADMIN 전용 API(`/api/admin/sales`, `/api/admin/settlement`)를 쓴다
      // — 일반 사용자에게 메뉴만 보이면 열자마자 403 이 된다(PLAN 2609_30 D17).
      icon: Receipt,
      label: '정산관리',
      open: isSettlementOpen,
      toggle: toggleSettlementMenu,
      adminOnly: true,
      items: [
        { href: ROUTES.SALES_SUMMARY, label: '매출' },
        { href: ROUTES.SETTLEMENT_SHIPPING_COSTS, label: '택배비 내역' },
        { href: ROUTES.SETTLEMENT_PAYOUTS, label: '정산 내역' },
        // FEATURE_2610_19 D51 · D53 · D148 ②: two or more sellers, whatever the stock link.
        ...(sellerCount !== null && sellerCount >= 2
          ? [{ href: ROUTES.SETTLEMENT_SELLER_DEBTS, label: '사업자 간 채무' }]
          : []),
      ],
    },
    {
      icon: Wallet,
      label: '비용관리',
      open: isCostsOpen,
      toggle: toggleCostsMenu,
      items: [
        { href: ROUTES.COSTS_CARRIER, label: '택배비' },
        { href: ROUTES.COSTS_CARRIER_COMPANY, label: '택배사 관리' },
        { href: ROUTES.COSTS_PACKAGE, label: '상자비' },
        { href: ROUTES.COSTS_CATEGORY, label: '카테고리' },
        { href: ROUTES.COSTS_COMMISSION_RATE, label: '수수료' },
        { href: ROUTES.COSTS_FIXED_COST, label: '채널 고정비', adminOnly: true },
      ],
    },
    {
      icon: LayoutTemplate,
      label: '디자인 템플릿 관리',
      open: isDesignTemplatesOpen,
      toggle: toggleDesignTemplatesMenu,
      adminOnly: true,
      items: [
        { href: ROUTES.THUMBNAIL_TEMPLATES, label: '썸네일' },
        { href: ROUTES.DETAIL_TEMPLATES, label: '상세 페이지' },
        { href: ROUTES.PROCESSING_PRESETS, label: '이미지 처리' },
      ],
    },
    {
      icon: Store,
      label: '판매자 관리',
      open: isSellersOpen,
      toggle: toggleSellersMenu,
      items: [{ href: ROUTES.SELLERS_LIST, label: '판매자 관리' }],
    },
    {
      icon: UserCog,
      label: '회원관리',
      open: isUsersOpen,
      toggle: toggleUsersMenu,
      adminOnly: true,
      items: [
        { href: ROUTES.USER_REGISTER, label: '회원등록' },
        { href: ROUTES.USER_MANAGE, label: '회원관리' },
      ],
    },
    {
      icon: Settings,
      label: '설정',
      open: isSettingsOpen,
      toggle: toggleSettingsMenu,
      adminOnly: true,
      items: [
        { href: ROUTES.SETTINGS_LOGGING, label: '로그 설정' },
        { href: ROUTES.SETTINGS_PURCHASE_PLACES, label: '구매처 관리' },
        { href: ROUTES.SETTINGS_ELEVENST_PHOTO_KEY, label: '11번가 사진 조회 키' },
        { href: ROUTES.SETTINGS_DEMO, label: '데모 설정' },
      ],
    },
  ];

  const menuGroups: MenuGroup[] = allMenuGroups
    .filter((menu) => !menu.adminOnly || user?.role === 'ADMIN')
    .map((menu) => ({
      ...menu,
      items: menu.items.filter((item) => !item.adminOnly || user?.role === 'ADMIN'),
    }));

  // Collapsed = icon-only rail. Labels/submenus appear on hover (group-hover)
  // or stay visible when pinned. No-op when not in rail mode.
  const collapsed = collapsible && !pinned;
  const labelCls = collapsed ? 'hidden group-hover:block' : '';
  const subCls = collapsed ? 'hidden group-hover:block' : '';

  return (
    <nav
      className={`${collapsible ? 'w-full' : 'w-56 border-r border-gray-200 bg-white'} min-h-full`}
    >
      {/* Brand header (logo + hamburger pin toggle) — shared with the narrow rail */}
      <NavbarHeader collapsible={collapsible} pinned={pinned} />
      <ul className="space-y-1 py-4">
        {menuGroups.map((menu) => {
          const Icon = menu.icon;
          // 접힌 레일(아이콘만)에서는 항목 라벨이 숨겨지므로 그룹 합계를 아이콘 위에 겹쳐 그린다.
          const groupBadge = menu.items.reduce((sum, item) => sum + (item.badge ?? 0), 0);
          return (
            <li key={menu.label}>
              <button
                onClick={menu.toggle}
                className="w-full text-left py-2 hover:bg-gray-100 transition-colors flex items-center font-semibold text-gray-900"
              >
                {/* Fixed-width centered icon column (w-16) shared across every
                    state — collapsed rail (w-16), expanded rail (w-56) and the
                    wide static sidebar (w-56) — so the icon's x-position never
                    shifts. The collapsed rail is the reference geometry. */}
                <span className="relative flex shrink-0 items-center justify-center w-16">
                  <Icon className="w-6 h-6 shrink-0" />
                  {/* Absolutely positioned so the w-16 rail width and the icon's x-position stay
                      untouched — a sibling in normal flow would shift or clip the icon. */}
                  <span className="absolute top-0 right-3">
                    <NavBadge count={groupBadge} />
                  </span>
                </span>
                <span className={`flex-1 whitespace-nowrap ${labelCls}`}>{menu.label}</span>
                <span className={`pr-4 ${labelCls}`}>
                  {hasHydrated && menu.open ? '▲' : '▼'}
                </span>
              </button>
              {hasHydrated && menu.open && (
                <ul className={`ml-4 space-y-1 mt-2 ${subCls}`}>
                  {menu.items.map((item) => (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        title={item.title}
                        className="block px-4 py-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-700 whitespace-nowrap"
                      >
                        {item.label}
                        <NavBadge count={item.badge} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
