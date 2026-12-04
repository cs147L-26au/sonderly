-- Demo: a comment that always shows as unread.
--
-- For demos we want a red dot on the bell and an unread comment in
-- Notifications every time, even after it's been opened. This adds an
-- always_unread flag on notifications: while it's on, marking it read does
-- nothing (read_at stays empty), and it can't be cleared. The app needs no
-- changes: it shows it as read right after you tap it, then unread again the
-- next time the screen loads.
--
-- Then it seeds two demo comments, so either demo account has one:
--   1. @sonderly on @amelieogasawara's newest story
--   2. @amelieogasawara on @sonderly's newest story (if @sonderly has one)
-- Running it again doesn't add more.
--
-- To turn it off later:
--   update public.notifications set always_unread = false where always_unread;

alter table public.notifications
  add column if not exists always_unread boolean not null default false;

comment on column public.notifications.always_unread is
  'Demo only: this notification stays unread (marking it read is ignored).';

-- Users can't change the flag: it isn't in their update grant (only read_at is).

create or replace function public.keep_demo_notification_unread()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.always_unread then
    new.read_at := null;
  end if;
  return new;
end;
$$;

drop trigger if exists notifications_keep_demo_unread on public.notifications;
create trigger notifications_keep_demo_unread
  before update on public.notifications
  for each row execute function public.keep_demo_notification_unread();

drop policy if exists "Demo notifications can't be cleared" on public.notifications;
create policy "Demo notifications can't be cleared"
  on public.notifications as restrictive for delete to authenticated
  using (not always_unread);

-- Seed the demo comments.
do $$
declare
  amelie   uuid := (select id from public.profiles where username = 'amelieogasawara');
  sonderly uuid := (select id from public.profiles where username = 'sonderly');
  story    uuid;
  comment  uuid;
begin
  if amelie is null or sonderly is null then
    raise notice 'Demo comments skipped: @amelieogasawara or @sonderly does not exist yet.';
    return;
  end if;

  -- 1. @sonderly on @amelieogasawara's newest story.
  select id into story from public.stories where author_id = amelie order by created_at desc limit 1;
  if story is not null and not exists (
    select 1 from public.notifications where recipient_id = amelie and always_unread
  ) then
    insert into public.comments (story_id, author_id, kind, body)
    values (story, sonderly, 'text', 'Thank you for sharing this! What made this memory stand out to you?')
    returning id into comment;
    -- The comment trigger already made the notification; pin it as unread.
    update public.notifications set always_unread = true, read_at = null where comment_id = comment;
  end if;

  -- 2. @amelieogasawara on @sonderly's newest story.
  story := null;
  select id into story from public.stories where author_id = sonderly order by created_at desc limit 1;
  if story is not null and not exists (
    select 1 from public.notifications where recipient_id = sonderly and always_unread
  ) then
    insert into public.comments (story_id, author_id, kind, body)
    values (story, amelie, 'text', 'I loved hearing this. Can you tell me more about where it happened?')
    returning id into comment;
    update public.notifications set always_unread = true, read_at = null where comment_id = comment;
  end if;
end;
$$;
