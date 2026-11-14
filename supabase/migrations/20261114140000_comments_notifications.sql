-- Chunk 5: Comments and notifications
--
-- Comments can be voice or text. Each new comment automatically creates a
-- notification for the story's author (except on your own story).

-- ---------------------------------------------------------------------------
-- Fixed lists
-- ---------------------------------------------------------------------------
create type public.comment_kind as enum ('voice', 'text');
create type public.notification_type as enum ('comment');  -- 'reaction' can be added later

-- ---------------------------------------------------------------------------
-- comments
-- ---------------------------------------------------------------------------
create table public.comments (
  id               uuid primary key default gen_random_uuid(),
  story_id         uuid not null references public.stories (id) on delete cascade,
  author_id        uuid not null references public.profiles (id) on delete cascade,
  kind             public.comment_kind not null,
  audio_path       text,
  duration_seconds integer check (duration_seconds >= 0),
  body             text check (char_length(body) between 1 and 1000),
  created_at       timestamptz not null default now(),

  -- A voice comment has a recording and no text; a text comment has text and
  -- no recording. So a comment can never be empty.
  constraint comments_kind_matches_content check (
    (kind = 'voice' and audio_path is not null and body is null)
    or (kind = 'text' and body is not null and audio_path is null and duration_seconds is null)
  )
);

create index comments_story_created_idx on public.comments (story_id, created_at);
create index comments_author_idx on public.comments (author_id);

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id           uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  actor_id     uuid not null references public.profiles (id) on delete cascade,
  type         public.notification_type not null,
  story_id     uuid not null references public.stories (id) on delete cascade,
  comment_id   uuid references public.comments (id) on delete cascade,
  read_at      timestamptz,  -- empty = unread
  created_at   timestamptz not null default now()
);

create index notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Automatically notify the story's author when someone comments.
-- Runs with elevated rights (security definer) because users can't insert
-- notifications themselves.
-- ---------------------------------------------------------------------------
create function public.notify_story_author_of_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  story_author uuid;
begin
  select author_id into story_author from public.stories where id = new.story_id;

  -- No notification when you comment on your own story.
  if story_author is not null and story_author <> new.author_id then
    insert into public.notifications (recipient_id, actor_id, type, story_id, comment_id)
    values (story_author, new.author_id, 'comment', new.story_id, new.id);
  end if;

  return new;
end;
$$;

create trigger comments_notify_story_author
  after insert on public.comments
  for each row execute function public.notify_story_author_of_comment();

-- ---------------------------------------------------------------------------
-- Who can see and change what (Row Level Security)
-- ---------------------------------------------------------------------------
alter table public.comments      enable row level security;
alter table public.notifications enable row level security;

revoke all on public.comments, public.notifications from anon, authenticated;

-- comments: anyone signed in can read; users post as themselves; authors can
-- delete their own. Comments can't be edited.
grant select, delete on public.comments to authenticated;
grant insert (story_id, author_id, kind, audio_path, duration_seconds, body)
  on public.comments to authenticated;

create policy "Signed-in users can see comments"
  on public.comments for select to authenticated
  using (true);

create policy "Users can comment as themselves"
  on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()));

create policy "Authors can delete their own comments"
  on public.comments for delete to authenticated
  using (author_id = (select auth.uid()));

-- notifications: only the recipient can see them, mark them read, or clear
-- them. Only the trigger above creates them.
grant select, delete on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Users can see their own notifications"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy "Users can mark their own notifications read"
  on public.notifications for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create policy "Users can clear their own notifications"
  on public.notifications for delete to authenticated
  using (recipient_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Storage for voice comments: {user_id}/{random id}.m4a
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('comment-audio', 'comment-audio', false, 10 * 1024 * 1024,  -- 10 MB
    array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg'])
on conflict (id) do nothing;  -- skip if the bucket already exists

create policy "Signed-in users can listen to voice comments"
  on storage.objects for select to authenticated
  using (bucket_id = 'comment-audio');

create policy "Users can upload voice comments to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'comment-audio'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "Users can delete their own voice comments"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'comment-audio'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
