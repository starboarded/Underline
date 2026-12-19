-- Games database: players and each player's best score per game and level.
--
-- Run this once in the Supabase SQL editor (SQL Editor > New query > paste > Run).
-- It is safe to run again after edits: every statement replaces what it creates.
--
-- players       one row per signed-in person; the username is what leaderboards show.
-- scores        one row per player, game and level, holding that player's best.
-- leaderboard   scores with usernames, rank and player count, per game and level.
-- player_stats  time played and riders delivered per player and game, and when they last played.
-- guest_stats   the same, added together for everyone playing while signed out ("General users").
-- admins        accounts that may see everyone's stats.
-- editors       accounts an admin lets use the city editor (admins always can).
-- levels        cities made in the city editor: drafts, cities in review and the published ones the game loads.
-- saves         each player's game in progress, so it carries over to their other devices.
--
-- Anyone can read usernames and scores. Signed-in people can only write their own rows.
-- A score only ever goes up: a lower score sent later changes nothing.
-- Stats only grow, through add_play() and add_guest_play(), and only their owner and admins can read them.
-- Editors change only their own drafts; submitting, publishing and the rest go through functions.
-- A saved game is private to its player and changes only through put_save().

create table if not exists public.players (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[A-Za-z0-9_-]{3,20}$')
);
-- Usernames are unique regardless of case: "Alex" blocks "alex".
create unique index if not exists players_username_key on public.players (lower(username));

create table if not exists public.scores (
  player_id uuid not null references public.players (id) on delete cascade,
  game text not null,
  level text not null,
  score integer not null,
  meta jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (player_id, game, level),
  constraint game_format check (game ~ '^[a-z0-9-]{1,32}$'),
  constraint level_format check (level ~ '^[a-z0-9-]{1,32}$'),
  constraint score_range check (score between 0 and 100000000),
  constraint meta_size check (octet_length(meta::text) <= 1000)
);
create index if not exists scores_board on public.scores (game, level, score desc, updated_at);

-- Keeps the best score, stamps when it was set, and rejects scores a game could not produce.
create or replace function public.scores_guard() returns trigger
language plpgsql set search_path = '' as $$
declare
  days integer;
begin
  if tg_op = 'UPDATE' then
    if new.player_id <> old.player_id or new.game <> old.game or new.level <> old.level then
      raise exception 'a score cannot move to another player, game or level';
    end if;
    if new.score <= old.score then
      return old;
    end if;
  end if;

  -- Underline: eight cities, and the published cities from the city editor (levels.slug); meta.days is how
  -- many in-game days the run lasted. New stations and riders arrive at a bounded rate, so riders carried
  -- stay well under 2 x (days + 5)^2 in any real game; an editor's city can start with more trains and have
  -- up to 90 stations, so it gets three times the room.
  if new.game = 'underline' then
    if new.level not in ('london', 'paris', 'newyork', 'hongkong', 'istanbul', 'sydney', 'seattle', 'budapest')
       and not exists (select 1 from public.levels l where l.slug = new.level and l.status = 'published') then
      raise exception 'unknown Underline city: %', new.level;
    end if;
    if jsonb_typeof(new.meta -> 'days') is distinct from 'number' then
      raise exception 'Underline scores need meta.days';
    end if;
    days := floor((new.meta ->> 'days')::numeric);
    if days < 0 or days > 3650 or new.score > (case when new.level like 'c-%' then 6 else 2 end) * (days + 5) * (days + 5) then
      raise exception 'implausible Underline score: % riders in % days', new.score, days;
    end if;
  end if;

  new.updated_at := now();
  return new;
end $$;

drop trigger if exists scores_guard on public.scores;
create trigger scores_guard before insert or update on public.scores
  for each row execute function public.scores_guard();

create or replace view public.leaderboard with (security_invoker = true) as
select
  s.game,
  s.level,
  s.player_id,
  p.username,
  s.score,
  s.meta,
  s.updated_at,
  rank() over (partition by s.game, s.level order by s.score desc) as rank,
  count(*) over (partition by s.game, s.level) as players
from public.scores s
join public.players p on p.id = s.player_id;

-- Row level security: reads are public, writes are your own rows only.
alter table public.players enable row level security;
alter table public.scores enable row level security;

drop policy if exists "Usernames are public" on public.players;
create policy "Usernames are public" on public.players
  for select to anon, authenticated using (true);
drop policy if exists "Create your own player" on public.players;
create policy "Create your own player" on public.players
  for insert to authenticated with check ((select auth.uid()) = id);
