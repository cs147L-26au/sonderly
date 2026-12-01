-- Hide people who've been reported by 3 different people.
--
-- Once 3 different people have reported someone (their stories, their galaxy
-- or a mix), everything they post is hidden from everyone else: their galaxy
-- and stories, their comments and replies, their hearts and the
-- notifications they'd cause. Nothing changes for them: they can still sign
-- in, post, comment and see all of it, so it feels normal.
--
-- - It counts people, not reports: one person reporting someone 3 times
--   isn't enough, so a single grudge can't hide anyone. Change HIDE_AFTER in
--   refresh_hidden_user() to change the number.
-- - It's immediate: the 3rd report hides them on everyone's next load.
-- - The team account (@sonderly) is never hidden.
-- - Nothing is deleted. Unhiding brings everything back as it was.
--
-- The team, in the dashboard:
-- - See who's hidden: open the hidden_users_to_review view.
-- - Unhide someone (the reports were unfair): set dismissed = true on their
--   reports in the reports table. They're unhidden as soon as fewer than 3
--   people's reports are left.
--
-- hidden_users can't be read from the app, so nobody can look up who's
-- hidden, including the hidden person.

-- ---------------------------------------------------------------------------
-- Reports the team decided were unfair stop counting.
-- ---------------------------------------------------------------------------
alter table public.reports
  add column dismissed boolean not null default false;

comment on column public.reports.dismissed is
  'Set by the team when a report was unfair. Dismissed reports don''t count toward hiding someone.';

-- ---------------------------------------------------------------------------
-- Who's hidden. Kept up to date by the trigger below.
-- ---------------------------------------------------------------------------
create table public.hidden_users (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  reporter_count integer not null,
  hidden_at      timestamptz not null default now()
);

comment on table public.hidden_users is
  'People hidden from everyone else after being reported by 3 different people. Maintained automatically from reports.';

alter table public.hidden_users enable row level security;
revoke all on public.hidden_users from anon, authenticated;
-- No policies: only the team (dashboard) and the functions below can read it.

-- Recounts one person's reports and hides or unhides them.
create function public.refresh_hidden_user(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  hide_after constant integer := 3;  -- HIDE_AFTER
  reporters  integer;
begin
  if target is null then
    return;
  end if;

  -- The team account is never hidden.
  if exists (select 1 from public.profiles where id = target and username = 'sonderly') then
    delete from public.hidden_users where user_id = target;
    return;
  end if;

  select count(distinct r.reporter_id) into reporters
  from public.reports r
  where r.reported_user_id = target and not r.dismissed;

  if reporters >= hide_after then
    insert into public.hidden_users (user_id, reporter_count)
    values (target, reporters)
    on conflict (user_id) do update set reporter_count = excluded.reporter_count;
  else
    delete from public.hidden_users where user_id = target;
  end if;
end;
$$;

revoke all on function public.refresh_hidden_user(uuid) from public, anon, authenticated;

create function public.refresh_hidden_user_from_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('UPDATE', 'DELETE') then
    perform public.refresh_hidden_user(old.reported_user_id);
  end if;
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.refresh_hidden_user(new.reported_user_id);
  end if;
  return null;
end;
$$;

revoke all on function public.refresh_hidden_user_from_report() from public, anon, authenticated;

create trigger reports_refresh_hidden_user
  after insert or update of dismissed, reported_user_id or delete on public.reports
  for each row
  execute function public.refresh_hidden_user_from_report();

-- Whether the signed-in user can see what this person posts: always for
-- yourself, otherwise only if they aren't hidden. Used by the policies below.
create function public.can_see_user(person uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select person = (select auth.uid())
    or not exists (select 1 from public.hidden_users h where h.user_id = person);
$$;

revoke all on function public.can_see_user(uuid) from public, anon;
grant execute on function public.can_see_user(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Hide what they post from everyone else.
-- ---------------------------------------------------------------------------

-- Their profile, so their galaxy doesn't open even from an old link.
drop policy "Signed-in users can see profiles" on public.profiles;
create policy "Signed-in users can see profiles, except hidden people's"
  on public.profiles for select to authenticated
  using (public.can_see_user(id));

-- Their stories. Explore leaves out anyone with no stories it can see, so
-- this takes their galaxy off Explore. Pictures follow automatically (their
-- policy only shows pictures of stories you can see).
drop policy "Signed-in users can see approved stories, and their own, except ones they reported" on public.stories;
create policy "Signed-in users can see approved stories, and their own, except reported or hidden ones"
  on public.stories for select to authenticated
  using (
    (review_status = 'approved' or author_id = (select auth.uid()))
    and public.can_see_user(author_id)
    and not exists (
      select 1 from public.reports r
      where r.story_id = stories.id
        and r.reporter_id = (select auth.uid())
    )
  );

-- Their comments and replies, on anyone's story.
drop policy "Signed-in users can see comments" on public.comments;
create policy "Signed-in users can see comments, except hidden people's"
  on public.comments for select to authenticated
  using (public.can_see_user(author_id));

-- Notifications they'd cause (their comments and replies on your stories).
drop policy "Users can see their own notifications" on public.notifications;
create policy "Users can see their own notifications, except from hidden people"
  on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()) and public.can_see_user(actor_id));

-- Their hearts don't count on other people's stories (story_reaction_counts
-- follows this, since it's security_invoker).
drop policy "Signed-in users can see reactions" on public.reactions;
create policy "Signed-in users can see reactions, except hidden people's"
  on public.reactions for select to authenticated
  using (public.can_see_user(user_id));

-- ---------------------------------------------------------------------------
-- The team's views (dashboard only).
-- ---------------------------------------------------------------------------
create view public.hidden_users_to_review as
  select
    p.username,
    h.reporter_count,
    h.hidden_at,
    (select count(*) from public.stories s where s.author_id = h.user_id) as stories,
    (select count(*) from public.comments c where c.author_id = h.user_id) as comments,
    h.user_id
  from public.hidden_users h
  join public.profiles p on p.id = h.user_id
  order by h.hidden_at desc;

revoke all on public.hidden_users_to_review from anon, authenticated;

comment on view public.hidden_users_to_review is
  'People hidden after 3 people reported them. To unhide, set reports.dismissed = true on unfair reports.';

-- Reports waiting for a person: now skips dismissed ones and says whether
-- the reported person is hidden.
drop view public.reports_to_review;
create view public.reports_to_review as
  select
    r.id as report_id,
    r.reason,
    r.details,
    case when r.story_id is null then 'galaxy' else 'story' end as kind,
    reported.username as reported_user,
    exists (select 1 from public.hidden_users h where h.user_id = r.reported_user_id) as reported_user_hidden,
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
  where r.reviewed_at is null and not r.dismissed
  order by r.created_at;

revoke all on public.reports_to_review from anon, authenticated;

comment on view public.reports_to_review is
  'Reports waiting for a person. Reject a story with stories.review_status, dismiss an unfair report with reports.dismissed, then set reports.reviewed_at.';

-- ---------------------------------------------------------------------------
-- Anyone already reported by 3 people is hidden now.
-- ---------------------------------------------------------------------------
select public.refresh_hidden_user(reported_user_id)
from (select distinct reported_user_id from public.reports) t;
