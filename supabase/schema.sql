-- Games database: players and each player's best score per game and level.
--
-- Run this once in the Supabase SQL editor (SQL Editor > New query > paste > Run).
-- It is safe to run again after edits: every statement replaces what it creates.
--
-- players      one row per signed-in person; the username is what leaderboards show.
-- scores       one row per player, game and level, holding that player's best.
-- leaderboard  scores with usernames, rank and player count, per game and level.
--
-- Anyone can read usernames and scores. Signed-in people can only write their own rows.
-- A score only ever goes up: a lower score sent later changes nothing.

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
