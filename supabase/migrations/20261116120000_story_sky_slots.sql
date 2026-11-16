-- Sky slots: where each story's star sits in its author's sky.
--
-- Every story gets a slot number (0, 1, 2, ...) that never changes. The app
-- turns a slot into a fixed spot on screen, so posting a story never moves
-- the stars already there. A new story takes the lowest slot its author
-- isn't using, so deleting a story leaves a gap that the next one fills.
--
-- Users can't choose a slot: it isn't in the insert grant, and the trigger
-- below always sets it.

alter table public.stories add column sky_slot integer;

-- Existing stories: oldest gets slot 0.
update public.stories s
set sky_slot = numbered.slot
from (
  select id, (row_number() over (partition by author_id order by created_at, id) - 1)::integer as slot
  from public.stories
) numbered
where s.id = numbered.id;

alter table public.stories
  alter column sky_slot set not null,
  add constraint stories_sky_slot_check check (sky_slot >= 0),
  add constraint stories_author_sky_slot_key unique (author_id, sky_slot);

create function public.assign_story_sky_slot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- One post at a time per author, so two stories can't grab the same slot.
  perform pg_advisory_xact_lock(hashtext('sky_slot:' || new.author_id::text));

  -- Lowest unused slot. Checking 0..count always finds one.
  select min(n) into new.sky_slot
  from generate_series(
    0,
    (select count(*) from public.stories where author_id = new.author_id)::integer
  ) as n
  where not exists (
    select 1 from public.stories
    where author_id = new.author_id and sky_slot = n
  );

  return new;
end;
$$;

create trigger stories_assign_sky_slot
  before insert on public.stories
  for each row execute function public.assign_story_sky_slot();
