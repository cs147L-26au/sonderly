-- Onboarding tour: remember when someone finished (or skipped) the guided
-- tour, so it only shows once per account, on any phone.
--
-- Empty (null) means they haven't seen it yet, so the tour opens the next
-- time they land on Your Stories. Existing accounts start empty too, so the
-- team can try the tour once. Users can already update their own profile
-- (see 20261113120000_create_profiles.sql), so no new policy is needed.

alter table public.profiles
  add column onboarded_at timestamptz;

comment on column public.profiles.onboarded_at is
  'When this user finished or skipped the onboarding tour. Null = not seen yet.';
