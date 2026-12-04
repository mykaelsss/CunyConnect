import 'expo-sqlite/localStorage/install';
import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

/** Whether the app follows the phone's light or dark setting, or always uses one of them. */
export type AppearancePreference = 'system' | 'light' | 'dark';

/**
 * Kept on the device, in expo-sqlite's localStorage on phones and the browser's on web,
 * so it applies from the first screen, before anyone signs in.
 */
const APPEARANCE_KEY = 'cuny-connect.appearance';

let preference: AppearancePreference = readPreference();
const listeners = new Set<() => void>();
applyToNativeUi(preference);

function readPreference(): AppearancePreference {
  // Static web rendering has no localStorage.
  const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(APPEARANCE_KEY) : null;
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

/**
 * Also overrides the color scheme natively, so the parts of the app the system draws
 * (the header, tab bar, status bar and keyboard) match the screens.
 * The web has no such override; there the screens read the preference through useColorScheme.
 */
function applyToNativeUi(value: AppearancePreference) {
  if (Platform.OS !== 'web') {
    Appearance.setColorScheme(value === 'system' ? 'auto' : value);
  }
}

export function setAppearancePreference(value: AppearancePreference) {
  preference = value;
  if (typeof localStorage !== 'undefined') {
    if (value === 'system') {
      localStorage.removeItem(APPEARANCE_KEY);
    } else {
      localStorage.setItem(APPEARANCE_KEY, value);
    }
  }
  applyToNativeUi(value);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useAppearancePreference(): AppearancePreference {
  return useSyncExternalStore(subscribe, () => preference, () => preference);
}
