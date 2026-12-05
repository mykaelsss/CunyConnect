-- A Student can withdraw their own Join Request while it is still Pending approval.
grant delete on public.club_join_requests to authenticated;

create policy "Students can withdraw their Join Requests" on public.club_join_requests
  for delete to authenticated using (student_id = (select auth.uid()));
