import { scoreForLevel, type LevelDef } from './levels';

/**
 * - `intro`: "Level 2: Konijn" wordt getoond, de tijd loopt nog niet.
 * - `playing`: de timer loopt; de figuur moet herkend worden voor de tijd op is.
 * - `won` / `lost`: kort resultaat, daarna het volgende level.
 * - `finished`: alle levels gespeeld.
 */
export type Phase = 'idle' | 'intro' | 'playing' | 'won' | 'lost' | 'finished';

export interface LevelResult {
  figure: string;
  success: boolean;
  points: number;
  /** Hoe lang je erover deed, of null als de tijd op was. */
  timeMs: number | null;
}

export interface GameSnapshot {
  phase: Phase;
  levelIndex: number;
  totalLevels: number;
  level: LevelDef | null;
  /** Resterende tijd in het huidige level (enkel zinvol tijdens `playing`). */
  remainingMs: number;
  score: number;
  results: readonly LevelResult[];
  paused: boolean;
}

export interface GameTiming {
  introMs: number;
  resultMs: number;
}

/**
 * De spelregels, los van de camera en de DOM: alles werkt met een tijdstip `now`
 * dat je meegeeft. Daardoor is het spel volledig te testen zonder echte timers.
 */
export class Game {
  private phase: Phase = 'idle';
  private levelIndex = 0;
  private phaseStart = 0;
  private pausedAt: number | null = null;
  private results: LevelResult[] = [];
  private readonly timing: GameTiming;

  constructor(
    readonly levels: readonly LevelDef[],
    timing: Partial<GameTiming> = {},
  ) {
    if (levels.length === 0) throw new Error('Een spel heeft minstens één level nodig.');
    this.timing = { introMs: 2000, resultMs: 1800, ...timing };
  }

  get currentPhase(): Phase {
    return this.phase;
  }

  get isRunning(): boolean {
    return this.phase !== 'idle' && this.phase !== 'finished';
  }

  start(now: number): void {
    this.levelIndex = 0;
    this.results = [];
    this.pausedAt = null;
    this.enter('intro', now);
  }

  /** Bv. als de app naar de achtergrond gaat: de klok staat stil tot resume(). */
  pause(now: number): void {
    if (this.isRunning && this.pausedAt === null) this.pausedAt = now;
  }

  resume(now: number): void {
    if (this.pausedAt === null) return;
    this.phaseStart += now - this.pausedAt;
    this.pausedAt = null;
  }

  /** Laat de tijd verder lopen; doet alle overgangen die intussen vervallen zijn. */
  tick(now: number): void {
    if (this.pausedAt !== null) return;
    for (let guard = 0; guard < 4 * this.levels.length + 4; guard++) {
      if (!this.advance(now)) return;
    }
  }

  /**
   * De trigger heeft een figuur bevestigd. Geeft de verdiende punten terug,
   * of null als ze niet telt (verkeerde figuur, niet aan het spelen, te laat).
   */
  confirm(className: string, now: number): number | null {
    this.tick(now);
    if (this.phase !== 'playing' || this.pausedAt !== null) return null;
    const level = this.levels[this.levelIndex];
    if (className !== level.figure) return null;

    const timeMs = now - this.phaseStart;
    const points = scoreForLevel(level.timeLimitMs - timeMs);
    this.results.push({ figure: level.figure, success: true, points, timeMs });
    this.enter('won', now);
    return points;
  }

  snapshot(now: number): GameSnapshot {
    const effectiveNow = this.pausedAt ?? now;
    const level = this.phase === 'idle' || this.phase === 'finished' ? null : this.levels[this.levelIndex];
    const remainingMs = level ? this.remaining(level, effectiveNow) : 0;
    return {
      phase: this.phase,
      levelIndex: this.levelIndex,
      totalLevels: this.levels.length,
      level,
      remainingMs,
      score: this.results.reduce((sum, r) => sum + r.points, 0),
      results: [...this.results],
      paused: this.pausedAt !== null,
    };
  }

  /** Resterende tijd: loopt tijdens het spelen, blijft staan na winnen, 0 na te laat. */
  private remaining(level: LevelDef, now: number): number {
    switch (this.phase) {
      case 'playing':
        return Math.max(0, level.timeLimitMs - (now - this.phaseStart));
      case 'won':
        return Math.max(0, level.timeLimitMs - (this.results.at(-1)?.timeMs ?? 0));
      case 'lost':
        return 0;
      default:
        return level.timeLimitMs;
    }
  }

  /** Eén overgang als die vervallen is; true als er iets veranderde. */
  private advance(now: number): boolean {
    const elapsed = now - this.phaseStart;
    switch (this.phase) {
      case 'intro':
        if (elapsed < this.timing.introMs) return false;
        this.enter('playing', this.phaseStart + this.timing.introMs);
        return true;
      case 'playing': {
        const level = this.levels[this.levelIndex];
        if (elapsed < level.timeLimitMs) return false;
        this.results.push({ figure: level.figure, success: false, points: 0, timeMs: null });
        this.enter('lost', this.phaseStart + level.timeLimitMs);
        return true;
      }
      case 'won':
      case 'lost':
        if (elapsed < this.timing.resultMs) return false;
        this.levelIndex++;
        if (this.levelIndex >= this.levels.length) {
          this.levelIndex = this.levels.length - 1;
          this.enter('finished', this.phaseStart + this.timing.resultMs);
        } else {
          this.enter('intro', this.phaseStart + this.timing.resultMs);
        }
        return true;
      default:
        return false;
    }
  }

  private enter(phase: Phase, at: number): void {
    this.phase = phase;
    this.phaseStart = at;
  }
}
