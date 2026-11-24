import { describe, expect, it, vi } from 'vitest';
import type { ScoreEntry } from './entry';
import { createBackend, isConfigured } from './backend';
import { ScoreNetworkError, ScoreRejectedError, SupabaseScoreStore, type SupabaseLike } from './store';

const entry: ScoreEntry = {
  player_name: 'Lux',
  score: 100,
  levels_won: 1,
  levels_total: 1,
  results: [{ figure: 'hond', success: true, points: 100, time_ms: 9000 }],
  model_kind: 'mock',
};

function fakeClient(response: { error: { message: string } | null; status: number }) {
  const insert = vi.fn(async () => response);
  const from = vi.fn(() => ({ insert }));
  return { client: { from } as unknown as SupabaseLike, from, insert };
}

describe('SupabaseScoreStore', () => {
  it('voegt de score toe aan de tabel scores', async () => {
    const { client, from, insert } = fakeClient({ error: null, status: 201 });
    await new SupabaseScoreStore(client).save(entry);
    expect(from).toHaveBeenCalledWith('scores');
    expect(insert).toHaveBeenCalledWith(entry);
  });

  it('status 0 (geen verbinding) wordt een netwerkfout', async () => {
    const { client } = fakeClient({ error: { message: 'TypeError: Failed to fetch' }, status: 0 });
    await expect(new SupabaseScoreStore(client).save(entry)).rejects.toBeInstanceOf(ScoreNetworkError);
  });

  it('een fout van de database (bv. score klopt niet) wordt een weigering', async () => {
    const { client } = fakeClient({ error: { message: 'Score is niet de som' }, status: 400 });
    await expect(new SupabaseScoreStore(client).save(entry)).rejects.toBeInstanceOf(ScoreRejectedError);
  });
});

describe('configuratie', () => {
  it('zonder URL of sleutel is opslaan uitgeschakeld', async () => {
    expect(isConfigured({})).toBe(false);
    expect(isConfigured({ url: 'https://x.supabase.co' })).toBe(false);
    expect(isConfigured({ url: 'geen-url', anonKey: 'k' })).toBe(false);
    expect(isConfigured({ url: 'https://x.supabase.co', anonKey: 'k' })).toBe(true);
    expect(await createBackend({})).toBeNull();
  });
});
