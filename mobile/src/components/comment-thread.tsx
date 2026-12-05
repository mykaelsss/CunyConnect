import {
  addComment,
  ancestorsOf,
  buildThreads,
  deleteComment,
  loadComments,
  replyCount,
  setCommentLiked,
  type ThreadComment,
  type Threads,
} from '@cuny-connect/shared/comments';
import { errorMessage } from '@cuny-connect/shared/error-message';
import { profilePhotoUrl } from '@cuny-connect/shared/students';
import { postTimestamp } from '@cuny-connect/shared/timestamp';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ProfilePhoto } from '@/components/profile-photo';
import { ThemedText } from '@/components/themed-text';
import { TranslatableText } from '@/components/translatable-text';
import { MaxContentWidth } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { confirmDestructive } from '@/lib/confirm';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase';

/** A comment's view, for scrolling to it. */
export type CommentView = ComponentRef<typeof View>;

/** Levels of indentation before "Continue this thread" (#96): deeper text gets too narrow on a phone. */
const MAX_DEPTH = 4;
/** Replies shown under a comment before "N more replies". */
const REPLY_PREVIEW = 2;
/** The Post's own comments shown before "More comments". */
const COMMENT_PAGE = 10;
/** How long a comment opened from a notification stays highlighted. */
const HIGHLIGHT_MS = 2500;

type Props = {
  postId: string;
  postAuthorId: string;
  draft: string;
  setDraft: (text: string) => void;
  composerOpen: boolean;
  setComposerOpen: (open: boolean) => void;
  /** Called with +1 or -1 as comments are added or deleted, to keep the Post's comment count right. */
  onCountChange: (delta: number) => void;
  /** Show only this comment and its replies ("Continue this thread"). */
  rootId?: string;
  /** A comment to open at, expanded and briefly highlighted (from a notification). */
  highlightId?: string;
  /** Receives the highlighted comment's view once it's laid out, so the screen can scroll to it. */
  onHighlightLayout?: (view: CommentView) => void;
};

/**
 * A Post's comments as Reddit-style threads (#96): replies indented under what they answer with a line per level,
 * up to four levels, then "Continue this thread". Tapping a line collapses that comment and its replies. Each
 * comment has its author's photo, a heart, Reply, and Delete for its author or the Post's author.
 */
