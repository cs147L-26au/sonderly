-- Timed transcripts
--
-- The story page shows the transcript like song lyrics: one line per spoken
-- phrase, with the line being said highlighted as the story plays. For that,
-- the transcribe-story function now also saves Whisper's segments: when each
-- phrase starts and ends, in seconds from the start of the recording:
--
--   [{ "start": 0.0, "end": 4.2, "text": "My grandmother used to..." }, ...]
--
-- `transcript` (the plain text) stays as it is. Stories transcribed before
-- this have no segments and still show as plain text until they're
-- re-transcribed. To do that (once, in the SQL Editor), after deploying the
-- updated function:
--
--   select public.backfill_transcript_segments();
--
-- Signed-in users can already read every column of `stories`, and can't write
-- this one (only the function can), so no new grants are needed.

alter table public.stories
  add column transcript_segments jsonb
    check (transcript_segments is null or jsonb_typeof(transcript_segments) = 'array');

-- Re-requests every finished story that has no segments yet. The function
-- transcribes them again (it only skips stories that already have segments).
-- Returns how many it asked for.
create function public.backfill_transcript_segments()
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
    where transcript_status = 'ready' and transcript_segments is null
    order by created_at
  loop
    perform public.request_transcript(s.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Only the database (and you, in the SQL Editor) can run it.
revoke execute on function public.backfill_transcript_segments() from public, anon, authenticated;
