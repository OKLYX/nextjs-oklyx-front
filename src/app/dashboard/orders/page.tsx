import { Suspense } from 'react';
import { Spinner } from '@/presentation/components/Spinner';
import { OrderContainer } from './components/OrderContainer';

// OrderContainer reads useSearchParams (alert deep link ?orderLineId=), so it needs a Suspense boundary (Next 16).
export default function OrdersPage() {
  return (
    <Suspense fallback={<Spinner size={24} label="불러오는 중..." />}>
      <OrderContainer />
    </Suspense>
  );
}
