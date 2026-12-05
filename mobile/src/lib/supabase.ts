import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import { AppState, Platform } from 'react-native';

import type { Database } from '@cuny-connect/shared/database.types';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set. Copy mobile/.env.example to mobile/.env.',
  );
}

const LOCAL_SUPABASE_URL = /^(https?:\/\/)(127\.0\.0\.1|localhost)(?=[:/]|$)/;

/** Whether the app talks to local Supabase in Docker, which has the seeded test Students, rather than a hosted project. */
export const isLocalSupabase = LOCAL_SUPABASE_URL.test(supabaseUrl);

/**
 * Points a local Supabase URL (127.0.0.1 or localhost) at the computer the app was loaded from.
 * On a phone or emulator, 127.0.0.1 is the device itself, but local Supabase runs on the same computer as the dev server,
 * so it is reachable at the same address the app downloaded its code from.
 * Other URLs, release builds and the web (which runs on the computer) are left as they are.
 */
function reachableFromDevice(url: string): string {
  // Only present during development with the Expo CLI, as "host:port".
  const devServerHost = Constants.expoConfig?.hostUri?.replace(/:\d+$/, '');
  if (!__DEV__ || Platform.OS === 'web' || !devServerHost) {
    return url;
  }
  return url.replace(LOCAL_SUPABASE_URL, `$1${devServerHost}`);
}

export const supabase = createClient<Database>(reachableFromDevice(supabaseUrl), supabasePublishableKey, {
  auth: {
    // Keeps the Student signed in across app launches.
    // expo-sqlite provides localStorage on phones; static web rendering has none, so it is only set where it exists.
    ...(typeof localStorage !== 'undefined' ? { storage: localStorage } : {}),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});

// A phone suspends timers in the background, so only refresh the session while the app is in front.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      supabase.auth.startAutoRefresh();
    } else {
      supabase.auth.stopAutoRefresh();
    }
  });
}