drop policy if exists "Rename your own player" on public.players;
create policy "Rename your own player" on public.players
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
drop policy if exists "Delete your own player" on public.players;
create policy "Delete your own player" on public.players
  for delete to authenticated using ((select auth.uid()) = id);

drop policy if exists "Scores are public" on public.scores;
create policy "Scores are public" on public.scores
  for select to anon, authenticated using (true);
drop policy if exists "Add your own scores" on public.scores;
create policy "Add your own scores" on public.scores
  for insert to authenticated with check ((select auth.uid()) = player_id);
drop policy if exists "Improve your own scores" on public.scores;
create policy "Improve your own scores" on public.scores
  for update to authenticated using ((select auth.uid()) = player_id) with check ((select auth.uid()) = player_id);
drop policy if exists "Delete your own scores" on public.scores;
create policy "Delete your own scores" on public.scores
  for delete to authenticated using ((select auth.uid()) = player_id);

-- Table access for the website's public key. Signed-out visitors can only read.
revoke all on public.players, public.scores, public.leaderboard from anon, authenticated;
grant select on public.players, public.scores, public.leaderboard to anon, authenticated;
grant insert, delete on public.players to authenticated;
grant update (username) on public.players to authenticated;
grant insert, update, delete on public.scores to authenticated;

-- ---------- lifetime stats and admins ----------

create table if not exists public.player_stats (
  player_id uuid not null references public.players (id) on delete cascade,
  game text not null,
  seconds bigint not null default 0,
  riders bigint not null default 0,
  last_played timestamptz,
  primary key (player_id, game),
  constraint stats_game_format check (game ~ '^[a-z0-9-]{1,32}$'),
  constraint stats_not_negative check (seconds >= 0 and riders >= 0)
);

create table if not exists public.admins (
  player_id uuid primary key references public.players (id) on delete cascade
);

-- True for the signed-in account if it is an admin. Runs with the owner's rights so policies can
-- use it without letting anyone read the admins table.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins where player_id = (select auth.uid()));
$$;

