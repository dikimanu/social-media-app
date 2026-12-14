-- ============================================================================
-- PingUp: complete schema (tables, security, functions, storage, realtime, cron)
-- Safe to re-run. Before the first run: Dashboard -> Database -> Extensions ->
-- enable pg_cron. If you move to another Supabase project, change the project
-- ref inside urls_ok() below.
-- ============================================================================

-- 1. Tables --------------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null check (username ~ '^[a-z0-9_]{3,20}$'),
  full_name text not null default '',
  bio text not null default '',
  location text not null default '',
  avatar_url text,
  cover_url text,
  created_at timestamptz not null default now()
);

create table if not exists posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  content text not null default '',
  image_urls text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists likes (
  user_id uuid not null references profiles(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists bookmarks (
  user_id uuid not null references profiles(id) on delete cascade,
  post_id uuid not null references posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  content text not null check (length(trim(content)) > 0 and length(content) <= 500),
  created_at timestamptz not null default now()
);

create table if not exists follows (
  follower_id uuid not null references profiles(id) on delete cascade,
  following_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table if not exists blocks (
  blocker_id uuid not null references profiles(id) on delete cascade,
  blocked_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references profiles(id) on delete cascade,
  receiver_id uuid not null references profiles(id) on delete cascade,
  content text not null default '',
  image_url text,
  seen boolean not null default false,
  created_at timestamptz not null default now(),
  check (sender_id <> receiver_id)
);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  actor_id uuid references profiles(id) on delete set null,
  type text not null check (type in ('like', 'comment', 'follow', 'message')),
  post_id uuid references posts(id) on delete cascade,
  read boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  type text not null check (type in ('text', 'image', 'video')),
  content text,
  media_url text,
  bg_color text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);

create table if not exists story_views (
  story_id uuid not null references stories(id) on delete cascade,
  viewer_id uuid not null references profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references profiles(id) on delete cascade,
  target_user_id uuid not null references profiles(id) on delete cascade,
  post_id uuid references posts(id) on delete set null,
  reason text not null check (length(trim(reason)) > 0 and length(reason) <= 500),
  created_at timestamptz not null default now()
);

-- 2. Helper and trigger functions ---------------------------------------------
-- Only your own Storage URLs are allowed in image fields (no tracking pixels).
create or replace function urls_ok(urls text[], bucket text) returns boolean
language sql immutable as $$
  select coalesce(bool_and(u like 'https://sszslyxegozrqdhsrsle.supabase.co/storage/v1/object/public/' || bucket || '/%'), true)
  from unnest(urls) u $$;

-- True when a block exists between a and b in either direction (only answers for the caller).
create or replace function is_blocked(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() in (a, b) and exists(
    select 1 from blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)) $$;

-- True when someone blocked me and I have not blocked them (so I can still unblock).
create or replace function hidden_by(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from blocks where blocker_id = uid and blocked_id = auth.uid())
     and not exists(select 1 from blocks where blocker_id = auth.uid() and blocked_id = uid) $$;

create or replace function username_available(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists(select 1 from profiles where username = lower(p)) $$;
grant execute on function username_available(text) to anon, authenticated;

create or replace function force_created_at() returns trigger language plpgsql as $$
begin new.created_at := now(); return new; end $$;
create or replace function touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
create or replace function set_story_expiry() returns trigger language plpgsql as $$
begin new.created_at := now(); new.expires_at := now() + interval '24 hours'; return new; end $$;

create or replace function enforce_rate_limit() returns trigger
language plpgsql security definer set search_path = public as $$
declare cnt int; uid uuid;
begin
  uid := (to_jsonb(new) ->> tg_argv[2])::uuid;
  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - $2::interval',
    tg_table_schema, tg_table_name, tg_argv[2]) into cnt using uid, tg_argv[1];
  if cnt >= tg_argv[0]::int then
    raise exception 'You are doing that too often. Please wait a bit and try again.';
  end if;
  return new;
end $$;

create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id, username, full_name) values (new.id,
    coalesce(nullif(lower(new.raw_user_meta_data->>'username'), ''), 'user' || substr(new.id::text, 1, 8)),
    left(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), 60));
  return new;
