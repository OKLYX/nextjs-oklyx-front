'use client';

import { useMemo, useState, useEffect } from 'react';
import { UserRepositoryImpl } from '@/infrastructure/repositories/UserRepositoryImpl';
import { GetUsersUseCase } from '@/application/usecases/GetUsersUseCase';
import type { User } from '@/domain/entities/User';
import type { GetUsersResponse } from '@/domain/repositories/UserRepository';
import { PageContainer } from '@/presentation/components/PageContainer';
import { UserSearchForm } from './UserSearchForm';
import { UserTable } from './UserTable';
import { UserDetailModal } from './UserDetailModal';

export function UserManageContainer() {
  const [nameSearch, setNameSearch] = useState('');
  const [emailSearch, setEmailSearch] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const getUsersUseCase = useMemo(() => {
    const repository = new UserRepositoryImpl();
    return new GetUsersUseCase(repository);
  }, []);

  const handleSearch = async (
    page: number,
    terms?: { name?: string; email?: string }
  ): Promise<void> => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await getUsersUseCase.getUsers({
        name: (terms?.name ?? nameSearch) || undefined,
        email: (terms?.email ?? emailSearch) || undefined,
        page,
        size: 20,
      });
      setUsers(response.content);
      setTotalElements(response.totalElements);
      setTotalPages(response.totalPages);
      setCurrentPage(response.number);
      setHasSearched(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '조회 중 오류가 발생했습니다');
    } finally {
      setIsLoading(false);
    }
  };

  const handlePageChange = async (page: number): Promise<void> => {
    await handleSearch(page);
  };

  const handleRowClick = (user: User): void => {
    setSelectedUser(user);
    setIsModalOpen(true);
  };

  const handleModalClose = (): void => {
    setIsModalOpen(false);
    setSelectedUser(null);
  };

  const handleUserUpdated = (updatedUser: User): void => {
    setUsers(users.map(u => u.id === updatedUser.id ? updatedUser : u));
  };

  useEffect(() => {
    handleSearch(0);
  }, []);

  return (
    <PageContainer title="회원 검색">
      <UserSearchForm
        nameSearch={nameSearch}
        emailSearch={emailSearch}
        isLoading={isLoading}
        onNameChange={setNameSearch}
        onEmailChange={setEmailSearch}
        onSearch={(terms) => handleSearch(0, terms)}
      />
      <UserTable
        users={users}
        totalElements={totalElements}
        totalPages={totalPages}
        currentPage={currentPage}
        isLoading={isLoading}
        error={error}
        onPageChange={handlePageChange}
        onRowClick={handleRowClick}
      />
      {selectedUser && (
        <UserDetailModal
          user={selectedUser}
          isOpen={isModalOpen}
          onClose={handleModalClose}
          onUpdated={handleUserUpdated}
        />
      )}
    </PageContainer>
  );
}
