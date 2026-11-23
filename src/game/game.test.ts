import { describe, expect, it } from 'vitest';
import { Game } from './game';
import type { LevelDef } from './levels';

const levels: LevelDef[] = [
  { figure: 'hond', timeLimitMs: 10_000 },
  { figure: 'vlinder', timeLimitMs: 5_000 },
];
const timing = { introMs: 2000, resultMs: 1000 };
const newGame = () => new Game(levels, timing);

describe('Game', () => {
  it('begint met een intro waarin de tijd nog niet loopt', () => {
    const game = newGame();
    game.start(0);
    expect(game.snapshot(1500)).toMatchObject({ phase: 'intro', levelIndex: 0, remainingMs: 10_000, score: 0 });
    game.tick(2000);
    expect(game.snapshot(2000)).toMatchObject({ phase: 'playing', remainingMs: 10_000 });
    expect(game.snapshot(5000).remainingMs).toBe(7000);
  });

  it('de juiste figuur op tijd geeft punten met tijdsbonus', () => {
    const game = newGame();
    game.start(0);
    game.tick(2000);
    expect(game.confirm('hond', 5000)).toBe(170); // 7 s over → 100 + 70
    expect(game.snapshot(5000)).toMatchObject({ phase: 'won', score: 170 });
    expect(game.snapshot(5000).results).toEqual([{ figure: 'hond', success: true, points: 170, timeMs: 3000 }]);
  });

  it('de timer blijft staan na winnen en staat op 0 na te laat', () => {
    const game = newGame();
    game.start(0);
    game.tick(2000);
    game.confirm('hond', 5000);
    expect(game.snapshot(5500).remainingMs).toBe(7000);
    game.tick(6000); // volgende intro
    expect(game.snapshot(6000)).toMatchObject({ phase: 'intro', remainingMs: 5000 });
    game.tick(13_000); // intro 2 s + 5 s spelen voorbij
    expect(game.snapshot(13_000)).toMatchObject({ phase: 'lost', remainingMs: 0 });
  });

  it('een andere figuur telt niet', () => {
    const game = newGame();
    game.start(0);
    game.tick(2000);
    expect(game.confirm('vlinder', 3000)).toBeNull();
    expect(game.currentPhase).toBe('playing');
  });

  it('tijdens de intro telt niets', () => {
    const game = newGame();
    game.start(0);
    expect(game.confirm('hond', 1000)).toBeNull();
    expect(game.currentPhase).toBe('intro');
  });

  it('tijd op: level verloren, 0 punten, daarna het volgende level', () => {
    const game = newGame();
    game.start(0);
    game.tick(12_000); // intro 2 s + 10 s spelen
    expect(game.snapshot(12_000)).toMatchObject({ phase: 'lost', score: 0 });
    expect(game.snapshot(12_000).results[0]).toEqual({ figure: 'hond', success: false, points: 0, timeMs: null });
    game.tick(13_000);
    expect(game.snapshot(13_000)).toMatchObject({ phase: 'intro', levelIndex: 1, level: levels[1] });
  });

  it('een bevestiging net na de tijd is te laat', () => {
    const game = newGame();
    game.start(0);
    game.tick(2000);
    expect(game.confirm('hond', 12_000)).toBeNull();
    expect(game.currentPhase).toBe('lost');
  });

  it('speelt de hele route en eindigt met de totaalscore', () => {
    const game = newGame();
    game.start(0);
    game.tick(2000);
    game.confirm('hond', 4000); // 8 s over → 180
    game.tick(5000); // resultaat voorbij → intro level 2
    game.tick(7000); // intro voorbij → spelen
    game.confirm('vlinder', 8000); // 4 s over → 140
    game.tick(9000);
    const end = game.snapshot(9000);
    expect(end).toMatchObject({ phase: 'finished', score: 320, level: null });
    expect(end.results.map((r) => r.success)).toEqual([true, true]);
    expect(game.isRunning).toBe(false);
  });

  it('een lange onderbreking verwerkt alle verlopen fases in één tick', () => {
    const game = newGame();
    game.start(0);
    game.tick(60_000);
    const end = game.snapshot(60_000);
    expect(end.phase).toBe('finished');
    expect(end.results.map((r) => r.success)).toEqual([false, false]);
  });

  it('pauzeren zet de klok stil', () => {
    const game = newGame();
    game.start(0);
    game.tick(2000);
    game.pause(4000); // 8 s over
    game.tick(30_000);
    expect(game.snapshot(30_000)).toMatchObject({ phase: 'playing', remainingMs: 8000, paused: true });
    expect(game.confirm('hond', 30_000)).toBeNull(); // gepauzeerd: telt niet
    game.resume(30_000);
    expect(game.snapshot(31_000)).toMatchObject({ remainingMs: 7000, paused: false });
    expect(game.confirm('hond', 31_000)).toBe(170);
  });

  it('opnieuw starten wist score en resultaten', () => {
    const game = newGame();
    game.start(0);
    game.tick(2000);
    game.confirm('hond', 3000);
    game.start(10_000);
    expect(game.snapshot(10_000)).toMatchObject({ phase: 'intro', levelIndex: 0, score: 0, results: [] });
  });

  it('weigert een spel zonder levels', () => {
    expect(() => new Game([])).toThrow();
  });
});
