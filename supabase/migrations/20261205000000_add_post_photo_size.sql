-- The width and height of a Post's photo in pixels, saved when it is published,
-- so the feed can lay the photo out at its own shape before it has downloaded.
-- Posts published before this have a photo but no size; the app measures those once they load.
alter table public.posts
  add column photo_width integer,
  add column photo_height integer,
  add constraint posts_photo_size check (
    (photo_width is null and photo_height is null)
    or (photo_path is not null and photo_width > 0 and photo_height > 0)
  );

comment on column public.posts.photo_width is 'Width of the Post''s photo in pixels.';
comment on column public.posts.photo_height is 'Height of the Post''s photo in pixels.';

grant insert (photo_width, photo_height) on public.posts to authenticated;
