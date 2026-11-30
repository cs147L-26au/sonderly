-- Transcripts for voice comments
--
-- Voice comments (and voice replies) now get a transcript, the same way
-- stories do: a trigger asks the transcribe-story function for one, which
-- sends the recording to Groq Whisper and saves the text on the comment. The
-- reply screen's Transcript button shows it when you reply to a comment.
--
-- It reuses the stories' setup: the same function (it now takes a
-- comment_id as well as a story_id) and the same Vault secrets
-- (transcribe_function_url, transcribe_function_key). Nothing new to set up.
--
-- ORDER MATTERS: deploy the updated function first
--   supabase functions deploy transcribe-story
-- then run this file. The end of it asks for transcripts of the voice
-- comments that already exist; the old function would ignore those requests.
-- To ask again later (e.g. for ones that failed), in the SQL Editor:
--   select public.retry_comment_transcripts();
--
-- Signed-in users can already read every column of `comments` and can only
-- insert the columns they're granted, so they can't write these two.

alter table public.comments
  add column transcript        text,
  -- Voice comments only: 'pending' until transcribed. Empty for written ones.
  add column transcript_status public.transcript_status;

update public.comments set transcript_status = 'pending' where kind = 'voice';

-- New voice comments start out pending.
create function public.set_comment_transcript_pending()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.transcript := null;
  new.transcript_status := case when new.kind = 'voice' then 'pending'::public.transcript_status end;
  return new;
end;
$$;

create trigger comments_set_transcript_pending
  before insert on public.comments
  for each row execute function public.set_comment_transcript_pending();

-- Asks the function to transcribe one voice comment. Same as
-- request_transcript(story_id), with comment_id in the body.
create function public.request_comment_transcript(comment_id uuid)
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

  -- Not set up yet: the comment stays "pending" and can be retried later.
  if function_url is null or function_key is null then
    raise warning 'Transcription is not set up yet; comment % stays pending.', comment_id;
    return;
  end if;

  perform net.http_post(
    url     := function_url,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', function_key
    ),
    body    := jsonb_build_object('comment_id', comment_id)
  );
end;
$$;

create function public.request_new_comment_transcript()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'voice' then
    perform public.request_comment_transcript(new.id);
  end if;
  return new;
end;
$$;

create trigger comments_request_transcript
  after insert on public.comments
  for each row execute function public.request_new_comment_transcript();

-- Re-requests every voice comment without a transcript. Returns how many it asked for.
create function public.retry_comment_transcripts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  c record;
  n integer := 0;
begin
  for c in
    select id from public.comments
    where kind = 'voice' and transcript_status in ('pending', 'failed')
    order by created_at
  loop
    perform public.request_comment_transcript(c.id);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- Only the database (and you, in the SQL Editor) can run these.
revoke execute on function public.request_comment_transcript(uuid) from public, anon, authenticated;
revoke execute on function public.retry_comment_transcripts() from public, anon, authenticated;

-- Transcribe the voice comments that are already there.
select public.retry_comment_transcripts();
