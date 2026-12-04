-- The before_user_created hook only checks the email a Student signs up with.
-- Supabase Auth also lets a signed-in Student change their email, which records the new address in
-- email_change and moves it into email once they confirm it, without calling any hook.
-- This trigger refuses both steps for an address outside cuny.edu, so every Student stays a verified CUNY Student.
create function public.keep_student_emails_on_cuny()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.is_cuny_email(new.email)
    or (coalesce(new.email_change, '') <> '' and not public.is_cuny_email(new.email_change))
  then
    raise exception 'Students must keep a CUNY email address (ending in cuny.edu).'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger keep_student_emails_on_cuny
  before update of email, email_change on auth.users
  for each row
  execute function public.keep_student_emails_on_cuny();
