-- Replying to a specific message in a conversation
--
-- In the conversation under a comment, you can now reply to one message in
-- particular (the comment itself or any reply in it), and the app shows a
-- quote of that message above yours. `reply_to_id` is the message you're
-- answering. The conversation itself is unchanged: `parent_id` is still the
-- comment the conversation is under, so who can reply and who gets notified
-- work as before.
--
-- If the quoted message is deleted, the reply stays and just loses its quote.
--
-- Run this once in the SQL Editor (after ..._comment_replies.sql).

alter table public.comments
  add column reply_to_id uuid
    constraint comments_reply_to_id_fkey references public.comments (id) on delete set null;

grant insert (reply_to_id) on public.comments to authenticated;

-- Whether `message_id` is in the conversation under `comment_id`: the comment
-- itself, or one of its replies.
create function public.is_in_conversation(message_id uuid, comment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.comments m
    where m.id = message_id
      and (m.id = comment_id or m.parent_id = comment_id)
  );
$$;

revoke all on function public.is_in_conversation(uuid, uuid) from public, anon;
grant execute on function public.is_in_conversation(uuid, uuid) to authenticated;

-- Restrictive: on top of the earlier policies. You can only quote a message
-- from the same conversation you're replying in.
create policy "Replies can only quote a message in their conversation"
  on public.comments as restrictive for insert to authenticated
  with check (
    reply_to_id is null
    or (parent_id is not null and public.is_in_conversation(reply_to_id, parent_id))
  );
