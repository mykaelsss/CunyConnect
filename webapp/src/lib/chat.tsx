'use client';

import { assistantImageUrl, offerAssistantMention } from '@cuny-connect/shared/assistant';
import { ChatAlertsProvider } from '@cuny-connect/shared/chat-alerts';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { useTheme } from 'next-themes';
import { createContext, use, useCallback, useEffect, useState, type ReactNode } from 'react';
import { StreamChat, type Channel as StreamChannel } from 'stream-chat';
import { Chat, useChatContext } from 'stream-chat-react';

import { PageSpinner } from '@/components/page-spinner';
import { Button } from '@/components/ui/button';
import { streamApiKey } from '@/lib/env';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';

// The same-origin route uses the Student's Supabase session cookie for each token request.
async function fetchChatToken(): Promise<string> {
  const response = await fetch('/api/chat-token', { method: 'POST', cache: 'no-store' });
  if (!response.ok) throw new Error(`Chat token request failed (HTTP ${response.status}).`);
  const { token } = await response.json();
  if (typeof token !== 'string' || !token) throw new Error('Chat token missing from response.');
  return token;
}

/**
 * The chat connection for the pages: the connected Stream client (null while signed out or still connecting),
 * whether connecting failed, and a way to try again.
 */
type ChatConnection = { client: StreamChat | null; failed: boolean; retry: () => void };

const ChatConnectionContext = createContext<ChatConnection>({ client: null, failed: false, retry: () => {} });

/**
 * Connects to Stream once per signed-in Student and disconnects on sign-out, like the mobile app's ChatProvider.
 * Wraps every signed-in page, so the unread badge and new-message toasts work everywhere.
 */
export function ChatProvider({ children }: { children: ReactNode }) {
  const student = useSignedInStudent();
  const [client, setClient] = useState<StreamChat | null>(null);
  const [failed, setFailed] = useState(false);
  // Bumping this remounts StreamConnection, which connects again.
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  return (
    <ChatConnectionContext value={{ client: student ? client : null, failed: !!student && failed, retry }}>
      {student?.profile && (
        // key: a different Student, or a retry, means a fresh connection.
        <StreamConnection
          key={`${student.id}:${attempt}`}
          studentId={student.id}
          name={student.profile.name}
          image={student.profile.photoPath ? profilePhotoUrl(supabase, student.profile.photoPath) : undefined}
          onClient={setClient}
          onFailed={setFailed}
        />
      )}
      <ChatAlertsProvider client={student ? client : null}>{children}</ChatAlertsProvider>
    </ChatConnectionContext>
  );
}

/**
 * Renders nothing. It only owns the connection, so connecting never re-mounts the pages.
 * Like Stream's useCreateChatClient, but it reports a failed connect (such as get-chat-token refusing a stale session)
 * instead of leaving the pages on a spinner forever.
 */
function StreamConnection({
  studentId,
  name,
  image,
  onClient,
  onFailed,
}: {
  studentId: string;
  name: string;
  image?: string;
  onClient: (client: StreamChat | null) => void;
  onFailed: (failed: boolean) => void;
}) {
  // Only the first name and photo are used: Get Chat Token keeps them current on Stream after that.
  const [userData] = useState({ id: studentId, name, image });

  useEffect(() => {
    const client = new StreamChat(streamApiKey);
    const offerAssistant = offerAssistantMention(assistantImageUrl(supabase));
    client.config.setSetupFunction('messageComposer', (setup) => {
      // Like the mobile app: no polls or shared locations, only text, photos and files.
      setup.composer.updateConfig({ polls: { enabled: false }, location: { enabled: false } });
      offerAssistant(setup);
    });
    let cancelled = false;
    let connected = false;
    let refused = false;
    // A function, so Stream can ask again when the token expires. Stream keeps retrying a failed first connect
    // instead of rejecting connectUser, so a refused token is reported from here.
    const tokenProvider = async () => {
      try {
        return await fetchChatToken();
      } catch (error) {
        refused = true;
        if (!cancelled && !connected) {
          console.warn('Could not get a chat token:', error);
          onFailed(true);
        }
        throw error;
      }
    };
    // Sending the name and photo here keeps connecting from clearing the ones Get Chat Token saved.
    const connecting = client.connectUser(userData, tokenProvider).then(
      () => {
        connected = true;
        if (!cancelled) {
          onFailed(false);
          onClient(client);
        }
      },
      () => {
        if (!cancelled) {
          onFailed(true);
        }
      },
    );

    return () => {
      cancelled = true;
      onClient(null);
      // A connect stuck retrying a refused token is stopped now. Any other connect disconnects once it settles:
      // disconnecting while the socket opens would send Stream an empty user.
      if (refused && !connected) {
        void client.disconnectUser().catch(() => {});
      } else {
        void connecting.then(() => client.disconnectUser());
      }
    };
  }, [userData, onClient, onFailed]);

  return null;
}

/**
 * The connected Stream client, or null while signed out, still connecting, or if connecting failed.
 * For pages that read chats (such as unread counts on the Profile) without showing a chat.
 */
export function useChatClient(): StreamChat | null {
  return use(ChatConnectionContext).client;
}

/** Wrap a chat page in this: it shows a spinner until Stream is connected, then provides Stream's Chat context. */
export function WithChat({ children }: { children: ReactNode }) {
  const { client, failed, retry } = use(ChatConnectionContext);
  const { resolvedTheme } = useTheme();
  if (failed) {
    return (
      <div className="flex min-h-[60dvh] flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-muted-foreground">Could not connect to chat. Check your connection and try again.</p>
        <Button onClick={retry}>Try again</Button>
      </div>
    );
  }
  if (!client) {
    return <PageSpinner />;
  }
  return (
    <Chat client={client} theme={resolvedTheme === 'dark' ? 'str-chat__theme-dark' : 'str-chat__theme-light'}>
      {children}
    </Chat>
  );
}

/**
 * The chat with this cid, once Stream has loaded it (its name, members and mute state), so a page opened straight
 * from its address shows the same as one reached from the chat. Null while loading; 'failed' if it can't be opened.
 */
export function useLoadedChannel(cid: string): StreamChannel | null | 'failed' {
  const { client } = useChatContext();
  const [loaded, setLoaded] = useState<{ cid: string; channel: StreamChannel | 'failed' } | null>(null);
  useEffect(() => {
    let live = true;
    const [type, id] = cid.split(':');
    const channel = client.channel(type, id);
    (channel.initialized ? Promise.resolve() : channel.watch()).then(
      () => live && setLoaded({ cid, channel }),
      () => live && setLoaded({ cid, channel: 'failed' }),
    );
    return () => {
      live = false;
    };
  }, [client, cid]);
  return loaded?.cid === cid ? loaded.channel : null;
}
