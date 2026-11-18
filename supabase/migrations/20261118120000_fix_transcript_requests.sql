-- Transcripts, take 2
--
-- 1. The trigger now sends the secret key in the `apikey` header, which is
--    where the transcribe-story function looks for it. (It used to send it as
--    "Authorization: Bearer", which the function rejects.)
-- 2. The request is split out into request_transcript(story_id), so stories
--    that were never transcribed can be retried by hand:
--      select public.retry_transcripts();
--    That re-requests every story that is still "pending" or "failed".
--
-- The trigger is now the only thing that asks for a transcript; the app no
-- longer calls the function itself.
--
-- Setup (once, in the SQL Editor), if not done already. Use the project's
-- secret key (Project Settings -> API Keys, starts with sb_secret_):
--   select vault.create_secret('https://<project>.supabase.co/functions/v1/transcribe-story', 'transcribe_function_url');
--   select vault.create_secret('sb_secret_...', 'transcribe_function_key');

create function public.request_transcript(story_id uuid)
returns void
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

  -- Not set up yet: the story stays "pending" and can be retried later.
  if function_url is null or function_key is null then
    raise warning 'Transcription is not set up yet; story % stays pending.', story_id;
    return;
  end if;

  perform net.http_post(
    url     := function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', function_key
    ),
    body    := jsonb_build_object('story_id', story_id)
  );
end;
$$;

-- Same trigger as before; it now goes through request_transcript.
create or replace function public.request_story_transcript()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.request_transcript(new.id);
  return new;
end;
$$;

-- Re-requests every story without a transcript. Returns how many it asked for.
create function public.retry_transcripts()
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
    where transcript_status in ('pending', 'failed')
    order by created_at
  loop
    perform public.request_transcript(s.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Only the database (and you, in the SQL Editor) can run these.
revoke execute on function public.request_transcript(uuid) from public, anon, authenticated;
revoke execute on function public.retry_transcripts() from public, anon, authenticated;