-- The only way to change stats: add the time and riders from a stretch of play to your own row.
-- Each call is limited to a day of play and a believable number of riders for that time.
create or replace function public.add_play(p_game text, p_seconds integer, p_riders integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'sign in to record play';
  end if;
  if p_seconds is null or p_riders is null or p_seconds < 0 or p_seconds > 86400
     or p_riders < 0 or p_riders > 30 * p_seconds + 50 then
    raise exception 'implausible play: % seconds, % riders', p_seconds, p_riders;
  end if;
  insert into public.player_stats as s (player_id, game, seconds, riders, last_played)
  values (uid, p_game, p_seconds, p_riders, now())
  on conflict (player_id, game) do update
    set seconds = s.seconds + excluded.seconds,
        riders = s.riders + excluded.riders,
        last_played = now();
end $$;

-- General users: everyone's play while signed out, one row per game. Anyone can add to it, so besides the
-- per-call limits it fills from an allowance that refills at 100 seconds of play per second (100 people
-- playing at once) and holds up to a week of play; a call the allowance can't cover is turned away and the
-- game keeps that play and sends it again later. Riders draw on it too, 30 to a second.
create table if not exists public.guest_stats (
  game text primary key,
  seconds bigint not null default 0,
  riders bigint not null default 0,
  last_played timestamptz,
  allowance double precision not null default 604800,
  allowance_at timestamptz not null default now(),
  constraint guest_game_format check (game ~ '^[a-z0-9-]{1,32}$'),
  constraint guest_not_negative check (seconds >= 0 and riders >= 0)
);

create or replace function public.add_guest_play(p_game text, p_seconds integer, p_riders integer) returns void
language plpgsql security definer set search_path = '' as $$
declare
  cost double precision;
  left_now double precision;
begin
  if p_game is distinct from 'underline' then
    raise exception 'unknown game: %', p_game;
  end if;
  if p_seconds is null or p_riders is null or p_seconds < 0 or p_seconds > 86400
     or p_riders < 0 or p_riders > 30 * p_seconds + 50 then
    raise exception 'implausible play: % seconds, % riders', p_seconds, p_riders;
  end if;
  cost := greatest(p_seconds, ceil(p_riders / 30.0));
  insert into public.guest_stats (game) values (p_game) on conflict do nothing;
  select least(604800, g.allowance + 100 * extract(epoch from now() - g.allowance_at)) into left_now
    from public.guest_stats g where g.game = p_game for update;
  if cost > left_now then
    raise exception 'too much signed-out play at once; try again later';
  end if;
  update public.guest_stats
    set seconds = seconds + p_seconds,
        riders = riders + p_riders,
        last_played = now(),
        allowance = left_now - cost,
        allowance_at = now()
    where game = p_game;
end $$;

alter table public.player_stats enable row level security;
alter table public.guest_stats enable row level security;
alter table public.admins enable row level security;

drop policy if exists "Own stats, or all for admins" on public.player_stats;
create policy "Own stats, or all for admins" on public.player_stats
  for select to authenticated using (player_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "General users, for admins" on public.guest_stats;
create policy "General users, for admins" on public.guest_stats
  for select to authenticated using ((select public.is_admin()));
drop policy if exists "See whether you are an admin" on public.admins;
create policy "See whether you are an admin" on public.admins
  for select to authenticated using (player_id = (select auth.uid()));

revoke all on public.player_stats, public.guest_stats, public.admins from anon, authenticated;
grant select on public.player_stats, public.admins to authenticated;
grant select (game, seconds, riders, last_played) on public.guest_stats to authenticated;
revoke all on function public.add_play(text, integer, integer) from public, anon;
grant execute on function public.add_play(text, integer, integer) to authenticated;
-- Only signed-out visitors add to General users; signed-in play goes to the account with add_play().
revoke all on function public.add_guest_play(text, integer, integer) from public, authenticated;
grant execute on function public.add_guest_play(text, integer, integer) to anon;
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- city editor ----------
-- Admins let accounts use the city editor by username, from the Admin screen (add_editor, remove_editor).
-- An editor's cities start as drafts that only they and admins can see, and only they can change. They submit a
-- draft for review (submit_level) and can take it back to keep working on it (withdraw_level). An admin
-- test-plays it, then publishes it (publish_level), which puts it in everyone's game, opened by a score on one of
-- the eight cities or open from the start, or sends it back with a note (return_level). A published city can be
-- taken out of the game again (unpublish_level) or moved in the menu (reorder_levels). Its slug is the name its
-- scores are kept under, and it stays the same if it is published again.

create table if not exists public.editors (
  player_id uuid primary key references public.players (id) on delete cascade,
  added_at timestamptz not null default now()
);

create table if not exists public.levels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.players (id) on delete cascade,
  title text not null default 'Untitled city',
  status text not null default 'draft',
  data jsonb not null default '{}'::jsonb,   -- the city as the game plays it: details, water, stations, offers
  grid text,                                 -- the editor's painted water, which the water in data is traced from
  admin_note text,                           -- why an admin sent it back
  slug text,                                 -- set when first published; the city's name on the leaderboards
  unlock_from text,                          -- set when published: the city whose score opens it (none: always open)
  unlock_score integer,
  sort integer,                              -- order in the menu among published cities
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  submitted_at timestamptz,
  published_at timestamptz,
  constraint level_status check (status in ('draft', 'submitted', 'published')),
  constraint level_title check (char_length(title) between 1 and 60),
  constraint level_data check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 400000),
  constraint level_grid check (grid is null or octet_length(grid) <= 400000),
  constraint level_note check (admin_note is null or char_length(admin_note) <= 1000),
  constraint level_slug check (slug is null or slug ~ '^c-[a-z0-9]{8}$'),
  constraint level_unlock check (unlock_from is null or (unlock_from in ('london', 'paris', 'newyork', 'hongkong', 'istanbul', 'sydney', 'seattle', 'budapest') and unlock_score between 1 and 100000))
);
create unique index if not exists levels_slug_key on public.levels (slug);
create index if not exists levels_owner on public.levels (owner_id, updated_at desc);
create index if not exists levels_status on public.levels (status, sort);

-- True for accounts that may use the city editor: editors and admins.
create or replace function public.is_editor() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.editors where player_id = (select auth.uid())) or public.is_admin();
$$;

-- Stamps every change, and keeps each editor to 50 cities.
create or replace function public.levels_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from public.levels where owner_id = new.owner_id) >= 50 then
      raise exception 'an editor can have at most 50 cities';
    end if;
    new.created_at := now();
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists levels_guard on public.levels;
create trigger levels_guard before insert or update on public.levels
  for each row execute function public.levels_guard();

alter table public.editors enable row level security;
alter table public.levels enable row level security;

