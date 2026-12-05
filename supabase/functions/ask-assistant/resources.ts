// A Section Chat's Resources for the Assistant (#15): its files, links, syllabus and course book.
// These rules mirror collectShared in mobile/src/lib/chat-library.ts, so the Assistant finds what Students see under
// Resources. It never returns what people wrote, only the Resources themselves.

/** A message as Stream's REST API returns it. Custom fields such as course_syllabus sit beside the standard ones. */
export type StreamMessage = {
  id: string;
  type: string;
  text?: string;
  /** ISO timestamp. */
  created_at?: string;
  user?: { id: string; name?: string };
  attachments?: Record<string, unknown>[];
  custom?: Record<string, unknown>;
  [field: string]: unknown;
};

export type Resource = {
  kind: 'file' | 'link';
  title: string;
  url: string;
  /** For a file, its size and type ("2.1 MB · PDF"); for a link, its website ("docs.google.com"). */
  detail: string;
  sharedBy: string;
  sharedAt: string | null;
};

export type SectionResources = { syllabus: Resource | null; book: Resource | null; resources: Resource[] };

/** The fields that pin a message as the Section's syllabus or course book. */
const courseDocFields = { syllabus: 'course_syllabus', book: 'course_book' } as const;

/** How many Resources to hand Claude, at most. */
const maxResources = 20;

const urlPattern = /https?:\/\/[^\s<>"']+/gi;

/**
 * The newest syllabus and course book, and the other files and links, newest first.
 * With a query, only the Resources whose title or address contain it; the syllabus and book are always included.
 */
export function sectionResources(messages: StreamMessage[], query: string | null): SectionResources {
  const docs: Record<'syllabus' | 'book', Resource | null> = { syllabus: null, book: null };
  const resources: Resource[] = [];
  const newestFirst = [...messages].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));

  for (const message of newestFirst) {
    if (message.type === 'deleted' || message.type === 'error') continue;
    const base = { sharedBy: message.user?.name || 'Someone', sharedAt: message.created_at ?? null };
    const attachments = message.attachments ?? [];

    const docKind = courseDocOf(message);
    if (docKind) {
      const file = attachments.find((attachment) => string(attachment.asset_url));
      if (!docs[docKind] && file) docs[docKind] = { ...base, ...fileResource(file) };
      continue;
    }

    const linked = new Set<string>();
    for (const attachment of attachments) {
      // Stream turns a pasted URL into a preview attachment carrying the URL it scraped.
      const scraped = string(attachment.og_scrape_url) ?? string(attachment.title_link);
      if (scraped) {
        linked.add(trimUrl(scraped));
        resources.push({ ...base, kind: 'link', title: string(attachment.title) || hostOf(scraped), url: scraped, detail: hostOf(scraped) });
      } else if (attachment.type !== 'image' && string(attachment.asset_url)) {
        resources.push({ ...base, ...fileResource(attachment) });
      }
    }

    // A link typed in the text that Stream did not preview is still a Resource. Only the link is kept.
    for (const match of message.text?.match(urlPattern) ?? []) {
      const url = trimUrl(match);
      if (linked.has(url)) continue;
      linked.add(url);
      resources.push({ ...base, kind: 'link', title: hostOf(url), url, detail: url });
    }
  }

  const needle = query?.trim().toLowerCase();
  const matching = needle
    ? resources.filter((resource) =>
        [resource.title, resource.url, resource.detail].some((field) => field.toLowerCase().includes(needle)),
      )
    : resources;
  return { syllabus: docs.syllabus, book: docs.book, resources: matching.slice(0, maxResources) };
}

function courseDocOf(message: StreamMessage): 'syllabus' | 'book' | null {
  for (const kind of ['syllabus', 'book'] as const) {
    const field = courseDocFields[kind];
    if (message[field] === true || message.custom?.[field] === true) return kind;
  }
  return null;
}

function fileResource(attachment: Record<string, unknown>): Omit<Resource, 'sharedBy' | 'sharedAt'> {
  const url = string(attachment.asset_url) ?? '';
  return { kind: 'file', title: string(attachment.title) || fileNameOf(url), url, detail: fileDetail(attachment) };
}

function string(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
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
  const name = path.slice(path.lastIndexOf('/') + 1) || 'File';
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}

/** Stream sends file_size and mime_type on file attachments; the app keeps fields Stream has no type for in custom. */
function extra(attachment: Record<string, unknown>, field: string): unknown {
  return attachment[field] ?? (attachment.custom as Record<string, unknown> | undefined)?.[field];
}

function fileDetail(attachment: Record<string, unknown>) {
  const parts: string[] = [];
  const size = Number(extra(attachment, 'file_size'));
  if (size > 0) {
    parts.push(size >= 1_000_000 ? `${(size / 1_000_000).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1000))} KB`);
  }
  const name = string(attachment.title) ?? string(attachment.asset_url) ?? '';
  const extension = /\.([a-z0-9]{2,5})(?:$|[?#])/i.exec(name)?.[1];
  const kind = extension ?? (String(extra(attachment, 'mime_type') ?? '').split('/').pop() || undefined);
  if (kind) parts.push(kind.toUpperCase());
  return parts.join(' · ') || 'File';
}
