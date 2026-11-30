-- Replies to comments: a conversation under each comment
--
-- Each comment on a story can have a conversation under it: the story's
-- author and the person who left the comment can write back and forth.
-- A reply is a row in `comments` with `parent_id` set to the comment it's
-- under. Replies are one level deep: you always reply to the comment that
-- started the conversation, never to another reply. Replies can be voice or
-- written, like comments.
--
-- Each reply notifies the other person in the conversation (type 'reply'):
-- the commenter when the storyteller writes back, the storyteller when the
-- commenter does.
--
-- Run this once in the SQL Editor (or `supabase db push`).

-- PostgreSQL can't use a new enum value in the same transaction that adds it,
-- but the function below only uses it when it runs, so that's fine.
alter type public.notification_type add value if not exists 'reply';

-- ---------------------------------------------------------------------------
-- comments.parent_id: the comment a reply is under (empty for a comment on
-- the story itself). Deleting a comment deletes its conversation.
-- ---------------------------------------------------------------------------
alter table public.comments
  add column parent_id uuid
    constraint comments_parent_id_fkey references public.comments (id) on delete cascade;

create index comments_parent_created_idx
  on public.comments (parent_id, created_at)
  where parent_id is not null;

grant insert (parent_id) on public.comments to authenticated;

-- ---------------------------------------------------------------------------
-- Who can reply: only the story's author and the person who left the
-- comment, only under a comment on the story itself (not under a reply), and
-- only on the same story. Security definer so it can look up the story's
-- author whatever the caller can see.
-- ---------------------------------------------------------------------------
create function public.can_reply_to(comment_id uuid, reply_story_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.comments c
    join public.stories s on s.id = c.story_id
    where c.id = comment_id
      and c.parent_id is null
      and c.story_id = reply_story_id
      and (select auth.uid()) in (c.author_id, s.author_id)
  );
$$;

revoke all on function public.can_reply_to(uuid, uuid) from public, anon;
grant execute on function public.can_reply_to(uuid, uuid) to authenticated;

-- Restrictive: applies on top of "Users can comment as themselves".
create policy "Only the storyteller and the commenter can reply"
  on public.comments as restrictive for insert to authenticated
  with check (parent_id is null or public.can_reply_to(parent_id, story_id));

-- ---------------------------------------------------------------------------
-- Notifications: same as before for comments on a story; a reply notifies
-- the other person in the conversation.
-- ---------------------------------------------------------------------------
create or replace function public.notify_story_author_of_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  story_author uuid;
  commenter    uuid;
  recipient    uuid;
begin
  select author_id into story_author from public.stories where id = new.story_id;

  if new.parent_id is null then
    -- A comment on the story: tell its author (not when it's your own story).
    if story_author is not null and story_author <> new.author_id then
      insert into public.notifications (recipient_id, actor_id, type, story_id, comment_id)
      values (story_author, new.author_id, 'comment', new.story_id, new.id);
    end if;
  else
    -- A reply: tell whoever's on the other side of the conversation.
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
