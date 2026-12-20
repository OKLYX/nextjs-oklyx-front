'use client';

import { useRouter } from 'next/navigation';
import { ROUTES } from '@/config/routes';
import { DataCard, DataCardSwitch } from '@/presentation/components/DataCard';
import { ZoomableThumb } from '@/presentation/components/ZoomableThumb';
import { NameText } from '@/presentation/components/NameText';
import { getProductThumbUrl } from '@/infrastructure/utils/imageUrl';
import { detailHrefWithReturn } from '@/infrastructure/utils/listReturn';
import { formatKrw } from '@/infrastructure/utils/money';
import { purchasePlaceNames, type Product } from '@/domain/entities/Product';

interface ProductTableProps {
  products: Product[];
  isLoading: boolean;
  error: string | null;
  currentPage: number;
  pageSize: number;
  /** 목록의 조회 조건(URL 쿼리스트링). 상세에 실어 보내 [← 목록] 이 같은 페이지로 돌아오게 한다. */
  listQuery?: string;
  /** 일괄 조작 대상으로 체크된 물품 id (FEATURE_2609_65). 선택 state 는 컨테이너가 소유한다. */
  selectedIds: number[];
  onToggle: (id: number) => void;
  /** 현재 페이지 전체 선택/해제. 🔴 다른 페이지 물품까지 고르지 않는다. */
  onToggleAll: (checked: boolean) => void;
}