export function CommentThread({
  postId,
  postAuthorId,
  draft,
  setDraft,
  composerOpen,
  setComposerOpen,
  onCountChange,
  rootId,
  highlightId,
  onHighlightLayout,
}: Props) {
  const theme = useTheme();
  const student = useSignedInStudent();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [composerExpanded, setComposerExpanded] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [comments, setComments] = useState<ThreadComment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [shownTop, setShownTop] = useState(COMMENT_PAGE);
  const [replyingTo, setReplyingTo] = useState<ThreadComment | null>(null);
  const [highlighted, setHighlighted] = useState(highlightId);
  // "View all comments" leaves a single thread for the whole Post.
  const [showAll, setShowAll] = useState(false);

  const show = useCallback(
    (loaded: ThreadComment[]) => {
      setComments(loaded);
      if (!highlightId) return;
      // Open the way to a highlighted comment: every comment above it shows all its replies, and enough of the
      // Post's comments show to include the one its thread starts from.
      const ancestors = ancestorsOf(loaded, highlightId);
      setExpanded((current) => new Set([...current, ...ancestors]));
      const top = ancestors.at(-1) ?? highlightId;
      const index = loaded.filter((comment) => comment.parentId === null).findIndex((comment) => comment.id === top);
      setShownTop((count) => Math.max(count, index + 1));
    },
    [highlightId],
  );
  const reload = useCallback(async () => show(await loadComments(supabase, postId)), [postId, show]);

  useEffect(() => {
    let live = true;
    loadComments(supabase, postId)
      .then((loaded) => live && show(loaded))
      .catch((cause) => live && setError(errorMessage(cause, 'Could not load the comments.')));
    return () => {
      live = false;
    };
  }, [postId, show]);

  useEffect(() => {
    if (!highlighted) return;
    const timer = setTimeout(() => setHighlighted(undefined), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlighted]);

  const threads = useMemo(() => buildThreads(comments ?? []), [comments]);

  // A highlighted comment deeper than the indentation allows is shown from a nearer ancestor.
  const root = useMemo(() => {
    if (showAll) return undefined;
    if (rootId || !highlightId || !comments) return rootId;
    const ancestors = ancestorsOf(comments, highlightId);
    return ancestors.length >= MAX_DEPTH ? ancestors[MAX_DEPTH - 2] : undefined;
  }, [showAll, rootId, highlightId, comments]);

  async function act(action: () => Promise<void>, fallback: string, reportError = setError) {
    if (busy) return;
    setBusy(true);
    reportError(null);
    try {
      await action();
    } catch (cause) {
      reportError(errorMessage(cause, fallback));
    } finally {
      setBusy(false);
    }
  }

  if (!student) return null;

  async function send() {
    if (!student || !draft.trim()) return;
    const parent = replyingTo;
    const added = await addComment(supabase, student, postId, draft, parent?.id ?? null);
    dismissComposer();
    setDraft('');
    setReplyingTo(null);
    // New comments go first in their level so they're in view, even in a thread showing only its top replies.
    setComments((current) => [added, ...(current ?? [])]);
    onCountChange(1);
    if (!parent) {
      // A comment on the Post isn't part of a single thread: show the whole Post's comments.
      if (root) setShowAll(true);
      return;
    }
    setCollapsed((current) => withoutIds(current, [parent.id, ...ancestorsOf(comments ?? [], parent.id)]));
    // A reply under the deepest indented level would be hidden behind "Continue this thread": open that thread.
    if (depthInView(comments ?? [], parent.id, root) >= MAX_DEPTH - 1) {
      router.push({ pathname: '/post/[id]', params: { id: postId, thread: parent.id } });
    }
  }

  async function like(comment: ThreadComment) {
    const liked = !comment.liked;
    await setCommentLiked(supabase, comment.id, student!.id, liked);
    setComments((current) =>
      (current ?? []).map((item) =>
        item.id === comment.id && item.liked !== liked
          ? { ...item, liked, likeCount: item.likeCount + (liked ? 1 : -1) }
          : item,
      ),
    );
  }

  async function remove(comment: ThreadComment) {
    const hasReplies = (threads.get(comment.id) ?? []).length > 0;
    const confirmed = await confirmDestructive(
      'Delete this comment?',
      hasReplies ? 'Its replies will stay, under “Comment deleted”. You can’t undo this.' : 'You can’t undo this.',
      'Delete comment',
    );
    if (!confirmed) return;
    await deleteComment(supabase, comment.id);
    if (replyingTo?.id === comment.id) setReplyingTo(null);
    onCountChange(-1);
    // The database may also have removed placeholders left with no replies; reload to match it.
    await reload();
  }

  function startReply(comment: ThreadComment) {
    setReplyingTo(comment);
    setComposerOpen(true);
  }

  function dismissComposer() {
    setComposerOpen(false);
    setComposerExpanded(false);
    setSendError(null);
  }

  function closeComposer() {
    if (!busy) dismissComposer();
  }

  const toggle = (set: typeof setCollapsed, id: string) =>
    set((current) => (current.has(id) ? withoutIds(current, [id]) : new Set([...current, id])));

  const top = root ? (comments ?? []).filter((comment) => comment.id === root) : (threads.get(null) ?? []);

  return (
    <View style={styles.thread}>
      {root && (
        <Pressable
          accessibilityRole="button"
          onPress={() => setShowAll(true)}
          style={styles.link}>
          <ThemedText type="smallBold" themeColor="accent">
            View all comments
          </ThemedText>
        </Pressable>
      )}
      {comments === null && !error && <ActivityIndicator accessibilityLabel="Loading comments" style={styles.loading} />}
      {top.slice(0, root ? 1 : shownTop).map((comment) => (
        <CommentNode
          key={comment.id}
          comment={comment}
          depth={0}
          threads={threads}
          context={{
            postId,
            postAuthorId,
            studentId: student.id,
            busy,
            collapsed,
            expanded,
            highlighted,
            onHighlightLayout,
            onCollapse: (id) => toggle(setCollapsed, id),
            onShowAll: (id) => setExpanded((current) => new Set([...current, id])),
            onLike: (item) => act(() => like(item), 'Could not update the like.'),
            onReply: startReply,
            onDelete: (item) => act(() => remove(item), 'Could not delete the comment.'),
          }}
        />
      ))}
      {!root && top.length > shownTop && (
        <Pressable accessibilityRole="button" onPress={() => setShownTop((count) => count + COMMENT_PAGE)} style={styles.link}>
          <ThemedText type="smallBold" themeColor="accent">
            More comments ({top.length - shownTop})
          </ThemedText>
        </Pressable>
      )}
      {composerOpen && (
        <Modal transparent onRequestClose={closeComposer} onShow={() => input.current?.focus()}>
          <SafeAreaView style={styles.composerSafeArea}>
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={styles.composerPosition}>
              <Pressable
                accessible={false}
                onPress={closeComposer}
                style={StyleSheet.absoluteFill}
              />
              <View
                accessibilityViewIsModal
                style={[
                  styles.composer,
                  composerExpanded && styles.expandedComposer,
                  { backgroundColor: theme.backgroundElement, borderColor: theme.backgroundSelected },
                ]}>
                <View style={styles.composerHeader}>
                  <ThemedText type="smallBold" numberOfLines={1} style={styles.flex}>
                    {replyingTo ? `Replying to ${replyingTo.author?.name ?? 'Student'}` : 'New comment'}
                  </ThemedText>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={composerExpanded ? 'Collapse editor' : 'Expand editor'}
                    accessibilityState={{ expanded: composerExpanded }}
                    onPress={() => setComposerExpanded((expanded) => !expanded)}
                    style={styles.iconButton}>
                    <SymbolView
                      name={composerExpanded
                        ? { ios: 'arrow.down.right.and.arrow.up.left', android: 'close_fullscreen', web: 'close_fullscreen' }
                        : { ios: 'arrow.up.left.and.arrow.down.right', android: 'open_in_full', web: 'open_in_full' }}
                      size={18}
                      tintColor={theme.text}
                    />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Close editor"
                    disabled={busy}
                    onPress={closeComposer}
                    style={styles.iconButton}>
                    <SymbolView name={{ ios: 'xmark', android: 'close', web: 'close' }} size={18} tintColor={theme.text} />
                  </Pressable>
                </View>
                {replyingTo && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => setReplyingTo(null)}
                    style={styles.cancelReply}>
                    <ThemedText type="small" themeColor="accent">Cancel reply</ThemedText>
                  </Pressable>
                )}
                <TextInput
                  ref={input}
                  accessibilityLabel={replyingTo ? 'Your reply' : 'Your comment'}
                  placeholder={replyingTo ? 'Write a reply…' : 'Write a comment…'}
                  placeholderTextColor={theme.textSecondary}
                  value={draft}
                  onChangeText={setDraft}
                  multiline
                  scrollEnabled
                  editable={!busy}
                  style={[styles.input, composerExpanded ? styles.expandedInput : styles.compactInput, { color: theme.text }]}
                />
                {sendError && (
                  <ThemedText themeColor="danger" accessibilityRole="alert">
                    {sendError}
                  </ThemedText>
                )}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={replyingTo ? 'Send reply' : 'Send comment'}
                  disabled={busy || !draft.trim()}
                  accessibilityState={{ disabled: busy || !draft.trim(), busy }}
                  onPress={() => act(send, 'Could not send your comment.', setSendError)}
                  style={[styles.iconButton, styles.sendButton]}>
                  {busy ? (
                    <ActivityIndicator color={theme.accent} />
                  ) : (
                    <SymbolView
                      name={{ ios: 'arrow.up.circle.fill', android: 'arrow_circle_up', web: 'arrow_circle_up' }}
                      size={30}
                      tintColor={draft.trim() ? theme.accent : theme.textSecondary}
                    />
                  )}
                </Pressable>
              </View>
            </KeyboardAvoidingView>
          </SafeAreaView>
        </Modal>
      )}
      {error && (
        <ThemedText themeColor="danger" accessibilityRole="alert">
          {error}
        </ThemedText>
      )}
    </View>
  );
}

