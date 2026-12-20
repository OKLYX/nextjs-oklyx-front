'use client';

import { useMemo, useState } from 'react';
import { SellerRepositoryImpl } from '@/infrastructure/repositories/SellerRepositoryImpl';
import { SellerUseCase } from '@/application/usecases/SellerUseCase';
import type { Seller } from '@/domain/entities/SellerEntity';
import type { CreateSellerRequest } from '@/application/dto/SellerDTOs';
import { PageContainer } from '@/presentation/components/PageContainer';
import { toast } from '@/infrastructure/stores/toastStore';
import { extractErrorMessage } from '@/infrastructure/utils/errorMessage';
import { useIsMobile } from '@/presentation/hooks/useIsMobile';
import { Card } from '@/presentation/components/ui/Card';
import { StateBlock } from '@/presentation/components/ui/StateBlock';
import { Modal } from '@/presentation/components/ui/Modal';
import { SellerSearchCard } from './SellerSearchCard';
import { SellerTable } from './SellerTable';
import { CreateSellerModal } from './CreateSellerModal';
import { DeleteSellerConfirmation } from './DeleteSellerConfirmation';
import { SellerDetailPanel } from './SellerDetailPanel';
import { SellerEditGuardContext, SellerEditLeaveDialog, useSellerEditGuard } from './SellerEditGuard';

