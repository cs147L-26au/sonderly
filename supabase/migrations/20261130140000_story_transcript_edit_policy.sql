-- Let authors fix their own story's transcript
--
-- ..._edit_transcripts.sql granted `update (transcript, transcript_segments)`
-- on stories, counting on the "Authors can edit their own stories" policy.
-- But ..._remove_story_notes.sql had dropped that policy (notes were the only
-- thing you could edit then), so every save was silently blocked.
--
-- This brings back an update policy for your own stories. The column grant
-- still limits what can change to the transcript and its timed lines.
--
-- Run this once in the SQL Editor.

drop policy if exists "Authors can fix their own stories' transcripts" on public.stories;

create policy "Authors can fix their own stories' transcripts"
  on public.stories for update to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));
