'use client';
import { ErrorState } from '@/components/common/states';
import { fa } from '@/constants/fa';

export default function SiteError({ reset }: { error: Error; reset: () => void }) {
  return <ErrorState title={fa.common.errorTitle} text={fa.common.errorText} onRetry={reset} retryLabel={fa.common.retry} />;
}
