import type { Channel } from 'stream-chat';

/**
 * What a shared Post or Event carries in its chat message: just enough to draw a preview card without a
 * database read, plus the id to open the real thing. Stored as a custom field on the Stream message
 * (shared_post / shared_event), the way a Mongo document can hold an extra embedded object.
 */
export type SharedItem =
  /** For a Post, title is its author's name and imageUrl their profile photo (the Post's own photo is private). */
  | { kind: 'post'; id: string; title: string; snippet: string; imageUrl?: string }
  | { kind: 'event'; id: string; title: string; snippet: string; imageUrl?: string };

const FIELD = { post: 'shared_post', event: 'shared_event' } as const;

/** Plain text for a card's preview line: markdown marks and line breaks removed, cut to a short length. */
export function snippetOf(text: string, max = 140): string {
  const plain = text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>~]/g, '')
    .replace(/^\s*[-+]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > max ? `${plain.slice(0, max - 1).trimEnd()}…` : plain;
}

/**
 * The item to share, handed from the Share button to the "Share to" screen, the same flash-style
 * hand-off that Forward uses for Resources.
 */
let pendingShare: SharedItem | null = null;

export function stageShare(item: SharedItem) {
  pendingShare = item;
}

export function peekShare() {
  return pendingShare;
}

export function clearShare() {
  pendingShare = null;
}

/**
 * Sends the item into a chat as one message. The text is a short fallback for chat lists and alerts;
 * the bubble itself shows the card (see SharedCard).
 */
export async function sendShare(channel: Channel, item: SharedItem) {
  const { kind, ...data } = item;
  const text = kind === 'post' ? `Shared a Post by ${item.title}` : `Shared an event: ${item.title}`;
  await channel.sendMessage({ message: { text, custom: { [FIELD[kind]]: data } } });
}

/** The shared Post or Event on a chat message, if it has one. */
export function sharedItemOf(message: object): SharedItem | null {
  // stream-chat v10 keeps custom message fields under custom; older responses put them at the top level.
  const flat = message as Record<string, unknown>;
  const custom = (flat.custom ?? {}) as Record<string, unknown>;
  for (const kind of ['post', 'event'] as const) {
    const value = custom[FIELD[kind]] ?? flat[FIELD[kind]];
    if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
      const data = value as Record<string, unknown>;
      return {
        kind,
        id: data.id as string,
        title: typeof data.title === 'string' ? data.title : kind === 'post' ? 'Post' : 'Event',
        snippet: typeof data.snippet === 'string' ? data.snippet : '',
        imageUrl: typeof data.imageUrl === 'string' ? data.imageUrl : undefined,
      };
    }
  }
  return null;
}