export function ProductTable({
  products,
  isLoading,
  error,
  currentPage,
  pageSize,
  listQuery = '',
  selectedIds,
  onToggle,
  onToggleAll,
}: ProductTableProps) {
  const router = useRouter();
  const openDetail = (id: number) =>
    router.push(detailHrefWithReturn(ROUTES.PRODUCT_DETAIL(id), listQuery));
  // 전체 선택은 **현재 페이지 기준**이다(PLAN D10 — 화면에 보이는 것만 건드린다).
  const allSelected = products.length > 0 && products.every((p) => selectedIds.includes(p.id));

  const formatDate = (dateString: string): string => {
    return dateString.substring(0, 10);
  };

  // Older products were registered without a barcode; keep the column aligned.
  const barcode = (product: Product): string => product.barcodeId || '-';

  // 연결된 판매채널 수. 🔴 `undefined`(백엔드가 아직 안 내려주는 환경) 는 `-`, 0 은 `0` —
  // 「모른다」와 「없다」를 같은 글자로 쓰면 값이 안 보이는 이유를 구분할 수 없다.
  const channelCount = (product: Product) =>
    product.channelCount === undefined || product.channelCount === null ? (
      <span className="text-gray-400">-</span>
    ) : product.channelCount === 0 ? (
      <span className="text-gray-400">0</span>
    ) : (
      <span className="text-gray-900">{product.channelCount}</span>
    );

  // On-hand sum of every seller (FEATURE_2612_14 D15): unknown is 「-」, a negative sum is shown as is in red.
  const totalOnHand = (product: Product) =>
    product.totalOnHand === undefined || product.totalOnHand === null ? (
      <span className="text-gray-400">-</span>
    ) : (
      <span className={product.totalOnHand < 0 ? 'text-red-600' : 'text-gray-900'}>{product.totalOnHand}</span>
    );

  // oclyx 내부 물품 id. 마켓의 「상품 ID」와 헷갈리지 않게 화면 용어는 「물품ID」.
  // 행 번호(순번)와 나란히 서므로 숫자 폭을 고정해 시각적으로 구분한다.
  const productId = (product: Product) => (
    <span className="font-mono text-gray-600 tabular-nums">{product.id}</span>
  );

  // Representative image as a thumbnail; a product without one keeps the row
  // height stable with a placeholder box (same shape as the purchase list).
  const thumbnail = (product: Product) => {
    const src = getProductThumbUrl(product.imageUrl, product.id);
    return src ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={product.productName}
        className="w-10 h-10 rounded border border-gray-200 object-cover bg-gray-50"
      />
    ) : (
      <div className="w-10 h-10 rounded border border-gray-200 bg-gray-50 flex items-center justify-center text-gray-300 text-xs">
        없음
      </div>
    );
  };

  const statusChip = (active: boolean) => (
    <span
      className={`px-2 py-1 rounded-full text-xs font-medium ${
        active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
      }`}
    >
      {active ? '활성' : '비활성'}
    </span>
  );

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <p className="text-gray-600">상품을 불러오는 중...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 bg-red-50 border border-red-200 rounded-lg">
        <p className="text-red-700">오류: {error}</p>
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <div className="flex justify-center items-center h-64">
        <p className="text-gray-600">상품이 없습니다.</p>
      </div>
    );
  }

  // Narrow-screen cards (FEATURE_2610_31 D13 · D14 · D34 · D37): the app's product card — photo (tap = zoom),
  // bold name, 「브랜드」 · 「Barcode」 · 「가격」 lines; the table's 「번호」 · 「물품ID」 · 「재고」 · 「구매처」 · 「판매채널」 · 「상태」 · 「등록일」 at the
  // bottom; the row checkbox at the top-left. A tap opens the detail like a row tap.
  const renderCards = () =>
    products.map((product, index) => (
      <DataCard
        key={product.id}
        onClick={() => openDetail(product.id)}
        selection={{
          checked: selectedIds.includes(product.id),
          onChange: () => onToggle(product.id),
          label: `${product.productName} 선택`,
        }}
        image={
          <ZoomableThumb
            src={getProductThumbUrl(product.imageUrl, product.id)}
            alt={product.productName}
            imgClassName="h-[110px] w-[110px] bg-gray-200 object-contain"
            placeholder={
              <div className="flex h-[110px] w-[110px] items-center justify-center bg-gray-200 text-xs text-gray-500">
                없음
              </div>
            }
          />
        }
        title={<NameText kind="product" name={product.productName} />}
        body={
          <div className="space-y-1 text-xs text-gray-900">
            {product.brand && <p className="truncate">브랜드: {product.brand}</p>}
            {product.barcodeId && <p className="truncate">Barcode: {product.barcodeId}</p>}
            {product.price != null && <p className="font-medium">가격: {product.price} 원</p>}
          </div>
        }
        extraFields={[
          { label: '번호', value: currentPage * pageSize + index + 1 },
          { label: '물품ID', value: productId(product) },
          { label: '재고', value: totalOnHand(product) },
          { label: '구매처', value: purchasePlaceNames(product) },
          { label: '판매채널', value: channelCount(product) },
          { label: '상태', value: statusChip(product.active) },
          { label: '등록일', value: formatDate(product.createdDate) },
        ]}
      />
    ));

  return (
    <div className="space-y-3">
      {/* Table: always on md+. Below md the table or the cards, by the list view mode.
          whitespace-nowrap keeps text on one line so columns shrink only to
          content width, then scroll (no vertical character wrapping). */}
      <DataCardSwitch
        placement="page"
        renderCards={renderCards}
        className="list-table-scroll border border-gray-300 rounded-lg bg-white"
        cardsToolbar={
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input
              type="checkbox"
              className="h-4 w-4 cursor-pointer"
              checked={allSelected}
              onChange={(e) => onToggleAll(e.target.checked)}
            />
            전체 선택
          </label>
        }
      >
        <table className="w-full">
          <thead className="bg-gray-100 border-b border-gray-200">
            <tr>
              {/* 🔴 행 전체가 상세로 가는 onClick 을 갖고 있다 — 체크박스 칸은 클릭을 여기서 끊는다. */}
              <th
                className="px-4 py-3 text-left text-sm font-semibold text-gray-900"
                onClick={(e) => e.stopPropagation()}
              >
                <input
                  type="checkbox"
                  aria-label="현재 페이지 전체 선택"
                  className="h-4 w-4 cursor-pointer"
                  checked={allSelected}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onToggleAll(e.target.checked)}
                />
              </th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">번호</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">물품ID</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">이미지</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">상품명</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">바코드</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">브랜드</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">가격</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">재고</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">구매처</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">판매채널</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">상태</th>
              <th className="px-4 py-3 text-left text-sm font-semibold text-gray-900">등록일</th>
            </tr>
          </thead>
          <tbody>
            {products.map((product, index) => (
              <tr
                key={product.id}
                onClick={() => openDetail(product.id)}
                className="border-b border-gray-300 hover:bg-gray-50 cursor-pointer transition-colors"
              >
                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    aria-label={`${product.productName} 선택`}
                    className="h-4 w-4 cursor-pointer"
                    checked={selectedIds.includes(product.id)}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => onToggle(product.id)}
                  />
                </td>
                <td className="px-4 py-3 text-sm text-gray-900">{currentPage * pageSize + index + 1}</td>
                <td className="px-4 py-3 text-sm">{productId(product)}</td>
                <td className="px-4 py-3">{thumbnail(product)}</td>
                <td className="px-4 py-3 text-sm text-gray-900">
                  <NameText kind="product" name={product.productName} inTable />
                </td>
                <td className="px-4 py-3 text-sm text-gray-900">{barcode(product)}</td>
                <td className="px-4 py-3 text-sm text-gray-900">{product.brand}</td>
                <td className="px-4 py-3 text-sm text-gray-900">{formatKrw(product.price)}</td>
                <td className="px-4 py-3 text-sm">{totalOnHand(product)}</td>
                <td className="px-4 py-3 text-sm text-gray-900">{purchasePlaceNames(product)}</td>
                <td className="px-4 py-3 text-sm">{channelCount(product)}</td>
                <td className="px-4 py-3 text-sm">{statusChip(product.active)}</td>
                <td className="px-4 py-3 text-sm text-gray-900">{formatDate(product.createdDate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataCardSwitch>
    </div>
  );
}
