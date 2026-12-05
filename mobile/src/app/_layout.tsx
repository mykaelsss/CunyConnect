import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { SessionError } from '@/components/session-error';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { ChatProvider } from '@/lib/chat';
import { SessionProvider, useSession } from '@/lib/session';

// Keep the splash screen up until we know whether a Student is signed in, so the Campus picker never flashes.
void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
        <SessionProvider>
          <ChatProvider>
            <RootNavigator />
          </ChatProvider>
        </SessionProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Which screens exist depends on how far along the Student is:
 * signed out, choosing a password, setting up their profile, or in the app.
 * When that changes (they verify a code, sign in, save a password, finish their profile or sign out),
 * Expo Router moves them to the first screen they are now allowed on.
 */
function RootNavigator() {
  const { state } = useSession();

  useEffect(() => {
    if (state.status !== 'loading') {
      void SplashScreen.hideAsync();
    }
  }, [state.status]);

  if (state.status === 'loading') {
    return null;
  }
  if (state.status === 'error') {
    return <SessionError message={state.message} />;
  }

  const signedIn = state.status === 'signedIn';
  const choosingPassword = signedIn && state.passwordStep !== null;
  const hasProfile = signedIn && state.student.profile !== null;

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        ...(hasProfile && !choosingPassword && {
          headerBackVisible: true,
          headerBackButtonDisplayMode: 'minimal',
        }),
      }}
    >
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="index" />
        <Stack.Screen name="sign-up" options={{ headerShown: true, title: 'Sign up' }} />
        <Stack.Screen name="sign-in" options={{ headerShown: true, title: 'Sign in' }} />
        <Stack.Screen name="forgot-password" options={{ headerShown: true, title: 'Forgot password' }} />
        <Stack.Screen name="verify" options={{ headerShown: true, title: 'Enter your code' }} />
      </Stack.Protected>
      <Stack.Protected guard={choosingPassword}>
        <Stack.Screen name="choose-password" options={{ headerShown: true, title: 'Password' }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !choosingPassword && !hasProfile}>
        <Stack.Screen name="profile-setup" />
      </Stack.Protected>
      <Stack.Protected guard={hasProfile && !choosingPassword}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="compose-post"
          options={{ presentation: 'modal', headerShown: true, title: 'New post' }}
        />
        <Stack.Screen name="student/[id]" options={{ headerShown: true, title: 'Student profile' }} />
        <Stack.Screen name="post/[id]" options={{ headerShown: true, title: 'Post' }} />
        <Stack.Screen
          name="notifications"
          options={{ headerShown: true, title: 'Notifications', headerBackTitle: 'Back' }}
        />
        <Stack.Screen
          name="edit-profile"
          options={{ presentation: 'modal', headerShown: true, title: 'Edit profile' }}
        />
        <Stack.Screen
          name="add-section"
          options={{ presentation: 'modal', headerShown: true, title: 'Add a Section' }}
        />
        <Stack.Screen
          name="import-schedule"
          options={{ presentation: 'modal', headerShown: true, title: 'Import from a photo' }}
        />
        <Stack.Screen name="chat/[cid]" />
        <Stack.Screen
          name="chat-details/[cid]"
          options={{ headerShown: true, title: 'Community details', headerBackTitle: 'Community' }}
        />
        <Stack.Screen
          name="chat-members/[cid]"
          options={{ headerShown: true, title: 'Members', headerBackTitle: 'Details' }}
        />
        <Stack.Screen
          name="event/[id]"
          options={{ headerShown: true, title: 'Event', headerBackTitle: 'Back' }}
        />
        <Stack.Screen
          name="invite/[id]"
          options={{ presentation: 'modal', headerShown: true, title: 'Invite mutuals' }}
        />
        <Stack.Screen
          name="host-event"
          options={{ presentation: 'modal', headerShown: true, title: 'Host an event' }}
        />
        <Stack.Screen
          name="club-announcements/[clubId]"
          options={{ headerShown: true, title: 'Announcements', headerBackTitle: 'Details' }}
        />
        <Stack.Screen
          name="club-events/[clubId]"
          options={{ headerShown: true, title: 'Club events', headerBackTitle: 'Details' }}
        />
        <Stack.Screen
          name="email-blast/[clubId]"
          options={{ presentation: 'modal', headerShown: true, title: 'Email blast' }}
        />
        <Stack.Screen
          name="find-students"
          // Opens from the Chats tab; without this the back button reads "(tabs)".
          options={{ headerShown: true, title: 'New message', headerBackTitle: 'Communities' }}
        />
        <Stack.Screen
          name="forward-resources"
          options={{ presentation: 'modal', headerShown: true, title: 'Forward to a Student' }}
        />
        <Stack.Screen
          name="share-to"
          options={{ presentation: 'modal', headerShown: true, title: 'Share to a chat' }}
        />
        <Stack.Screen
          name="students/[id]"
          // Opens from a tab (such as a Classmate in My Sections); without this the back button reads "(tabs)".
          options={{ headerShown: true, title: 'Profile', headerBackTitle: 'Back' }}
        />
      </Stack.Protected>
    </Stack>
  );
}
