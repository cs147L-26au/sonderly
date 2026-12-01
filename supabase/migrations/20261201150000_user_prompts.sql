-- Write your own prompt: on the Add tab, people can write their own question
-- instead of using one of ours. It's saved as a normal prompt (so the story
-- page, Notifications, Saved Stories and "Answer this prompt" all work as
-- before), marked with who wrote it.
--
-- - A topic is optional for your own prompt. Without one it's filed under the
--   new 'other' topic.
-- - Anyone can answer someone's prompt ("Answer this prompt" on their story).
-- - The random prompt you get on the Add tab stays ours only: the app asks
--   for prompts where created_by is null.
-- - The app saves your prompt only when you share the story, and removes it
--   again if sharing fails partway.

alter type public.story_theme add value if not exists 'other';

alter table public.prompts
  add column created_by uuid references public.profiles (id) on delete set null;

comment on column public.prompts.created_by is
  'Who wrote this prompt. Null = one of the team''s prompts.';

-- The Add tab's random prompt only looks at the team's active prompts.
drop index if exists public.prompts_theme_active_idx;
create index prompts_theme_active_idx on public.prompts (theme)
  where is_active and created_by is null;

-- Users can add prompts as themselves (question length is already checked:
-- 5 to 200 characters), and remove their own. A prompt a story uses can't be
-- removed (stories.prompt_id has no cascade), so this only ever cleans up
-- after a failed post.
grant insert (theme, question, created_by) on public.prompts to authenticated;
grant delete on public.prompts to authenticated;

create policy "Users can write their own prompts"
  on public.prompts for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "Users can remove their own prompts"
  on public.prompts for delete to authenticated
  using (created_by = (select auth.uid()));