drop policy if exists "See whether you are an editor, or all for admins" on public.editors;
create policy "See whether you are an editor, or all for admins" on public.editors
  for select to authenticated using (player_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "Published cities are public" on public.levels;
create policy "Published cities are public" on public.levels
  for select to anon, authenticated using (status = 'published');
drop policy if exists "Your own cities, or all for admins" on public.levels;
create policy "Your own cities, or all for admins" on public.levels
  for select to authenticated using (owner_id = (select auth.uid()) or (select public.is_admin()));
drop policy if exists "Editors start cities" on public.levels;
create policy "Editors start cities" on public.levels
  for insert to authenticated with check (owner_id = (select auth.uid()) and status = 'draft' and (select public.is_editor()));
drop policy if exists "Editors change their drafts" on public.levels;
create policy "Editors change their drafts" on public.levels
  for update to authenticated using (owner_id = (select auth.uid()) and status = 'draft' and (select public.is_editor()))
  with check (owner_id = (select auth.uid()) and status = 'draft');
drop policy if exists "Delete your drafts, or any city as an admin" on public.levels;
create policy "Delete your drafts, or any city as an admin" on public.levels
  for delete to authenticated using ((owner_id = (select auth.uid()) and status = 'draft') or (select public.is_admin()));

revoke all on public.editors, public.levels from anon, authenticated;
grant select on public.editors to authenticated;
grant select on public.levels to anon, authenticated;
grant insert (owner_id, title, data, grid) on public.levels to authenticated;
grant update (title, data, grid) on public.levels to authenticated;
grant delete on public.levels to authenticated;

-- What a city's row looks like after a change of status.
create or replace function public.level_state(r public.levels) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'status', r.status, 'slug', r.slug, 'unlock_from', r.unlock_from, 'unlock_score', r.unlock_score,
    'sort', r.sort, 'admin_note', r.admin_note, 'updated_at', r.updated_at, 'submitted_at', r.submitted_at, 'published_at', r.published_at);
$$;

