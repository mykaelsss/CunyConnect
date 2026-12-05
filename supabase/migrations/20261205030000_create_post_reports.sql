-- A Student can report another Student's Post, with an optional reason. Reports are only stored:
-- there is no review screen, so only the reporting Student (and the service role) can read them.
create table public.post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  reporter_id uuid not null default auth.uid() references public.students on delete cascade,
  reason text check (char_length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (post_id, reporter_id)
);

alter table public.post_reports enable row level security;
revoke all on public.post_reports from anon, authenticated;
grant select, insert (post_id, reason) on public.post_reports to authenticated;
create policy "Students can read their own reports" on public.post_reports for select to authenticated
  using (reporter_id = (select auth.uid()));
create policy "Students can report other Students' Posts" on public.post_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and not exists (
      select 1 from public.posts
      where posts.id = post_reports.post_id and posts.author_id = (select auth.uid())
    )
  );
