import {
  clearForward,
  forwardResources,
  peekForward,
} from "@cuny-connect/shared/chat-library";
import { startDirectMessage } from "@cuny-connect/shared/direct-messages";
import {
  profilePhotoUrl,
  searchStudents,
  type StudentSearchResult,
} from "@cuny-connect/shared/students";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useChatContext } from "stream-chat-expo";

import { ProfilePhoto } from "@/components/profile-photo";
import { TextField } from "@/components/text-field";
import { ThemedText } from "@/components/themed-text";
import { ThemedView } from "@/components/themed-view";
import { MaxContentWidth, Spacing } from "@/constants/theme";
import { useAsyncData } from "@cuny-connect/shared/use-async-data";
import { WithChat } from "@/lib/chat";
import { supabase } from "@/lib/supabase";

/** How long to wait after the Student stops typing before searching. */
const SEARCH_DELAY_MS = 250;

/**
 * Opened from a chat's details after ticking Resources and tapping Forward: find a Student on your Home Campus,
 * such as someone taking the Course next semester, and the picked syllabus, book, files and links go to them
 * in one Direct Message. Like POST /direct_messages/:id/forwards in Rails.
 */
export default function ForwardResourcesScreen() {
  return (
    <ThemedView style={styles.screen}>
      <WithChat>
        <ForwardResources />
      </WithChat>
    </ThemedView>
  );
}

function ForwardResources() {
  const { client } = useChatContext();
  const [pending] = useState(peekForward);
  const [query, setQuery] = useState("");
  const [searchedQuery, setSearchedQuery] = useState("");
  const [sendingTo, setSendingTo] = useState<string | null>(null);

  useEffect(() => clearForward, []);
  useEffect(() => {
    const timer = setTimeout(
      () => setSearchedQuery(query.trim()),
      SEARCH_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [query]);

  const { state: results } = useAsyncData(
    () => searchStudents(supabase, searchedQuery),
    [searchedQuery],
    "Could not search Students.",
  );

  if (!pending || pending.resources.length === 0) {
    return (
      <View style={styles.content}>
        <ThemedText themeColor="textSecondary">
          Nothing to forward. Pick Resources in a chat&apos;s details first.
        </ThemedText>
      </View>
    );
  }

  const send = async (student: StudentSearchResult) => {
    setSendingTo(student.id);
    try {
      const cid = await startDirectMessage(supabase, student.id);
      const [type, id] = cid.split(":");
      await forwardResources(
        client.channel(type, id),
        pending.fromName,
        pending.resources,
      );
      router.dismiss();
      router.push({ pathname: "/chat/[cid]", params: { cid } });
    } catch (error) {
      Alert.alert(
        "Couldn't forward",
        error instanceof Error
          ? error.message
          : "Check your connection and try again.",
      );
      setSendingTo(null);
    }
  };

  const confirm = (student: StudentSearchResult) => {
    const count = pending.resources.length;
    Alert.alert(
      `Send to ${student.name}?`,
      `${count === 1 ? "1 resource" : `${count} resources`} in a Direct Message.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Send", onPress: () => send(student) },
      ],
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.picked}>
        {pending.resources.map((resource) => (
          <ThemedText key={resource.key} type="small" numberOfLines={1}>
            {resource.kind === "file" ? "📄" : "🔗"} {resource.title}
          </ThemedText>
        ))}
      </View>
      <TextField
        label="Send to"
        hint="Students on your Home Campus."
        placeholder="Search by name"
        value={query}
        onChangeText={setQuery}
        autoCapitalize="words"
        autoCorrect={false}
        autoFocus
      />
      {searchedQuery !== "" && results.status === "loading" && (
        <ActivityIndicator />
      )}
      {results.status === "error" && (
        <ThemedText themeColor="danger">{results.message}</ThemedText>
      )}
      {searchedQuery !== "" &&
        results.status === "loaded" &&
        results.data.length === 0 && (
          <ThemedText themeColor="textSecondary">
            No Students on your Home Campus match “{searchedQuery}”.
          </ThemedText>
        )}
      {results.status === "loaded" && (
        <View style={styles.results}>
          {results.data.map((student) => (
            <Pressable
              key={student.id}
              accessibilityRole="button"
              accessibilityLabel={`Forward to ${student.name}`}
              disabled={sendingTo !== null}
              onPress={() => confirm(student)}
              style={({ pressed }) => [
                styles.result,
                { opacity: pressed ? 0.6 : 1 },
              ]}
            >
              <ProfilePhoto
                uri={
                  student.photoPath
                    ? profilePhotoUrl(supabase, student.photoPath)
                    : null
                }
                size={40}
              />
              <View style={styles.resultText}>
                <ThemedText>{student.name}</ThemedText>
                {student.major && (
                  <ThemedText type="small" themeColor="textSecondary">
                    {student.classYear
                      ? `${student.major} · Class of ${student.classYear}`
                      : student.major}
                  </ThemedText>
                )}
              </View>
              {sendingTo === student.id && <ActivityIndicator />}
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: MaxContentWidth,
    alignSelf: "center",
    gap: Spacing.three,
    padding: Spacing.three,
  },
  picked: { gap: Spacing.one },
  results: { gap: Spacing.two },
  result: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    paddingVertical: Spacing.one,
  },
  resultText: { flex: 1 },
});
