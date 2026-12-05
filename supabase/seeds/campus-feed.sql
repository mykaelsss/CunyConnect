-- Sample Posts for the two local demo accounts created by seed.sql.
with sample_posts (id, author_email, age, body) as (
  values
    ('b0000000-0000-4000-8000-000000000001'::uuid, 'test.student@stu-mail.hunter.cuny.edu', interval '45 minutes',
     'I made flashcards for the intro psych exam. Anyone want to trade practice questions?'),
    ('b0000000-0000-4000-8000-000000000002', 'test.student@stu-mail.hunter.cuny.edu', interval '7 hours',
     'Where do you go for lunch near Hunter when you only have half an hour between classes?'),
    ('b0000000-0000-4000-8000-000000000003', 'test.student@stu-mail.hunter.cuny.edu', interval '2 days',
     'Finally found a quiet spot in the library. I got more reading done in an hour than I did all weekend.'),
    ('b0000000-0000-4000-8000-000000000004', 'other.student@stu-mail.bmcc.cuny.edu', interval '20 minutes',
     'Does anyone at BMCC want to practice coding interview questions together? I have a good one about bus routes.'),
    ('b0000000-0000-4000-8000-000000000005', 'other.student@stu-mail.bmcc.cuny.edu', interval '4 hours',
     'Took my sketchbook down to the waterfront after class. The ferries are harder to draw than they look.'),
    ('b0000000-0000-4000-8000-000000000006', 'other.student@stu-mail.bmcc.cuny.edu', interval '1 day',
     'Commuters, what do you pack for a day with a morning lab and an evening lecture?')
)
insert into public.posts (id, author_id, campus_id, created_at, body)
select sample_posts.id, students.id, students.home_campus_id, now() - age, body
from sample_posts
join auth.users on users.email = sample_posts.author_email
join public.students on students.id = users.id
on conflict (id) do nothing;
