-- Mock comments on one of your stories, for testing notifications (the red
-- badge on the star, and the Notifications page it opens). NOT a migration:
-- run it by hand in the Supabase dashboard (SQL Editor -> paste -> Run).
-- Safe to run again: each run adds another batch.
--
-- The comments come from the test storyteller in test_storyteller.sql, so run
-- that first. Posting them fires the same trigger as real comments, so you
-- get one unread notification per comment.
--
-- Change `storyteller` below to the username whose story should get them.
-- They go on that person's newest story.
--
-- Voice comment (optional): upload any short .m4a (e.g. story-a.m4a from
-- test_storyteller.sql) to Storage -> comment-audio, in a folder named
--   a5119e15-0ebd-4f0f-98a6-14a7a5c34404
-- as test-voice-comment.m4a, then set `with_voice` to true. Without the file,
-- the comment still shows, but says its recording isn't available.
--
-- To remove every mock comment (and its notification) afterwards:
--   delete from public.comments where author_id = 'a5119e15-0ebd-4f0f-98a6-14a7a5c34404';

do $$
declare
  storyteller  text    := 'ngotom';                                   -- whose story gets the comments
  with_voice   boolean := false;                                      -- see "Voice comment" above
  commenter    uuid    := 'a5119e15-0ebd-4f0f-98a6-14a7a5c34404';     -- test.storyteller
  target_story uuid;
begin
  if not exists (select 1 from public.profiles where id = commenter) then
    raise exception 'Run supabase/seed/test_storyteller.sql first: the test storyteller is missing.';
  end if;

  select s.id into target_story
  from public.stories s
  join public.profiles p on p.id = s.author_id
  where p.username = storyteller
  order by s.created_at desc
  limit 1;

  if target_story is null then
    raise exception 'No stories found for @%. Check the username, or post a story first.', storyteller;
  end if;

  -- A few minutes apart, so they list in a sensible order (newest first).
  insert into public.comments (story_id, author_id, kind, body, created_at) values
    (target_story, commenter, 'text',
     'This made me think of my grandmother''s kitchen. Thank you for sharing it!',
     now() - interval '10 minutes'),
    (target_story, commenter, 'text',
     'I loved the part at the end. What happened after that?',
     now() - interval '5 minutes');

  if with_voice then
    insert into public.comments (story_id, author_id, kind, audio_path, duration_seconds, created_at)
    values (target_story, commenter, 'voice', commenter || '/test-voice-comment.m4a', 87, now());
  end if;

  raise notice 'Added mock comments to story %.', target_story;
end;
$$;
