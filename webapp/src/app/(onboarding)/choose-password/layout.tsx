import { Suspense } from 'react';

import { PageSpinner } from '@/components/page-spinner';
import { StageGate } from '@/components/stage-gate';

export default function ChoosePasswordLayout({ children }: LayoutProps<'/choose-password'>) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <StageGate stages={['choosingPassword']}>{children}</StageGate>
    </Suspense>
  );
}
