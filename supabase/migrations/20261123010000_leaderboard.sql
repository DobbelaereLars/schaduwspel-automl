-- Klassement: de beste score per speler (per soort model).
--
-- security_invoker = true: de view gebruikt de rechten van wie ze leest, zodat de
-- Row Level Security van public.scores ook hier geldt (geen omweg rond RLS).

create or replace view public.leaderboard
with (security_invoker = true) as
select player_name, score, levels_won, levels_total, model_kind, created_at
from (
  select distinct on (model_kind, lower(player_name))
         player_name, score, levels_won, levels_total, model_kind, created_at
  from public.scores
  -- Bij gelijke score telt de eerste keer dat je ze haalde.
  order by model_kind, lower(player_name), score desc, created_at asc
) as best_per_player;

grant select on public.leaderboard to anon, authenticated;
