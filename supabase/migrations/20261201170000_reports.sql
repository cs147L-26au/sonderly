-- Reports: anyone can report someone else's story or galaxy (the flag at the
-- top right of those screens, src/components/ReportModal.tsx).
--
-- - A report is about a person (reported_user_id), and also about one of
--   their stories when story_id is set. For a story report the author is
--   filled in from the story, whatever the app sends.
-- - Reports are anonymous: only the person who made a report can see it, and
--   the reported person never can.
-- - A story you reported is hidden from you everywhere (skies, Saved,
--   comments, notifications), the same way a rejected story is.
-- - The team reviews in the dashboard: open the reports_to_review view. To
--   take a story down for everyone, set its stories.review_status to
--   'rejected'. Then mark the report done by setting reports.reviewed_at
--   (and optionally team_note).

create type public.report_reason as enum (
  'bullying',        -- Bullying or harassment
  'hate',            -- Hate speech or symbols
  'violence',        -- Violence or threats
  'self_harm',       -- Suicide or self-harm
  'sexual',          -- Nudity or sexual content
  'false_info',      -- False information
  'spam',            -- Scam or spam
  'private_info',    -- Sharing private information
  'other'            -- Something else (details says what)
);

create table public.reports (
  id               uuid primary key default gen_random_uuid(),
  reporter_id      uuid not null references public.profiles (id) on delete cascade,
  reported_user_id uuid not null references public.profiles (id) on delete cascade,
  -- Null for a galaxy (person) report. Kept if the story is deleted, so the
  -- team still sees who was reported and why.
  story_id         uuid references public.stories (id) on delete set null,
  reason           public.report_reason not null,
  details          text check (char_length(details) <= 500),
  created_at       timestamptz not null default now(),
  reviewed_at      timestamptz,
  team_note        text,
  constraint reports_not_yourself check (reporter_id <> reported_user_id)
);

comment on table public.reports is
  'Reports of stories and galaxies. Only the reporter can see their own; the team reviews them in reports_to_review.';

-- For hiding reported stories from the reporter (the stories policy below).
create index reports_reporter_story_idx on public.reports (reporter_id, story_id);
create index reports_reported_user_idx on public.reports (reported_user_id);

-- A story report is always about that story's author. Runs as the reporter,
-- so you can only report a story you can see (and not one you already
-- reported, since that's hidden from you).
create function public.fill_report_author()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.story_id is not null then
    select s.author_id into new.reported_user_id
    from public.stories s
    where s.id = new.story_id;
    if new.reported_user_id is null then
      raise exception 'That story doesn''t exist anymore.';
    end if;
  end if;
  return new;
end;
$$;

create trigger reports_fill_author
  before insert on public.reports
  for each row
  execute function public.fill_report_author();

-- ---------------------------------------------------------------------------
-- Who can see and change what
-- ---------------------------------------------------------------------------
alter table public.reports enable row level security;
revoke all on public.reports from anon, authenticated;

-- Reporters can see their own reports (needed to hide what they reported)
-- but can't change or take them back. The team's columns aren't insertable.
grant select on public.reports to authenticated;
grant insert (reporter_id, reported_user_id, story_id, reason, details) on public.reports to authenticated;

create policy "Users can see their own reports"
  on public.reports for select to authenticated
  using (reporter_id = (select auth.uid()));

create policy "Users can report others as themselves"
  on public.reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid())
    and reported_user_id <> (select auth.uid())
  );

-- Stories you reported are hidden from you. Pictures follow automatically:
-- their policy only shows pictures of stories you can see.
drop policy "Signed-in users can see approved stories, and their own" on public.stories;
create policy "Signed-in users can see approved stories, and their own, except ones they reported"
  on public.stories for select to authenticated
  using (
    (review_status = 'approved' or author_id = (select auth.uid()))
    and not exists (
      select 1 from public.reports r
      where r.story_id = stories.id
        and r.reporter_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- The team's review queue (dashboard only: no app access).
-- ---------------------------------------------------------------------------
create view public.reports_to_review as
  select
    r.id as report_id,
    r.reason,
    r.details,
    case when r.story_id is null then 'galaxy' else 'story' end as kind,
    reported.username as reported_user,
    r.story_id,
    p.question as prompt,
    s.transcript,
    s.review_status as story_review_status,
    reporter.username as reporter,
    -- How many open reports this person has in total, to spot patterns.
    count(*) over (partition by r.reported_user_id) as open_reports_on_user,
    r.created_at
  from public.reports r
  join public.profiles reported on reported.id = r.reported_user_id
  join public.profiles reporter on reporter.id = r.reporter_id
  left join public.stories s on s.id = r.story_id
  left join public.prompts p on p.id = s.prompt_id
  where r.reviewed_at is null
  order by r.created_at;

revoke all on public.reports_to_review from anon, authenticated;

comment on view public.reports_to_review is
  'Reports waiting for a person. Reject a story with stories.review_status, then set reports.reviewed_at.';
