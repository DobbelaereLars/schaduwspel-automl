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

export interface SupabaseConfig {
  url?: string;
  anonKey?: string;
}

/** Is Supabase ingesteld? Zonder .env.local speelt de app gewoon zonder op te slaan. */
export function isConfigured(config: SupabaseConfig): config is Required<SupabaseConfig> {
  return Boolean(config.url && config.anonKey && /^https?:\/\//.test(config.url));
}

/**
 * Maakt de opslag, of null als Supabase niet ingesteld is. De Supabase-bibliotheek
 * wordt pas geladen als ze echt nodig is.
 */
export async function createScoreStore(config: SupabaseConfig): Promise<ScoreStore | null> {
  if (!isConfigured(config)) return null;
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return new SupabaseScoreStore(client as unknown as SupabaseLike);
}