end $$;

create or replace function notify_like() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, actor_id, type, post_id)
  select p.user_id, new.user_id, 'like', new.post_id from posts p
  where p.id = new.post_id and p.user_id <> new.user_id
    and not exists (select 1 from notifications n where n.user_id = p.user_id and n.actor_id = new.user_id
                    and n.type = 'like' and n.post_id = new.post_id);
  return new;
end $$;

create or replace function notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, actor_id, type)
  select new.following_id, new.follower_id, 'follow'
  where not exists (select 1 from notifications n where n.user_id = new.following_id
                    and n.actor_id = new.follower_id and n.type = 'follow');
  return new;
end $$;

create or replace function notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications(user_id, actor_id, type, post_id)
  select user_id, new.user_id, 'comment', new.post_id from posts
  where id = new.post_id and user_id <> new.user_id;
  return new;
end $$;

create or replace function block_user(p_target uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or p_target is null or p_target = auth.uid() then return; end if;
  insert into blocks(blocker_id, blocked_id) values (auth.uid(), p_target) on conflict do nothing;
  delete from follows where (follower_id = auth.uid() and following_id = p_target)
                         or (follower_id = p_target and following_id = auth.uid());
end $$;

-- 3. Constraints (re-runnable; "not valid" skips rows that already exist) -------
alter table profiles drop constraint if exists profiles_name_len;
alter table profiles add constraint profiles_name_len check (length(full_name) <= 60) not valid;
alter table profiles drop constraint if exists profiles_loc_len;
alter table profiles add constraint profiles_loc_len check (length(location) <= 60) not valid;
alter table profiles drop constraint if exists profiles_bio_len;
alter table profiles add constraint profiles_bio_len check (length(bio) <= 160) not valid;
alter table profiles drop constraint if exists profiles_avatar_host;
alter table profiles add constraint profiles_avatar_host
  check (avatar_url is null or urls_ok(array[avatar_url], 'avatars')) not valid;
alter table profiles drop constraint if exists profiles_cover_host;
alter table profiles add constraint profiles_cover_host
  check (cover_url is null or urls_ok(array[cover_url], 'covers')) not valid;

alter table posts drop constraint if exists posts_content_len;
alter table posts add constraint posts_content_len check (length(content) <= 2000) not valid;
alter table posts drop constraint if exists posts_max_images;
alter table posts add constraint posts_max_images check (coalesce(array_length(image_urls, 1), 0) <= 4) not valid;
alter table posts drop constraint if exists posts_not_empty;
alter table posts add constraint posts_not_empty
  check (content <> '' or coalesce(array_length(image_urls, 1), 0) > 0) not valid;
alter table posts drop constraint if exists posts_image_urls_host;
alter table posts add constraint posts_image_urls_host check (urls_ok(image_urls, 'posts')) not valid;

alter table messages drop constraint if exists messages_not_empty;
alter table messages add constraint messages_not_empty
  check (coalesce(content, '') <> '' or image_url is not null) not valid;
alter table messages drop constraint if exists messages_content_len;
alter table messages add constraint messages_content_len check (length(content) <= 2000) not valid;

alter table stories drop constraint if exists stories_content_len;
alter table stories add constraint stories_content_len check (content is null or length(content) <= 300) not valid;
alter table stories drop constraint if exists stories_media_host;
alter table stories add constraint stories_media_host
  check (media_url is null or urls_ok(array[media_url], 'stories')) not valid;

-- 4. Row Level Security ---------------------------------------------------------
alter table profiles enable row level security;
alter table posts enable row level security;
alter table likes enable row level security;
alter table bookmarks enable row level security;
alter table comments enable row level security;
alter table follows enable row level security;
alter table blocks enable row level security;
alter table messages enable row level security;
alter table notifications enable row level security;
alter table stories enable row level security;
alter table story_views enable row level security;
alter table reports enable row level security;

-- profiles
drop policy if exists "read profiles" on profiles;
drop policy if exists "update own profile" on profiles;
drop policy if exists "edit own profile" on profiles;
create policy "read profiles" on profiles for select to authenticated using (not hidden_by(id));
create policy "update own profile" on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- posts
drop policy if exists "read posts" on posts;
drop policy if exists "insert own posts" on posts;
drop policy if exists "update own posts" on posts;
drop policy if exists "delete own posts" on posts;
drop policy if exists "insert own post" on posts;
drop policy if exists "edit own post" on posts;
drop policy if exists "delete own post" on posts;
create policy "read posts" on posts for select to authenticated using (not is_blocked(auth.uid(), user_id));
create policy "insert own posts" on posts for insert to authenticated with check (user_id = auth.uid());
create policy "update own posts" on posts for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "delete own posts" on posts for delete to authenticated using (user_id = auth.uid());

-- likes
drop policy if exists "read likes" on likes;
drop policy if exists "like" on likes;
drop policy if exists "unlike" on likes;
drop policy if exists "own likes" on likes;
create policy "read likes" on likes for select to authenticated
  using (exists (select 1 from posts p where p.id = post_id));
create policy "like" on likes for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id));
create policy "unlike" on likes for delete to authenticated using (user_id = auth.uid());

