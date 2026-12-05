'use client';

import { DEFAULT_CAMPUS_COLORS } from '@cuny-connect/shared/campus-colors';
import { clubChatCid } from '@cuny-connect/shared/clubs';
import { whenLabel } from '@cuny-connect/shared/events';
import { courseCode } from '@cuny-connect/shared/sections';
import { profilePhotoUrl, studentTypeLabel } from '@cuny-connect/shared/students';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import Link from 'next/link';

import { PostCard } from '@/components/feed-post';
import { PageColumn } from '@/components/page-header';
import { ProfilePhoto } from '@/components/profile-photo';
import { chatHref } from '@/lib/routes';
import { useSignedInStudent } from '@/lib/session';
import { supabase } from '@/lib/supabase/browser';
import { useHomebase } from '@/lib/use-homebase';
import { usePosts } from '@/lib/use-posts';

function Heading({ title, href, action }: { title: string; href?: string; action?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <h2 className="font-heading text-2xl">{title}</h2>
      {href && (
        <Link className="text-primary hover:underline" href={href}>
          {action}
        </Link>
      )}
    </div>
  );
}

function Row({
  href,
  title,
  detail,
  unread,
  photo,
}: {
  href: string;
  title: string;
  detail?: string | null;
  unread?: number;
  photo?: string | null;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 border-b py-3 hover:bg-muted">
      {photo !== undefined && <ProfilePhoto uri={photo} size={36} />}
      <span className="min-w-0 flex-1">
        <strong className="block">{title}</strong>
        <span className="block truncate text-sm text-muted-foreground">{detail}</span>
      </span>
      {!!unread && (
        <span aria-label={unread + ' unread'} className="rounded-full bg-accent px-2">
          {unread}
        </span>
      )}
    </Link>
  );
}

export default function ProfilePage() {
  const student = useSignedInStudent();
  const home = useHomebase(student?.id);
  const feed = usePosts({ authorId: student?.id, fallbackError: 'Could not load your Posts.' });
  const { state } = useCampuses(supabase);
  if (!student?.profile) return null;
  const profile = student.profile;
  const campuses = state.status === 'loaded' ? state.campuses : [];
  const campus = campuses.find((item) => item.id === student.homeCampusId);
  const previous = campuses.find((item) => item.id === profile.transferredFromCampusId);
  const colors = campus?.colors ?? DEFAULT_CAMPUS_COLORS;
  return (
    <PageColumn>
      <title>Profile · CUNY Connect</title>
      <section
        className="mt-4 space-y-4 rounded-xl border-l-8 p-5 text-white"
        style={{ backgroundColor: colors.primary, borderColor: colors.secondary }}
      >
        <div className="flex justify-between gap-4">
          <strong>{campus?.name ?? 'CUNY'}</strong>
          <Link href="/edit-profile" className="underline">
            Edit profile
          </Link>
        </div>
        <div className="flex items-center gap-4">
          <ProfilePhoto uri={profile.photoPath ? profilePhotoUrl(supabase, profile.photoPath) : null} size={80} />
          <div>
            <h1 className="font-heading text-3xl">{profile.name}</h1>
            <p>{profile.major}</p>
            <p>Class of {profile.classYear}</p>
            {profile.studentType && <p>{studentTypeLabel(profile.studentType)} Student</p>}
          </div>
        </div>
      </section>
      {profile.bio && <p>{profile.bio}</p>}
      {previous && profile.studentType && (
        <p>
          {studentTypeLabel(profile.studentType)} Student from {previous.name}
        </p>
      )}
      {home.error && (
        <p role="alert">
          {home.error}{' '}
          <button className="underline" onClick={home.reload}>
            Retry
          </button>
        </p>
      )}
      {home.events && (
        <section>
          <Heading
            title="Going"
            href="/events"
            action={home.events.total > 3 ? 'All ' + home.events.total : 'Find events'}
          />
          {home.events.upcoming.map((event) => (
            <Row
              key={event.id}
              href={'/event/' + event.id}
              title={event.title}
              detail={[whenLabel(event.startsAt), event.location, !event.going && 'Hosting']
                .filter(Boolean)
                .join(' · ')}
            />
          ))}
          {!home.events.total && <p>Events you’re going to or hosting show up here.</p>}
        </section>
      )}
      <Heading title="Your communities" href="/chats" action="All chats" />
      <section>
        <Heading
          title={home.sections ? home.sections.termName + ' Sections' : 'Sections'}
          href="/sections"
          action="My Sections"
        />
        {home.sections?.sections.map((s) => (
          <Row
            key={s.id}
            title={courseCode(s.course)}
            href={chatHref(s.chatCid)}
            detail={
              s.course.title +
              (s.classmates.length
                ? ' · ' + s.classmates.length + (s.classmates.length === 1 ? ' Classmate' : ' Classmates')
                : '')
            }
            unread={home.unread.get(s.chatCid)}
          />
        ))}
        {!home.busy && !home.sections && <p>Add your Sections to meet your Classmates.</p>}
      </section>
      {home.clubs && (
        <section>
          <Heading title="Clubs" href="/clubs" action="Club directory" />
          {home.clubs.map((club) => (
            <Row
              key={club.id}
              href={chatHref(clubChatCid(club.id))}
              title={club.name}
              detail={club.officerTitle ?? 'Member'}
              unread={home.unread.get(clubChatCid(club.id))}
            />
          ))}
          {!home.clubs.length && <p>Clubs you join show up here, with their chats.</p>}
        </section>
      )}
      {!!home.directMessages?.length && (
        <section>
          <Heading title="Messages" />
          {home.directMessages.map((dm) => (
            <Row
              key={dm.cid}
              href={chatHref(dm.cid)}
              title={dm.name}
              photo={dm.photoUrl}
              detail={dm.lastMessage}
              unread={dm.unread}
            />
          ))}
        </section>
      )}
      <Heading title="Your Posts" href="/compose-post" action="New post" />
      {feed.error && (
        <p role="alert">
          {feed.error} <button onClick={feed.reload}>Try again</button>
        </p>
      )}
      {feed.posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          studentId={student.id}
          onChange={feed.updatePost}
          onDelete={feed.removePost}
        />
      ))}
      {!feed.error && !feed.posts.length && <p>{feed.busy ? 'Loading your Posts…' : 'You haven’t posted yet.'}</p>}
      {feed.hasMore && (
        <button disabled={feed.busy} onClick={feed.loadOlder}>
          Older Posts
        </button>
      )}
    </PageColumn>
  );
}
