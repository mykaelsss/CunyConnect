import { useChatAlerts } from '@cuny-connect/shared/chat-alerts';
import { NativeTabs } from 'expo-router/native-tabs';

import { useTheme } from '@/hooks/use-theme';
import { useUnreadNotifications } from '@/lib/notifications';

export default function TabsLayout() {
  const theme = useTheme();
  const { unreadCount } = useChatAlerts();
  const { count: unreadNotifications, refresh: refreshNotifications } = useUnreadNotifications();
  return (
    <NativeTabs
      backgroundColor={theme.background}
      indicatorColor={theme.backgroundElement}
      screenListeners={{ focus: refreshNotifications }}
      labelStyle={{ selected: { color: theme.text } }}>
      <NativeTabs.Trigger name="(feed)">
        <NativeTabs.Trigger.Label>Campus Feed</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(events)">
        <NativeTabs.Trigger.Label>Events</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'calendar', selected: 'calendar' }} md="event" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(chats)">
        <NativeTabs.Trigger.Label>Communities</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }}
          md="forum"
        />
        {/* Unread messages across all of the Student's chats, like the red number on Messages.
            No text when there are none: expo-router shows a badge with text even when hidden is true. */}
        <NativeTabs.Trigger.Badge hidden={unreadCount === 0}>
          {unreadCount === 0 ? undefined : unreadCount > 99 ? '99+' : String(unreadCount)}
        </NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="notifications">
        <NativeTabs.Trigger.Label>Notifications</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: unreadNotifications > 0 ? 'bell.fill' : 'bell', selected: 'bell.fill' }}
          md="notifications"
        />
        <NativeTabs.Trigger.Badge hidden={unreadNotifications === 0}>
          {unreadNotifications === 0 ? undefined : unreadNotifications > 99 ? '99+' : String(unreadNotifications)}
        </NativeTabs.Trigger.Badge>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(search)">
        <NativeTabs.Trigger.Label>Search</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="magnifyingglass" md="search" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
