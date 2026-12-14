drop policy if exists "public read media" on storage.objects;
drop policy if exists "read own media" on storage.objects;
create policy "read own media" on storage.objects for select to authenticated
  using (bucket_id in ('posts','avatars','covers','stories')
         and (storage.foldername(name))[1] = auth.uid()::text);
