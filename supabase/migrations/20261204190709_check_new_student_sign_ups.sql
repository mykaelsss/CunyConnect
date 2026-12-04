-- Whether an email address is at cuny.edu itself or any subdomain of it, such as hunter.cuny.edu or login.cuny.edu.
-- Every Student's email must pass, both when they sign up and if they later change it.
create function public.is_cuny_email(email text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(lower(email) ~ '^[^@]+@([a-z0-9-]+\.)*cuny\.edu$', false);
$$;

-- Supabase Auth calls this before it creates any new auth account (the before_user_created hook,
-- enabled in config.jsonc locally and under Authentication > Hooks on hosted projects).
-- It is the server-side gate for who may become a Student, so the app's own checks are only a convenience.
-- Returning {} allows the account; returning {"error": ...} rejects it, and Supabase Auth passes the
-- message through to the app unchanged, so the messages here are written for Students to read.
create function public.check_new_student_sign_up(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  -- The app sends the Campus picked before sign-in as user metadata on the sign-in request.
  home_campus_id text := event -> 'user' -> 'user_metadata' ->> 'home_campus_id';
begin
  if not public.is_cuny_email(event -> 'user' ->> 'email') then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 400,
      'message', 'Use your CUNY email address (ending in cuny.edu) to sign up.'
    ));
  end if;

  -- Separate checks, because SQL does not promise to short-circuit `or` and the cast would throw.
  if home_campus_id is not null and not pg_input_is_valid(home_campus_id, 'uuid') then
    home_campus_id := null;
  end if;
  if home_campus_id is null
    or not exists (select 1 from public.campuses where id = home_campus_id::uuid)
  then
    return jsonb_build_object('error', jsonb_build_object(
      'http_code', 400,
      'message', 'Pick your Home Campus before signing up.'
    ));
  end if;

  return '{}'::jsonb;
end;
$$;

comment on function public.check_new_student_sign_up(jsonb) is
  'Supabase Auth before_user_created hook: only cuny.edu emails with an existing Home Campus may sign up.';

grant execute on function public.check_new_student_sign_up(jsonb) to supabase_auth_admin;
revoke execute on function public.check_new_student_sign_up(jsonb) from authenticated, anon, public;

-- The hook runs as supabase_auth_admin, which needs to see Campuses to check the Home Campus.
grant usage on schema public to supabase_auth_admin;
grant select on public.campuses to supabase_auth_admin;
create policy "Supabase Auth can read Campuses"
  on public.campuses
  for select
  to supabase_auth_admin
  using (true);
