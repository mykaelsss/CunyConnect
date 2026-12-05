import type { MessageFilters, StreamChat } from 'stream-chat';

const APOSTROPHES = /['’]/g;
// Expand common unambiguous spellings. Words such as "well" and "were" also have ordinary meanings.
const CONTRACTIONS = new Map(
  [
    "ain't", "aren't", "can't", "couldn't", "didn't", "doesn't", "don't", "hadn't", "hasn't", "haven't",
    "isn't", "mightn't", "mustn't", "needn't", "shan't", "shouldn't", "wasn't", "weren't", "won't", "wouldn't",
    "i'm", "i've", "they'd", "they'll", "they're", "they've", "we've", "you'd", "you'll", "you're", "you've",
  ].map((word) => [word.replace(APOSTROPHES, ''), word]),
);

function messageSearchFilter(query: string): MessageFilters {
  const withoutApostrophes = query.replace(APOSTROPHES, '');
  if (!withoutApostrophes.trim()) return { text: { $q: query } };

  const straight = query.replace(APOSTROPHES, "'");
  const expanded = straight.replace(/\p{L}+(?:'\p{L}+)*/gu, (word) => CONTRACTIONS.get(word.toLowerCase()) ?? word);
  const variants = [...new Set([
    query,
    withoutApostrophes,
    straight,
    straight.replaceAll("'", '’'),
    expanded,
    expanded.replaceAll("'", '’'),
  ])].map((variant) => ({ text: { $q: variant } }));
  return variants.length === 1 ? variants[0] : { $or: variants };
}

/** Find the original span to highlight even if the typed text omits an apostrophe. */
export function findMessageMatch(line: string, query: string) {
  const words = query.replace(APOSTROPHES, '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const pattern = words.map((word) => Array.from(word, (char) => (
    char.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  )).join("['’]?")).join(' ');
  const match = new RegExp(pattern, 'iu').exec(line);
  return match ? { start: match.index, end: match.index + match[0].length } : null;
}

function channelName(channel: { custom?: { name?: unknown } } | undefined) {
  // Accept both Stream's current custom fields and the older flattened response.
  const name = channel?.custom?.name ?? (channel as { name?: unknown } | undefined)?.name;
  return typeof name === 'string' ? name : '';
}

export async function searchGroups(client: StreamChat, userId: string, query: string) {
  const { channels } = await client.queryChannels({
    filter_conditions: { members: { $in: [userId] }, name: { $autocomplete: query } },
    sort: [{ field: 'last_updated', direction: -1 }],
    limit: 30,
    state: false,
    watch: false,
  });

  return channels.flatMap(({ channel }) => {
    if (!channel || channel.id.startsWith('dm-') || channel.id.startsWith('assistant-')) return [];
    const title = channelName(channel);
    if (!title) return [];
    const detail = channel.id.startsWith('section-') ? 'Section' : channel.id.startsWith('club-') ? 'Club' : 'Group chat';
    return [{ kind: 'group' as const, id: channel.cid, cid: channel.cid, title, detail }];
  });
}

export async function searchCommunityMessages(client: StreamChat, userId: string, query: string, next?: string) {
  const response = await client.search({
    payload: {
      filter_conditions: { members: { $in: [userId] } },
      message_filter_conditions: messageSearchFilter(query),
      limit: 20,
      next,
      sort: [{ field: 'created_at', direction: -1 }, { field: 'id', direction: 1 }],
    },
  });

  const items = response.results.flatMap(({ message }) => {
    if (!message?.cid || !message.text?.trim() || message.type === 'deleted' || message.deleted_for_me) return [];
    // The chat list can jump to replies that were also sent to the conversation.
    if (message.parent_id && !message.show_in_channel) return [];
    const sender = message.user?.name || 'Someone';
    const channel = client.channelManager.get(message.cid);
    const directMessage = message.cid.startsWith('messaging:dm-');
    const recipient = directMessage
      ? Object.values(channel?.state.members ?? {}).find(({ user }) => user && user.id !== userId)?.user?.name
      : undefined;
    const chat = recipient || channelName(message.channel) || channelName(channel?.data)
      || (directMessage ? 'Direct message' : 'Chat');
    return [{
      kind: 'message' as const,
      id: message.id,
      cid: message.cid,
      title: chat,
      detail: sender,
      text: message.text,
    }];
  });

  return { items, next: response.next };
}
