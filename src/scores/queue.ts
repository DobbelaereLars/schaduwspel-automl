import type { ScoreEntry } from './entry';
import { ScoreRejectedError, type ScoreStore } from './store';

/** Het stukje van localStorage dat we gebruiken. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const KEY = 'schaduwspel:pending-scores';
const MAX_PENDING = 20;

export type SaveOutcome = 'saved' | 'queued' | 'rejected';

/**
 * Scores die niet verstuurd konden worden omdat je offline was. De app is een PWA en
 * werkt offline; de score gaat dan niet verloren maar wordt later verstuurd.
 */
export class PendingScores {
  constructor(private readonly storage: KeyValueStorage | null) {}

  list(): ScoreEntry[] {
    try {
      const raw = this.storage?.getItem(KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? (parsed as ScoreEntry[]) : [];
    } catch {
      return [];
    }
  }

  add(entry: ScoreEntry): void {
    this.write([...this.list(), entry].slice(-MAX_PENDING));
  }

  /**
   * Probeert alles in de wachtrij te versturen. Stopt bij de eerste netwerkfout
   * (nog steeds offline); scores die de database weigert, worden weggegooid.
   * @returns het aantal verstuurde scores
   */
  async flush(store: ScoreStore): Promise<number> {
    const pending = this.list();
    let sent = 0;
    let index = 0;
    for (; index < pending.length; index++) {
      try {
        await store.save(pending[index]);
        sent++;
      } catch (error) {
        if (error instanceof ScoreRejectedError) continue;
        break; // offline: de rest blijft staan
      }
    }
    this.write(pending.slice(index));
    return sent;
  }

  private write(entries: ScoreEntry[]): void {
    try {
      if (entries.length === 0) this.storage?.removeItem(KEY);
      else this.storage?.setItem(KEY, JSON.stringify(entries));
    } catch {
      // Opslag vol of geblokkeerd (privévenster): dan gaat de wachtrij verloren, niet het spel.
    }
  }
}

/** Slaat een score op; bij een netwerkfout komt ze in de wachtrij. */
export async function saveScore(store: ScoreStore, queue: PendingScores, entry: ScoreEntry): Promise<SaveOutcome> {
  try {
    await store.save(entry);
    return 'saved';
  } catch (error) {
    if (error instanceof ScoreRejectedError) {
      console.error('Score geweigerd door de database', error.message);
      return 'rejected';
    }
    queue.add(entry);
    return 'queued';
  }
}

/** localStorage, of null als die geblokkeerd is (sommige privévensters). */
export function browserStorage(): KeyValueStorage | null {
  try {
    const storage = window.localStorage;
    storage.getItem(KEY);
    return storage;
  } catch {
    return null;
  }
}
