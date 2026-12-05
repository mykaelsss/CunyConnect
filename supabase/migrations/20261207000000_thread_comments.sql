-- Threaded comments (#96), like Reddit: a comment can answer another comment on the same Post, at any depth.
-- Rails analogy: comments `belongs_to :parent, class_name: "Comment", optional: true`, with the parent on the same Post.

alter table public.comments add column parent_id uuid;
-- (id, post_id) is unique because id is; the pair lets a reply's parent be required to be on the same Post.
alter table public.comments add constraint comments_id_post_id_key unique (id, post_id);
alter table public.comments
  add constraint comments_parent_on_same_post foreign key (parent_id, post_id)
  references public.comments (id, post_id) on delete cascade;
create index comments_parent on public.comments (parent_id);

grant insert (parent_id) on public.comments to authenticated;

-- "Comment deleted" (#96): a deleted comment that still has replies stays in its place so the conversation survives,
-- with its text erased (not hidden) and no author. One with no replies is removed outright.
alter table public.comments add column deleted_at timestamptz;
alter table public.comments alter column author_id drop not null;
alter table public.comments alter column body drop not null;
alter table public.comments drop constraint comments_body_check;
alter table public.comments add constraint comments_body_check check (
  (deleted_at is null and author_id is not null and body ~ '[^[:space:]]')
  or (deleted_at is not null and author_id is null and body is null)
);

-- A placeholder can't be replied to.
create policy "Students can only reply to comments that aren't deleted" on public.comments
  as restrictive for insert to authenticated
  with check (
    parent_id is null
    or exists (select 1 from public.comments parent where parent.id = comments.parent_id and parent.deleted_at is null)
  );

-- A Student liking a comment or reply, once each, like Post likes.
create table public.comment_likes (
  comment_id uuid not null references public.comments on delete cascade,
  student_id uuid not null default auth.uid() references public.students on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, student_id)
);
create index comment_likes_student on public.comment_likes (student_id);
alter table public.comment_likes enable row level security;
revoke all on public.comment_likes from anon, authenticated;
grant select, insert (comment_id), delete on public.comment_likes to authenticated;
create policy "Students can read comment likes" on public.comment_likes for select to authenticated using (true);
create policy "Students can like comments" on public.comment_likes for insert to authenticated
  with check (student_id = (select auth.uid()));
create policy "Students can remove their own comment likes" on public.comment_likes for delete to authenticated
  using (student_id = (select auth.uid()));
create policy "Students can only like comments that aren't deleted" on public.comment_likes
  as restrictive for insert to authenticated
  with check (exists (select 1 from public.comments where comments.id = comment_id and comments.deleted_at is null));

-- Before a comment is deleted: if it has replies, turn it into a placeholder instead and keep it, so other Students'
-- replies survive, including when its author's account is deleted. Deleting a Post still removes everything under it,
-- since the Post is gone by the time this runs.
create function public.keep_deleted_comment_with_replies()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.comments where comments.parent_id = old.id)
    and exists (select 1 from public.posts where posts.id = old.post_id)
  then
    if old.deleted_at is null then
      update public.comments set body = null, author_id = null, deleted_at = now() where id = old.id;
      delete from public.comment_likes where comment_id = old.id;
      -- Notifications about it (it as a new comment, or likes on it) are taken back.
      delete from public.notifications where comment_id = old.id;
      delete from public.message_translations where message_id = 'comment:' || old.id;
    end if;
    return null;
  end if;
  return old;
end;
$$;
revoke execute on function public.keep_deleted_comment_with_replies() from public, anon, authenticated;
create trigger keep_deleted_comment_with_replies
  before delete on public.comments
  for each row execute function public.keep_deleted_comment_with_replies();

-- After a reply is deleted: a placeholder left with no replies goes too, and so on up the thread.
create function public.remove_empty_placeholder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.comments parent
  where parent.id = old.parent_id
    and parent.deleted_at is not null
    and not exists (select 1 from public.comments reply where reply.parent_id = parent.id);
  return null;
end;
$$;
revoke execute on function public.remove_empty_placeholder() from public, anon, authenticated;
create trigger remove_empty_placeholder
  after delete on public.comments
  for each row when (old.parent_id is not null) execute function public.remove_empty_placeholder();

-- What the app calls to delete a comment: the same rules as deleting directly (your own comment, or any comment on your
-- own Post), saying whether it was 'removed' or kept as a 'placeholder', or null when the Student may not delete it.
create function public.delete_comment(comment uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.comments
    join public.posts on posts.id = comments.post_id
    where comments.id = delete_comment.comment
      and comments.deleted_at is null
      and (comments.author_id = (select auth.uid()) or posts.author_id = (select auth.uid()))
  ) then
    return null;
  end if;
  delete from public.comments where id = delete_comment.comment;
  return case when exists (select 1 from public.comments where id = delete_comment.comment) then 'placeholder' else 'removed' end;
end;
$$;
comment on function public.delete_comment(uuid) is
  'Deletes a comment the caller may delete; one with replies is kept as an erased "Comment deleted" placeholder (#96).';
revoke execute on function public.delete_comment(uuid) from public, anon;
grant execute on function public.delete_comment(uuid) to authenticated;

-- Every comment on a Post, for the app to build the threads from. Within each level the order is most-liked first,
-- then oldest; the app keeps that order when it groups replies under their parent.
create function public.post_comments(post uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', comments.id,
      'parent_id', comments.parent_id,
      'body', comments.body,
      'created_at', comments.created_at,
      'deleted', comments.deleted_at is not null,
      'author_id', comments.author_id,
      'author_name', author.name,
      'author_photo_path', author.photo_path,
      'like_count', counts.like_count,
      'liked', counts.liked
    ) order by counts.like_count desc, comments.created_at, comments.id), '[]'::jsonb)
  from public.comments
  left join public.students author on author.id = comments.author_id
  cross join lateral (
    select
      count(*)::integer as like_count,
      coalesce(bool_or(comment_likes.student_id = (select auth.uid())), false) as liked
    from public.comment_likes
    where comment_likes.comment_id = comments.id
  ) counts
  where comments.post_id = post_comments.post;
$$;

comment on function public.post_comments(uuid) is
  'Every comment on a Post, with replies pointing at their parent, for the app to build threads (#96).';
revoke execute on function public.post_comments(uuid) from public, anon;
grant execute on function public.post_comments(uuid) to authenticated;
