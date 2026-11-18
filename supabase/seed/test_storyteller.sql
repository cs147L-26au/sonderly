-- One test person with 3 real recorded stories, for testing Explore (and
-- later the story player). NOT a migration: run it by hand in the Supabase
-- dashboard (SQL Editor -> paste -> Run). Safe to run again.
--
-- BEFORE running, upload the recordings in the dashboard:
--   Storage -> story-audio -> "Create folder" named exactly:
--     a5119e15-0ebd-4f0f-98a6-14a7a5c34404
--   then open that folder and upload story-a.m4a, story-b.m4a, story-c.m4a.
-- Photos (optional): upload the files listed in "photos" below to the top
-- level of Storage -> story-pictures (no folder).
--
-- The test person can't log in. To remove them and their stories, run:
--   delete from auth.users where id = 'a5119e15-0ebd-4f0f-98a6-14a7a5c34404';
-- (The uploaded files stay in Storage; delete the folder there if you want.)

begin;

-- Who they are. Change these before running if you like.
create temp table person on commit drop as
select
  'a5119e15-0ebd-4f0f-98a6-14a7a5c34404'::uuid as id,  -- must match the Storage folder
  'test.storyteller'::text as username,                -- 3-20: a-z 0-9 _ .
  'Test Galaxy'::text as galaxy_name;                  -- up to 40 characters, or null

-- Which prompt each recording answers.
create temp table recordings (file text, question text, seconds int, days_ago int) on commit drop;
insert into recordings values
  ('story-a.m4a', 'What is a value your family holds that shapes who you are?', 87, 3),
  ('story-b.m4a', 'Who taught you to dance, and what do you remember about it?', 88, 2),
  ('story-c.m4a', 'What dish reminds you of home, and who taught you to make it?', 81, 1);

-- Photos for each story, in order (at most 3 per story). Files live at the
-- top level of the story-pictures bucket.
create temp table photos (file text, recording text, position int) on commit drop;
insert into photos values
  ('Test Galaxy - Belief.jpg', 'story-a.m4a', 1),
  ('Test Galaxy - Dance 1.jpg', 'story-b.m4a', 1),
  ('Test Galaxy - Dance 2.jpg', 'story-b.m4a', 2),
  ('Test Galaxy - Food 1.jpg', 'story-c.m4a', 1),
  ('Test Galaxy - Food 2.jpg', 'story-c.m4a', 2);

-- Start fresh (also removes their old stories).
delete from auth.users where id = (select id from person);

-- 1. Account. The sign-up trigger creates the profile from the username.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
)
select
  id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
  username || '@test.sonderly.test', '',
  now(), now(), now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  jsonb_build_object('username', username),
  '', '', '', ''
from person;

update public.profiles p set galaxy_name = person.galaxy_name
from person where p.id = person.id;

-- 2. Stories. Fails (and changes nothing) if a question doesn't match a prompt.
do $$
begin
  if exists (
    select 1 from recordings r
    where not exists (select 1 from public.prompts p where p.question = r.question)
  ) then
    raise exception 'A question in "recordings" doesn''t match any prompt.';
  end if;
end $$;

-- These are real recordings, so the transcription trigger is left on: if
-- transcription is set up, they'll get transcripts like any posted story.
insert into public.stories (author_id, prompt_id, audio_path, duration_seconds, created_at)
select
  person.id,
  (select p.id from public.prompts p where p.question = r.question limit 1),
  person.id || '/' || r.file,
  r.seconds,
  now() - r.days_ago * interval '1 day'
from recordings r cross join person
order by r.days_ago desc;  -- oldest first, so it gets sky slot 0

-- 3. Photos, attached to the story made from each recording.
insert into public.pictures (story_id, storage_path, position)
select s.id, ph.file, ph.position
from photos ph
cross join person
join public.stories s on s.audio_path = person.id || '/' || ph.recording;

commit;

-- Check: every story should say "found" under file_uploaded.
select s.audio_path, p.question, s.duration_seconds,
       case when o.id is null then 'MISSING - upload it' else 'found' end as file_uploaded
from public.stories s
join public.prompts p on p.id = s.prompt_id
left join storage.objects o on o.bucket_id = 'story-audio' and o.name = s.audio_path
where s.author_id = 'a5119e15-0ebd-4f0f-98a6-14a7a5c34404'
order by s.created_at;

-- Check: every photo should say "found" under file_uploaded.
select pi.storage_path, pi.position, s.audio_path,
       case when o.id is null then 'MISSING - upload it' else 'found' end as file_uploaded
from public.pictures pi
join public.stories s on s.id = pi.story_id
left join storage.objects o on o.bucket_id = 'story-pictures' and o.name = pi.storage_path
where s.author_id = 'a5119e15-0ebd-4f0f-98a6-14a7a5c34404'
order by s.created_at, pi.position;
