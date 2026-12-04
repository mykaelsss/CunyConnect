create table public.likes (
  post_id uuid not null references public.posts on delete cascade,
  student_id uuid not null default auth.uid() references public.students on delete cascade,
  primary key (post_id, student_id)
);
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts on delete cascade,
  author_id uuid not null default auth.uid() references public.students on delete cascade,
  body text not null check (body ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);
create index comments_post_order on public.comments (post_id, created_at, id);

alter table public.likes enable row level security;
alter table public.comments enable row level security;
revoke all on public.likes, public.comments from anon, authenticated;
grant select, insert (post_id), delete on public.likes to authenticated;
grant select, insert (post_id, body) on public.comments to authenticated;
create policy "Students can read likes" on public.likes for select to authenticated using (true);
create policy "Students can like Posts" on public.likes for insert to authenticated
  with check (student_id = (select auth.uid()));
create policy "Students can remove their own likes" on public.likes for delete to authenticated
  using (student_id = (select auth.uid()));
create policy "Students can read comments" on public.comments for select to authenticated using (true);
create policy "Students can comment on Posts" on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()));
