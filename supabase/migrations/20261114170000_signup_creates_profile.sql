-- Authentication: email + password sign-up with a username.
--
-- 1. When someone signs up, their profile (with the username they chose) is
--    created in the same step as their account, so there's never an account
--    without a username.
-- 2. The sign-up screen can check whether a username is free before the
--    user is signed in.

-- ---------------------------------------------------------------------------
-- 1. Create the profile when a new account is created.
--    The app sends the username along with sign-up:
--      supabase.auth.signUp({ email, password, options: { data: { username } } })
-- ---------------------------------------------------------------------------
create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen_username text := lower(trim(new.raw_user_meta_data ->> 'username'));
begin
  -- Accounts without a username (e.g. old anonymous test users) get no
  -- profile here. If the username is invalid or taken, the profile rules
  -- reject it and sign-up fails, so no account is created.
  if chosen_username is not null and chosen_username <> '' then
    insert into public.profiles (id, username)
    values (new.id, chosen_username);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created_create_profile
  after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

revoke execute on function public.create_profile_for_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. "Is this username free?" for the sign-up screen. Signed-out users can't
--    read profiles, so this answers only yes/no and reveals nothing else.
-- ---------------------------------------------------------------------------
create function public.is_username_available(username text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.profiles p
    where p.username = lower(trim(is_username_available.username))
  );
$$;

revoke execute on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;
