-- Fix: let users switch their reaction in one step.
--
-- "Save or replace my reaction" is an upsert, which needs permission to update
-- every field it sends (story_id, user_id, type), not just `type`.
-- Still safe: the update rule only allows rows where user_id is the current
-- user, and each user can have only one reaction per story.

grant update (story_id, user_id, type) on public.reactions to authenticated;
