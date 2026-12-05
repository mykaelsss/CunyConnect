import { assistantImageUrl, offerAssistantMention } from '@cuny-connect/shared/assistant';
import { ChatAlertsProvider } from '@cuny-connect/shared/chat-alerts';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StreamChat } from 'stream-chat';
import { Chat, netInfoStatusReporter, OverlayProvider } from 'stream-chat-expo';

import { Button } from '@/components/button';
import { MessageBanner } from '@/components/message-banner';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { useSignedInStudent } from './session';
import { supabase } from './supabase';

const streamApiKey = process.env.EXPO_PUBLIC_STREAM_API_KEY;
if (!streamApiKey) {
  throw new Error('EXPO_PUBLIC_STREAM_API_KEY must be set in mobile/.env.');
}

/** Asks our get-chat-token server function for a Stream token. supabase-js attaches the Student's session JWT. */
async function fetchChatToken(): Promise<string> {
  const { data, error } = await supabase.functions.invoke<{ token: string }>('get-chat-token', {
    method: 'POST',
  });
  if (error || !data?.token) {
    throw error ?? new Error('get-chat-token returned no token.');
  }
  return data.token;
}

/**
 * Stream's colors, mapped onto the app's own, so a chat looks like the rest of CUNY Connect.
 * The Student's own messages are solid accent blue; everyone else's sit on the same grey as other app surfaces.
 */
function chatSemantics(theme: ReturnType<typeof useTheme>) {
  // On a solid accent bubble, quoted replies and files sit on a lighter wash of the same blue.
  const onOutgoing = theme.onAccent === '#ffffff' ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)';
  return {
    accentPrimary: theme.accent,
    backgroundCoreApp: theme.background,
    chatBgOutgoing: theme.accent,
    chatBorderOutgoing: theme.accent,
    chatTextOutgoing: theme.onAccent,
    chatBgAttachmentOutgoing: onOutgoing,
    chatBorderOnChatOutgoing: onOutgoing,
    chatReplyIndicatorOutgoing: theme.onAccent,
    chatBgIncoming: theme.backgroundElement,
    chatBorderIncoming: theme.backgroundElement,
    chatTextIncoming: theme.text,
    chatBgAttachmentIncoming: theme.backgroundSelected,
    chatTextTimestamp: theme.textSecondary,
    chatTextUsername: theme.textSecondary,
    avatarBgDefault: theme.backgroundSelected,
    avatarTextDefault: theme.textSecondary,
  };
}

/**
 * The chat connection for the screens: the connected Stream client (null while signed out or still connecting),
 * whether connecting failed, and a way to try again.
 */
type ChatConnection = { client: StreamChat | null; failed: boolean; retry: () => void };

const ChatConnectionContext = createContext<ChatConnection>({ client: null, failed: false, retry: () => {} });

/**
 * Connects to Stream once per signed-in Student and disconnects on sign-out.
 * Wraps the whole navigator, because Stream's OverlayProvider (message menus, image viewer) must sit above every screen.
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
  const theme = useTheme();
  const chatStyle = useMemo(() => ({
    semantics: chatSemantics(theme),
    messageComposer: {
      wrapper: {
        backgroundColor: theme.background,
        borderTopWidth: 0,
        paddingHorizontal: 12,
        paddingTop: Spacing.two,
        paddingBottom: 8,
      },
      container: {
        backgroundColor: theme.backgroundElement,
        borderRadius: 24,
        paddingLeft: Spacing.one,
        gap: 0,
      },
      inputBoxWrapper: { backgroundColor: 'transparent', borderWidth: 0 },
    },
  }), [theme]);

  return (
    <OverlayProvider value={{ style: chatStyle }}>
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
        <ChatAlertsProvider client={student ? client : null}>
          <View style={styles.app}>
            {children}
            <MessageBanner />
          </View>
        </ChatAlertsProvider>
      </ChatConnectionContext>
    </OverlayProvider>
  );
}

/**
 * Renders nothing. It only owns the connection, so connecting never re-mounts the screens.
 * Like Stream's useCreateChatClient, but it reports a failed connect (such as get-chat-token refusing a stale session)
 * instead of leaving the screens on a spinner forever.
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
    // The network reporter from construction, as useCreateChatClient does, so a refused token is not mistaken for being offline.
    const client = new StreamChat(streamApiKey!, {
      client: { networkConnection: { statusReporter: netInfoStatusReporter } },
    });
    client.config.setSetupFunction('messageComposer', offerAssistantMention(assistantImageUrl(supabase)));
    let cancelled = false;
    let connected = false;
    // A function, so Stream can ask again when the token expires. Stream keeps retrying a failed first connect
    // instead of rejecting connectUser, so a refused token is reported from here, like a Rails rescue_from.
    const tokenProvider = async () => {
      try {
        return await fetchChatToken();
      } catch (error) {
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
      // A connect that is still retrying is stopped now; a finished one disconnects once it settles.
      if (connected) {
        void client.disconnectUser();
      } else {
        void client.disconnectUser().catch(() => {});
        void connecting.then(() => client.disconnectUser());
      }
    };
  }, [userData, onClient, onFailed]);

  return null;
}

/**
 * The connected Stream client, or null while signed out, still connecting, or if connecting failed.
 * For screens that read chats (such as unread counts on the Profile) without showing a chat.
 */
export function useChatClient(): StreamChat | null {
  return use(ChatConnectionContext).client;
}

/** Wrap a chat screen in this: it shows a spinner until Stream is connected, then provides Stream's Chat context. */
export function WithChat({ children }: { children: ReactNode }) {
  const { client, failed, retry } = use(ChatConnectionContext);
  const theme = useTheme();
  if (failed) {
    return (
      <View style={[styles.centered, styles.failed, { backgroundColor: theme.background }]}>
        <ThemedText themeColor="textSecondary" style={styles.failedText}>
          Could not connect to chat. Check your connection and try again.
        </ThemedText>
        <Button label="Try again" onPress={retry} />
      </View>
    );
  }
  if (!client) {
    return (
      <View style={[styles.centered, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.textSecondary} />
      </View>
    );
  }
  return <Chat client={client}>{children}</Chat>;
}

const styles = StyleSheet.create({
  app: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  failed: { gap: Spacing.three, paddingHorizontal: Spacing.four },
  failedText: { textAlign: 'center' },
});
