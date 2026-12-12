-- PingUp v2 schema. Run in Supabase SQL editor.
create table profiles(id uuid primary key references auth.users on delete cascade,
  username text unique not null check(username ~ '^[a-z0-9_]{3,20}$'),
  full_name text default '', bio text default '' check(length(bio)<=160), location text default '',
  avatar_url text, cover_url text, created_at timestamptz default now());
create table posts(id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles on delete cascade,
  content text default '' check(length(content)<=2000), image_urls text[] default '{}' check(coalesce(array_length(image_urls,1),0)<=4),
  created_at timestamptz default now(), updated_at timestamptz default now(), check(content<>'' or array_length(image_urls,1)>0));
create table likes(user_id uuid references profiles on delete cascade, post_id uuid references posts on delete cascade, primary key(user_id,post_id));
create table bookmarks(user_id uuid references profiles on delete cascade, post_id uuid references posts on delete cascade, primary key(user_id,post_id));
create table comments(id uuid primary key default gen_random_uuid(), post_id uuid references posts on delete cascade, user_id uuid references profiles on delete cascade,
  content text not null check(length(content) between 1 and 500), created_at timestamptz default now());
create table follows(follower_id uuid references profiles on delete cascade, following_id uuid references profiles on delete cascade,
  primary key(follower_id,following_id), check(follower_id<>following_id));
create table blocks(blocker_id uuid references profiles on delete cascade, blocked_id uuid references profiles on delete cascade, primary key(blocker_id,blocked_id));
create table messages(id uuid primary key default gen_random_uuid(), sender_id uuid references profiles on delete cascade, receiver_id uuid references profiles on delete cascade,
  content text default '' check(length(content)<=2000), image_url text, seen boolean default false, created_at timestamptz default now());
create table notifications(id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete cascade, actor_id uuid references profiles on delete cascade,
  type text not null, post_id uuid references posts on delete cascade, read boolean default false, created_at timestamptz default now());
create table reports(id uuid primary key default gen_random_uuid(), reporter_id uuid references profiles, target_user_id uuid references profiles, post_id uuid references posts,
  reason text check(length(reason)<=500), created_at timestamptz default now());
create table stories(id uuid primary key default gen_random_uuid(), user_id uuid references profiles on delete cascade, type text check(type in('text','image','video')),
  content text check(length(content)<=300), media_url text, bg_color text, created_at timestamptz default now(), expires_at timestamptz default now()+interval '24 hours');
create table story_views(story_id uuid references stories on delete cascade, viewer_id uuid references profiles on delete cascade, primary key(story_id,viewer_id));

-- Auto-create profile on signup
create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,username,full_name) values(new.id,
  coalesce(new.raw_user_meta_data->>'username','user'||substr(new.id::text,1,8)), coalesce(new.raw_user_meta_data->>'full_name',''));
return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- Helper: is there a block in either direction?
create function is_blocked(a uuid,b uuid) returns boolean language sql stable security definer set search_path=public as $$
select exists(select 1 from blocks where (blocker_id=a and blocked_id=b) or (blocker_id=b and blocked_id=a)) $$;

-- Feed: own posts + followed users, with real counts
create function get_feed(p_limit int, p_offset int) returns table(id uuid,user_id uuid,content text,image_urls text[],created_at timestamptz,
  username text,full_name text,like_count bigint,liked boolean,saved boolean) language sql stable as $$
select p.id,p.user_id,p.content,p.image_urls,p.created_at,pr.username,pr.full_name,
 (select count(*) from likes l where l.post_id=p.id),
 exists(select 1 from likes l where l.post_id=p.id and l.user_id=auth.uid()),
 exists(select 1 from bookmarks b where b.post_id=p.id and b.user_id=auth.uid())
from posts p join profiles pr on pr.id=p.user_id
where (p.user_id=auth.uid() or p.user_id in(select following_id from follows where follower_id=auth.uid())) and not is_blocked(auth.uid(),p.user_id)
order by p.created_at desc limit p_limit offset p_offset $$;

