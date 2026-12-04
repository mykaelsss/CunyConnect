-- posts_photo_size let a width through without a height: comparing the missing height made the check NULL,
-- and Postgres only rejects a check that is false. Require both halves together, and positive, with a photo.
alter table public.posts
  drop constraint posts_photo_size,
  add constraint posts_photo_size check (
    (photo_width is null) = (photo_height is null)
    and (photo_width is null or (photo_path is not null and photo_width > 0 and photo_height > 0))
  );
