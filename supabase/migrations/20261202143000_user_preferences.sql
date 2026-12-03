-- Private settings for each user.
--
-- These are deliberately separate from public.profiles because preferences
-- such as understood languages and transcript language are private account
-- settings, not information other users need to see.

create table public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,

  -- BCP 47 language tags selected by the user, e.g. 'en', 'es', 'fr'.
  -- Empty means the user has not chosen any languages yet.
  languages_understood text[] not null default '{}',

  -- One BCP 47 language tag, e.g. 'en'. Null means no preference has been set.
  preferred_transcript_language text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint languages_understood_no_empty_values
    check (array_position(languages_understood, '') is null),

  constraint preferred_transcript_language_not_empty
    check (
      preferred_transcript_language is null
      or char_length(trim(preferred_transcript_language)) > 0
    )
);

comment on table public.user_preferences is
  'Private per-user app preferences. Each user can access only their own row.';

comment on column public.user_preferences.languages_understood is
  'BCP 47 language tags the user understands, such as en, es or fr.';

comment on column public.user_preferences.preferred_transcript_language is
  'Preferred BCP 47 language tag for translated transcripts. Null = not set.';


-- Private by default.
alter table public.user_preferences enable row level security;


-- A user can read only their own preferences.
create policy "Users can read their own preferences"
  on public.user_preferences
  for select
  to authenticated
  using (user_id = (select auth.uid()));


-- A user can create only their own preferences.
create policy "Users can create their own preferences"
  on public.user_preferences
  for insert
  to authenticated
  with check (user_id = (select auth.uid()));


-- A user can change only their own preferences.
create policy "Users can update their own preferences"
  on public.user_preferences
  for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));


grant select, insert, update on public.user_preferences to authenticated;

-- Keep updated_at accurate automatically whenever preferences change.
create or replace function public.set_user_preferences_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger user_preferences_set_updated_at
before update on public.user_preferences
for each row
execute function public.set_user_preferences_updated_at();