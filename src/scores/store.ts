import type { ScoreEntry } from './entry';

export interface ScoreStore {
  save(entry: ScoreEntry): Promise<void>;
}

/** Fout van de server (bv. de database weigert de score): opnieuw proberen helpt niet. */
export class ScoreRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScoreRejectedError';
  }
}

/** Het stukje van de Supabase-client dat we gebruiken; maakt testen zonder netwerk mogelijk. */
export interface SupabaseLike {
  from(table: 'scores'): {
    insert(row: ScoreEntry): PromiseLike<{ error: { message: string; code?: string } | null; status: number }>;
  };
}

/** Geen verbinding met de server (offline, DNS, ...): later opnieuw proberen kan helpen. */
export class ScoreNetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ScoreNetworkError';
  }
}

export class SupabaseScoreStore implements ScoreStore {
  constructor(private readonly client: SupabaseLike) {}

  async save(entry: ScoreEntry): Promise<void> {
    // supabase-js gooit geen fout bij een netwerkprobleem, maar geeft status 0 terug.
    // Dat is tijdelijk (offline) en komt in de wachtrij; een fout van de database is definitief.
    const { error, status } = await this.client.from('scores').insert(entry);
    if (!error) return;
    if (status === 0) throw new ScoreNetworkError(error.message);
    throw new ScoreRejectedError(error.message);
  }
}
