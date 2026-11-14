-- Chunk 3: Posting a story (recording and photos)
--
-- 1. Photos are optional, with at most 3 per story.
-- 2. Storage buckets for story recordings and photos.
--
-- File paths start with the uploader's user id, e.g.
--   story-audio:    {user_id}/{random id}.m4a
--   story-pictures: {user_id}/{story_id}/{random id}.jpg
-- so the rules below can check "only the owner uploads or deletes here".

-- ---------------------------------------------------------------------------
-- 1. At most 3 photos per story. Positions are 1, 2 or 3, and no two photos
--    in a story share a position, so a 4th photo can't be added.
-- ---------------------------------------------------------------------------
alter table public.pictures
  drop constraint pictures_position_check,
  add constraint pictures_position_check check (position between 1 and 3);

-- ---------------------------------------------------------------------------
-- 2. Storage buckets. Private: files are only reachable by signed-in users
--    through short-lived links the app requests.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('story-audio', 'story-audio', false, 50 * 1024 * 1024,   -- 50 MB
    array['audio/mp4', 'audio/m4a', 'audio/x-m4a', 'audio/aac', 'audio/mpeg']),
  ('story-pictures', 'story-pictures', false, 10 * 1024 * 1024,  -- 10 MB
    array['image/jpeg', 'image/png', 'image/heic', 'image/webp'])
on conflict (id) do nothing;  -- skip if the bucket already exists

-- Signed-in users can listen to and view story files (stories are visible to
-- everyone signed in).
create policy "Signed-in users can read story files"
  on storage.objects for select to authenticated
  using (bucket_id in ('story-audio', 'story-pictures'));

-- Users can only upload into their own folder.
create policy "Users can upload story files to their own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id in ('story-audio', 'story-pictures')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Users can only delete files in their own folder.
create policy "Users can delete their own story files"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('story-audio', 'story-pictures')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
