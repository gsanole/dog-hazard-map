-- Photos: a pin can have one photo, kept in a private bucket under its owner's folder.

-- Where a pin's photo is in storage, once it has uploaded.
alter table public.pins add column if not exists photo_path text;

-- The bucket. Private: nothing in it is reachable without signing in.
-- Photos are shrunk on the phone first, so 5 MB is plenty.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('pin-photos', 'pin-photos', false, 5242880, array['image/jpeg'])
on conflict (id) do nothing;

-- Each user can read and write only files in the folder named after their own id
-- (the phone uploads to <user id>/<pin id>.jpg).
create policy "Users manage their own pin photos"
  on storage.objects
  for all
  to authenticated
  using (
    bucket_id = 'pin-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'pin-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
