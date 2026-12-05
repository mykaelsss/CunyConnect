-- Notifications (#96): what other Students did with your Posts and comments. Only the database writes them, from
-- triggers on comments and likes, so the app can neither forget one nor forge one; Students read their own and mark
-- them read. Rails analogy: a `Notification` model filled by `after_create` callbacks on Comment and Like.
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.students on delete cascade,
  kind text not null check (kind in ('post_comment', 'comment_reply', 'post_like', 'comment_like')),
  -- Who did it; for likes, the latest liker, with others_count more.
  actor_id uuid not null references public.students on delete cascade,
  others_count integer not null default 0 check (others_count >= 0),
  post_id uuid not null references public.posts on delete cascade,
  -- The new comment or reply (post_comment, comment_reply) or the liked comment (comment_like). Deleting it takes
  -- the notification back. created_at is when that comment or the latest like happened.
  comment_id uuid references public.comments on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check ((kind = 'post_like') = (comment_id is null))
);
create index notifications_recipient_newest on public.notifications (recipient_id, created_at desc);
create index notifications_post on public.notifications (post_id);
create index notifications_comment on public.notifications (comment_id);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
create policy "Students can read their own notifications" on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

-- Marks all of the caller's notifications read, as opening the notifications list does.
create function public.mark_notifications_read()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.notifications set read_at = now()
  where recipient_id = (select auth.uid()) and read_at is null;
$$;
comment on function public.mark_notifications_read() is 'Marks all of the calling Student''s notifications read (#96).';
revoke execute on function public.mark_notifications_read() from public, anon;
grant execute on function public.mark_notifications_read() to authenticated;

-- A new comment notifies the Post's author; a reply notifies the author of the comment it answers. Never yourself.
create function public.notify_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  recipient uuid;
begin
  if new.parent_id is null then
    select posts.author_id into recipient from public.posts where posts.id = new.post_id;
  else
    select comments.author_id into recipient from public.comments where comments.id = new.parent_id;
  end if;
  if recipient is not null and recipient <> new.author_id then
    insert into public.notifications (recipient_id, kind, actor_id, post_id, comment_id, created_at)
    values (recipient, case when new.parent_id is null then 'post_comment' else 'comment_reply' end, new.author_id,
            new.post_id, new.id, new.created_at);
  end if;
  return null;
end;
$$;
create trigger notify_comment after insert on public.comments
  for each row execute function public.notify_comment();

-- Likes are grouped: one notification per liked Post or comment, naming the latest liker and how many others.
-- Post likes gain a time so the latest liker is known (existing likes count as liked now).
alter table public.likes add column created_at timestamptz not null default now();

-- Brings the grouped like notification for one Post (comment null) or comment up to date. A new like makes it fresh
-- (unread, dated to the latest like); a removed like keeps its place, naming whoever is left, and removes it when nobody is.
create function public.refresh_like_notification(recipient uuid, post uuid, comment uuid, fresh boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  latest uuid;
  latest_at timestamptz;
  likers integer;
begin
  if recipient is null then
    return;
  end if;
  if comment is null then
    select count(*)::integer, (array_agg(student_id order by created_at desc))[1], max(created_at)
    into likers, latest, latest_at
    from public.likes where likes.post_id = post and likes.student_id <> recipient;
  else
    select count(*)::integer, (array_agg(student_id order by created_at desc))[1], max(created_at)
    into likers, latest, latest_at
    from public.comment_likes where comment_likes.comment_id = comment and comment_likes.student_id <> recipient;
  end if;

  if likers = 0 then
    delete from public.notifications
    where recipient_id = recipient and post_id = post
      and kind = (case when comment is null then 'post_like' else 'comment_like' end)
      and comment_id is not distinct from comment;
  elsif fresh then
    delete from public.notifications
    where recipient_id = recipient and post_id = post
      and kind = (case when comment is null then 'post_like' else 'comment_like' end)
      and comment_id is not distinct from comment;
    insert into public.notifications (recipient_id, kind, actor_id, others_count, post_id, comment_id, created_at)
    values (recipient, case when comment is null then 'post_like' else 'comment_like' end, latest, likers - 1, post,
            comment, latest_at);
  else
    update public.notifications set actor_id = latest, others_count = likers - 1
    where recipient_id = recipient and post_id = post
      and kind = (case when comment is null then 'post_like' else 'comment_like' end)
      and comment_id is not distinct from comment;
  end if;
end;
$$;
revoke execute on function public.refresh_like_notification(uuid, uuid, uuid, boolean) from public, anon, authenticated;

create function public.notify_post_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed public.likes := coalesce(new, old);
  recipient uuid;
begin
  select posts.author_id into recipient from public.posts where posts.id = changed.post_id;
  if recipient is not null and recipient <> changed.student_id then
    perform public.refresh_like_notification(recipient, changed.post_id, null, tg_op = 'INSERT');
  end if;
  return null;
end;
$$;
create trigger notify_post_like after insert or delete on public.likes
  for each row execute function public.notify_post_like();

create function public.notify_comment_like()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed public.comment_likes := coalesce(new, old);
  recipient uuid;
  post uuid;
begin
  select comments.author_id, comments.post_id into recipient, post
  from public.comments where comments.id = changed.comment_id;
  if recipient is not null and recipient <> changed.student_id then
    perform public.refresh_like_notification(recipient, post, changed.comment_id, tg_op = 'INSERT');
  end if;
  return null;
end;
$$;
create trigger notify_comment_like after insert or delete on public.comment_likes
  for each row execute function public.notify_comment_like();
