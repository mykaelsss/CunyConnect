import { Suspense } from 'react';

import { AppShell } from '@/components/app-shell';
import { ChatToasts } from '@/components/chat-toasts';
import { PageSpinner } from '@/components/page-spinner';
import { StageGate } from '@/components/stage-gate';
import { ChatProvider } from '@/lib/chat';

/** Every page for a signed-in Student with a password and a profile. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<PageSpinner />}>
      <StageGate stages={['inApp']}>
        <ChatProvider>
          <ChatToasts />
          <AppShell>{children}</AppShell>
        </ChatProvider>
      </StageGate>
    </Suspense>
  );
}
