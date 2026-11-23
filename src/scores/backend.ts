import { SupabaseLeaderboard, type Leaderboard, type LeaderboardClient } from './leaderboard';
import { SupabaseScoreStore, type ScoreStore, type SupabaseLike } from './store';

export interface SupabaseConfig {
  url?: string;
  anonKey?: string;
}

/** Alles wat met de backend praat: scores opslaan en het klassement lezen. */
export interface Backend {
  store: ScoreStore;
  leaderboard: Leaderboard;
}

/** Is Supabase ingesteld? Zonder .env.local speelt de app gewoon zonder backend. */
export function isConfigured(config: SupabaseConfig): config is Required<SupabaseConfig> {
  return Boolean(config.url && config.anonKey && /^https?:\/\//.test(config.url));
}

/**
 * Maakt één Supabase-client voor opslaan en klassement, of null als Supabase niet
 * ingesteld is. De Supabase-bibliotheek wordt pas geladen als ze echt nodig is.
 */
export async function createBackend(config: SupabaseConfig): Promise<Backend | null> {
  if (!isConfigured(config)) return null;
  const { createClient } = await import('@supabase/supabase-js');
  const client = createClient(config.url, config.anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    store: new SupabaseScoreStore(client as unknown as SupabaseLike),
    leaderboard: new SupabaseLeaderboard(client as unknown as LeaderboardClient),
  };
}
