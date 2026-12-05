import { Suspense } from 'react';

import { PageSpinner } from '@/components/page-spinner';
import { StageGate } from '@/components/stage-gate';

export default function ProfileSetupLayout({ children }: LayoutProps<'/profile-setup'>) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <StageGate stages={['settingUpProfile']}>{children}</StageGate>
    </Suspense>
  );
}
