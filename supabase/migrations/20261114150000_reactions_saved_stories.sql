-- Chunk 6: Reactions and saved stories
--
-- Reactions: heart, smile or sparkles. One per user per story; picking a
-- different one replaces it.
-- Saved stories: a user's private list of favorites.

create type public.reaction_type as enum ('heart', 'smile', 'sparkles');

-- ---------------------------------------------------------------------------
-- reactions
-- ---------------------------------------------------------------------------
create table public.reactions (
  story_id   uuid not null references public.stories (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  type       public.reaction_type not null,
  created_at timestamptz not null default now(),

  -- One reaction per user per story. Changing it is an upsert.
  primary key (story_id, user_id)
);

create index reactions_user_idx on public.reactions (user_id);

-- ---------------------------------------------------------------------------
-- saved_stories
-- ---------------------------------------------------------------------------
create table public.saved_stories (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  story_id   uuid not null references public.stories (id) on delete cascade,
  created_at timestamptz not null default now(),

  -- A user can save a story once.
  primary key (user_id, story_id)
);

create index saved_stories_user_created_idx on public.saved_stories (user_id, created_at desc);
create index saved_stories_story_idx on public.saved_stories (story_id);

-- ---------------------------------------------------------------------------
-- Reaction counts per story, for Galaxy and story screens.
-- security_invoker: the view follows the same access rules as the table.
-- ---------------------------------------------------------------------------
create view public.story_reaction_counts
with (security_invoker = true)
as
  select story_id, type, count(*)::integer as count
  from public.reactions
  group by story_id, type;

-- ---------------------------------------------------------------------------
-- Who can see and change what (Row Level Security)
-- ---------------------------------------------------------------------------
alter table public.reactions     enable row level security;
alter table public.saved_stories enable row level security;

revoke all on public.reactions, public.saved_stories, public.story_reaction_counts
  from anon, authenticated;

-- reactions: anyone signed in can see them; each user manages only their own.
grant select, delete on public.reactions to authenticated;
grant insert (story_id, user_id, type) on public.reactions to authenticated;
grant update (type) on public.reactions to authenticated;
grant select on public.story_reaction_counts to authenticated;

create policy "Signed-in users can see reactions"
  on public.reactions for select to authenticated
  using (true);

create policy "Users can react as themselves"
  on public.reactions for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can change their own reaction"
  on public.reactions for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can remove their own reaction"
  on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()));

-- saved_stories: private. Only you can see, add or remove your saves.
grant select, delete on public.saved_stories to authenticated;
grant insert (user_id, story_id) on public.saved_stories to authenticated;

create policy "Users can see their own saved stories"
  on public.saved_stories for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can save stories for themselves"
  on public.saved_stories for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can unsave their own stories"
  on public.saved_stories for delete to authenticated
  using (user_id = (select auth.uid()));