export function SellerContainer() {
  const [searchName, setSearchName] = useState('');
  // The name of the last search that ran, not the text being typed (FEATURE_2612_16 / D17 · D26).
  const [searchedName, setSearchedName] = useState('');
  const [sellers, setSellers] = useState<Seller[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [currentPage, setCurrentPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isModalLoading, setIsModalLoading] = useState(false);
  const [selectedSellerId, setSelectedSellerId] = useState<number | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDeleteLoading, setIsDeleteLoading] = useState(false);
  const isMobile = useIsMobile();
  const guard = useSellerEditGuard();

  const sellerUseCase = useMemo(() => {
    const repository = new SellerRepositoryImpl();
    return new SellerUseCase(repository);
  }, []);

  // Only the table and the result count use this. The payment-card rule and the open seller look at every seller (D22).
  const visibleSellers = useMemo(
    () => sellers.filter((s) => s.sellerName.toLowerCase().includes(searchedName.toLowerCase())),
    [sellers, searchedName]
  );

  const reloadSellers = async (nextSelectedId: number | null): Promise<void> => {
    try {
      setIsLoading(true);
      setError('');
      const result = await sellerUseCase.getAll();
      setSellers(result);
      setTotalPages(1);
      setHasSearched(true);
      setSelectedSellerId(
        nextSelectedId !== null && result.some((s) => s.id === nextSelectedId) ? nextSelectedId : null,
      );
    } catch {
      setError('판매자 조회에 실패했습니다. 다시 시도해주세요.');
      setSellers([]);
      setSelectedSellerId(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = async (term?: string) => {
    setSearchedName((term ?? searchName).trim());
    setCurrentPage(0);
    await reloadSellers(selectedSellerId);
  };

  const handlePageChange = async (page: number) => {
    try {
      setIsLoading(true);
      setError('');
      const result = await sellerUseCase.getAllPaginated(searchName, page, 20);
      setSellers(result.content);
      setCurrentPage(page);
    } catch {
      setError('판매자 조회에 실패했습니다. 다시 시도해주세요.');
    } finally {
      setIsLoading(false);
    }
  };


  const handleCreateSubmit = async (data: CreateSellerRequest) => {
    try {
      setIsModalLoading(true);
      const created = await sellerUseCase.create(data);
      setIsCreateModalOpen(false);
      await reloadSellers(created.id);
    } catch (err) {
      throw err;
    } finally {
      setIsModalLoading(false);
    }
  };

  const handleRowClick = (sellerId: number) => {
    if (sellerId === selectedSellerId) return;
    guard.requestLeave(() => setSelectedSellerId(sellerId), true);
  };

  const handleClosePopup = () => {
    guard.endEdit();
    setSelectedSellerId(null);
  };

  const handleDeleteConfirm = async () => {
    if (!selectedSellerId) return;
    try {
      setIsDeleteLoading(true);
      await sellerUseCase.delete(selectedSellerId);
      setIsDeleteDialogOpen(false);
      guard.endEdit();
      await reloadSellers(null);
    } catch (e) {
      toast.error(extractErrorMessage(e, '판매자를 삭제하지 못했습니다.'));
    } finally {
      setIsDeleteLoading(false);
    }
  };

  const getSelectedSellerName = (): string => {
    const seller = sellers.find(s => s.id === selectedSellerId);
    return seller?.sellerName || '';
  };

  return (
    <PageContainer title="판매자 검색">
      <SellerEditGuardContext.Provider value={guard}>
        <SellerSearchCard
          searchName={searchName}
          onSearchChange={setSearchName}
          onSearch={(term) => guard.requestLeave(() => void handleSearch(term), false)}
          isLoading={isLoading}
          resultCount={visibleSellers.length}
          onCreateClick={() => guard.requestLeave(() => setIsCreateModalOpen(true), true)}
        />

        {isMobile ? (
          <>
            <SellerTable
              sellers={visibleSellers}
              isLoading={isLoading}
              error={error}
              hasSearched={hasSearched}
              onRowClick={handleRowClick}
              selectedSellerId={selectedSellerId}
            />

            {hasSearched && sellers.length > 0 && totalPages > 1 && (
              <div className="bg-white rounded-lg shadow px-6 py-4 flex items-center justify-center gap-2 max-md:flex-wrap">
                <button
                  onClick={() => handlePageChange(Math.max(0, currentPage - 1))}
                  disabled={currentPage === 0 || isLoading}
                  className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors text-sm"
                >
                  ← 이전
                </button>

                {[...Array(totalPages)].map((_, i) => (
                  <button
                    key={i}
                    onClick={() => handlePageChange(i)}
                    disabled={isLoading}
                    className={`px-2 py-1 text-sm rounded transition-colors ${
                      currentPage === i
                        ? 'bg-blue-600 text-white'
                        : 'text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed'
                    }`}
                  >
                    {i + 1}
                  </button>
                ))}

                <button
                  onClick={() => handlePageChange(Math.min(totalPages - 1, currentPage + 1))}
                  disabled={currentPage === totalPages - 1 || isLoading}
                  className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors text-sm"
                >
                  다음 →
                </button>
              </div>
            )}

            <Modal
              isOpen={selectedSellerId !== null}
              onClose={handleClosePopup}
              title="판매자 정보"
              disableAutoDirtyCheck
              isDirty={guard.hasUnsavedChanges}
            >
              {selectedSellerId !== null && (
                <SellerDetailPanel
                  key={selectedSellerId}
                  sellerId={selectedSellerId}
                  showPaymentCards={sellers.length !== 1}
                  inModal={isMobile}
                  onSaved={() => reloadSellers(selectedSellerId)}
                  onDeleteClick={() => setIsDeleteDialogOpen(true)}
                />
              )}
            </Modal>
          </>
        ) : (
          // Wide screen (FEATURE_2612_11 D3 · D7): the seller list on the left, the selected seller's details on the right.
          <div className="grid grid-cols-2 gap-6 items-start">
            <div className="min-w-0 space-y-6">
              <SellerTable
                sellers={visibleSellers}
                isLoading={isLoading}
                error={error}
                hasSearched={hasSearched}
                onRowClick={handleRowClick}
                selectedSellerId={selectedSellerId}
              />

              {hasSearched && sellers.length > 0 && totalPages > 1 && (
                <div className="bg-white rounded-lg shadow px-6 py-4 flex items-center justify-center gap-2 max-md:flex-wrap">
                  <button
                    onClick={() => handlePageChange(Math.max(0, currentPage - 1))}
                    disabled={currentPage === 0 || isLoading}
                    className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors text-sm"
                  >
                    ← 이전
                  </button>

                  {[...Array(totalPages)].map((_, i) => (
                    <button
                      key={i}
                      onClick={() => handlePageChange(i)}
                      disabled={isLoading}
                      className={`px-2 py-1 text-sm rounded transition-colors ${
                        currentPage === i
                          ? 'bg-blue-600 text-white'
                          : 'text-gray-600 hover:bg-gray-100 disabled:cursor-not-allowed'
                      }`}
                    >
                      {i + 1}
                    </button>
                  ))}

                  <button
                    onClick={() => handlePageChange(Math.min(totalPages - 1, currentPage + 1))}
                    disabled={currentPage === totalPages - 1 || isLoading}
                    className="px-3 py-1 border border-gray-300 rounded hover:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors text-sm"
                  >
                    다음 →
                  </button>
                </div>
              )}
            </div>
            <div className="min-w-0">
              {selectedSellerId === null ? (
                <Card padded={false}>
                  <StateBlock variant="empty" message="왼쪽에서 판매자를 고르세요" />
                </Card>
              ) : (
                <SellerDetailPanel
                  key={selectedSellerId}
                  sellerId={selectedSellerId}
                  showPaymentCards={sellers.length !== 1}
                  inModal={isMobile}
                  onSaved={() => reloadSellers(selectedSellerId)}
                  onDeleteClick={() => setIsDeleteDialogOpen(true)}
                />
              )}
            </div>
          </div>
        )}

        <CreateSellerModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onSubmit={handleCreateSubmit}
          isLoading={isModalLoading}
        />

        <DeleteSellerConfirmation
          isOpen={isDeleteDialogOpen}
          sellerName={getSelectedSellerName()}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setIsDeleteDialogOpen(false)}
          isLoading={isDeleteLoading}
          nested={isMobile}
        />

        <SellerEditLeaveDialog guard={guard} nested={isMobile} />
      </SellerEditGuardContext.Provider>
    </PageContainer>
  );
}
