-- Review before others can see it: a story posted with a brand-new prompt
-- someone wrote themselves (see ..._user_prompts.sql) is hidden from
-- everyone but its author until it's approved.
--
-- - Stories on our prompts, and answers to a user's prompt that's already
--   approved, are approved right away, as before.
-- - The transcribe-story function checks pending stories with an AI safety
--   model right after transcribing them. Clearly safe ones become
--   'approved'; anything it flags or can't check becomes 'flagged', for a
--   person on the team. The AI never rejects on its own.
-- - The team reviews in the dashboard: open the stories_to_review view, then
--   set the story's review_status to 'approved' or 'rejected' (and
--   optionally review_note) in the stories table.
-- - Approving a story also approves its prompt, so others can answer it.
--
-- Users can never set review_status themselves: the insert and update
-- grants on stories and prompts don't include it, and the triggers below
-- decide it.

create type public.review_status as enum ('pending', 'approved', 'flagged', 'rejected');

-- ---------------------------------------------------------------------------
-- Columns. Everything that already exists stays visible.
-- ---------------------------------------------------------------------------
alter table public.stories
  add column review_status public.review_status not null default 'approved',
  add column review_note text;

alter table public.prompts
  add column review_status public.review_status not null default 'approved';

comment on column public.stories.review_status is
  'pending/flagged/rejected stories are only visible to their author. Set by triggers, the AI check and the team.';
comment on column public.stories.review_note is
  'Why it was flagged (AI safety categories) or a teammate''s note.';
comment on column public.prompts.review_status is
  'A prompt someone wrote is pending until the first story with it is approved.';

-- ---------------------------------------------------------------------------
-- A prompt someone writes starts out pending.
-- ---------------------------------------------------------------------------
create function public.set_prompt_review_status()
returns trigger
language plpgsql
as $$
begin
  new.review_status := case when new.created_by is null then 'approved' else 'pending' end;
  return new;
end;
$$;

create trigger prompts_set_review_status
  before insert on public.prompts
  for each row execute function public.set_prompt_review_status();

-- ---------------------------------------------------------------------------
-- A story on a prompt that isn't approved yet starts out pending.
-- Security definer so it can read the prompt whoever is posting.
-- ---------------------------------------------------------------------------
create function public.set_story_review_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.review_status := case
    when (select p.review_status from public.prompts p where p.id = new.prompt_id) = 'approved' then 'approved'
    else 'pending'
  end::public.review_status;
  return new;
end;
$$;

create trigger stories_set_review_status
  before insert on public.stories
  for each row execute function public.set_story_review_status();

-- ---------------------------------------------------------------------------
-- Approving a story approves its prompt too, so anyone can answer it.
-- ---------------------------------------------------------------------------
create function public.approve_prompt_with_story()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.prompts
    set review_status = 'approved'
    where id = new.prompt_id and review_status <> 'approved';
  return new;
end;
$$;

create trigger stories_approve_prompt
  after update of review_status on public.stories
  for each row
  when (new.review_status = 'approved' and old.review_status is distinct from 'approved')
  execute function public.approve_prompt_with_story();

-- ---------------------------------------------------------------------------
-- Who can see what: approved things, or your own.
-- ---------------------------------------------------------------------------
drop policy "Signed-in users can see stories" on public.stories;
create policy "Signed-in users can see approved stories, and their own"
  on public.stories for select to authenticated
  using (review_status = 'approved' or author_id = (select auth.uid()));

drop policy "Signed-in users can see pictures" on public.pictures;
create policy "Signed-in users can see pictures of stories they can see"
  on public.pictures for select to authenticated
  using (
    exists (
      select 1 from public.stories s
      where s.id = story_id
        and (s.review_status = 'approved' or s.author_id = (select auth.uid()))
    )
  );

-- Old stories still need their prompt even if it was retired, so this only
-- hides prompts that are waiting for review.
drop policy "Signed-in users can see prompts" on public.prompts;
create policy "Signed-in users can see approved prompts, and their own"
  on public.prompts for select to authenticated
  using (review_status = 'approved' or created_by = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- The team's review queue (dashboard only: no app access).
-- ---------------------------------------------------------------------------
create view public.stories_to_review as
  select
    s.id as story_id,
    s.review_status,
    s.review_note,
    p.question as prompt,
    p.theme,
    s.transcript,
    s.transcript_status,
    a.username as author,
    s.created_at
  from public.stories s
  join public.prompts p on p.id = s.prompt_id
  join public.profiles a on a.id = s.author_id
  where s.review_status in ('pending', 'flagged')
  order by s.created_at;

revoke all on public.stories_to_review from anon, authenticated;

comment on view public.stories_to_review is
  'Stories waiting for a person: approve or reject them by setting stories.review_status.';
