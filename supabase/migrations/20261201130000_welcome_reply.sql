-- Onboarding Part 3: a friendly first reply from @sonderly.
--
-- When someone reaches Part 3 of the tour, the app calls welcome_reply().
-- It posts one text comment from the @sonderly account on their newest
-- story, so they can see how notifications and replies work. The normal
-- comment trigger then sends them a notification, like any other comment.
--
-- Setup (once): create the @sonderly account by signing up in the app with
-- the username "sonderly". Until it exists, welcome_reply() does nothing.
--
-- Safety:
-- - Users can't post as @sonderly themselves (comments must be by the person
--   posting). This function is the only way, and it only ever writes the one
--   fixed message below, only on the caller's own story.
-- - It runs once per person: if @sonderly has already commented on any of
--   their stories, it doesn't post again.

create function public.welcome_reply()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me           uuid := (select auth.uid());
  sonderly_id  uuid;
  newest_story uuid;
  existing     uuid;
  new_comment  uuid;
begin
  if me is null then
    raise exception 'Not signed in';
  end if;

  select id into sonderly_id from public.profiles where username = 'sonderly';
  -- Not set up yet, or the caller is @sonderly: nothing to do.
  if sonderly_id is null or sonderly_id = me then
    return null;
  end if;

  -- Only once per person.
  select c.id into existing
  from public.comments c
  join public.stories s on s.id = c.story_id
  where s.author_id = me and c.author_id = sonderly_id
  limit 1;
  if existing is not null then
    return existing;
  end if;

  select id into newest_story
  from public.stories
  where author_id = me
  order by created_at desc
  limit 1;
  if newest_story is null then
    return null;
  end if;

  insert into public.comments (story_id, author_id, kind, body)
  values (newest_story, sonderly_id, 'text', 'Wow, that''s interesting! Can you tell me more?')
  returning id into new_comment;

  return new_comment;
end;
$$;

revoke all on function public.welcome_reply() from public, anon;
grant execute on function public.welcome_reply() to authenticated;
