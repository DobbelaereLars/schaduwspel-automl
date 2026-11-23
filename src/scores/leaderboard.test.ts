import { describe, expect, it, vi } from 'vitest';
import {
  CachedLeaderboard,
  LEADERBOARD_COLUMNS,
  LeaderboardError,
  rankOf,
  SupabaseLeaderboard,
  type Leaderboard,
  type LeaderboardClient,
  type LeaderboardRow,
} from './leaderboard';
import type { KeyValueStorage } from './queue';

const row = (player_name: string, score: number): LeaderboardRow => ({
  player_name,
  score,
  levels_won: 5,
  levels_total: 5,
  created_at: '2026-11-23T10:00:00Z',
});

/** Nep-querybouwer die alle aanroepen bijhoudt, zoals supabase-js ze ketent. */
function fakeClient(result: { data: LeaderboardRow[] | null; error: { message: string } | null; status: number }) {
  const calls: unknown[][] = [];
  const query = {
    eq: (...args: unknown[]) => (calls.push(['eq', ...args]), query),
    order: (...args: unknown[]) => (calls.push(['order', ...args]), query),
    limit: (...args: unknown[]) => (calls.push(['limit', ...args]), query),
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  const client = {
    from: (view: string) => {
      calls.push(['from', view]);
      return { select: (columns: string) => (calls.push(['select', columns]), query) };
    },
  };
  return { client: client as unknown as LeaderboardClient, calls };
}

function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('SupabaseLeaderboard', () => {
  it('vraagt de top 10 van de view op, per soort model, hoogste score eerst', async () => {
    const { client, calls } = fakeClient({ data: [row('Lux', 900)], error: null, status: 200 });
    expect(await new SupabaseLeaderboard(client).top('teachable-machine')).toEqual([row('Lux', 900)]);
    expect(calls).toEqual([
      ['from', 'leaderboard'],
      ['select', LEADERBOARD_COLUMNS],
      ['eq', 'model_kind', 'teachable-machine'],
      ['order', 'score', { ascending: false }],
      ['order', 'created_at', { ascending: true }],
      ['limit', 10],
    ]);
  });

  it('status 0 wordt een offline-fout, een andere fout niet', async () => {
    const offline = fakeClient({ data: null, error: { message: 'Failed to fetch' }, status: 0 });
    await expect(new SupabaseLeaderboard(offline.client).top('mock')).rejects.toMatchObject({ offline: true });
    const denied = fakeClient({ data: null, error: { message: 'permission denied' }, status: 401 });
    await expect(new SupabaseLeaderboard(denied.client).top('mock')).rejects.toMatchObject({ offline: false });
  });
});

describe('CachedLeaderboard', () => {
  const failing = (offline: boolean): Leaderboard => ({
    top: vi.fn(async () => {
      throw new LeaderboardError('weg', offline);
    }),
  });

  it('online: geeft verse data en onthoudt ze', async () => {
    const storage = memoryStorage();
    const boards = new CachedLeaderboard({ top: async () => [row('Lux', 900)] }, storage, () => 1234);
    expect(await boards.load('teachable-machine')).toEqual({ rows: [row('Lux', 900)], fromCache: false });
    expect(JSON.parse(storage.getItem('schaduwspel:leaderboard:teachable-machine')!)).toEqual({
      rows: [row('Lux', 900)],
      fetchedAt: 1234,
    });
  });

  it('offline: toont het laatst gekende klassement met het tijdstip', async () => {
    const storage = memoryStorage();
    await new CachedLeaderboard({ top: async () => [row('Lux', 900)] }, storage, () => 1234).load('mock');
    const result = await new CachedLeaderboard(failing(true), storage).load('mock');
    expect(result).toEqual({ rows: [row('Lux', 900)], fromCache: true, fetchedAt: 1234, offline: true });
  });

  it('houdt het echte model en het nepmodel apart', async () => {
    const storage = memoryStorage();
    await new CachedLeaderboard({ top: async () => [row('Test', 50)] }, storage).load('mock');
    await expect(new CachedLeaderboard(failing(true), storage).load('teachable-machine')).rejects.toBeInstanceOf(
      LeaderboardError,
    );
  });

  it('zonder cache gooit het de fout door', async () => {
    await expect(new CachedLeaderboard(failing(false), null).load('mock')).rejects.toMatchObject({ offline: false });
  });
});

describe('rankOf', () => {
  const rows = [row('Lux', 900), row('Schaduw Vlinder', 800), row('Mo', 700)];

  it('geeft de plaats, zonder rekening te houden met hoofdletters of spaties', () => {
    expect(rankOf(rows, 'Lux')).toBe(1);
    expect(rankOf(rows, ' schaduw vlinder ')).toBe(2);
  });

  it('null als je niet in de lijst staat', () => {
    expect(rankOf(rows, 'Onbekend')).toBeNull();
  });
});
