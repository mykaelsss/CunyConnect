'use client';

import {
  collectShared,
  COURSE_DOCS,
  forwardText,
  loadHistory,
  requestJump,
  searchChat,
  shareCourseDoc,
  stageForward,
  type CourseDocKind,
  type SharedPhoto,
  type SharedResource,
} from '@cuny-connect/shared/chat-library';
import {
  channelImage,
  clubIdFromCid,
  isPastClubEvent,
  loadAnnouncements,
  loadClubEvents,
  loadOfficers,
  type Announcement,
  type ClubEvent,
  type ClubRole,
  type Officer,
} from '@cuny-connect/shared/club-tools';
import { useClubRole } from '@cuny-connect/shared/use-club-tools';
import {
  ArrowLeftIcon,
  BellIcon,
  BellOffIcon,
  BookOpenIcon,
  CalendarPlusIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  CircleIcon,
  ClipboardListIcon,
  FileTextIcon,
  LinkIcon,
  MailPlusIcon,
  SearchIcon,
  UsersIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { convertTimestampToDate, type Channel as StreamChannel, type MessageResponse, type StreamChat } from 'stream-chat';
import { useChannelPreviewInfo, useChatContext } from 'stream-chat-react';

import { ChoiceChip } from '@/components/choice-chip';
import { AnnouncementCard, ClubEventRow, OfficerRow, SectionHeading } from '@/components/club-rows';
import { PhotoViewer } from '@/components/photo-viewer';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { useLoadedChannel, WithChat } from '@/lib/chat';
import { chooseOption } from '@/lib/confirm';
import { chatHref, chatMembersHref } from '@/lib/routes';
import { supabase } from '@/lib/supabase/browser';
import { useRefetchOnFocus } from '@/lib/use-refetch-on-focus';
import { cn } from '@/lib/utils';

type Tab = 'resources' | 'photos';
type ResourceFilter = 'all' | 'file' | 'link';

/**
 * A chat's details: search its messages, mute it, and browse what was shared in it.
 * A Section Chat also keeps its Course syllabus and book here; a Club Chat shows its Officers, Announcements and
 * events instead, and Officers get Email blast and Create event.
 */
export default function ChatDetailsPage() {
  const cid = decodeURIComponent(useParams<{ cid: string }>().cid);
  return (
    <main className="mx-auto w-full max-w-170 px-4 pb-10 md:pt-4">
      <WithChat>
        <LoadedChatDetails key={cid} cid={cid} />
      </WithChat>
    </main>
  );
}

function LoadedChatDetails({ cid }: { cid: string }) {
  const channel = useLoadedChannel(cid);
  if (channel === 'failed') {
    return <Empty>Couldn’t open this chat. Check your connection and try again.</Empty>;
  }
  return channel ? <ChatDetails cid={cid} channel={channel} /> : <Loading />;
}

function ChatDetails({ cid, channel }: { cid: string; channel: StreamChannel }) {
  const { client } = useChatContext();
  const router = useRouter();

  const [history, setHistory] = useState<MessageResponse[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [tab, setTab] = useState<Tab>('resources');
  const [filter, setFilter] = useState<ResourceFilter>('all');
  const [query, setQuery] = useState('');
  const [viewing, setViewing] = useState<SharedPhoto | null>(null);
  // Select mode: tick the syllabus, book and Resources to forward several at once (keyed by SharedResource.key).
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Record<string, SharedResource>>({});
  const { displayTitle } = useChannelPreviewInfo({ channel });
  const chatName = displayTitle?.trim() || 'a CUNYConnect chat';
  const clubId = clubIdFromCid(cid);
  const clubRole = useClubRole(supabase, clubId);

  useEffect(() => {
    let live = true;
    loadHistory(client, cid).then(
      (messages) => live && setHistory(messages),
      () => live && setLoadError(true),
    );
    return () => {
      live = false;
    };
  }, [client, cid]);

  const shared = useMemo(() => collectShared(history ?? []), [history]);
  const resources = shared.resources.filter((resource) => filter === 'all' || resource.kind === filter);
  const trimmed = query.trim();
  const searchResults = useChatSearch(client, cid, trimmed, history);

  const picked = Object.values(selected);
  const toggle = (resource: SharedResource) =>
    setSelected((current) => {
      const next = { ...current };
      if (next[resource.key]) delete next[resource.key];
      else next[resource.key] = resource;
      return next;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setSelected({});
  };
  const forward = async () => {
    const what = picked.length === 1 ? picked[0].title : `${picked.length} resources`;
    const choice = await chooseOption(`Forward ${what}`, 'Where should they go?', [
      'Send to a Student',
      'Share outside the app',
    ]);
    if (choice === 'Send to a Student') {
      stageForward(chatName, picked);
      stopSelecting();
      router.push('/forward-resources');
    } else if (choice === 'Share outside the app') {
      const text = forwardText(chatName, picked);
      // The system share sheet where the browser has one, otherwise the clipboard.
      if (navigator.share) {
        navigator.share({ text }).catch(() => {});
      } else {
        navigator.clipboard.writeText(text).then(
          () => toast.success('Copied to your clipboard'),
          () => toast.error("Couldn't copy"),
        );
      }
    }
  };

  const showInChat = (messageId: string) => {
    requestJump(cid, messageId);
    router.push(chatHref(cid));
  };

  let list: ReactNode;
  if (trimmed) {
    list =
      searchResults === null ? (
        <Loading />
      ) : searchResults.length === 0 ? (
        <Empty>No messages match “{trimmed}”.</Empty>
      ) : (
        <ul className="flex flex-col">
          {searchResults.map((message) => (
            <li key={message.id}>
              <SearchResultRow message={message} onOpen={() => showInChat(message.id)} />
            </li>
          ))}
        </ul>
      );
  } else if (loadError) {
    list = <Empty>Couldn’t load this chat’s history. Check your connection and try again.</Empty>;
  } else if (history === null) {
    list = <Loading />;
  } else if (tab === 'resources') {
    list =
      resources.length === 0 ? (
        <Empty>No resources yet. Links and files shared in this chat (study guides, PDFs, docs) will show up here.</Empty>
      ) : (
        <ul className="flex flex-col">
          {resources.map((resource) => (
            <li key={resource.key}>
              <ResourceRow
                resource={resource}
                onShowInChat={() => showInChat(resource.messageId)}
                selecting={selecting}
                checked={Boolean(selected[resource.key])}
                onToggle={() => toggle(resource)}
              />
            </li>
          ))}
        </ul>
      );
  } else {
    list =
      shared.photos.length === 0 ? (
        <Empty>No photos yet.</Empty>
      ) : (
        <ul className="grid grid-cols-3 gap-0.5 sm:grid-cols-4">
          {shared.photos.map((photo) => (
            <li key={photo.key}>
              <button
                type="button"
                aria-label={`Photo from ${photo.senderName}`}
                onClick={() => setViewing(photo)}
                className="block aspect-square w-full overflow-hidden hover:opacity-90">
                {/* eslint-disable-next-line @next/next/no-img-element -- Stream's CDN, which next/image isn't set up for */}
                <img src={photo.uri} alt="" className="size-full object-cover" />
              </button>
            </li>
          ))}
        </ul>
      );
  }

  return (
    <>
      <title>{`${chatName} details · CUNY Connect`}</title>
      <div className="flex items-center py-2">
        <Link
          href={chatHref(cid)}
          aria-label="Back to the chat"
          className="flex size-10 items-center justify-center rounded-full hover:bg-muted">
          <ArrowLeftIcon className="size-5" />
        </Link>
      </div>
      <div className="flex flex-col gap-3">
        <ChatSummary channel={channel} club={Boolean(clubId)} />
        <MuteRow channel={channel} />
        <label className="flex items-center gap-2 rounded-xl bg-muted px-3">
          <SearchIcon aria-hidden className="size-4 text-muted-foreground" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search messages in this chat"
            aria-label="Search messages in this chat"
            className="h-10 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
          />
        </label>
        {!trimmed && (
          <>
            {(shared.syllabus || shared.book || shared.resources.length > 0) && (
              <div className="flex items-center gap-2 text-sm">
                <p className="flex-1 text-muted-foreground">
                  {selecting ? 'Tick what you want to forward.' : 'Forward files and links to other Students.'}
                </p>
                <Button variant="link" size="sm" onClick={selecting ? stopSelecting : () => setSelecting(true)}>
                  {selecting ? 'Cancel' : 'Select'}
                </Button>
              </div>
            )}
            {clubId ? (
              <ClubPanel clubId={clubId} role={clubRole} onShowInChat={showInChat} />
            ) : (
              (['syllabus', 'book'] as const).map((kind) => (
                <CourseDocCard
                  key={kind}
                  kind={kind}
                  channel={channel}
                  doc={shared[kind]}
                  loading={history === null && !loadError}
                  onShared={(message) => setHistory((current) => [message, ...(current ?? [])])}
                  onShowInChat={showInChat}
                  selecting={selecting}
                  checked={Boolean(shared[kind] && selected[shared[kind].key])}
                  onToggle={toggle}
                />
              ))
            )}
            <div role="tablist" aria-label="Shared in this chat" className="grid grid-cols-2 rounded-xl bg-muted p-1">
              <TabButton label={`Resources (${shared.resources.length})`} selected={tab === 'resources'} onSelect={() => setTab('resources')} />
              <TabButton label={`Photos (${shared.photos.length})`} selected={tab === 'photos'} onSelect={() => setTab('photos')} />
            </div>
            {tab === 'resources' && (
              <div role="radiogroup" aria-label="Show" className="flex gap-2">
                <ChoiceChip label="All" selected={filter === 'all'} onSelect={() => setFilter('all')} />
                <ChoiceChip label="Files" selected={filter === 'file'} onSelect={() => setFilter('file')} />
                <ChoiceChip label="Links" selected={filter === 'link'} onSelect={() => setFilter('link')} />
              </div>
            )}
          </>
        )}
        {list}
      </div>
      {selecting && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mt-4 md:bottom-4">
          <Button className="w-full" size="lg" disabled={!picked.length} onClick={() => void forward()}>
            {picked.length ? `Forward (${picked.length})` : 'Forward'}
          </Button>
        </div>
      )}
      {viewing && (
        <PhotoViewer uri={viewing.uri} label={`Photo from ${viewing.senderName}`} open onClose={() => setViewing(null)} />
      )}
    </>
  );
}

/** What each Course document card says and shows. */
const COURSE_DOC_CARD: Record<CourseDocKind, { noun: string; emptyHint: string; Icon: typeof BookOpenIcon }> = {
  syllabus: {
    noun: 'syllabus',
    emptyHint: 'Not uploaded yet. Upload the syllabus PDF so Classmates can find it here.',
    Icon: ClipboardListIcon,
  },
  book: {
    noun: 'book',
    emptyHint: 'Not uploaded yet. Upload the required book (or a photo of its cover) so Classmates can find it here.',
    Icon: BookOpenIcon,
  },
};

/**
 * A Section's Course document (its syllabus or the book needed for the course), kept apart from Resources so it is
 * always one click away. Any member can upload one; it is posted in the chat too, and the newest one wins.
 */
function CourseDocCard({
  kind,
  channel,
  doc,
  loading,
  onShared,
  onShowInChat,
  selecting,
  checked,
  onToggle,
}: {
  kind: CourseDocKind;
  channel: StreamChannel;
  doc: SharedResource | null;
  loading: boolean;
  onShared: (message: MessageResponse) => void;
  onShowInChat: (messageId: string) => void;
  selecting: boolean;
  checked: boolean;
  onToggle: (doc: SharedResource) => void;
}) {
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const card = COURSE_DOC_CARD[kind];
  const label = COURSE_DOCS[kind].label;
  const capabilities = channel.data?.own_capabilities;
  const canUpload = !capabilities || capabilities.includes('upload-file');

  const upload = async (file: File) => {
    setUploading(true);
    try {
      onShared(await shareCourseDoc(channel, kind, { blob: file, name: file.name, mimeType: file.type, size: file.size }));
    } catch {
      toast.error(`Couldn't upload the ${card.noun}`, { description: 'Check your connection and try again.' });
    } finally {
      setUploading(false);
    }
  };

  let action: ReactNode = null;
  if (selecting) {
    action = doc ? <Checkmark checked={checked} /> : null;
  } else if (uploading) {
    action = <Spinner />;
  } else if (canUpload && !loading) {
    action = (
      <>
        <input
          ref={input}
          type="file"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void upload(file);
          }}
        />
        <Button variant="link" size="sm" onClick={() => input.current?.click()}>
          {doc ? 'Replace' : 'Upload'}
        </Button>
      </>
    );
  }

  const Icon = card.Icon;
  return (
    <div className="flex items-center gap-3 rounded-xl bg-muted p-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-background">
        <Icon aria-hidden className="size-5 text-primary" />
      </span>
      {doc ? (
        selecting ? (
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={() => onToggle(doc)}
            className="min-w-0 flex-1 text-left">
            <DocText label={label} doc={doc} />
          </button>
        ) : (
          <div className="min-w-0 flex-1">
            <a href={doc.url} target="_blank" rel="noreferrer" className="block hover:underline">
              <DocText label={label} doc={doc} />
            </a>
            <button type="button" onClick={() => onShowInChat(doc.messageId)} className="text-sm text-primary hover:underline">
              Show in chat
            </button>
          </div>
        )
      ) : (
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold">{label}</p>
          <p className="text-muted-foreground">
            {loading ? 'Checking this chat…' : canUpload ? card.emptyHint : 'Not uploaded yet.'}
          </p>
        </div>
      )}
      {action}
    </div>
  );
}

