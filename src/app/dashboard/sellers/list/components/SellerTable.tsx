'use client';

import type { Seller } from '@/domain/entities/SellerEntity';
import { TableCard } from '@/presentation/components/ui/TableCard';
import { DataCard } from '@/presentation/components/DataCard';

interface SellerTableProps {
  sellers: Seller[];
  isLoading: boolean;
  error: string;
  hasSearched: boolean;
  onRowClick?: (sellerId: number) => void;
  selectedSellerId: number | null;
}

export function SellerTable({
  sellers,
  isLoading,
  error,
  hasSearched,
  onRowClick,
  selectedSellerId,
}: SellerTableProps) {
  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">{error}</div>
    );
  }

  // Narrow-screen cards (FEATURE_2610_31 D14 · D37): the app's seller card — name, 「사업자: …」; the table's ID at the bottom.
  // A tap opens the seller popup (FEATURE_2612_11 D8).
  const renderCards = () =>
    sellers.map((seller) => (
      <DataCard
        key={seller.id}
        onClick={onRowClick ? () => onRowClick(seller.id) : undefined}
        title={<span className="text-base">{seller.sellerName}</span>}
        body={<p className="text-xs text-gray-500">사업자: {seller.businessRegistration}</p>}
        extraFields={[{ label: 'ID', value: seller.id }]}
        selected={seller.id === selectedSellerId}
      />
    ));

  return (
    <TableCard
      renderCards={renderCards}
      isLoading={isLoading}
      isEmpty={!hasSearched || sellers.length === 0}
      emptyMessage={hasSearched ? '검색 결과가 없습니다.' : '검색을 수행해주세요.'}
    >
      <table className="w-full [--list-table-min-w:0px]">
        <thead className="bg-gray-100 border-b border-gray-200">
          <tr>
            <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">ID</th>
            <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">판매자명</th>
            <th className="px-6 py-3 text-left text-sm font-semibold text-gray-900">
              사업자등록번호
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {sellers.map((seller) => (
            <tr
              key={seller.id}
              onClick={() => onRowClick?.(seller.id)}
              className={
                seller.id === selectedSellerId
                  ? 'bg-blue-50 cursor-pointer transition-colors'
                  : `transition-colors ${onRowClick ? 'hover:bg-gray-100 cursor-pointer' : 'hover:bg-gray-50'}`
              }
            >
              <td className="px-6 py-3 text-sm text-gray-700">{seller.id}</td>
              <td className="px-6 py-3 text-sm text-gray-700">{seller.sellerName}</td>
              <td className="px-6 py-3 text-sm text-gray-700">{seller.businessRegistration}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </TableCard>
  );
}
