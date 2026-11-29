import { EmptyState } from '@/components/common/states';
import { fa } from '@/constants/fa';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-6">
      <EmptyState title={fa.common.notFoundTitle} text={fa.common.notFoundText} action={{ href: '/', label: fa.common.backHome }} />
    </main>
  );
}
