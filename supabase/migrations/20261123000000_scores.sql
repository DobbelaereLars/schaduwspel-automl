-- Schaduwspel AutoML: scores van gespeelde rondes.
--
-- Privacy: er worden enkel een zelfgekozen bijnaam en getallen opgeslagen.
-- Camerabeelden verlaten het toestel nooit en komen hier dus ook niet terecht.

create table if not exists public.scores (
  id           uuid primary key default gen_random_uuid(),
  player_name  text not null check (char_length(player_name) between 2 and 20),
  score        integer not null check (score between 0 and 10000),
  levels_won   integer not null check (levels_won >= 0),
  levels_total integer not null check (levels_total between 1 and 20),
  -- Per level: { "figure": "hond", "success": true, "points": 240, "time_ms": 1900 }
  results      jsonb not null check (jsonb_typeof(results) = 'array'),
  -- 'mock' = gespeeld met het nepmodel; die scores tellen niet mee voor het klassement.
  model_kind   text not null check (model_kind in ('teachable-machine', 'mock')),
  created_at   timestamptz not null default now(),
  check (levels_won <= levels_total)
);

create index if not exists scores_leaderboard_idx
  on public.scores (model_kind, score desc, created_at);

-- Iedereen met de publieke (anon) sleutel kan een score toevoegen. Daarom controleert
-- de database zelf of de score klopt met de resultaten per level, zodat je niet
-- zomaar "score: 999999" kan insturen. Volledig valsspelen tegenhouden kan zo niet
-- (zie README: misbruik), maar onmogelijke scores worden wel geweigerd.
create or replace function public.validate_score()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  total_points integer;
  won_count    integer;
begin
  if jsonb_array_length(new.results) <> new.levels_total then
    raise exception 'Aantal resultaten (%) klopt niet met levels_total (%)',
      jsonb_array_length(new.results), new.levels_total;
  end if;

  if exists (
    select 1 from jsonb_array_elements(new.results) r
    where jsonb_typeof(r -> 'points') <> 'number'
       or jsonb_typeof(r -> 'success') <> 'boolean'
       or jsonb_typeof(r -> 'figure') <> 'string'
       or (r ->> 'points')::integer not between 0 and 250
       or ((r ->> 'success')::boolean = false and (r ->> 'points')::integer <> 0)
  ) then
    raise exception 'Ongeldig resultaat in results';
  end if;

  select coalesce(sum((r ->> 'points')::integer), 0),
         count(*) filter (where (r ->> 'success')::boolean)
    into total_points, won_count
    from jsonb_array_elements(new.results) r;

  if total_points <> new.score then
    raise exception 'Score (%) is niet de som van de punten per level (%)', new.score, total_points;
  end if;
  if won_count <> new.levels_won then
    raise exception 'levels_won (%) klopt niet met de resultaten (%)', new.levels_won, won_count;
  end if;

  -- De server bepaalt het tijdstip, niet de app.
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists scores_validate on public.scores;
create trigger scores_validate
  before insert on public.scores
  for each row execute function public.validate_score();

-- Row Level Security: lezen en toevoegen mag, aanpassen of verwijderen niet.
alter table public.scores enable row level security;

drop policy if exists "Scores zijn publiek leesbaar" on public.scores;
create policy "Scores zijn publiek leesbaar"
  on public.scores for select
  to anon, authenticated
  using (true);

drop policy if exists "Iedereen mag een score toevoegen" on public.scores;
create policy "Iedereen mag een score toevoegen"
  on public.scores for insert
  to anon, authenticated
  with check (true);

grant select, insert on public.scores to anon, authenticated;
