'use client';

import { useTheme } from 'next-themes';

/** Whether the app follows the computer's light or dark setting, or always uses one of them. */
export type AppearancePreference = 'system' | 'light' | 'dark';

/** Kept in this browser's localStorage, under the same key the mobile app uses on its device. */
export const APPEARANCE_KEY = 'cuny-connect.appearance';

export function useAppearance(): [AppearancePreference, (value: AppearancePreference) => void] {
  const { theme, setTheme } = useTheme();
  const preference: AppearancePreference = theme === 'light' || theme === 'dark' ? theme : 'system';
  return [preference, setTheme];
}
