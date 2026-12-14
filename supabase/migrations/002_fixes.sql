-- unread count that ignores blocked users
create or replace function get_unread_count() returns bigint
language sql stable as $$
  select count(*) from messages m
  where m.receiver_id = auth.uid() and m.seen = false
    and not is_blocked(auth.uid(), m.sender_id) $$;

-- storage limits (client-side checks can be bypassed)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('posts','posts',true,1048576,array['image/webp']),
  ('avatars','avatars',true,1048576,array['image/webp']),
  ('covers','covers',true,2097152,array['image/webp']),
  ('stories','stories',true,5242880,array['image/webp','video/mp4']),
  ('messages','messages',false,1048576,array['image/webp'])
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- block-aware post reads (also blocks likes/comments, whose policies check that the post is visible)
drop policy if exists "read posts" on posts;
create policy "read posts" on posts for select to authenticated
  using (not is_blocked(auth.uid(), user_id));
