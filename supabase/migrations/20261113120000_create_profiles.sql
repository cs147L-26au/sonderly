-- Chunk 1: Users and usernames
--
-- Public profile for each user. Email and password are NOT stored here:
-- Supabase Auth keeps them (hashed) in auth.users, linked by the same id.
-- Profiles are readable by every signed-in user, so they hold only public info.

create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  username           text not null,
  bio                text,
  galaxy_name        text,
  galaxy_description text,
  created_at         timestamptz not null default now(),

  -- 3–20 characters: lowercase letters, numbers, underscores and periods.
  constraint username_format check (username ~ '^[a-z0-9_.]{3,20}$'),
  constraint bio_length check (char_length(bio) <= 160),
  constraint galaxy_name_length check (char_length(galaxy_name) <= 40),
  constraint galaxy_description_length check (char_length(galaxy_description) <= 200)
);

-- No two users can share a username. (The format rule above already forces
-- lowercase, so "Mai" and "mai" can't both exist.)
create unique index profiles_username_key on public.profiles (username);

comment on table public.profiles is
  'Public user info. Email and password live in auth.users, never here.';

-- Who can see and change profiles (Row Level Security).
-- Anonymous sign-ins count as "authenticated", so these work before real
-- sign-in is added.
alter table public.profiles enable row level security;

create policy "Signed-in users can see profiles"
  on public.profiles for select
  to authenticated
  using (true);

create policy "Users can create their own profile"
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Deleting a profile happens only when the auth user is deleted (cascade).

grant select, insert, update on public.profiles to authenticated;
