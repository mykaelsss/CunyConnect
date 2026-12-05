import { isAssistantChat } from "@cuny-connect/shared/assistant";
import { useChatAlerts } from "@cuny-connect/shared/chat-alerts";
import { takeJump } from "@cuny-connect/shared/chat-library";
import {
  channelImage,
  clubIdFromCid,
  tagAnnouncement,
  untagAnnouncement,
} from "@cuny-connect/shared/club-tools";
import { useAnnouncementIds, useClubRole } from "@cuny-connect/shared/use-club-tools";
import { useUnreadBoundary } from "@cuny-connect/shared/use-unread-boundary";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import type { Channel as StreamChannel } from "stream-chat";
import {
  Channel,
  MessageComposer,
  MessageList,
  WithComponents,
  messageActions,
  useChannelMembersState,
  useChannelPreviewDisplayName,
  useChatContext,
} from "stream-chat-expo";

import {
  AssistantMessageBottom,
  AssistantMessageTop,
} from "@/components/assistant-message";
import { CatchUpBar } from "@/components/catch-up-bar";
import { ChatPhotoButton } from "@/components/chat-photo-button";
import { ProfilePhoto } from "@/components/profile-photo";
import { SharedCard } from "@/components/shared-card";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { useTheme } from "@/hooks/use-theme";
import { useAssistantQuestions } from "@/lib/assistant";
import { WithChat } from "@/lib/chat";
import { supabase } from "@/lib/supabase";
import {
  setChatReader,
  useReaderLanguage,
  withTranslate,
} from "@/lib/translate";

/** Stream's long-press menu plus Translate / Hide translation (#17). Defined once, so Channel gets the same function every render. */
const messageActionsWithTranslate = withTranslate(messageActions);

/**
 * Stream reads these once, so they are defined once: left of the text box there is only the photo button,
 * and inside each message's bubble: a shared Post or event's card, what CUNYConnect's messages offer (#65),
 * and its translation.
 */
function MessageTop() {
  return (
    <>
      <AssistantMessageTop />
      <SharedCard />
    </>
  );
}

const chatComponents = {
  MessageComposerLeadingView: ChatPhotoButton,
  MessageContentTopView: MessageTop,
  MessageContentBottomView: AssistantMessageBottom,
};

/** The Assistant Chat is text only, so it has no photo button. */
const assistantChatComponents = {
  ...chatComponents,
  MessageComposerLeadingView: () => null,
};

const keyboardViewProps = { style: { flex: 1 } };

/** One conversation. The route is /chat/messaging:test-chat, like /chats/:cid in Rails routes. */
export default function ChatScreen() {
  const { cid } = useLocalSearchParams<{ cid: string }>();
  const { setOpenChat } = useChatAlerts();
  // While this chat is on screen, its new messages raise no banner. Focus, not mount, so a screen pushed on top clears it.
  useFocusEffect(
    useCallback(() => {
      setOpenChat(cid);
      return () => setOpenChat(null);
    }, [cid, setOpenChat]),
  );
  return (
    <ThemedView style={styles.screen}>
      {/* No bottom edge: Stream's composer pads itself clear of the home indicator. */}
      <SafeAreaView style={styles.screen} edges={["top"]}>
        <WithChat>
          <Conversation cid={cid} />
        </WithChat>
      </SafeAreaView>
    </ThemedView>
  );
}