type NodeContext = {
  postId: string;
  postAuthorId: string;
  studentId: string;
  busy: boolean;
  collapsed: Set<string>;
  expanded: Set<string>;
  highlighted?: string;
  onHighlightLayout?: (view: CommentView) => void;
  onCollapse: (id: string) => void;
  onShowAll: (id: string) => void;
  onLike: (comment: ThreadComment) => void;
  onReply: (comment: ThreadComment) => void;
  onDelete: (comment: ThreadComment) => void;
};

function CommentNode({
  comment,
  depth,
  threads,
  parentName,
  context,
}: {
  comment: ThreadComment;
  depth: number;
  threads: Threads;
  parentName?: string;
  context: NodeContext;
}) {
  const theme = useTheme();
  const view = useRef<CommentView>(null);
  const replies = threads.get(comment.id) ?? [];
  const name = comment.deleted ? 'Comment deleted' : (comment.author?.name ?? 'Student');
  const isCollapsed = context.collapsed.has(comment.id);
  const isHighlighted = context.highlighted === comment.id;
  const total = replyCount(threads, comment.id);

  if (isCollapsed) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name}, ${count(total, 'reply', 'replies')}, collapsed. Expand`}
        onPress={() => context.onCollapse(comment.id)}
        style={({ pressed }) => [styles.collapsedRow, pressed && styles.pressed]}>
        <SymbolView name={{ ios: 'plus.circle', android: 'add_circle', web: 'add_circle' }} size={16} tintColor={theme.textSecondary} />
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {name}, {count(total, 'reply', 'replies')}
        </ThemedText>
      </Pressable>
    );
  }

  const shown = context.expanded.has(comment.id) ? replies : replies.slice(0, REPLY_PREVIEW);
  const canDelete = !comment.deleted && (comment.author?.id === context.studentId || context.postAuthorId === context.studentId);
  const mine = comment.author?.id === context.studentId;
  const photoSize = depth === 0 ? 32 : 24;
  const replyingTo = parentName ? `, replying to ${parentName}` : '';
  const label = comment.deleted
    ? `Comment deleted${replyingTo}`
    : `${name}${replyingTo}: ${comment.body}. ${count(comment.likeCount, 'like', 'likes')}, ${postTimestamp(comment.createdAt)}`;

  return (
    <View>
      <View
        ref={view}
        onLayout={() => {
          if (isHighlighted && view.current) context.onHighlightLayout?.(view.current);
        }}
        style={[styles.comment, isHighlighted && { backgroundColor: theme.backgroundSelected }]}>
        {comment.deleted ? (
          <View style={[{ width: photoSize, height: photoSize, borderRadius: photoSize / 2, backgroundColor: theme.backgroundElement }]} />
        ) : (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Open ${name}’s profile`}
            hitSlop={(44 - photoSize) / 2}
            onPress={() => comment.author && openProfile(comment.author.id)}>
            <ProfilePhoto
              uri={comment.author?.photoPath ? profilePhotoUrl(supabase, comment.author.photoPath) : null}
              size={photoSize}
            />
          </Pressable>
        )}
        <View style={styles.flex}>
          <View accessible accessibilityLabel={label}>
            <View style={styles.nameLine}>
              {comment.deleted ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.deleted}>
                  Comment deleted
                </ThemedText>
              ) : (
                <ThemedText
                  type="smallBold"
                  suppressHighlighting
                  onPress={() => comment.author && openProfile(comment.author.id)}>
                  {name}
                </ThemedText>
              )}
              <ThemedText type="small" themeColor="textSecondary">
                {postTimestamp(comment.createdAt)}
              </ThemedText>
            </View>
            {!comment.deleted && comment.body && (
              <TranslatableText text={comment.body} target={{ commentId: comment.id }} canTranslate={!mine} />
            )}
          </View>
          {!comment.deleted && (
            <View style={styles.actions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${comment.liked ? 'Unlike' : 'Like'} comment, ${count(comment.likeCount, 'like', 'likes')}`}
                accessibilityState={{ selected: comment.liked, disabled: context.busy }}
                disabled={context.busy}
                onPress={() => context.onLike(comment)}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
                <SymbolView
                  name={{ ios: comment.liked ? 'heart.fill' : 'heart', android: 'favorite', web: 'favorite' }}
                  size={14}
                  tintColor={comment.liked ? theme.accent : theme.textSecondary}
                />
                {comment.likeCount > 0 && (
                  <ThemedText type="small" themeColor={comment.liked ? 'accent' : 'textSecondary'}>
                    {comment.likeCount}
                  </ThemedText>
                )}
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Reply to ${name}`}
                onPress={() => context.onReply(comment)}
                style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
                <ThemedText type="smallBold" themeColor="textSecondary">
                  Reply
                </ThemedText>
              </Pressable>
              {canDelete && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Delete the comment by ${name}`}
                  disabled={context.busy}
                  onPress={() => context.onDelete(comment)}
                  style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
                  <SymbolView name={{ ios: 'ellipsis', android: 'more_horiz', web: 'more_horiz' }} size={15} tintColor={theme.textSecondary} />
                </Pressable>
              )}
            </View>
          )}
        </View>
      </View>
      {replies.length > 0 &&
        (depth >= MAX_DEPTH - 1 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Continue this thread, ${count(total, 'more reply', 'more replies')} under ${name}`}
            onPress={() => router.push({ pathname: '/post/[id]', params: { id: context.postId, thread: comment.id } })}
            style={[styles.link, { marginLeft: photoSize + 8 }]}>
            <ThemedText type="smallBold" themeColor="accent">
              Continue this thread ({total})
            </ThemedText>
          </Pressable>
        ) : (
          <View style={styles.children}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Collapse ${name} and its replies`}
              onPress={() => context.onCollapse(comment.id)}
              style={[styles.rail, { width: photoSize }]}>
              <View style={[styles.railLine, { backgroundColor: theme.backgroundSelected }]} />
            </Pressable>
            <View style={styles.flex}>
              {shown.map((reply) => (
                <CommentNode
                  key={reply.id}
                  comment={reply}
                  depth={depth + 1}
                  threads={threads}
                  parentName={name}
                  context={context}
                />
              ))}
              {replies.length > shown.length && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Show ${count(replies.length - shown.length, 'more reply', 'more replies')} to ${name}`}
                  onPress={() => context.onShowAll(comment.id)}
                  style={styles.link}>
                  <ThemedText type="smallBold" themeColor="accent">
                    {count(replies.length - shown.length, 'more reply', 'more replies')}
                  </ThemedText>
                </Pressable>
              )}
            </View>
          </View>
        ))}
    </View>
  );
}