-- RLS
do $$ declare t text; begin foreach t in array array['profiles','posts','likes','bookmarks','comments','follows','blocks','messages','notifications','reports','stories','story_views']
loop execute format('alter table %I enable row level security',t); end loop; end $$;
create policy "read profiles" on profiles for select to authenticated using(true);
create policy "edit own profile" on profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy "read posts" on posts for select to authenticated using(not is_blocked(auth.uid(),user_id));
create policy "insert own post" on posts for insert to authenticated with check(user_id=auth.uid());
create policy "edit own post" on posts for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "delete own post" on posts for delete to authenticated using(user_id=auth.uid());
create policy "read likes" on likes for select to authenticated using(true);
create policy "own likes" on likes for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "own bookmarks" on bookmarks for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "read comments" on comments for select to authenticated using(true);
create policy "add comment" on comments for insert to authenticated with check(user_id=auth.uid());
create policy "delete own comment" on comments for delete to authenticated using(user_id=auth.uid());
create policy "read follows" on follows for select to authenticated using(true);
create policy "own follows" on follows for all to authenticated using(follower_id=auth.uid()) with check(follower_id=auth.uid());
create policy "own blocks" on blocks for all to authenticated using(blocker_id=auth.uid()) with check(blocker_id=auth.uid());
create policy "read own messages" on messages for select to authenticated using(auth.uid() in(sender_id,receiver_id));
create policy "send message" on messages for insert to authenticated with check(sender_id=auth.uid() and not is_blocked(sender_id,receiver_id));
create policy "mark seen" on messages for update to authenticated using(receiver_id=auth.uid()) with check(receiver_id=auth.uid());
create policy "own notifications" on notifications for select to authenticated using(user_id=auth.uid());
create policy "mark read" on notifications for update to authenticated using(user_id=auth.uid());
create policy "file report" on reports for insert to authenticated with check(reporter_id=auth.uid());
create policy "read stories" on stories for select to authenticated using(expires_at>now() and not is_blocked(auth.uid(),user_id));
create policy "own stories" on stories for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy "record view" on story_views for insert to authenticated with check(viewer_id=auth.uid());
create policy "see views" on story_views for select to authenticated using(viewer_id=auth.uid() or story_id in(select id from stories where user_id=auth.uid()));

-- Notifications via triggers
create function notify_like() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into notifications(user_id,actor_id,type,post_id) select user_id,new.user_id,'like',new.post_id from posts where id=new.post_id and user_id<>new.user_id; return new; end $$;
create trigger t_like after insert on likes for each row execute function notify_like();
create function notify_follow() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into notifications(user_id,actor_id,type) values(new.following_id,new.follower_id,'follow'); return new; end $$;
create trigger t_follow after insert on follows for each row execute function notify_follow();

-- Storage buckets + policies (files live under <user_id>/...)
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('avatars','avatars',true,1048576,'{image/webp,image/jpeg,image/png}'),('covers','covers',true,2097152,'{image/webp,image/jpeg,image/png}'),
 ('posts','posts',true,1048576,'{image/webp,image/jpeg,image/png}'),('stories','stories',true,5242880,'{image/webp,image/jpeg,image/png,video/mp4}'),
 ('messages','messages',false,1048576,'{image/webp,image/jpeg,image/png}') on conflict do nothing;
create policy "upload own folder" on storage.objects for insert to authenticated with check((storage.foldername(name))[1]=auth.uid()::text);
create policy "delete own files" on storage.objects for delete to authenticated using((storage.foldername(name))[1]=auth.uid()::text);
create policy "read public buckets" on storage.objects for select using(bucket_id in('avatars','covers','posts','stories'));
create policy "read own message files" on storage.objects for select to authenticated using(bucket_id='messages');

-- Realtime + story cleanup (enable pg_cron extension first)
alter publication supabase_realtime add table messages, notifications;
select cron.schedule('purge-stories','*/30 * * * *',$$delete from stories where expires_at<now()$$);

-- v2 additions
drop function if exists get_feed(int, int);
create function get_feed(p_limit int, p_offset int) returns table(
  id uuid, user_id uuid, content text, image_urls text[], created_at timestamptz, updated_at timestamptz,
  username text, full_name text, avatar_url text, like_count bigint, comment_count bigint, liked boolean, saved boolean
) language sql stable as $$
  select p.id, p.user_id, p.content, p.image_urls, p.created_at, p.updated_at, pr.username, pr.full_name, pr.avatar_url,
    (select count(*) from likes l where l.post_id = p.id),
    (select count(*) from comments c where c.post_id = p.id),
    exists(select 1 from likes l where l.post_id = p.id and l.user_id = auth.uid()),
    exists(select 1 from bookmarks b where b.post_id = p.id and b.user_id = auth.uid())
  from posts p join profiles pr on pr.id = p.user_id
  where (p.user_id = auth.uid() or p.user_id in (select following_id from follows where follower_id = auth.uid()))
    and not is_blocked(auth.uid(), p.user_id)
  order by p.created_at desc limit p_limit offset p_offset
$$;