function Conversation({ cid }: { cid: string }) {
  const { client } = useChatContext();
  // A cid is "type:id", e.g. "messaging:test-chat". client.channel reuses the instance the list already loaded.
  const channel = useMemo(() => {
    const [type, id] = cid.split(":");
    return client.channel(type, id);
  }, [client, cid]);
  setChatReader(useReaderLanguage());
  // The Student's own questions go to CUNYConnect: @CUNYConnect in a Section Chat (#64), anything in their Assistant
  // Chat (#65).
  useAssistantQuestions(channel, client.userID);
  const assistantChat = isAssistantChat(channel.id);
  // Noted before <Channel> mounts, because opening the chat marks every message read (#63).
  const { ready, boundary } = useUnreadBoundary(channel, client.userID);
  // In a Club Chat, Officers also get Tag as announcement / Remove announcement in the long-press menu.
  // The database refuses anyone else, so this only decides what to show.
  const clubId = clubIdFromCid(cid);
  const officer = Boolean(useClubRole(supabase, clubId)?.officerTitle);
  const { ids: announcementIds, refresh: refreshAnnouncements } =
    useAnnouncementIds(supabase, clubId);
  useFocusEffect(refreshAnnouncements);
  // Stream reads messageActions once, when the chat mounts, before the officer role has loaded. So the menu function
  // stays the same and reads the latest role and Announcements from a ref each time a message is long-pressed.
  const latest = useRef({
    clubId,
    officer,
    announcementIds,
    refreshAnnouncements,
  });
  useEffect(() => {
    latest.current = { clubId, officer, announcementIds, refreshAnnouncements };
  }, [clubId, officer, announcementIds, refreshAnnouncements]);
  const actions = useCallback(
    (params: Parameters<typeof messageActionsWithTranslate>[0]) => {
      const list = messageActionsWithTranslate(params);
      const {
        clubId: club,
        officer: isOfficer,
        announcementIds: pinned,
        refreshAnnouncements: refresh,
      } = latest.current;
      const { message } = params;
      if (
        !club ||
        !isOfficer ||
        !message.text?.trim() ||
        message.type === "deleted" ||
        message.status === "failed" ||
        message.status === "sending"
      ) {
        return list;
      }
      const tagged = pinned.has(message.id);
      list.unshift({
        actionType: tagged ? "removeAnnouncement" : "tagAnnouncement",
        title: tagged ? "Unpin announcement" : "Pin as announcement",
        type: "standard",
        action: () => {
          (tagged
            ? untagAnnouncement(supabase, club, message.id)
            : tagAnnouncement(supabase, club, message)
          )
            .then(refresh)
            .catch(() =>
              Alert.alert(
                "Couldn't save that",
                "Check your connection and try again.",
              ),
            );
        },
      });
      return list;
    },
    [],
  );
  // Wait for the initial channel load before jumping from search or "Show in chat".
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      const messageId = takeJump(cid);
      if (!messageId) return;
      let focused = true;
      const unavailable = () => {
        if (focused) Alert.alert("Couldn't open that message", "It may no longer be available. You can still browse the chat.");
      };
      channel.watch().then(async () => {
        if (focused && !(await channel.messagePaginator.jumpToMessage(messageId))) unavailable();
      }).catch(unavailable);
      return () => { focused = false; };
    }, [cid, channel, ready]),
  );

  return (
    <>
      <ChatHeader channel={channel} />
      {/* A one-to-one chat with CUNYConnect has nothing to catch up on. */}
      {!assistantChat && (
        <CatchUpBar key={cid} cid={cid} boundary={boundary} />
      )}
      {ready ? (
        <ConversationMessages
          channel={channel}
          actions={actions}
          components={
            assistantChat ? assistantChatComponents : chatComponents
          }
        />
      ) : (
        <ActivityIndicator style={styles.loading} />
      )}
    </>
  );
}

function ConversationMessages({
  channel,
  actions,
  components,
}: {
  channel: StreamChannel;
  actions: typeof messageActionsWithTranslate;
  components: typeof chatComponents;
}) {
  const { top } = useSafeAreaInsets();
  return (
    <>
      <WithComponents overrides={components}>
        {/* Photos come from the system picker (ChatPhotoButton), so Stream's own picker sheet is never mounted. */}
        <Channel
          channel={channel}
          messageActions={actions}
          shouldRenderAttachmentPicker={false}
          // Stream's keyboard view sizes to its content, so the chat overflowed below the header; flex keeps it on screen.
          // On iOS the measured frame already includes the SafeAreaView's top padding and the chat header.
          additionalKeyboardAvoidingViewProps={keyboardViewProps}
          keyboardVerticalOffset={Platform.OS === "ios" ? 0 : top}
          hasCreatePoll={false}
          // The list already separates days inline; a floating copy on top only covered messages.
          hideStickyDateHeader
        >
          <MessageList />
          <MessageComposer />
        </Channel>
      </WithComponents>
    </>
  );
}

