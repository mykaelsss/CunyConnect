-- Images that belong to the app itself rather than to a Student, such as the CUNYConnect Assistant's profile picture.
-- The bucket is public, so Stream Chat's avatars load them from a plain URL on the phone.
-- No policies: only the service role writes here. The files live in supabase/storage/app-images and are uploaded
-- with `supabase seed buckets` (add --linked for the hosted project).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('app-images', 'app-images', true, 1024 * 1024, array['image/png', 'image/jpeg', 'image/webp']);
