import type { Classifier } from '../classifier/types';
import type { GameSnapshot } from '../game/game';

/** Eén gespeelde ronde zoals ze in Supabase komt (tabel `scores`). Geen beelden, enkel getallen. */
export interface ScoreEntry {
  player_name: string;
  score: number;
  levels_won: number;
  levels_total: number;
  results: { figure: string; success: boolean; points: number; time_ms: number | null }[];
  model_kind: Classifier['kind'];
}

export const NAME_MIN = 2;
export const NAME_MAX = 20;
const NAME_PATTERN = /^[\p{L}\p{N} _.-]+$/u;

export type NameCheck = { ok: true; name: string } | { ok: false; message: string };

/** Bijnaam: 2–20 tekens, enkel letters, cijfers, spatie, punt, - en _. */
export function checkPlayerName(raw: string): NameCheck {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < NAME_MIN) return { ok: false, message: `Je bijnaam moet minstens ${NAME_MIN} tekens hebben.` };
  if (name.length > NAME_MAX) return { ok: false, message: `Je bijnaam mag maximaal ${NAME_MAX} tekens hebben.` };
  if (!NAME_PATTERN.test(name)) {
    return { ok: false, message: 'Gebruik enkel letters, cijfers, spaties, punten, - of _.' };
  }
  return { ok: true, name };
}

/** Zet het resultaat van een uitgespeeld spel om naar een rij voor de database. */
export function toScoreEntry(snapshot: GameSnapshot, playerName: string, modelKind: Classifier['kind']): ScoreEntry {
  if (snapshot.phase !== 'finished') throw new Error('Enkel een uitgespeeld spel kan opgeslagen worden.');
  const results = snapshot.results.map((r) => ({
    figure: r.figure,
    success: r.success,
    points: r.points,
    time_ms: r.timeMs === null ? null : Math.round(r.timeMs),
  }));
  return {
    player_name: playerName,
    score: results.reduce((sum, r) => sum + r.points, 0),
    levels_won: results.filter((r) => r.success).length,
    levels_total: results.length,
    results,
    model_kind: modelKind,
  };
}
