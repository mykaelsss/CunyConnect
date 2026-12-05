'use client';

import { useChatAlerts } from '@cuny-connect/shared/chat-alerts';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { toast } from 'sonner';

import { chatHref } from '@/lib/routes';

/**
 * The web's "new message" banner: a toast for each new message in a chat the Student is not looking at,
 * with a button that opens that chat. Renders nothing itself; sonner's Toaster shows the toasts.
 */
export function ChatToasts() {
  const { alert, dismissAlert } = useChatAlerts();
  const router = useRouter();

  useEffect(() => {
    if (!alert) {
      return;
    }
    toast(alert.chatName ? `${alert.senderName} · ${alert.chatName}` : alert.senderName, {
      id: alert.id,
      description: alert.text,
      duration: 4000,
      action: { label: 'Open', onClick: () => router.push(chatHref(alert.cid)) },
      onDismiss: dismissAlert,
      onAutoClose: dismissAlert,
    });
  }, [alert, dismissAlert, router]);

  return null;
}
