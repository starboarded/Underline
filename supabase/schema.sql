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
--
-- Anyone can read usernames and scores. Signed-in people can only write their own rows.
-- A score only ever goes up: a lower score sent later changes nothing.
-- Stats only grow, through add_play() and add_guest_play(), and only their owner and admins can read them.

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

  -- Underline: eight cities; meta.days is how many in-game days the run lasted.
  -- New stations and riders arrive at a bounded rate, so riders carried stay
  -- well under 2 x (days + 5)^2 in any real game.
  if new.game = 'underline' then
    if new.level not in ('london', 'paris', 'newyork', 'hongkong', 'istanbul', 'sydney', 'seattle', 'budapest') then
      raise exception 'unknown Underline city: %', new.level;
    end if;
    if jsonb_typeof(new.meta -> 'days') is distinct from 'number' then
      raise exception 'Underline scores need meta.days';
    end if;
    days := floor((new.meta ->> 'days')::numeric);
    if days < 0 or days > 3650 or new.score > 2 * (days + 5) * (days + 5) then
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

-- Admins. Add an account by its username (it must have picked one first), then run this file again.
insert into public.admins (player_id)
select id from public.players where lower(username) in ('fireturtle84')
on conflict do nothing;

-- Shows who is an admin now; an empty result means the username above hasn't been picked yet.
select p.username as admin from public.admins a join public.players p on p.id = a.player_id;
