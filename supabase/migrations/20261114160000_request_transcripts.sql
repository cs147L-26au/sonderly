-- Chunk 7: Transcripts
--
-- When a story is posted, the database asks the "transcribe-story" Edge
-- Function to transcribe it. The function (written separately, in
-- supabase/functions/) downloads the recording, sends it to a speech-to-text
-- service, and saves `transcript` and `transcript_status` on the story.
--
-- The function's address and key are kept in Supabase Vault, never in this
-- file. Until they're added, stories still post normally and simply stay
-- "pending". To add them later, run (with the real values):
--
--   select vault.create_secret('https://<project>.supabase.co/functions/v1/transcribe-story', 'transcribe_function_url');
--   select vault.create_secret('<secret key>', 'transcribe_function_key');

-- pg_net lets the database make web requests without waiting for them.
create extension if not exists pg_net with schema extensions;

create function public.request_story_transcript()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  function_url text;
  function_key text;
begin
  select decrypted_secret into function_url
    from vault.decrypted_secrets where name = 'transcribe_function_url';
  select decrypted_secret into function_key
    from vault.decrypted_secrets where name = 'transcribe_function_key';

  -- Not set up yet: post the story anyway; it stays "pending".
  if function_url is null or function_key is null then
    raise warning 'Transcription is not set up yet; story % stays pending.', new.id;
    return new;
  end if;

  perform net.http_post(
    url     := function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || function_key
    ),
    body    := jsonb_build_object('story_id', new.id)
  );

  return new;
end;
$$;

create trigger stories_request_transcript
  after insert on public.stories
  for each row execute function public.request_story_transcript();

-- Users don't need to call this function directly.
revoke execute on function public.request_story_transcript() from public, anon, authenticated;

-- Find stories whose transcript never finished (e.g. to retry them).
create index stories_transcript_pending_idx
  on public.stories (created_at)
  where transcript_status = 'pending';
