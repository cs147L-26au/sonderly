-- Remove story notes from the database.
--
-- Notes are a recording aid only: the user writes them before recording and
-- can open them while recording. They stay on the phone, are visible only to
-- the person recording, and are thrown away after the story is posted.

alter table public.stories drop column notes;

-- Notes were the only field authors could edit after posting, so stories
-- can no longer be edited (authors can still delete them).
drop policy "Authors can edit their own stories" on public.stories;