function DocText({ label, doc }: { label: string; doc: SharedResource }) {
  return (
    <span className="block text-sm">
      <span className="block font-semibold">{label}</span>
      <span className="block truncate">{doc.title}</span>
      <span className="block truncate text-muted-foreground">
        {doc.senderName} · {shortDate(doc.sentAt)}
      </span>
    </span>
  );
}

/** A Club Chat's Club section: Officer tools, then its Officers, Announcements and events. */
function ClubPanel({
  clubId,
  role,
  onShowInChat,
}: {
  clubId: string;
  role: ClubRole | null;
  onShowInChat: (messageId: string) => void;
}) {
  const [events, setEvents] = useState<ClubEvent[] | null>(null);
  const [announcements, setAnnouncements] = useState<Announcement[] | null>(null);
  const [officers, setOfficers] = useState<Officer[] | null>(null);
  const [reloads, setReloads] = useState(0);
  const officer = Boolean(role?.officerTitle);
  const clubName = role?.clubName ?? '';

  // Coming back to the tab reloads, so a just-created event or just-pinned message shows up.
  useRefetchOnFocus(() => setReloads((count) => count + 1));
  useEffect(() => {
    let live = true;
    loadClubEvents(supabase, clubId).then(
      (list) => live && setEvents(list),
      () => live && setEvents([]),
    );
    loadAnnouncements(supabase, clubId).then(
      (list) => live && setAnnouncements(list),
      () => live && setAnnouncements([]),
    );
    loadOfficers(supabase, clubId).then(
      (list) => live && setOfficers(list),
      () => live && setOfficers([]),
    );
    return () => {
      live = false;
    };
  }, [clubId, reloads]);

  // Only a preview here: the newest 2 Announcements and the next 3 events, each with "See all".
  const upcoming = (events ?? []).filter((event) => !isPastClubEvent(event));
  const shownEvents = (upcoming.length ? upcoming : (events ?? [])).slice(0, 3);
  const clubParams = new URLSearchParams({ clubId, clubName }).toString();

  return (
    <section className="flex flex-col gap-2">
      {officer && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <ToolLink href={`/email-blast/${clubId}?${new URLSearchParams({ clubName })}`} Icon={MailPlusIcon}>
              Email blast
            </ToolLink>
            <ToolLink href={`/host-event?${clubParams}`} Icon={CalendarPlusIcon}>
              Create event
            </ToolLink>
          </div>
          <p className="text-sm text-muted-foreground">
            You’re {role?.officerTitle}. Open a message’s menu in the chat to pin it as an announcement.
          </p>
        </>
      )}

      <SectionHeading title="Officers" />
      {officers === null ? (
        <Loading />
      ) : officers.length === 0 ? (
        <p className="text-sm text-muted-foreground">No officers listed yet.</p>
      ) : (
        <div className="flex gap-2 overflow-x-auto">
          {officers.map((item) => (
            <OfficerRow key={item.studentId} officer={item} />
          ))}
        </div>
      )}

      <SectionHeading
        title="Announcements"
        count={announcements?.length}
        seeAllHref={announcements && announcements.length > 2 ? `/club-announcements/${clubId}` : undefined}
      />
      {announcements === null ? (
        <Loading />
      ) : announcements.length === 0 ? (
        <p className="text-sm text-muted-foreground">No announcements yet.</p>
      ) : (
        announcements
          .slice(0, 2)
          .map((item) => (
            <AnnouncementCard key={item.messageId} item={item} lines={2} onOpen={() => onShowInChat(item.messageId)} />
          ))
      )}

      <SectionHeading
        title="Events"
        count={events?.length}
        seeAllHref={events && events.length > shownEvents.length ? `/club-events/${clubId}` : undefined}
      />
      {events === null ? (
        <Loading />
      ) : events.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {officer ? 'No events yet. Use Create event to add one; it shows in Events too.' : 'No events yet.'}
        </p>
      ) : (
        shownEvents.map((event) => <ClubEventRow key={event.id} event={event} past={isPastClubEvent(event)} />)
      )}
    </section>
  );
}

