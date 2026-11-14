-- Chunk 2: Themes, prompts, stories and pictures
--
-- Users pick a theme, get a prompt (a question we write), and answer it with
-- a recorded story that can include pictures. A story's theme comes from its
-- prompt, so the two can never disagree.

-- ---------------------------------------------------------------------------
-- Fixed lists
-- ---------------------------------------------------------------------------
create type public.story_theme as enum
  ('food', 'music', 'beliefs', 'dance', 'fashion', 'heritage');

create type public.transcript_status as enum
  ('pending', 'ready', 'failed');

-- ---------------------------------------------------------------------------
-- prompts: questions our team writes. Users can read them, never change them.
-- ---------------------------------------------------------------------------
create table public.prompts (
  id         uuid primary key default gen_random_uuid(),
  theme      public.story_theme not null,
  question   text not null check (char_length(question) between 5 and 200),
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);

create index prompts_theme_active_idx on public.prompts (theme) where is_active;

-- ---------------------------------------------------------------------------
-- stories: a user's recorded answer to one prompt. No title, no drafts.
-- Transcript fields are filled in later by the transcription function only.
-- ---------------------------------------------------------------------------
create table public.stories (
  id                uuid primary key default gen_random_uuid(),
  author_id         uuid not null references public.profiles (id) on delete cascade,
  prompt_id         uuid not null references public.prompts (id),
  audio_path        text not null,
  duration_seconds  integer check (duration_seconds >= 0),
  transcript        text,
  transcript_status public.transcript_status not null default 'pending',
  notes             text check (char_length(notes) <= 2000),
  created_at        timestamptz not null default now()
);

create index stories_author_created_idx on public.stories (author_id, created_at desc);
create index stories_prompt_idx on public.stories (prompt_id);

-- ---------------------------------------------------------------------------
-- pictures: photos in a story, in order.
-- ---------------------------------------------------------------------------
create table public.pictures (
  id           uuid primary key default gen_random_uuid(),
  story_id     uuid not null references public.stories (id) on delete cascade,
  storage_path text not null,
  caption      text check (char_length(caption) <= 300),
  position     integer not null check (position >= 1),
  width        integer check (width > 0),
  height       integer check (height > 0),
  created_at   timestamptz not null default now(),

  constraint pictures_story_position_key unique (story_id, position)
);

-- ---------------------------------------------------------------------------
-- Who can see and change what (Row Level Security)
-- ---------------------------------------------------------------------------
alter table public.prompts  enable row level security;
alter table public.stories  enable row level security;
alter table public.pictures enable row level security;

-- Start from no access, then grant exactly what's allowed. Column lists keep
-- users from writing fields they shouldn't (like transcripts).
revoke all on public.prompts, public.stories, public.pictures from anon, authenticated;

-- prompts: everyone signed in can read all prompts (old stories still need
-- the question of a prompt that was turned off). Only our team edits them,
-- in the Supabase dashboard.
grant select on public.prompts to authenticated;

create policy "Signed-in users can see prompts"
  on public.prompts for select to authenticated
  using (true);

-- stories
grant select, delete on public.stories to authenticated;
grant insert (author_id, prompt_id, audio_path, duration_seconds, notes)
  on public.stories to authenticated;
grant update (notes) on public.stories to authenticated;

create policy "Signed-in users can see stories"
  on public.stories for select to authenticated
  using (true);

create policy "Users can post stories as themselves, for an active prompt"
  on public.stories for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and exists (
      select 1 from public.prompts p
      where p.id = prompt_id and p.is_active
    )
  );

create policy "Authors can edit their own stories"
  on public.stories for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

create policy "Authors can delete their own stories"
  on public.stories for delete to authenticated
  using (author_id = (select auth.uid()));

-- pictures: anyone signed in can see them; only the story's author can add,
-- edit or remove them.
grant select, delete on public.pictures to authenticated;
grant insert (story_id, storage_path, caption, position, width, height)
  on public.pictures to authenticated;
grant update (caption, position) on public.pictures to authenticated;

create policy "Signed-in users can see pictures"
  on public.pictures for select to authenticated
  using (true);

create policy "Story authors can add pictures"
  on public.pictures for insert to authenticated
  with check (
    exists (
      select 1 from public.stories s
      where s.id = story_id and s.author_id = (select auth.uid())
    )
  );

create policy "Story authors can edit pictures"
  on public.pictures for update to authenticated
  using (
    exists (
      select 1 from public.stories s
      where s.id = story_id and s.author_id = (select auth.uid())
    )
  );

create policy "Story authors can delete pictures"
  on public.pictures for delete to authenticated
  using (
    exists (
      select 1 from public.stories s
      where s.id = story_id and s.author_id = (select auth.uid())
    )
  );
