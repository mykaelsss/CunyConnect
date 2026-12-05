'use client';

import { DEFAULT_CAMPUS_COLORS } from '@cuny-connect/shared/campus-colors';
import { useCampuses } from '@cuny-connect/shared/use-campuses';
import { SquarePenIcon } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { CampusSwitcher } from '@/components/campus-switcher';
import { PostCard } from '@/components/feed-post';
import { Button } from '@/components/ui/button';
import { usePosts } from '@/lib/use-posts';
import { supabase } from '@/lib/supabase/browser';

export default function CampusFeed() {
  const { state: campuses } = useCampuses(supabase);
  // Null until the Student switches away; the feed starts on their Home Campus.
  const [viewedCampusId, setViewedCampusId] = useState<string | null>(null);
  const { student, posts, busy, hasMore, error, loadOlder, updatePost, removePost } = usePosts({
    campusId: viewedCampusId ?? undefined,
    fallbackError: 'Could not load the Campus Feed.',
  });

  const homeCampusId = student?.homeCampusId;
  const selectedCampusId = viewedCampusId ?? homeCampusId;
  const viewingHome = selectedCampusId === homeCampusId;
  // The banner wears the school colors of the Campus being viewed.
  const selectedCampus =
    campuses.status === 'loaded' ? campuses.campuses.find((campus) => campus.id === selectedCampusId) : undefined;
  const colors = selectedCampus?.colors ?? DEFAULT_CAMPUS_COLORS;

  return (
    <main className="mx-auto w-full max-w-170 px-5 pb-10 md:pt-6">
      <title>Campus Feed · CUNY Connect</title>
      <header
        className="relative mt-2 mb-2 flex flex-col gap-3 overflow-hidden rounded-[18px] p-4.5 pt-5.5"
        style={{ backgroundColor: colors.primary }}>
        <span className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: colors.secondary }} />
        {campuses.status === 'loaded' && selectedCampusId && homeCampusId && (
          <CampusSwitcher
            campuses={campuses.campuses}
            selectedId={selectedCampusId}
            homeCampusId={homeCampusId}
            onSelect={setViewedCampusId}
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-heading text-[32px] leading-[43px] font-semibold tracking-[-1.2px] text-white">
            Campus Feed
          </h1>
          {viewingHome ? (
            <Link
              href="/compose-post"
              className="flex min-h-11 items-center gap-1.5 rounded-[14px] bg-white px-2.5 text-sm font-bold transition-opacity hover:opacity-80"
              style={{ color: colors.primary }}>
              <SquarePenIcon className="size-4.5" />
              New post
            </Link>
          ) : (
            <p className="shrink text-right text-sm text-white/82">Visiting. Read, like and comment.</p>
          )}
        </div>
        {error && (
          <p role="alert" className="text-white/88">
            {error}
          </p>
        )}
      </header>

      {posts.length === 0 && <p className="py-2">{busy ? 'Loading Posts…' : error ? '' : 'No Posts yet.'}</p>}
      {student &&
        posts.map((post) => (
          <PostCard key={post.id} post={post} studentId={student.id} onChange={updatePost} onDelete={removePost} />
        ))}
      {hasMore && (
        <Button variant="secondary" size="lg" className="mt-4 w-full" disabled={busy} onClick={loadOlder}>
          Older Posts
        </Button>
      )}
    </main>
  );
}
