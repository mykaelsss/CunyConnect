import {
  convertTimestampToDate,
  type Attachment,
  type Channel,
  type MessageResponse,
  type StreamChat,
} from 'stream-chat';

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

type MessageLike = Pick<MessageResponse, 'id' | 'text' | 'attachments' | 'created_at' | 'user' | 'type'> & {
  custom?: MessageResponse['custom'];
};

/**
 * The Course documents a Section Chat pins in its details: the syllabus and the book needed for the course.
 * Each is marked by a custom field on an ordinary chat message (like an extra column on a messages row),
 * so the newest one of each kind wins and no new table is needed.
 */
export const COURSE_DOCS = {
  syllabus: { field: 'course_syllabus', label: 'Course syllabus' },
  book: { field: 'course_book', label: 'Book necessary for course' },
} as const;
export type CourseDocKind = keyof typeof COURSE_DOCS;

export const SYLLABUS_FIELD = COURSE_DOCS.syllabus.field;

/** Which Course document a message shares, if any. */
export function courseDocOf(message: MessageLike): CourseDocKind | null {
  const flags = message as unknown as Record<string, unknown>;
  const custom = message.custom as Record<string, unknown> | undefined;
  for (const kind of Object.keys(COURSE_DOCS) as CourseDocKind[]) {
    const field = COURSE_DOCS[kind].field;
    if (custom?.[field] === true || flags[field] === true) return kind;
  }
  return null;
}

export function isSyllabusMessage(message: MessageLike): boolean {
  return courseDocOf(message) === 'syllabus';
}

const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;

/**
 * Sorts a chat's messages into its Photos and its Resources (files and links), newest first,
 * and picks out the newest Course syllabus and course book, which are kept apart from Resources.
 */
export function collectShared(messages: MessageLike[]): {
  photos: SharedPhoto[];
  resources: SharedResource[];
  syllabus: SharedResource | null;
  book: SharedResource | null;
} {
  const photos: SharedPhoto[] = [];
  const resources: SharedResource[] = [];
  const docs: Record<CourseDocKind, SharedResource | null> = { syllabus: null, book: null };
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

    const docKind = courseDocOf(message);
    if (docKind) {
      const file = (message.attachments ?? []).findIndex((attachment) => attachment.asset_url);
      const attachment = message.attachments?.[file];
      if (!docs[docKind] && attachment?.asset_url) {
        docs[docKind] = {
          ...base,
          key: `${message.id}:${file}`,
          kind: 'file',
          title: attachment.title || fileNameOf(attachment.asset_url),
          url: attachment.asset_url,
          detail: fileDetail(attachment),
        };
      }
      continue;
    }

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
  return { photos, resources, syllabus: docs.syllabus, book: docs.book };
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

/** A file picked on the phone, ready to upload. */
/** A file the Student picked: by local uri on the phone, or as the browser's own File on the web. */
export type PickedFile =
  | { uri: string; name: string; mimeType: string; size: number }
  | { blob: Blob; name: string; mimeType: string; size: number };

/**
 * Shares a Course document (syllabus or book) in a Section Chat: uploads the file to Stream's CDN, then posts it
 * as a message marked with that document's field, so Classmates see it in the chat and on its card in the chat's details.
 * Returns the sent message so the details screen can show it straight away.
 */
export async function shareCourseDoc(channel: Channel, kind: CourseDocKind, file: PickedFile): Promise<MessageResponse> {
  const upload = await channel.uploadFile({
    file: 'blob' in file ? file.blob : { uri: file.uri, name: file.name, type: file.mimeType },
  });
  if (!upload.file) throw new Error('Upload failed');
  const sent = await channel.sendMessage({
    message: {
      text: `${COURSE_DOCS[kind].label}: ${file.name}`,
      attachments: [
        {
          type: 'file',
          asset_url: upload.file,
          title: file.name,
          custom: { mime_type: file.mimeType, ...(file.size > 0 ? { file_size: file.size } : {}) },
        },
      ],
      custom: { [COURSE_DOCS[kind].field]: true },
    },
  });
  return sent.message;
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

/**
 * Forwarding Resources: the details screen stages the picked Resources here and the forward screen takes them,
 * the same flash-style hand-off as "Show in chat".
 */
let pendingForward: { fromName: string; resources: SharedResource[] } | null = null;

export function stageForward(fromName: string, resources: SharedResource[]) {
  pendingForward = { fromName, resources };
}

export function peekForward() {
  return pendingForward;
}

export function clearForward() {
  pendingForward = null;
}

/** The picked Resources as plain text, one per line, for the phone's share sheet (Messages, email...). */
export function forwardText(fromName: string, resources: SharedResource[]): string {
  const lines = resources.map((resource) => `• ${resource.title}\n  ${resource.url}`);
  return [`From ${fromName} on CUNYConnect:`, ...lines].join('\n');
}

/**
 * Sends the picked Resources into another chat as one message: files go along as file attachments
 * (Stream keeps them on its CDN, so nothing is uploaded again) and links are listed in the text.
 */
export async function forwardResources(channel: Channel, fromName: string, resources: SharedResource[]) {
  const files = resources.filter((resource) => resource.kind === 'file');
  const links = resources.filter((resource) => resource.kind === 'link');
  const text = [`Forwarded from ${fromName}:`, ...links.map((link) => `${link.title}: ${link.url}`)].join('\n');
  await channel.sendMessage({
    message: {
      text,
      attachments: files.map((file) => ({ type: 'file', asset_url: file.url, title: file.title, custom: {} })),
    },
  });
}
