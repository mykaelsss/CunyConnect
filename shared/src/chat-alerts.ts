import { createContext, createElement, use, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Event, StreamChat } from 'stream-chat';

/**
 * What the app shows about chats outside the chat screens: the unread total for the Chats tab badge,
 * and the newest message for the in-app banner.
 * Stand-ins for push notifications, which on iPhone need a paid Apple Developer account, and the web app's tab badge
 * and toast.
 * Everything comes from the open Stream WebSocket, like a Socket.IO listener in a MERN app.
 */
export type NewMessageAlert = {
  /** Message id: one banner per message, even when Stream sends two events for it. */
  id: string;
  cid: string;
  senderName: string;
  /** A Section Chat's name; empty for a Direct Message, whose title is the sender. */
  chatName: string;
  text: string;
};

type ChatAlerts = {
  unreadCount: number;
  alert: NewMessageAlert | null;
  dismissAlert: () => void;
  /** The chat screen reports the conversation it shows, so its own messages do not raise a banner. */
  setOpenChat: (cid: string | null) => void;
};

const ChatAlertsContext = createContext<ChatAlerts>({
  unreadCount: 0,
  alert: null,
  dismissAlert: () => {},
  setOpenChat: () => {},
});

/** The unread total and banner for the signed-in Student. client is null while signed out or connecting. */
export function ChatAlertsProvider({ client, children }: { client: StreamChat | null; children: ReactNode }) {
  // Each value remembers which connection it came from, so signing out or switching Students resets it
  // without a setState in the effect body.
  const [unread, setUnread] = useState<{ client: StreamChat; count: number } | null>(null);
  const [latest, setLatest] = useState<{ client: StreamChat; alert: NewMessageAlert | null } | null>(null);
  // A ref, not state: the listener reads it when an event arrives, and changing it should not re-render anything.
  const openChat = useRef<string | null>(null);

  const setOpenChat = useCallback((cid: string | null) => {
    openChat.current = cid;
  }, []);
  const dismissAlert = useCallback(() => setLatest((current) => current && { ...current, alert: null }), []);

  useEffect(() => {
    if (!client) {
      return;
    }
    const seen = new Set<string>();

    const subscription = client.on((event: Event) => {
      const total = readTotal(event);
      if (total !== undefined) {
        setUnread({ client, count: total });
      }

      // message.new comes for chats this device is watching; notification.message_new for the Student's other chats.
      if (event.type !== 'message.new' && event.type !== 'notification.message_new') {
        return;
      }
      const message = event.message;
      const cid = event.cid ?? event.channel?.cid;
      if (!message || !cid || message.user?.id === client.userID) {
        return;
      }
      // A muted chat (Mute chat on its details screen) raises no banner.
      const muted = client.mutedChannels.some((mute) => mute.channel?.cid === cid);
      if (cid === openChat.current || muted || seen.has(message.id)) {
        return;
      }
      seen.add(message.id);

      // Section Chats have a name; Direct Messages do not, so their banner shows only the sender.
      const [type, id] = cid.split(':');
      const channelName = (client.channel(type, id).data as { name?: unknown } | undefined)?.name;
      const chatName = typeof channelName === 'string' ? channelName : '';
      setLatest({
        client,
        alert: {
          id: message.id,
          cid,
          senderName: message.user?.name || 'Someone',
          chatName,
          text: message.text?.trim() || (message.attachments?.length ? 'Sent an attachment' : 'Sent a message'),
        },
      });
    });
    return () => subscription.unsubscribe();
  }, [client]);

  // Before the first event, the total comes from connectUser, which returns the Student with their unread count.
  const unreadCount = !client ? 0 : unread?.client === client ? unread.count : (readTotal(client.user) ?? 0);
  const alert = client && latest?.client === client ? latest.alert : null;

  // createElement rather than JSX: shared code is plain .ts, so both apps can import it the same way.
  return createElement(ChatAlertsContext, { value: { unreadCount, alert, dismissAlert, setOpenChat } }, children);
}

function readTotal(source: unknown): number | undefined {
  const total = (source as { total_unread_count?: unknown } | null | undefined)?.total_unread_count;
  return typeof total === 'number' ? total : undefined;
}

export function useChatAlerts() {
  return use(ChatAlertsContext);
}
