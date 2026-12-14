-- 1a. UPDATE policies (seen/read updates currently match 0 rows)
drop policy if exists "mark received seen" on messages;
create policy "mark received seen" on messages for update to authenticated
  using (receiver_id = auth.uid()) with check (receiver_id = auth.uid());

drop policy if exists "mark own notifications read" on notifications;
create policy "mark own notifications read" on notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 1b. Comment notifications
create or replace function notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, actor_id, type, post_id)
  select p.user_id, new.user_id, 'comment', new.post_id
  from posts p where p.id = new.post_id and p.user_id <> new.user_id;
  return new;
end $$;
drop trigger if exists t_notify_comment on comments;
create trigger t_notify_comment after insert on comments
  for each row execute function notify_comment();

-- 1c. Storage buckets + policies
insert into storage.buckets (id, name, public) values
  ('posts','posts',true),('avatars','avatars',true),('covers','covers',true),
  ('stories','stories',true),('messages','messages',false)
on conflict (id) do nothing;

drop policy if exists "upload own folder" on storage.objects;
create policy "upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id in ('posts','avatars','covers','stories','messages')
              and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "delete own files" on storage.objects;
create policy "delete own files" on storage.objects for delete to authenticated
  using (bucket_id in ('posts','avatars','covers','stories','messages')
         and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "read message images" on storage.objects;
create policy "read message images" on storage.objects for select to authenticated
  using (bucket_id = 'messages' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from messages m where m.image_url = name and m.receiver_id = auth.uid())));

drop policy if exists "public read media" on storage.objects;
create policy "public read media" on storage.objects for select to public
  using (bucket_id in ('posts','avatars','covers','stories'));

-- 1d. Server-side length limits
alter table posts drop constraint if exists posts_content_len;
alter table posts add constraint posts_content_len check (length(content) <= 2000) not valid;
alter table messages drop constraint if exists messages_content_len;
alter table messages add constraint messages_content_len check (length(content) <= 2000) not valid;
alter table profiles drop constraint if exists profiles_bio_len;
alter table profiles add constraint profiles_bio_len check (length(bio) <= 160) not valid;
