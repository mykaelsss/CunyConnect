import { useCallback, useEffect, useState } from 'react';

import { supabase } from './supabase';

// Officer tools for Club Chats: Club events, Announcements and the Email blast. The database decides who may do what
// (see supabase/migrations/20261205130000_add_club_officer_tools.sql); the app only hides what a Student can't use.

/** The Club id of a Club Chat's cid ("messaging:club-<id>"), or null for any other chat. */
export function clubIdFromCid(cid: string | undefined): string | null {
  const id = cid?.split(':')[1];
  return id?.startsWith('club-') ? id.slice('club-'.length) : null;
}

/** The signed-in Student's place in a Club: whether they are a Member, and their officer title if they have one. */
export type ClubRole = {
  member: boolean;
  officerTitle: string | null;
  clubName: string | null;
};

export function useClubRole(clubId: string | null): ClubRole | null {
  const [role, setRole] = useState<ClubRole | null>(null);
  useEffect(() => {
    if (!clubId) return;
    let live = true;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const [membership, club] = await Promise.all([
        supabase
          .from('club_members')
          .select('officer_title')
          .eq('club_id', clubId)
          .eq('student_id', auth.user?.id ?? '')
          .maybeSingle(),
        supabase.from('clubs').select('name').eq('id', clubId).maybeSingle(),
      ]);
      if (!live) return;
      setRole({
        member: Boolean(membership.data),
        officerTitle: membership.data?.officer_title ?? null,
        clubName: club.data?.name ?? null,
      });
    })().catch(() => live && setRole({ member: false, officerTitle: null, clubName: null }));
    return () => {
      live = false;
    };
  }, [clubId]);
  return clubId ? role : null;
}

export type ClubEvent = {
  id: string;
  title: string;
  location: string;
  startsAt: Date;
};

/** A Club's events, upcoming first then past (most recent first). */
export async function loadClubEvents(clubId: string): Promise<ClubEvent[]> {
  const { data } = await supabase
    .from('events')
    .select('id, title, location, starts_at')
    .eq('club_id', clubId)
    .order('starts_at')
    .throwOnError();
  const events = (data as { id: string; title: string; location: string; starts_at: string }[]).map((row) => ({
    id: row.id,
    title: row.title,
    location: row.location,
    startsAt: new Date(row.starts_at),
  }));
  const now = Date.now();
  return [
    ...events.filter((event) => event.startsAt.getTime() >= now - 6 * 3600 * 1000),
    ...events.filter((event) => event.startsAt.getTime() < now - 6 * 3600 * 1000).reverse(),
  ];
}

export type Announcement = {
  messageId: string;
  text: string;
  senderName: string | null;
  sentAt: Date;
};

export async function loadAnnouncements(clubId: string): Promise<Announcement[]> {
  const { data } = await supabase
    .from('club_announcements')
    .select('message_id, text, sender_name, sent_at')
    .eq('club_id', clubId)
    .order('sent_at', { ascending: false })
    .throwOnError();
  return (
    data as {
      message_id: string;
      text: string;
      sender_name: string | null;
      sent_at: string;
    }[]
  ).map((row) => ({
    messageId: row.message_id,
    text: row.text,
    senderName: row.sender_name,
    sentAt: new Date(row.sent_at),
  }));
}

export async function tagAnnouncement(
  clubId: string,
  message: {
    id: string;
    text?: string;
    user?: { name?: string } | null;
    created_at?: unknown;
  },
) {
  const sentAt = message.created_at ? new Date(message.created_at as string) : new Date();
  const { error } = await supabase.from('club_announcements').upsert(
    {
      club_id: clubId,
      message_id: message.id,
      text: (message.text ?? '').slice(0, 5000),
      sender_name: message.user?.name ?? null,
      sent_at: Number.isNaN(sentAt.getTime()) ? new Date().toISOString() : sentAt.toISOString(),
    },
    { onConflict: 'club_id,message_id', ignoreDuplicates: true },
  );
  if (error) throw error;
}

export async function untagAnnouncement(clubId: string, messageId: string) {
  const { error } = await supabase
    .from('club_announcements')
    .delete()
    .eq('club_id', clubId)
    .eq('message_id', messageId);
  if (error) throw error;
}

/** Announcement message ids for one Club, kept fresh for the chat's long-press menu. */
export function useAnnouncementIds(clubId: string | null) {
  const [ids, setIds] = useState<Set<string>>(new Set());
  const refresh = useCallback(() => {
    if (!clubId) return;
    loadAnnouncements(clubId)
      .then((list) => setIds(new Set(list.map((item) => item.messageId))))
      .catch(() => {});
  }, [clubId]);
  useEffect(refresh, [refresh]);
  return { ids, refresh };
}

export type BlastResult = {
  recipients: number;
  sent: number;
  demo: number;
  unsent: number;
};

/**
 * Emails every Member of the Club from inside the app, through the send-club-email-blast server function, which
 * checks the signed-in Student is an Officer. Demo and test addresses are counted but not emailed.
 */
export async function sendEmailBlast(clubId: string, subject: string, body: string): Promise<BlastResult> {
  const { data, error } = await supabase.functions.invoke<BlastResult>('send-club-email-blast', {
    body: { clubId, subject, body },
  });
  if (error) {
    const detail = await (error as { context?: Response }).context?.json?.().catch(() => null);
    throw new Error(detail?.error ?? 'Could not send the email blast.');
  }
  return data!;
}

/** Officer titles in the order the Officers section lists them; any other title comes after. */
export const OFFICER_ORDER = ['President', 'Vice President', 'Secretary', 'Treasurer'];

export type Officer = {
  studentId: string;
  title: string;
  name: string | null;
  photoPath: string | null;
};

/** A Club's Officers, President first. Everyone signed in can see Club members, so Members see this too. */
export async function loadOfficers(clubId: string): Promise<Officer[]> {
  const { data } = await supabase
    .from('club_members')
    .select('student_id, officer_title, students (name, photo_path)')
    .eq('club_id', clubId)
    .not('officer_title', 'is', null)
    .throwOnError();
  const rank = (title: string) => {
    const index = OFFICER_ORDER.indexOf(title);
    return index === -1 ? OFFICER_ORDER.length : index;
  };
  return (
    data as unknown as {
      student_id: string;
      officer_title: string;
      students: { name: string | null; photo_path: string | null } | null;
    }[]
  )
    .map((row) => ({
      studentId: row.student_id,
      title: row.officer_title,
      name: row.students?.name ?? null,
      photoPath: row.students?.photo_path ?? null,
    }))
    .sort((a, b) => rank(a.title) - rank(b.title) || a.title.localeCompare(b.title));
}

/** Whether a Club event is over (6 hours after it starts, like the Events tab). */
export function isPastClubEvent(event: ClubEvent) {
  return event.startsAt.getTime() < Date.now() - 6 * 3600 * 1000;
}

/** A chat's picture (a Club's logo), stored as Stream channel data `image`, or null. */
export function channelImage(channel: { data?: unknown }): string | null {
  // stream-chat v10 keeps custom channel fields under data.custom; older responses put them at the top level.
  const data = channel.data as { image?: unknown; custom?: { image?: unknown } } | undefined;
  const image = data?.custom?.image ?? data?.image;
  return typeof image === 'string' && image ? image : null;
}