/** How deep a comment sits in what's shown: 0 for the Post's own comments, or for `root` in a single thread. */
function depthInView(comments: ThreadComment[], commentId: string, root: string | undefined): number {
  if (commentId === root) return 0;
  const ancestors = ancestorsOf(comments, commentId);
  const rootIndex = root ? ancestors.indexOf(root) : -1;
  return rootIndex >= 0 ? rootIndex + 1 : ancestors.length;
}

/** "1 like", "2 likes". */
function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

function openProfile(id: string) {
  router.push({ pathname: '/student/[id]', params: { id } });
}

function withoutIds(set: Set<string>, ids: string[]): Set<string> {
  const next = new Set(set);
  for (const id of ids) next.delete(id);
  return next;
}

const styles = StyleSheet.create({
  thread: { gap: 4, marginTop: 8 },
  loading: { paddingVertical: 12 },
  comment: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 6, borderRadius: 8 },
  nameLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  deleted: { fontStyle: 'italic' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4, marginLeft: -10 },
  action: { minHeight: 44, minWidth: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 5 },
  children: { flexDirection: 'row' },
  rail: { alignItems: 'center' },
  railLine: { width: 2, flex: 1, borderRadius: 1 },
  collapsedRow: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 },
  link: { minHeight: 44, justifyContent: 'center' },
  composerSafeArea: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.18)' },
  composerPosition: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 12 },
  composer: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: MaxContentWidth,
    flexShrink: 1,
    marginVertical: 8,
    paddingHorizontal: 12,
    paddingBottom: 4,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  expandedComposer: { flex: 1 },
  composerHeader: { flexDirection: 'row', alignItems: 'center', paddingLeft: 4 },
  cancelReply: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 },
  input: { flexShrink: 1, minHeight: 48, fontSize: 16, padding: 4, textAlignVertical: 'top' },
  compactInput: { maxHeight: 132 },
  expandedInput: { flex: 1 },
  sendButton: { alignSelf: 'flex-end' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  pressed: { opacity: 0.65 },
});
