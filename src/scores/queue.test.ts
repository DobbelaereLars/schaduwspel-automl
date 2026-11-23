import { describe, expect, it, vi } from 'vitest';
import type { ScoreEntry } from './entry';
import { PendingScores, saveScore, type KeyValueStorage } from './queue';
import { ScoreNetworkError, ScoreRejectedError, type ScoreStore } from './store';

function memoryStorage(): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const entry = (score: number): ScoreEntry => ({
  player_name: 'Lux',
  score,
  levels_won: 1,
  levels_total: 1,
  results: [{ figure: 'hond', success: true, points: score, time_ms: 1000 }],
  model_kind: 'mock',
});

const store = (impl: (e: ScoreEntry) => Promise<void>): ScoreStore & { save: ReturnType<typeof vi.fn> } => ({
  save: vi.fn(impl),
});

describe('saveScore', () => {
  it('online: meteen opgeslagen, niets in de wachtrij', async () => {
    const queue = new PendingScores(memoryStorage());
    expect(await saveScore(store(async () => {}), queue, entry(100))).toBe('saved');
    expect(queue.list()).toEqual([]);
  });

  it('offline: de score komt in de wachtrij', async () => {
    const queue = new PendingScores(memoryStorage());
    const offline = store(async () => {
      throw new ScoreNetworkError('Failed to fetch');
    });
    expect(await saveScore(offline, queue, entry(100))).toBe('queued');
    expect(queue.list()).toEqual([entry(100)]);
  });

  it('geweigerd door de database: niet in de wachtrij (opnieuw proberen helpt niet)', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const queue = new PendingScores(memoryStorage());
    const rejecting = store(async () => {
      throw new ScoreRejectedError('ongeldig');
    });
    expect(await saveScore(rejecting, queue, entry(100))).toBe('rejected');
    expect(queue.list()).toEqual([]);
    error.mockRestore();
  });
});

describe('PendingScores.flush', () => {
  it('verstuurt alles en maakt de wachtrij leeg', async () => {
    const storage = memoryStorage();
    const queue = new PendingScores(storage);
    queue.add(entry(100));
    queue.add(entry(200));
    const online = store(async () => {});
    expect(await queue.flush(online)).toBe(2);
    expect(online.save).toHaveBeenCalledTimes(2);
    expect(queue.list()).toEqual([]);
    expect(storage.data.size).toBe(0);
  });

  it('stopt bij een netwerkfout en houdt de rest bij, in volgorde', async () => {
    const queue = new PendingScores(memoryStorage());
    [100, 200, 300].forEach((s) => queue.add(entry(s)));
    let calls = 0;
    const flaky = store(async () => {
      if (++calls === 2) throw new ScoreNetworkError('offline');
    });
    expect(await queue.flush(flaky)).toBe(1);
    expect(queue.list().map((e) => e.score)).toEqual([200, 300]);
  });

  it('gooit geweigerde scores weg en gaat verder', async () => {
    const queue = new PendingScores(memoryStorage());
    [100, 200].forEach((s) => queue.add(entry(s)));
    const picky = store(async (e) => {
      if (e.score === 100) throw new ScoreRejectedError('ongeldig');
    });
    expect(await queue.flush(picky)).toBe(1);
    expect(queue.list()).toEqual([]);
  });

  it('bewaart maximaal 20 scores (de oudste vallen weg)', () => {
    const queue = new PendingScores(memoryStorage());
    for (let i = 1; i <= 25; i++) queue.add(entry(i));
    expect(queue.list().map((e) => e.score)).toEqual(Array.from({ length: 20 }, (_, i) => i + 6));
  });

  it('werkt zonder opslag (geblokkeerd) en met kapotte data', async () => {
    const none = new PendingScores(null);
    none.add(entry(100));
    expect(none.list()).toEqual([]);

    const storage = memoryStorage();
    storage.setItem('schaduwspel:pending-scores', '{kapot');
    expect(new PendingScores(storage).list()).toEqual([]);
  });
});
