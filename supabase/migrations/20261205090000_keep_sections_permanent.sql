-- Sections can never be removed (Dec 5, 2026): My Sections stands in for the Student's CUNY record, which a stray
-- tap must not change. Like a Rails `before_destroy { throw :abort }`, this trigger refuses every delete of an
-- enrollment, even with the service role. The one exception is a cascade, when a Student or Section itself is
-- deleted: Postgres runs that delete from inside its own foreign key trigger, so the trigger depth is above 1.
create function public.refuse_enrollment_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'Sections cannot be removed.' using errcode = '42501'; -- insufficient_privilege
end;
$$;

create trigger enrollments_are_permanent
  before delete on public.enrollments
  for each row execute function public.refuse_enrollment_delete();

comment on table public.enrollments is
  'A Student in a Section, always on their Home Campus. Added by the add-section server function and never removed.';