/**
 * Back, then who the chat is with: the other Student's photo and name in a Direct Message (tap for their profile),
 * CUNYConnect in the Assistant Chat, or the Section Chat's name and how many Students are in it.
 */
function ChatHeader({ channel }: { channel: StreamChannel }) {
  const theme = useTheme();
  const { client } = useChatContext();
  const members = useChannelMembersState(channel);
  // The same title as the Chats list. It updates once the channel loads, which matters when the Message button
  // opens a chat the list never loaded.
  const title = useChannelPreviewDisplayName(channel).trim() || "Chat";

  const others = Object.values(members ?? {}).filter(
    (member) => member.user?.id !== client.userID,
  );
  // start-direct-message gives every Direct Message an id starting with "dm-".
  const directMessageWith =
    channel.id?.startsWith("dm-") && others.length === 1
      ? others[0].user
      : undefined;
  const memberCount =
    channel.data?.member_count ?? Object.keys(members ?? {}).length;

  const who = isAssistantChat(channel.id) ? (
    // Just the two of them, so there are no details or members to show.
    <View style={styles.who} accessible accessibilityLabel={title}>
      <ProfilePhoto uri={channelImage(channel)} size={36} />
      <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
        {title}
      </ThemedText>
    </View>
  ) : directMessageWith ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, view profile`}
      onPress={() =>
        router.push({
          pathname: "/students/[id]",
          params: { id: directMessageWith.id },
        })
      }
      style={({ pressed }) => [styles.who, pressed && styles.pressed]}
    >
      <ProfilePhoto uri={directMessageWith.image ?? null} size={36} />
      <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
        {title}
      </ThemedText>
    </Pressable>
  ) : (
    // Tap the Section Chat's name for its details: search, mute, Photos and Resources.
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}, chat details`}
      onPress={() =>
        router.push({
          pathname: "/chat-details/[cid]",
          params: { cid: channel.cid },
        })
      }
      style={({ pressed }) => [styles.who, pressed && styles.pressed]}
    >
      {channelImage(channel) ? (
        <ProfilePhoto uri={channelImage(channel)} size={36} />
      ) : (
        <View
          style={[
            styles.sectionBadge,
            { backgroundColor: theme.backgroundElement },
          ]}
        >
          <SymbolView
            name={{ ios: "book.fill", android: "menu_book", web: "menu_book" }}
            size={16}
            tintColor={theme.accent}
          />
        </View>
      )}
      <View style={styles.titles}>
        <ThemedText type="smallBold" numberOfLines={1} style={styles.title}>
          {title}
        </ThemedText>
        {memberCount > 0 && (
          <ThemedText
            type="small"
            themeColor="textSecondary"
            numberOfLines={1}
            style={styles.subtitle}
          >
            {memberCount === 1 ? "1 member" : `${memberCount} members`}
          </ThemedText>
        )}
      </View>
      <SymbolView
        name={{ ios: "info.circle", android: "info", web: "info" }}
        size={22}
        tintColor={theme.accent}
      />
    </Pressable>
  );

  return (
    <View style={[styles.header, { borderColor: theme.backgroundSelected }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Back to Communities"
        onPress={() => router.back()}
        hitSlop={8}
        style={({ pressed }) => [styles.back, pressed && styles.pressed]}
      >
        <SymbolView
          name={{
            ios: "chevron.left",
            android: "arrow_back",
            web: "arrow_back",
          }}
          size={20}
          weight="semibold"
          tintColor={theme.accent}
        />
      </Pressable>
      {who}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  loading: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingLeft: 6,
    paddingRight: 16,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  who: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  sectionBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  titles: { flex: 1, gap: 1 },
  title: { flexShrink: 1, fontSize: 16 },
  subtitle: { fontSize: 13, lineHeight: 17 },
  pressed: { opacity: 0.7 },
});
