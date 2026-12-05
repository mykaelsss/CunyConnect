'use client';

import { ThemeProvider } from 'next-themes';
import type { ReactNode } from 'react';

import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { APPEARANCE_KEY } from '@/lib/appearance';
import { ConfirmHost } from '@/lib/confirm';
import { SessionProvider } from '@/lib/session';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider attribute="class" storageKey={APPEARANCE_KEY} enableSystem disableTransitionOnChange>
      <TooltipProvider>
        <SessionProvider>{children}</SessionProvider>
        <Toaster />
        <ConfirmHost />
      </TooltipProvider>
    </ThemeProvider>
  );
}
