import { describe, expect, it } from 'vitest';
import { DEFAULT_CLASSES } from '../classes';
import { LEVELS, levelsFor, scoreForLevel } from './levels';

describe('scoreForLevel', () => {
  it('geeft 100 punten + 10 per begonnen seconde die overblijft', () => {
    expect(scoreForLevel(12_000)).toBe(220);
    expect(scoreForLevel(11_001)).toBe(220);
    expect(scoreForLevel(11_000)).toBe(210);
    expect(scoreForLevel(0)).toBe(100);
  });

  it('geeft nooit minder dan de basis', () => {
    expect(scoreForLevel(-500)).toBe(100);
  });
});

describe('levelsFor', () => {
  it('met alle standaardklassen zijn alle levels speelbaar', () => {
    expect(levelsFor(DEFAULT_CLASSES)).toEqual(LEVELS);
  });

  it('laat levels weg waarvan het model de figuur niet kent', () => {
    expect(levelsFor(['hond', 'vogel', 'lege-muur']).map((l) => l.figure)).toEqual(['hond', 'vogel']);
  });

  it('neemt de schrijfwijze van het model over (hoofdletters, spaties)', () => {
    expect(levelsFor(['Hond ', 'lege-muur']).map((l) => l.figure)).toEqual(['Hond ']);
  });

  it('geeft een lege lijst als geen enkele figuur gekend is', () => {
    expect(levelsFor(['lege-muur', 'geen-figuur'])).toEqual([]);
  });

  it('elke route gaat van veel naar minder (of evenveel) tijd', () => {
    const limits = LEVELS.map((l) => l.timeLimitMs);
    expect(limits).toEqual([...limits].sort((a, b) => b - a));
  });
});
