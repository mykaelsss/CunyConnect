import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useWindowDimensions } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { useChatAlerts } from '@/lib/chat-alerts';
import { useUnreadNotifications } from '@/lib/notifications';

const tabs = [
  { name: '(feed)', title: 'Campus Feed', icon: 'home' },
  { name: '(events)', title: 'Events', icon: 'event' },
  { name: '(chats)', title: 'Communities', icon: 'forum' },
  { name: 'notifications', title: 'Notifications', icon: 'notifications' },
  { name: '(search)', title: 'Search', icon: 'search' },
] as const;

export default function WebTabsLayout() {
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { unreadCount } = useChatAlerts();
  const { count: notifications, refresh } = useUnreadNotifications();
  const desktop = width >= 900;
  return (
    <Tabs
      screenListeners={{ focus: refresh }}
      screenOptions={{
        headerShown: false,
        tabBarPosition: desktop ? 'left' : 'bottom',
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.textSecondary,
        tabBarActiveBackgroundColor: desktop ? theme.backgroundElement : undefined,
        tabBarStyle: { backgroundColor: theme.background, borderColor: theme.backgroundSelected, ...(desktop && { width: 224 }) },
        tabBarLabelStyle: { fontSize: desktop ? 15 : 11, fontWeight: '600' },
      }}>
      {tabs.map(({ name, title, icon }) => {
        const unread = name === '(chats)' ? unreadCount : name === 'notifications' ? notifications : 0;
        return (
          <Tabs.Screen
            key={name}
            name={name}
            options={{
              title,
              tabBarBadge: unread ? (unread > 99 ? '99+' : unread) : undefined,
              tabBarIcon: ({ color, size }) => <SymbolView name={{ web: icon }} size={size} tintColor={color} />,
            }}
          />
        );
      })}
    </Tabs>
  );
}
