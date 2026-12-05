import { Suspense } from 'react';

import { PageSpinner } from '@/components/page-spinner';
import { StageGate } from '@/components/stage-gate';

/** The pages for signing up and signing in, which a signed-in Student moves on from. */
export default function SignedOutLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <StageGate stages={['signedOut']}>{children}</StageGate>
    </Suspense>
  );
}
