-- Editing transcripts
--
-- Whisper sometimes mishears. Now you can fix the transcript of your own
-- story, and of your own voice comments and voice replies. If transcription
-- failed, you can type one in yourself.
--
-- - stories: you can update `transcript` and `transcript_segments` (the
--   existing "Authors can edit their own stories" policy already limits this
--   to your own). The app edits a timed transcript line by line, keeping each
--   line's timings, so the lyrics-style highlighting keeps working.
-- - comments: you can update `transcript` on your own voice comments (and
--   nothing else: comments themselves still can't be edited).
--
-- When you save one, `transcript_edited_at` is set and the status becomes
-- 'ready'. The transcribe-story function never overwrites an edited
-- transcript (redeploy it too: supabase functions deploy transcribe-story),
-- and backfill_transcript_segments() skips edited stories.
--
-- Run this once in the SQL Editor.

alter table public.stories  add column transcript_edited_at timestamptz;
alter table public.comments add column transcript_edited_at timestamptz;

grant update (transcript, transcript_segments) on public.stories to authenticated;
grant update (transcript) on public.comments to authenticated;

create policy "Authors can fix the transcripts of their own voice comments"
  on public.comments for update to authenticated
  using (author_id = (select auth.uid()) and kind = 'voice')
  with check (author_id = (select auth.uid()) and kind = 'voice');

-- When someone (not the transcribe function, which has no signed-in user)
-- changes a transcript: tidy it, refuse an empty one, mark it edited and ready.
create function public.mark_transcript_edited()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select auth.uid()) is null or new.transcript is not distinct from old.transcript then
    return new;
  end if;

  new.transcript := nullif(btrim(new.transcript), '');
  if new.transcript is null then
    raise exception 'A transcript can''t be empty.';
  end if;
  if char_length(new.transcript) > 20000 then
    raise exception 'That transcript is too long.';
  end if;

  new.transcript_edited_at := now();
  new.transcript_status := 'ready';
  return new;
end;
$$;

create trigger stories_mark_transcript_edited
  before update of transcript on public.stories
  for each row execute function public.mark_transcript_edited();

create trigger comments_mark_transcript_edited
  before update of transcript on public.comments
  for each row execute function public.mark_transcript_edited();

-- Same as before, but leaves edited stories alone.
create or replace function public.backfill_transcript_segments()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s record;
  n integer := 0;
begin
  for s in
    select id from public.stories
    where transcript_status = 'ready' and transcript_segments is null and transcript_edited_at is null
    order by created_at
  loop
    perform public.request_transcript(s.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;
