import { useColorScheme as useSystemColorScheme } from 'react-native';

import { useAppearancePreference } from '@/lib/appearance';

/** The color scheme the app is drawn in: the Student's choice in Settings, or else the phone's. */
export function useColorScheme(): 'light' | 'dark' {
  const preference = useAppearancePreference();
  const system = useSystemColorScheme();
  if (preference !== 'system') {
    return preference;
  }
  return system === 'dark' ? 'dark' : 'light';
}