-- bookmarks
drop policy if exists "read bookmarks" on bookmarks;
drop policy if exists "insert bookmarks" on bookmarks;
drop policy if exists "delete bookmarks" on bookmarks;
drop policy if exists "own bookmarks" on bookmarks;
create policy "read bookmarks" on bookmarks for select to authenticated using (user_id = auth.uid());
create policy "insert bookmarks" on bookmarks for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id));
create policy "delete bookmarks" on bookmarks for delete to authenticated using (user_id = auth.uid());

-- comments
drop policy if exists "read comments" on comments;
drop policy if exists "add comment" on comments;
drop policy if exists "delete own comment" on comments;
drop policy if exists "delete own comments" on comments;
create policy "read comments" on comments for select to authenticated
  using (exists (select 1 from posts p where p.id = post_id));
create policy "add comment" on comments for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from posts p where p.id = post_id));
create policy "delete own comment" on comments for delete to authenticated using (user_id = auth.uid());

-- follows
drop policy if exists "read follows" on follows;
drop policy if exists "follow" on follows;
drop policy if exists "unfollow" on follows;
drop policy if exists "own follows" on follows;
create policy "read follows" on follows for select to authenticated using (true);
create policy "follow" on follows for insert to authenticated
  with check (follower_id = auth.uid() and not is_blocked(follower_id, following_id));
create policy "unfollow" on follows for delete to authenticated using (follower_id = auth.uid());

-- blocks (rows are created by block_user())
drop policy if exists "read own blocks" on blocks;
drop policy if exists "delete own blocks" on blocks;
drop policy if exists "own blocks" on blocks;
create policy "read own blocks" on blocks for select to authenticated using (blocker_id = auth.uid());
create policy "delete own blocks" on blocks for delete to authenticated using (blocker_id = auth.uid());

-- messages
drop policy if exists "read own messages" on messages;
drop policy if exists "send message" on messages;
drop policy if exists "mark seen" on messages;
drop policy if exists "mark received seen" on messages;
create policy "read own messages" on messages for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());
create policy "send message" on messages for insert to authenticated with check (
  sender_id = auth.uid() and receiver_id <> sender_id and not is_blocked(sender_id, receiver_id)
  and (image_url is null or image_url like auth.uid()::text || '/%'));
create policy "mark seen" on messages for update to authenticated
  using (receiver_id = auth.uid()) with check (receiver_id = auth.uid());

