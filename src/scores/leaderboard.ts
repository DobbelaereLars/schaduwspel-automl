import type { Classifier } from '../classifier/types';
import type { KeyValueStorage } from './queue';

export type ModelKind = Classifier['kind'];

/** Eén rij uit de view `leaderboard`: de beste score van één speler. */
export interface LeaderboardRow {
  player_name: string;
  score: number;
  levels_won: number;
  levels_total: number;
  created_at: string;
}

export interface Leaderboard {
  top(kind: ModelKind, limit?: number): Promise<LeaderboardRow[]>;
}

export const LEADERBOARD_COLUMNS = 'player_name, score, levels_won, levels_total, created_at';

type QueryResult = { data: LeaderboardRow[] | null; error: { message: string } | null; status: number };

/** Het stukje van de Supabase-querybouwer dat we gebruiken. */
export interface LeaderboardQuery extends PromiseLike<QueryResult> {
  eq(column: 'model_kind', value: string): LeaderboardQuery;
  order(column: 'score' | 'created_at', options: { ascending: boolean }): LeaderboardQuery;
  limit(count: number): LeaderboardQuery;
}

export interface LeaderboardClient {
  from(view: 'leaderboard'): { select(columns: string): LeaderboardQuery };
}

export class LeaderboardError extends Error {
  constructor(
    message: string,
    /** true als er geen verbinding was (status 0). */
    readonly offline: boolean,
  ) {
    super(message);
    this.name = 'LeaderboardError';
  }
}

export class SupabaseLeaderboard implements Leaderboard {
  constructor(private readonly client: LeaderboardClient) {}

  async top(kind: ModelKind, limit = 10): Promise<LeaderboardRow[]> {
    const { data, error, status } = await this.client
      .from('leaderboard')
      .select(LEADERBOARD_COLUMNS)
      .eq('model_kind', kind)
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(limit);
    if (error) throw new LeaderboardError(error.message, status === 0);
    return data ?? [];
  }
}

export type LoadedLeaderboard =
  | { rows: LeaderboardRow[]; fromCache: false }
  | { rows: LeaderboardRow[]; fromCache: true; fetchedAt: number; offline: boolean };

const cacheKey = (kind: ModelKind) => `schaduwspel:leaderboard:${kind}`;

/**
 * Onthoudt het laatst geladen klassement op het toestel. Zonder verbinding toont de
 * app (een PWA) dan het laatst gekende klassement in plaats van niets.
 */
export class CachedLeaderboard {
  constructor(
    private readonly inner: Leaderboard,
    private readonly storage: KeyValueStorage | null,
    private readonly now: () => number = Date.now,
  ) {}

  async load(kind: ModelKind, limit = 10): Promise<LoadedLeaderboard> {
    try {
      const rows = await this.inner.top(kind, limit);
      this.write(kind, { rows, fetchedAt: this.now() });
      return { rows, fromCache: false };
    } catch (error) {
      const cached = this.read(kind);
      if (!cached) throw error;
      return { ...cached, fromCache: true, offline: error instanceof LeaderboardError && error.offline };
    }
  }

  private read(kind: ModelKind): { rows: LeaderboardRow[]; fetchedAt: number } | null {
    try {
      const raw = this.storage?.getItem(cacheKey(kind));
      const parsed = raw ? (JSON.parse(raw) as { rows?: unknown; fetchedAt?: unknown }) : null;
      if (!parsed || !Array.isArray(parsed.rows) || typeof parsed.fetchedAt !== 'number') return null;
      return { rows: parsed.rows as LeaderboardRow[], fetchedAt: parsed.fetchedAt };
    } catch {
      return null;
    }
  }

  private write(kind: ModelKind, value: { rows: LeaderboardRow[]; fetchedAt: number }): void {
    try {
      this.storage?.setItem(cacheKey(kind), JSON.stringify(value));
    } catch {
      // Opslag vol of geblokkeerd: dan is er gewoon geen offline klassement.
    }
  }
}

/** Plaats van een speler in de lijst (1 = eerste), of null als die er niet in staat. */
export function rankOf(rows: readonly LeaderboardRow[], playerName: string): number | null {
  const key = playerName.trim().toLocaleLowerCase('nl');
  const index = rows.findIndex((row) => row.player_name.trim().toLocaleLowerCase('nl') === key);
  return index === -1 ? null : index + 1;
}
