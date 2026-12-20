'use client';

import { Card } from '@/presentation/components/ui/Card';
import { Button } from '@/presentation/components/ui/Button';
import { isEnterKey } from '@/infrastructure/utils/isEnterKey';

interface UserSearchFormProps {
  nameSearch: string;
  emailSearch: string;
  isLoading: boolean;
  onNameChange: (value: string) => void;
  onEmailChange: (value: string) => void;
  onSearch: (terms?: { name?: string; email?: string }) => void;
}

export function UserSearchForm({
  nameSearch,
  emailSearch,
  isLoading,
  onNameChange,
  onEmailChange,
  onSearch,
}: UserSearchFormProps) {
  return (
    <Card>
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-gray-700 mb-2">
              이름
            </label>
            <input
              id="name"
              type="text"
              value={nameSearch}
              onChange={(e) => onNameChange(e.target.value)}
              onKeyDown={(e) => {
                if (isEnterKey(e)) onSearch({ name: e.currentTarget.value });
              }}
              placeholder="이름을 입력하세요"
              disabled={isLoading}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none disabled:bg-gray-100 disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
              이메일
            </label>
            <input
              id="email"
              type="email"
              value={emailSearch}
              onChange={(e) => onEmailChange(e.target.value)}
              onKeyDown={(e) => {
                if (isEnterKey(e)) onSearch({ email: e.currentTarget.value });
              }}
              placeholder="이메일을 입력하세요"
              disabled={isLoading}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none disabled:bg-gray-100 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <Button
            onClick={() => onSearch()}
            disabled={isLoading}
          >
            {isLoading ? '조회 중...' : '조회'}
          </Button>
        </div>
      </div>
    </Card>
  );
}