create or replace function get_post(p_id uuid) returns table(
  id uuid, user_id uuid, content text, image_urls text[], created_at timestamptz, updated_at timestamptz,
  username text, full_name text, avatar_url text, like_count bigint, comment_count bigint, liked boolean, saved boolean
) language sql stable as $$
  select p.id, p.user_id, p.content, p.image_urls, p.created_at, p.updated_at, pr.username, pr.full_name, pr.avatar_url,
    (select count(*) from likes l where l.post_id = p.id),
    (select count(*) from comments c where c.post_id = p.id),
    exists(select 1 from likes l where l.post_id = p.id and l.user_id = auth.uid()),
    exists(select 1 from bookmarks b where b.post_id = p.id and b.user_id = auth.uid())
  from posts p join profiles pr on pr.id = p.user_id
  where p.id = p_id and not is_blocked(auth.uid(), p.user_id)
$$;

create or replace function notify_comment() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, actor_id, type, post_id)
  select user_id, new.user_id, 'comment', new.post_id from posts where id = new.post_id and user_id <> new.user_id;
  return new;
end $$;
drop trigger if exists t_comment on comments;
create trigger t_comment after insert on comments for each row execute function notify_comment();

-- v2 additions (Step 5: chat)
create or replace function get_conversations() returns table(
  other_id uuid, username text, full_name text, avatar_url text,
  last_content text, last_image_url text, last_at timestamptz, unread_count bigint
) language sql stable as $$
  with peers as (
    select
      case when sender_id = auth.uid() then receiver_id else sender_id end as peer_id,
      content, image_url, created_at,
      (receiver_id = auth.uid() and not seen) as is_unread
    from messages
    where sender_id = auth.uid() or receiver_id = auth.uid()
  ),
  latest as (
    select distinct on (peer_id) peer_id, content, image_url, created_at
    from peers
    order by peer_id, created_at desc
  ),
  unread as (
    select peer_id, count(*) filter (where is_unread) as cnt
    from peers
    group by peer_id
  )
  select pr.id, pr.username, pr.full_name, pr.avatar_url,
    l.content, l.image_url, l.created_at, coalesce(u.cnt, 0)
  from latest l
  join profiles pr on pr.id = l.peer_id
  left join unread u on u.peer_id = l.peer_id
  order by l.created_at desc
$$;

create or replace function notify_message() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, actor_id, type) values (new.receiver_id, new.sender_id, 'message');
  return new;
end $$;
drop trigger if exists t_message on messages;
create trigger t_message after insert on messages for each row execute function notify_message();

-- v2 additions (Step 7: block)
create or replace function block_user(p_target uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_target = auth.uid() then
    return;
  end if;
  insert into blocks(blocker_id, blocked_id) values (auth.uid(), p_target) on conflict do nothing;
  delete from follows where (follower_id = auth.uid() and following_id = p_target)
    or (follower_id = p_target and following_id = auth.uid());
end $$;

-- v2 additions (Step 8: security)
drop policy if exists "read own message files" on storage.objects;
create policy "read own message files" on storage.objects for select to authenticated using (
  bucket_id = 'messages' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (
      select 1 from messages m
      where m.image_url = name and auth.uid() in (m.sender_id, m.receiver_id)
    )
  )
);

-- v2 additions (Profile posts RPC)
create or replace function get_profile_posts(p_user uuid, p_tab text, p_limit int, p_offset int) returns table(
  id uuid, user_id uuid, content text, image_urls text[], created_at timestamptz, updated_at timestamptz,
  username text, full_name text, avatar_url text, like_count bigint, comment_count bigint, liked boolean, saved boolean
) language sql stable as $$
  select p.id, p.user_id, p.content, p.image_urls, p.created_at, p.updated_at, pr.username, pr.full_name, pr.avatar_url,
    (select count(*) from likes l where l.post_id = p.id),
    (select count(*) from comments c where c.post_id = p.id),
    exists(select 1 from likes l where l.post_id = p.id and l.user_id = auth.uid()),
    exists(select 1 from bookmarks b where b.post_id = p.id and b.user_id = auth.uid())
  from posts p
  join profiles pr on pr.id = p.user_id
  where not is_blocked(auth.uid(), p.user_id)
    and (
      (p_tab = 'posts' and p.user_id = p_user)
      or (p_tab = 'media' and p.user_id = p_user and coalesce(array_length(p.image_urls, 1), 0) > 0)
      or (p_tab = 'likes' and exists(select 1 from likes l where l.post_id = p.id and l.user_id = p_user))
    )
  order by p.created_at desc
  limit p_limit offset p_offset
$$;
grant execute on function get_profile_posts(uuid, text, int, int) to authenticated;