function ToolLink({ href, Icon, children }: { href: string; Icon: typeof MailPlusIcon; children: ReactNode }) {
  return (
    <Link href={href} className="flex items-center gap-2.5 rounded-xl bg-muted p-3 font-semibold hover:bg-muted/70">
      <span className="flex size-9 items-center justify-center rounded-lg bg-background">
        <Icon aria-hidden className="size-5 text-primary" />
      </span>
      {children}
    </Link>
  );
}

/** The chat's photo, name and member count, which opens the member list. */
function ChatSummary({ channel, club }: { channel: StreamChannel; club: boolean }) {
  const { displayTitle } = useChannelPreviewInfo({ channel });
  const title = displayTitle?.trim() || 'Chat';
  const memberCount = channel.data?.member_count ?? 0;
  const image = channelImage(channel);
  const FallbackIcon = club ? UsersIcon : BookOpenIcon;
  return (
    <div className="flex flex-col items-center gap-1.5 py-2 text-center">
      <span className="flex size-18 items-center justify-center overflow-hidden rounded-full bg-muted">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a Club logo from Storage
          <img src={image} alt="" className="size-full object-cover" />
        ) : (
          <FallbackIcon aria-hidden className="size-8 text-primary" />
        )}
      </span>
      <h1 className="line-clamp-2 text-xl font-semibold">{title}</h1>
      {memberCount > 0 && (
        <Link
          href={chatMembersHref(channel.cid)}
          className="flex items-center gap-0.5 text-sm text-primary hover:underline">
          {memberCount === 1 ? '1 member' : `${memberCount} members`}
          <ChevronRightIcon aria-hidden className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

/** Mute stops toasts for this chat; it still gets new messages. Stream remembers it per Student. */
function MuteRow({ channel }: { channel: StreamChannel }) {
  const [muted, setMuted] = useState(() => channel.muteStatus().muted);
  const [saving, setSaving] = useState(false);

  const toggle = async (next: boolean) => {
    setMuted(next);
    setSaving(true);
    try {
      if (next) await channel.mute();
      else await channel.unmute();
    } catch {
      setMuted(!next);
      toast.error("Couldn't change that", { description: 'Check your connection and try again.' });
    } finally {
      setSaving(false);
    }
  };

  const Icon = muted ? BellOffIcon : BellIcon;
  return (
    <label className="flex items-center gap-3 rounded-xl bg-muted p-3">
      <Icon aria-hidden className="size-5 text-primary" />
      <span className="flex-1 text-sm">
        <span className="block font-semibold">Mute chat</span>
        <span className="block text-muted-foreground">
          {muted ? 'No pop-ups for new messages' : 'Get a pop-up for new messages'}
        </span>
      </span>
      <Switch checked={muted} onCheckedChange={(next) => void toggle(next)} disabled={saving} aria-label="Mute chat" />
    </label>
  );
}

function TabButton({ label, selected, onSelect }: { label: string; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onSelect}
      className={cn(
        'rounded-lg py-1.5 text-sm font-semibold',
        selected ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
      )}>
      {label}
    </button>
  );
}

function Checkmark({ checked }: { checked: boolean }) {
  return checked ? (
    <CheckCircle2Icon aria-hidden className="size-6 shrink-0 text-primary" />
  ) : (
    <CircleIcon aria-hidden className="size-6 shrink-0 text-muted-foreground" />
  );
}

/** One file or link: open it, or "Show in chat" to jump to where it was shared. */
function ResourceRow({
  resource,
  onShowInChat,
  selecting,
  checked,
  onToggle,
}: {
  resource: SharedResource;
  onShowInChat: () => void;
  selecting: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  const Icon = resource.kind === 'file' ? FileTextIcon : LinkIcon;
  const body = (
    <>
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
        <Icon aria-hidden className="size-5 text-primary" />
      </span>
      <span className="min-w-0 flex-1 text-sm">
        <span className="line-clamp-2 font-semibold">{resource.title}</span>
        <span className="block truncate text-muted-foreground">{resource.detail}</span>
        <span className="block truncate text-muted-foreground">
          {resource.senderName} · {shortDate(resource.sentAt)}
        </span>
      </span>
    </>
  );
  if (selecting) {
    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        onClick={onToggle}
        className="flex w-full items-center gap-3 rounded-lg py-2 text-left hover:bg-muted/50">
        {body}
        <Checkmark checked={checked} />
      </button>
    );
  }
  return (
    <div className="flex items-center gap-3 py-2">
      <a href={resource.url} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-80">
        {body}
      </a>
      <button type="button" onClick={onShowInChat} className="shrink-0 text-sm text-primary hover:underline">
        Show in chat
      </button>
    </div>
  );
}

/**
 * Messages matching the search box, from Stream's message search, newest first. Waits for a pause in typing and
 * returns null while a search is on its way. If Stream's search fails, it searches the history already loaded here.
 */
function useChatSearch(
  client: StreamChat,
  cid: string,
  trimmed: string,
  history: MessageResponse[] | null,
): MessageResponse[] | null {
  const [results, setResults] = useState<{ query: string; messages: MessageResponse[] } | null>(null);

  useEffect(() => {
    if (!trimmed) return;
    let live = true;
    const timer = setTimeout(() => {
      searchChat(client, cid, trimmed)
        .catch(() => {
          const needle = trimmed.toLowerCase();
          return [...(history ?? [])].reverse().filter((message) => message.text?.toLowerCase().includes(needle));
        })
        .then((messages) => live && setResults({ query: trimmed, messages }));
    }, 400);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [client, cid, trimmed, history]);

  return results?.query === trimmed ? results.messages : null;
}

function SearchResultRow({ message, onOpen }: { message: MessageResponse; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      title="Show this message in the chat"
      className="flex w-full flex-col gap-0.5 rounded-lg px-1 py-2.5 text-left hover:bg-muted/50">
      <span className="text-sm text-muted-foreground">
        {message.user?.name || 'Someone'} · {shortDate(convertTimestampToDate(message.created_at) ?? undefined)}
      </span>
      <span className="line-clamp-3">{message.text}</span>
    </button>
  );
}

function Loading() {
  return (
    <div className="flex justify-center py-6">
      <Spinner className="size-5 text-muted-foreground" />
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

function shortDate(date: Date | undefined) {
  return date ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : '';
}
