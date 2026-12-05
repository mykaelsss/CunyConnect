import { convertTimestampToDate, type Attachment, type MessageResponse, type StreamChat } from 'stream-chat';

/** A photo someone sent in a chat, for the Photos grid. */
export type SharedPhoto = {
  key: string;
  uri: string;
  /** Width divided by height, 1 when Stream does not know it. */
  ratio: number;
  messageId: string;
  sentAt: Date | undefined;
  senderName: string;
};

/** A file (PDF, doc, slides...) or a link someone shared in a chat, for Resources. */
export type SharedResource = {
  key: string;
  kind: 'file' | 'link';
  title: string;
  url: string;
  /** For a file, its size and type ("2.1 MB · PDF"); for a link, its website ("docs.google.com"). */
  detail: string;
  messageId: string;
  sentAt: Date | undefined;
  senderName: string;
};

type MessageLike = Pick<MessageResponse, 'id' | 'text' | 'attachments' | 'created_at' | 'user' | 'type'>;

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;

/** Sorts a chat's messages into its Photos and its Resources (files and links), newest first. */
export function collectShared(messages: MessageLike[]): { photos: SharedPhoto[]; resources: SharedResource[] } {
  const photos: SharedPhoto[] = [];
  const resources: SharedResource[] = [];
  // Stream's timestamps are unix nanoseconds (numbers), not ISO strings.
  const newestFirst = [...messages].sort((a, b) => Number(b.created_at ?? 0) - Number(a.created_at ?? 0));

  for (const message of newestFirst) {
    if (message.type === 'deleted' || message.type === 'error') continue;
    const base = {
      messageId: message.id,
      sentAt: convertTimestampToDate(message.created_at),
      senderName: message.user?.name || 'Someone',
    };
    const linked = new Set<string>();

    (message.attachments ?? []).forEach((attachment: Attachment, index) => {
      const key = `${message.id}:${index}`;
      // Stream turns a pasted URL into a preview attachment carrying the URL it scraped.
      const scraped = attachment.og_scrape_url ?? attachment.title_link;
      if (scraped) {
        linked.add(trimUrl(scraped));
        resources.push({
          ...base,
          key,
          kind: 'link',
          title: attachment.title || hostOf(scraped),
          url: scraped,
          detail: hostOf(scraped),
        });
        return;
      }
      const imageUri = attachment.image_url ?? attachment.thumb_url;
      if (attachment.type === 'image' && imageUri) {
        const width = Number(attachment.original_width);
        const height = Number(attachment.original_height);
        photos.push({ ...base, key, uri: imageUri, ratio: width > 0 && height > 0 ? width / height : 1 });
        return;
      }
      if (attachment.asset_url) {
        resources.push({
          ...base,
          key,
          kind: 'file',
          title: attachment.title || fileNameOf(attachment.asset_url),
          url: attachment.asset_url,
          detail: fileDetail(attachment),
        });
      }
    });

    // A link typed in the text that Stream did not preview is still a resource.
    for (const match of message.text?.match(URL_PATTERN) ?? []) {
      const url = trimUrl(match);
      if (linked.has(url)) continue;
      linked.add(url);
      resources.push({ ...base, key: `${message.id}:${url}`, kind: 'link', title: hostOf(url), url, detail: url });
    }
  }
  return { photos, resources };
}

/**
 * Loads a chat's history, newest first, up to `maxMessages`, straight from Stream's REST API.
 * Unlike channel.query, this leaves the open chat's in-memory state alone (it is like a read-only SELECT
 * instead of re-hydrating the model the chat screen is using).
 */
export async function loadHistory(client: StreamChat, cid: string, maxMessages = 1000): Promise<MessageResponse[]> {
  const [type, id] = cid.split(':');
  const all: MessageResponse[] = [];
  let before: string | undefined;
  while (all.length < maxMessages) {
    // The raw POST /channels/{type}/{id}/query; watch: false so it subscribes to nothing.
    const page = await client.getOrCreateChannel(
      { type, id },
      { state: true, watch: false, presence: false, messages: { limit: 100, ...(before ? { id_lt: before } : {}) } },
    );
    const messages = page.messages ?? [];
    all.push(...messages);
    if (messages.length < 100) break;
    before = messages[0]?.id; // Stream returns each page oldest first.
  }
  return all;
}

/** Messages in one chat whose text matches, using Stream's message search, newest first. */
export async function searchChat(client: StreamChat, cid: string, query: string): Promise<MessageResponse[]> {
  const response = await client.search({
    payload: { filter_conditions: { cid: { $eq: cid } }, query, limit: 50, sort: [{ field: 'created_at', direction: -1 }] },
  });
  return response.results.flatMap((result) => (result.message ? [result.message as unknown as MessageResponse] : []));
}

/**
 * "Show in chat": the details screen leaves the message to jump to here, and the chat screen picks it up
 * when it is back on screen. Like a flash in Rails: set on one screen, read once by the next.
 */
let pendingJump: { cid: string; messageId: string } | null = null;

export function requestJump(cid: string, messageId: string) {
  pendingJump = { cid, messageId };
}

export function takeJump(cid: string): string | null {
  if (pendingJump?.cid !== cid) return null;
  const { messageId } = pendingJump;
  pendingJump = null;
  return messageId;
}

function trimUrl(url: string) {
  return url.replace(/[).,!?;:]+$/, '');
}

function hostOf(url: string) {
  const match = /^https?:\/\/([^/?#]+)/i.exec(url);
  return match ? match[1].replace(/^www\./, '') : url;
}

function fileNameOf(url: string) {
  const path = url.split(/[?#]/)[0];
  const last = decodeURIComponent(path.slice(path.lastIndexOf('/') + 1));
  return last || 'File';
}

/** Stream sends file_size and mime_type on file attachments; this client keeps fields it has no type for in custom. */
function extra(attachment: Attachment, field: string): unknown {
  return (attachment as unknown as Record<string, unknown>)[field] ?? (attachment.custom as Record<string, unknown> | undefined)?.[field];
}

function fileDetail(attachment: Attachment) {
  const parts: string[] = [];
  const size = Number(extra(attachment, 'file_size'));
  if (size > 0) {
    parts.push(size >= 1_000_000 ? `${(size / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1000))} KB`);
  }
  const extension = /\.([a-z0-9]{2,5})(?:$|[?#])/i.exec(attachment.title ?? attachment.asset_url ?? '')?.[1];
  const kind = extension ?? (String(extra(attachment, 'mime_type') ?? '').split('/').pop() || undefined);
  if (kind) parts.push(kind.toUpperCase());
  return parts.join(' · ') || 'File';
}
