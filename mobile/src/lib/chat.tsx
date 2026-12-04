import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { StreamChat } from 'stream-chat';
import { Chat, OverlayProvider, useCreateChatClient } from 'stream-chat-expo';

import { useTheme } from '@/hooks/use-theme';

import { useSignedInStudent } from './session';
import { profilePhotoUrl } from './students';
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

/** The connected Stream client, or null while signed out or still connecting. */
const ChatClientContext = createContext<StreamChat | null>(null);

/**
 * Connects to Stream once per signed-in Student and disconnects on sign-out.
 * Wraps the whole navigator, because Stream's OverlayProvider (message menus, image viewer) must sit above every screen.
 */
export function ChatProvider({ children }: { children: ReactNode }) {
  const student = useSignedInStudent();
  const [client, setClient] = useState<StreamChat | null>(null);
  const theme = useTheme();

  return (
    <OverlayProvider value={{ style: { semantics: { accentPrimary: theme.accent } } }}>
      <ChatClientContext value={student ? client : null}>
        {student?.profile && (
          // key: a different Student means a fresh connection.
          <StreamConnection
            key={student.id}
            studentId={student.id}
            name={student.profile.name}
            image={student.profile.photoPath ? profilePhotoUrl(student.profile.photoPath) : undefined}
            onClient={setClient}
          />
        )}
        {children}
      </ChatClientContext>
    </OverlayProvider>
  );
}

/** Renders nothing. It only owns the connection, so connecting never re-mounts the screens. */
function StreamConnection({
  studentId,
  name,
  image,
  onClient,
}: {
  studentId: string;
  name: string;
  image?: string;
  onClient: (client: StreamChat | null) => void;
}) {
  // Connects with connectUser when mounted, disconnects when unmounted (sign-out).
  const client = useCreateChatClient({
    apiKey: streamApiKey!,
    tokenOrProvider: fetchChatToken, // a function, so Stream can ask again when the token expires
    // Get Chat Token also saves the name and photo on Stream; sending them here keeps connecting from clearing them.
    userData: { id: studentId, name, image },
  });

  useEffect(() => {
    onClient(client);
    return () => onClient(null);
  }, [client, onClient]);

  return null;
}

/** Wrap a chat screen in this: it shows a spinner until Stream is connected, then provides Stream's Chat context. */
export function WithChat({ children }: { children: ReactNode }) {
  const client = use(ChatClientContext);
  const theme = useTheme();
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
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