-- Admins: let a player use the city editor, by username; returns the username as it is spelled.
create or replace function public.add_editor(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  pid uuid;
  uname text;
begin
  if not public.is_admin() then
    raise exception 'only admins can add editors' using errcode = '42501';
  end if;
  select id, username into pid, uname from public.players where lower(username) = lower(trim(p_username));
  if pid is null then
    raise exception 'no player is called %', trim(p_username) using errcode = 'P0002';
  end if;
  insert into public.editors (player_id) values (pid) on conflict do nothing;
  return uname;
end $$;

create or replace function public.remove_editor(p_player uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only admins can remove editors' using errcode = '42501';
  end if;
  delete from public.editors where player_id = p_player;
end $$;

-- Editors: send your own draft for review, or take it back from review.
create or replace function public.submit_level(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.levels;
begin
  select * into r from public.levels where id = p_id for update;
  if r.id is null or r.owner_id is distinct from auth.uid() or r.status <> 'draft' or not public.is_editor() then
    raise exception 'only your own drafts can be submitted' using errcode = '42501';
  end if;
  if jsonb_typeof(r.data -> 'stations') is distinct from 'array' or jsonb_array_length(r.data -> 'stations') < 2
     or jsonb_typeof(r.data -> 'water') is distinct from 'array' then
    raise exception 'this city is not finished: it needs its water and at least 2 stations' using errcode = '22023';
  end if;
  update public.levels set status = 'submitted', submitted_at = now() where id = p_id returning * into r;
  return public.level_state(r);
end $$;

create or replace function public.withdraw_level(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.levels;
begin
  update public.levels set status = 'draft'
    where id = p_id and owner_id = auth.uid() and status = 'submitted'
    returning * into r;
  if r.id is null then
    raise exception 'only your own cities in review can be withdrawn' using errcode = '42501';
  end if;
  return public.level_state(r);
end $$;

-- Admins: publish a city in review (or change a published one's unlock). p_from null: always open.
create or replace function public.publish_level(p_id uuid, p_from text, p_score integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.levels;
begin
  if not public.is_admin() then
    raise exception 'only admins can publish cities' using errcode = '42501';
  end if;
  if p_from is not null and (p_from not in ('london', 'paris', 'newyork', 'hongkong', 'istanbul', 'sydney', 'seattle', 'budapest')
     or p_score is null or p_score < 1 or p_score > 100000) then
    raise exception 'unlock with a score from 1 to 100000 on one of the eight cities' using errcode = '22023';
  end if;
  update public.levels
    set status = 'published',
        slug = coalesce(slug, 'c-' || substr(replace(id::text, '-', ''), 1, 8)),
        unlock_from = p_from,
        unlock_score = case when p_from is null then null else p_score end,
        sort = coalesce(sort, (select coalesce(max(l.sort), 0) + 1 from public.levels l where l.status = 'published')),
        published_at = coalesce(published_at, now()),
        admin_note = null
    where id = p_id and status in ('submitted', 'published')
    returning * into r;
  if r.id is null then
    raise exception 'only cities in review or published can be published' using errcode = '22023';
  end if;
  return public.level_state(r);
end $$;

-- Admins: send a city in review, or a published one, back to its editor as a draft, with a note.
create or replace function public.return_level(p_id uuid, p_note text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.levels;
begin
  if not public.is_admin() then
    raise exception 'only admins can send cities back' using errcode = '42501';
  end if;
  update public.levels set status = 'draft', admin_note = nullif(left(trim(coalesce(p_note, '')), 1000), ''), sort = null
    where id = p_id and status in ('submitted', 'published')
    returning * into r;
  if r.id is null then
    raise exception 'only cities in review or published can be sent back' using errcode = '22023';
  end if;
  return public.level_state(r);
end $$;

-- Admins: take a published city out of the game; it goes back to waiting for review.
create or replace function public.unpublish_level(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  r public.levels;
begin
  if not public.is_admin() then
    raise exception 'only admins can unpublish cities' using errcode = '42501';
  end if;
  update public.levels set status = 'submitted', sort = null where id = p_id and status = 'published' returning * into r;   -- republished, it goes last
  if r.id is null then
    raise exception 'that city is not published' using errcode = '22023';
  end if;
  return public.level_state(r);
end $$;

-- Admins: the published cities in their new menu order.
create or replace function public.reorder_levels(p_ids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'only admins can reorder cities' using errcode = '42501';
  end if;
  update public.levels l set sort = o.n
    from unnest(p_ids) with ordinality as o(id, n)
    where l.id = o.id and l.status = 'published';
end $$;

revoke all on function public.is_editor() from public, anon;
grant execute on function public.is_editor() to authenticated;
revoke all on function public.level_state(public.levels) from public, anon, authenticated;
do $$
declare
  f text;
begin
  foreach f in array array['add_editor(text)', 'remove_editor(uuid)', 'submit_level(uuid)', 'withdraw_level(uuid)',
    'publish_level(uuid, text, integer)', 'return_level(uuid, text)', 'unpublish_level(uuid)', 'reorder_levels(uuid[])'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- saved games ----------
-- The game in progress, kept with the account so it can be picked up on another device: one per player and game.
-- The game sends the whole save, the text it keeps on the browser, through put_save(). That replaces only the
-- revision the device last saw, so a device that has fallen behind can't put an older game over a newer one: it
-- gets null back, reads the save again and asks the player which game to keep. A finished game is put as null and
-- the row stays, so the revision only ever goes up.

create table if not exists public.saves (
  player_id uuid not null references public.players (id) on delete cascade,
  game text not null,
  data text,                                  -- the save, exactly as the game wrote it; null: no game in progress
  rev bigint not null default 1,              -- one more with every put_save()
  updated_at timestamptz not null default now(),
  primary key (player_id, game),
  constraint save_game_format check (game ~ '^[a-z0-9-]{1,32}$'),
  constraint save_data check (data is null or case when octet_length(data) > 200000 then false else jsonb_typeof(data::jsonb) = 'object' end)
);

-- Saves the game in progress (p_data, or null when there's none any more) over revision p_rev, the one this device
-- last read or wrote (0: it has seen none). Returns the new revision, or null when the save has changed since p_rev.
create or replace function public.put_save(p_game text, p_data text, p_rev bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r bigint;
begin
  if uid is null then
    raise exception 'sign in to save games' using errcode = '42501';
  end if;
  if p_rev is null or p_rev < 0 then
    raise exception 'put_save needs the revision the save replaces' using errcode = '22023';
  end if;
  if octet_length(p_data) > 200000 then
    raise exception 'that saved game is too big' using errcode = '22023';
  end if;
  if p_rev = 0 then
    insert into public.saves (player_id, game, data) values (uid, p_game, p_data)
      on conflict (player_id, game) do nothing
      returning rev into r;
  else
    update public.saves set data = p_data, rev = rev + 1, updated_at = now()
      where player_id = uid and game = p_game and rev = p_rev
      returning rev into r;
  end if;
  return r;
end $$;

alter table public.saves enable row level security;
drop policy if exists "Your own saved games" on public.saves;
create policy "Your own saved games" on public.saves
  for select to authenticated using (player_id = (select auth.uid()));

revoke all on public.saves from anon, authenticated;
grant select on public.saves to authenticated;
revoke all on function public.put_save(text, text, bigint) from public, anon;
grant execute on function public.put_save(text, text, bigint) to authenticated;

-- Admins. Add an account by its username (it must have picked one first), then run this file again.
insert into public.admins (player_id)
select id from public.players where lower(username) in ('fireturtle84')
on conflict do nothing;

-- Shows who is an admin now; an empty result means the username above hasn't been picked yet.
select p.username as admin from public.admins a join public.players p on p.id = a.player_id;
