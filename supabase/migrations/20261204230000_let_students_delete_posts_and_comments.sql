-- A Student can delete their own Posts. Deleting a Post also deletes its likes and comments (on delete cascade);
-- the app removes the Post's photo from storage itself.
grant delete on public.posts to authenticated;
create policy "Students can delete their own Posts" on public.posts for delete to authenticated
  using (author_id = (select auth.uid()));

-- A Student can delete their own comments, and any comment on a Post they wrote.
grant delete on public.comments to authenticated;
create policy "Students can delete their own comments and comments on their Posts" on public.comments
  for delete to authenticated
  using (
    author_id = (select auth.uid())
    or exists (
      select 1 from public.posts
      where posts.id = comments.post_id and posts.author_id = (select auth.uid())
    )
  );
