-- Students sign up with an emailed code and only then create a password,
-- so a Student can be signed in without one (for example, if they closed the app before creating it).
-- The app asks has_password() to decide whether to send them to create a password before anything else.
--
-- Supabase Auth gives every account made through an emailed code a random password nobody knows,
-- so a non-empty password column does not mean the Student chose one.
-- Instead, the first time a Student's password changes (they create one, or reset it), the account is marked
-- with has_password in its app metadata, which only the server can write.

create function public.mark_student_has_password()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.raw_app_meta_data := coalesce(new.raw_app_meta_data, '{}'::jsonb) || '{"has_password": true}'::jsonb;
  return new;
end;
$$;

create trigger mark_student_has_password
  before update of encrypted_password on auth.users
  for each row
  when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.mark_student_has_password();

-- Passwords and app metadata live in auth.users, which Students cannot read,
-- so this runs as its owner and only ever answers about the signed-in Student.
create function public.has_password()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((users.raw_app_meta_data ->> 'has_password')::boolean, false)
  from auth.users
  where users.id = auth.uid();
$$;

comment on function public.has_password() is
  'Whether the signed-in Student has chosen a password. Null when nobody is signed in.';

revoke execute on function public.mark_student_has_password() from public, anon, authenticated;
revoke execute on function public.has_password() from public, anon;
grant execute on function public.has_password() to authenticated;
