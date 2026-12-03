-- Reply to one comment in a story's thread.
--
-- Each story now has one thread of comments (the app no longer starts
-- separate conversations under single comments). A comment can answer
-- another comment on the same story: `reply_to_id` points at it, and the app
-- shows a quote of it above the new comment. Anyone who can comment on the
-- story can do this.
--
-- - Quoting: before, `reply_to_id` was only allowed inside a per-comment
--   conversation (..._reply_to_message.sql). Now a comment on the story
--   itself (no `parent_id`) can also quote any comment on the same story.
--   Older conversations keep their rule.
-- - Notifications: the story's author is told about every comment, as
--   before. Answering someone's comment also tells that person (type
--   'reply'), unless it's your own comment or they're the story's author
--   (who already got one).
--
-- Run this once in the SQL Editor.

-- Whether `message_id` is a comment on `story_id`. Security definer so the
-- check works whatever the caller can see.
create function public.is_on_story(message_id uuid, story_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.comments m
    where m.id = message_id and m.story_id = is_on_story.story_id
  );
$$;

revoke all on function public.is_on_story(uuid, uuid) from public, anon;
grant execute on function public.is_on_story(uuid, uuid) to authenticated;

drop policy "Replies can only quote a message in their conversation" on public.comments;

-- Restrictive: on top of "Users can comment as themselves".
create policy "Comments can only quote a comment on the same story"
  on public.comments as restrictive for insert to authenticated
  with check (
    reply_to_id is null
    or (parent_id is null and public.is_on_story(reply_to_id, story_id))
    or (parent_id is not null and public.is_in_conversation(reply_to_id, parent_id))
  );

-- ---------------------------------------------------------------------------
-- Notifications: as before, plus the author of the comment you answered.
-- ---------------------------------------------------------------------------
create or replace function public.notify_story_author_of_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  story_author  uuid;
  commenter     uuid;
  recipient     uuid;
  quoted_author uuid;
begin
  select author_id into story_author from public.stories where id = new.story_id;

  if new.parent_id is null then
    -- A comment on the story: tell its author (not when it's your own story).
    if story_author is not null and story_author <> new.author_id then
      insert into public.notifications (recipient_id, actor_id, type, story_id, comment_id)
      values (story_author, new.author_id, 'comment', new.story_id, new.id);
    end if;

    -- Answering someone's comment: tell them too (unless that's you, or the
    -- story's author, who was just told).
    if new.reply_to_id is not null then
      select author_id into quoted_author from public.comments where id = new.reply_to_id;
      if quoted_author is not null
         and quoted_author <> new.author_id
         and quoted_author is distinct from story_author then
        insert into public.notifications (recipient_id, actor_id, type, story_id, comment_id)
        values (quoted_author, new.author_id, 'reply', new.story_id, new.id);
      end if;
    end if;
  else
    -- An older per-comment conversation: tell whoever's on the other side.
    select author_id into commenter from public.comments where id = new.parent_id;
    recipient := case when new.author_id = story_author then commenter else story_author end;

    if recipient is not null and recipient <> new.author_id then
      insert into public.notifications (recipient_id, actor_id, type, story_id, comment_id)
      values (recipient, new.author_id, 'reply', new.story_id, new.id);
    end if;
  end if;

  return new;
end;
$$;
