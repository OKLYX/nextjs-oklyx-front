'use client';

import { useSyncExternalStore } from 'react';
import { useAuthStore } from '@/infrastructure/stores/authStore';
import { useDemoModeStore } from '@/infrastructure/stores/demoModeStore';
import { PageContainer } from '@/presentation/components/PageContainer';
import { Card } from '@/presentation/components/ui/Card';
import { StateBlock } from '@/presentation/components/ui/StateBlock';

/**
 * 「설정 > 데모 설정」 — the only place to turn demo mode on and off (moved out of the top bar, 2026-12-15).
 * ADMIN only, like the other settings screens. The flag lives in this browser (`demoModeStore`); a change reloads
 * the page because screens fetch on open. The demo strip (`DemoModeBanner`) still shows on every screen while on.
 */
export function DemoSettingsContainer() {
  const isAdmin = useAuthStore((s) => s.user?.role === 'ADMIN');
  const demoEnabled = useDemoModeStore((state) => state.enabled);
  const setDemoEnabled = useDemoModeStore((state) => state.setEnabled);

  // Avoid hydration mismatch: the flag is read from localStorage on the client.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const isDemo = mounted && demoEnabled;

  const handleToggle = () => {
    setDemoEnabled(!demoEnabled);
    window.location.reload();
  };

  if (!isAdmin) {
    return (
      <PageContainer title="데모 설정">
        <Card padded={false}>
          <StateBlock variant="empty" message="관리자만 설정할 수 있습니다." />
        </Card>
      </PageContainer>
    );
  }

  return (
    <PageContainer title="데모 설정">
      <Card title="데모 모드">
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-gray-700">
              지금 상태: <span className="font-medium text-gray-900">{isDemo ? '켜짐' : '꺼짐'}</span>
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={isDemo}
              aria-label={isDemo ? '데모 모드 끄기' : '데모 모드 켜기'}
              onClick={handleToggle}
              className={`relative inline-flex h-7 w-13 shrink-0 items-center rounded-full transition-colors ${
                isDemo ? 'bg-amber-500' : 'bg-gray-300'
              }`}
            >
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-full bg-white text-gray-700 shadow transform transition-transform ${
                  isDemo ? 'translate-x-6' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
          <div className="space-y-1 text-sm text-gray-600">
            <p>켜면 상품 이름 · 사진 · 판매자 · 구매자 이름 · 금액이 가짜 값으로 보이고, 저장 · 전송은 막힙니다.</p>
            <p>이 브라우저에만 적용됩니다. 바꾸면 화면을 새로 불러옵니다.</p>
          </div>
        </div>
      </Card>
    </PageContainer>
  );
}
