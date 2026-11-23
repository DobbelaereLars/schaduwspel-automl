import { describe, expect, it } from 'vitest';
import type { GameSnapshot } from '../game/game';
import { checkPlayerName, toScoreEntry } from './entry';

const finished: GameSnapshot = {
  phase: 'finished',
  levelIndex: 1,
  totalLevels: 2,
  level: null,
  remainingMs: 0,
  score: 240,
  paused: false,
  results: [
    { figure: 'hond', success: true, points: 240, timeMs: 1912.6 },
    { figure: 'vlinder', success: false, points: 0, timeMs: null },
  ],
};

describe('checkPlayerName', () => {
  it('aanvaardt een gewone bijnaam en ruimt spaties op', () => {
    expect(checkPlayerName('  Schaduw   Vlinder ')).toEqual({ ok: true, name: 'Schaduw Vlinder' });
    expect(checkPlayerName('Zoë_2-B.')).toEqual({ ok: true, name: 'Zoë_2-B.' });
  });

  it('weigert te kort, te lang en rare tekens', () => {
    expect(checkPlayerName(' a ').ok).toBe(false);
    expect(checkPlayerName('x'.repeat(21)).ok).toBe(false);
    expect(checkPlayerName('<script>').ok).toBe(false);
    expect(checkPlayerName('naam@mail.be').ok).toBe(false);
  });
});

describe('toScoreEntry', () => {
  it('maakt een rij in het formaat van de database', () => {
    expect(toScoreEntry(finished, 'Lux', 'teachable-machine')).toEqual({
      player_name: 'Lux',
      score: 240,
      levels_won: 1,
      levels_total: 2,
      model_kind: 'teachable-machine',
      results: [
        { figure: 'hond', success: true, points: 240, time_ms: 1913 },
        { figure: 'vlinder', success: false, points: 0, time_ms: null },
      ],
    });
  });

  it('de score is altijd de som van de punten per level (zoals de database controleert)', () => {
    const entry = toScoreEntry({ ...finished, score: 999_999 }, 'Lux', 'mock');
    expect(entry.score).toBe(240);
  });

  it('weigert een spel dat nog niet uitgespeeld is', () => {
    expect(() => toScoreEntry({ ...finished, phase: 'playing' }, 'Lux', 'mock')).toThrow();
  });
});