-- notifications (rows are created by triggers)
drop policy if exists "own notifications" on notifications;
drop policy if exists "read own notifications" on notifications;
drop policy if exists "mark read" on notifications;
drop policy if exists "mark own notifications read" on notifications;
create policy "own notifications" on notifications for select to authenticated using (user_id = auth.uid());
create policy "mark read" on notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- stories
drop policy if exists "read stories" on stories;
drop policy if exists "insert own stories" on stories;
drop policy if exists "delete own stories" on stories;
drop policy if exists "own stories" on stories;
create policy "read stories" on stories for select to authenticated using (
  expires_at > now() and not is_blocked(auth.uid(), user_id)
  and (user_id = auth.uid()
       or exists (select 1 from follows f where f.follower_id = auth.uid() and f.following_id = user_id)));
create policy "insert own stories" on stories for insert to authenticated with check (user_id = auth.uid());
create policy "delete own stories" on stories for delete to authenticated using (user_id = auth.uid());

-- story views
drop policy if exists "record view" on story_views;
drop policy if exists "insert story views" on story_views;
drop policy if exists "see views" on story_views;
drop policy if exists "read story views" on story_views;
create policy "record view" on story_views for insert to authenticated
  with check (viewer_id = auth.uid() and exists (select 1 from stories s where s.id = story_id));
create policy "see views" on story_views for select to authenticated using (
  viewer_id = auth.uid() or story_id in (select id from stories where user_id = auth.uid()));

-- reports
drop policy if exists "insert reports" on reports;
drop policy if exists "file report" on reports;
create policy "insert reports" on reports for insert to authenticated with check (reporter_id = auth.uid());

-- 5. Column permissions (users may only change the columns the app edits) -------
revoke update on profiles from authenticated;
grant update (username, full_name, bio, location, avatar_url, cover_url) on profiles to authenticated;
revoke update on posts from authenticated;
grant update (content, updated_at) on posts to authenticated;
revoke update on messages from authenticated;
grant update (seen) on messages to authenticated;
revoke update on notifications from authenticated;
grant update (read) on notifications to authenticated;
revoke update on stories from authenticated;

-- 6. Triggers -------------------------------------------------------------------
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

drop trigger if exists t_ts_posts on posts;
create trigger t_ts_posts before insert on posts for each row execute function force_created_at();
drop trigger if exists t_ts_comments on comments;
create trigger t_ts_comments before insert on comments for each row execute function force_created_at();
drop trigger if exists t_ts_messages on messages;
create trigger t_ts_messages before insert on messages for each row execute function force_created_at();
drop trigger if exists t_touch_posts on posts;
create trigger t_touch_posts before update on posts for each row execute function touch_updated_at();
drop trigger if exists t_story_expiry on stories;
create trigger t_story_expiry before insert on stories for each row execute function set_story_expiry();

drop trigger if exists t_rl on posts;
create trigger t_rl before insert on posts for each row execute function enforce_rate_limit('30', '1 hour', 'user_id');
drop trigger if exists t_rl on comments;
create trigger t_rl before insert on comments for each row execute function enforce_rate_limit('60', '1 hour', 'user_id');
drop trigger if exists t_rl on messages;
create trigger t_rl before insert on messages for each row execute function enforce_rate_limit('60', '1 minute', 'sender_id');
drop trigger if exists t_rl on reports;
create trigger t_rl before insert on reports for each row execute function enforce_rate_limit('10', '1 hour', 'reporter_id');
drop trigger if exists t_rl on stories;
create trigger t_rl before insert on stories for each row execute function enforce_rate_limit('20', '1 day', 'user_id');

