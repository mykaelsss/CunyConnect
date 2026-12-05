import { useChatAlerts, type NewMessageAlert } from '@cuny-connect/shared/chat-alerts';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** How long a banner stays before it slides away by itself. */
const SHOW_FOR_MS = 4000;

/**
 * The in-app "new message" banner: it slides down from the top on any screen except the chat it is about,
 * and tapping it opens that chat. Rendered once, above the navigator, like a flash message in a Rails layout.
 */
export function MessageBanner() {
  const { alert, dismissAlert } = useChatAlerts();
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  // Keeps the last alert on screen while it slides away after dismissAlert clears it.
  const [shown, setShown] = useState<NewMessageAlert | null>(null);
  const [offset] = useState(() => new Animated.Value(-200));
  // A new alert replaces the shown one right away, during render (React's "adjust state when a prop changes").
  if (alert && alert !== shown) {
    setShown(alert);
  }

  useEffect(() => {
    if (!alert) {
      Animated.timing(offset, { toValue: -200, duration: 200, useNativeDriver: true }).start(({ finished }) => {
        if (finished) {
          setShown(null);
        }
      });
      return;
    }
    Animated.spring(offset, { toValue: 0, useNativeDriver: true, bounciness: 4 }).start();
    const timer = setTimeout(dismissAlert, SHOW_FOR_MS);
    return () => clearTimeout(timer);
  }, [alert, dismissAlert, offset]);

  if (!shown) {
    return null;
  }

  const open = () => {
    dismissAlert();
    router.push({ pathname: '/chat/[cid]', params: { cid: shown.cid } });
  };

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.wrapper, { paddingTop: insets.top + Spacing.one, transform: [{ translateY: offset }] }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`New message from ${shown.senderName}. Open chat.`}
        onPress={open}
        style={[styles.banner, { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected }]}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {shown.chatName ? `${shown.senderName} · ${shown.chatName}` : shown.senderName}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {shown.text}
        </ThemedText>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: Spacing.two,
    zIndex: 1000,
    elevation: 1000,
  },
  banner: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
});
