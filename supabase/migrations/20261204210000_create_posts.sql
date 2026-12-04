alter table public.students add unique (id, home_campus_id);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid(),
  campus_id uuid not null references public.campuses,
  body text not null check (body ~ '[^[:space:]]'),
  photo_path text check (photo_path like author_id::text || '/%'),
  created_at timestamptz not null default now(),
  foreign key (author_id, campus_id) references public.students (id, home_campus_id) on delete cascade
);

create index posts_campus_order on public.posts (campus_id, created_at desc, id desc);
alter table public.posts enable row level security;
revoke all on public.posts from anon, authenticated;
grant select, insert (campus_id, body, photo_path) on public.posts to authenticated;
create policy "Students can read Posts" on public.posts for select to authenticated using (true);
create policy "Students can publish their own Posts" on public.posts for insert to authenticated
  with check (author_id = (select auth.uid()));