-- Notifications: likes, follows and comments only (messages have their own inbox).
drop trigger if exists t_like on likes;
drop trigger if exists t_notify_like on likes;
create trigger t_notify_like after insert on likes for each row execute function notify_like();
drop trigger if exists t_follow on follows;
drop trigger if exists t_notify_follow on follows;
create trigger t_notify_follow after insert on follows for each row execute function notify_follow();
drop trigger if exists t_comment on comments;
drop trigger if exists t_notify_comment on comments;
create trigger t_notify_comment after insert on comments for each row execute function notify_comment();
drop trigger if exists t_message on messages;
drop trigger if exists t_notify_message on messages;
drop function if exists notify_message();

-- 7. Read functions used by the app ---------------------------------------------
create or replace function get_feed(p_limit int, p_offset int) returns table(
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
  order by p.created_at desc limit p_limit offset p_offset $$;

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
  where p.id = p_id and not is_blocked(auth.uid(), p.user_id) $$;

create or replace function get_profile_posts(p_user uuid, p_tab text, p_limit int, p_offset int) returns table(
  id uuid, user_id uuid, content text, image_urls text[], created_at timestamptz, updated_at timestamptz,
  username text, full_name text, avatar_url text, like_count bigint, comment_count bigint, liked boolean, saved boolean
) language sql stable as $$
  select p.id, p.user_id, p.content, p.image_urls, p.created_at, p.updated_at, pr.username, pr.full_name, pr.avatar_url,
    (select count(*) from likes l where l.post_id = p.id),
    (select count(*) from comments c where c.post_id = p.id),
    exists(select 1 from likes l where l.post_id = p.id and l.user_id = auth.uid()),
    exists(select 1 from bookmarks b where b.post_id = p.id and b.user_id = auth.uid())
  from posts p join profiles pr on pr.id = p.user_id
  where not is_blocked(auth.uid(), p.user_id)
    and ((p_tab = 'posts' and p.user_id = p_user)
      or (p_tab = 'media' and p.user_id = p_user and coalesce(array_length(p.image_urls, 1), 0) > 0)
      or (p_tab = 'likes' and exists (select 1 from likes l where l.post_id = p.id and l.user_id = p_user)))
  order by p.created_at desc limit p_limit offset p_offset $$;

create or replace function get_saved_posts(p_limit int, p_offset int) returns table(
  id uuid, user_id uuid, content text, image_urls text[], created_at timestamptz, updated_at timestamptz,
  username text, full_name text, avatar_url text, like_count bigint, comment_count bigint, liked boolean, saved boolean
) language sql stable as $$
  select p.id, p.user_id, p.content, p.image_urls, p.created_at, p.updated_at, pr.username, pr.full_name, pr.avatar_url,
    (select count(*) from likes l where l.post_id = p.id),
    (select count(*) from comments c where c.post_id = p.id),
    exists(select 1 from likes l where l.post_id = p.id and l.user_id = auth.uid()),
    true
  from bookmarks b join posts p on p.id = b.post_id join profiles pr on pr.id = p.user_id
  where b.user_id = auth.uid() and not is_blocked(auth.uid(), p.user_id)
  order by b.created_at desc limit p_limit offset p_offset $$;

create or replace function get_story_feed() returns table(
  id uuid, user_id uuid, type text, content text, media_url text, bg_color text,
  created_at timestamptz, expires_at timestamptz, username text, full_name text, avatar_url text
) language sql stable as $$
  select s.id, s.user_id, s.type, s.content, s.media_url, s.bg_color, s.created_at, s.expires_at,
         pr.username, pr.full_name, pr.avatar_url
  from stories s join profiles pr on pr.id = s.user_id
  where s.expires_at > now()
    and (s.user_id = auth.uid() or s.user_id in (select following_id from follows where follower_id = auth.uid()))
    and not is_blocked(auth.uid(), s.user_id)
  order by s.created_at asc $$;

create or replace function get_conversations() returns table(
  other_id uuid, username text, full_name text, avatar_url text,
  last_content text, last_image_url text, last_at timestamptz, unread_count bigint
) language sql stable as $$
  with peers as (
    select distinct case when sender_id = auth.uid() then receiver_id else sender_id end as other_id
    from messages
    where auth.uid() in (sender_id, receiver_id)
  )
  select pe.other_id, pr.username, pr.full_name, pr.avatar_url,
    last_m.content, last_m.image_url, last_m.created_at,
    (select count(*) from messages m where m.sender_id = pe.other_id and m.receiver_id = auth.uid() and m.seen = false)
  from peers pe
  join profiles pr on pr.id = pe.other_id
  cross join lateral (
    select m.content, m.image_url, m.created_at
    from messages m
    where (m.sender_id = auth.uid() and m.receiver_id = pe.other_id)
       or (m.sender_id = pe.other_id and m.receiver_id = auth.uid())
    order by m.created_at desc limit 1
  ) last_m
  where not is_blocked(auth.uid(), pe.other_id)
  order by last_m.created_at desc $$;

create or replace function get_unread_count() returns bigint
language sql stable as $$
  select count(*) from messages m
  where m.receiver_id = auth.uid() and m.seen = false
    and not is_blocked(auth.uid(), m.sender_id) $$;

-- 8. Indexes --------------------------------------------------------------------
alter table messages replica identity full;
create index if not exists idx_posts_user_created on posts(user_id, created_at desc);
create index if not exists idx_likes_post on likes(post_id);
create index if not exists idx_bookmarks_post on bookmarks(post_id);
create index if not exists idx_bookmarks_user_created on bookmarks(user_id, created_at desc);
create index if not exists idx_comments_post_created on comments(post_id, created_at);
create index if not exists idx_follows_following on follows(following_id);
create index if not exists idx_blocks_blocked on blocks(blocked_id);
create index if not exists idx_messages_pair on messages(sender_id, receiver_id, created_at desc);
create index if not exists idx_messages_receiver on messages(receiver_id, seen, created_at desc);
create index if not exists idx_notifications_user on notifications(user_id, created_at desc);
create index if not exists idx_stories_user_exp on stories(user_id, expires_at);
create index if not exists idx_story_views_viewer on story_views(viewer_id);

-- 9. Storage buckets and policies (files live under <user_id>/...) --------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars',  'avatars',  true,  1048576, '{image/webp,image/jpeg,image/png}'),
  ('covers',   'covers',   true,  2097152, '{image/webp,image/jpeg,image/png}'),
  ('posts',    'posts',    true,  1048576, '{image/webp,image/jpeg,image/png}'),
  ('stories',  'stories',  true,  5242880, '{image/webp,image/jpeg,image/png,video/mp4}'),
  ('messages', 'messages', false, 1048576, '{image/webp,image/jpeg,image/png}')
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "upload own folder" on storage.objects;
create policy "upload own folder" on storage.objects for insert to authenticated
  with check ((storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "delete own files" on storage.objects;
create policy "delete own files" on storage.objects for delete to authenticated
  using ((storage.foldername(name))[1] = auth.uid()::text);
-- Public URLs work without any policy; this only lets people list or download their own files through the API.
drop policy if exists "read public buckets" on storage.objects;
drop policy if exists "public read media" on storage.objects;
drop policy if exists "read own media" on storage.objects;
create policy "read own media" on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'covers', 'posts', 'stories') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "read message images" on storage.objects;
drop policy if exists "read own message files" on storage.objects;
create policy "read own message files" on storage.objects for select to authenticated using (
  bucket_id = 'messages' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from messages m where m.image_url = name and auth.uid() in (m.sender_id, m.receiver_id))));

-- 10. Realtime and scheduled cleanup ---------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table notifications; exception when duplicate_object then null; end;
end $$;

-- Deletes expired story rows every 30 minutes. Their files stay in Storage:
-- remove old ones by hand now and then, or add an Edge Function later.
select cron.schedule('purge-stories', '*/30 * * * *', $$delete from stories where expires_at < now()$$);