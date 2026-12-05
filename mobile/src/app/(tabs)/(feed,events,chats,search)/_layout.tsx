import { Stack } from 'expo-router';

export const unstable_settings = {
  initialRouteName: 'index',
};

/**
 * One Stack, shared into each tab group (feed, events, chats, search) via the
 * (feed,events,chats,search) array segment. The tab root is `index`; the sidebar
 * screens below are pushed onto whichever tab is active, so the native tab
 * bar stays visible and Back returns to the tab the Student came from (#55).
 */
export default function TabStackLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackButtonDisplayMode: 'minimal',
      }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="profile" options={{ title: 'My profile' }} />
      <Stack.Screen name="sections" options={{ title: '', headerShadowVisible: false }} />
      <Stack.Screen name="clubs" options={{ title: '', headerShadowVisible: false }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </Stack>
  );
}
