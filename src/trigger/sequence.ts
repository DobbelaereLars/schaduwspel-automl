import type { Prediction } from '../classifier/types';
import { topPrediction } from '../classes';

export interface SequenceTriggerOptions {
  /** Minimale zekerheid per stap. Standaard 0.9. */
  threshold?: number;
  /** Hoe lang elke stap herkend moet worden. Standaard 300 ms. */
  stepMs?: number;
  /** Binnen hoeveel tijd na de eerste stap de hele reeks klaar moet zijn. Standaard 3000 ms. */
  windowMs?: number;
}

export interface SequenceState {
  /** Aantal stappen dat al gelukt is. */
  completed: number;
  total: number;
  /** De klasse die nu verwacht wordt. */
  expected: string;
}

export interface SequenceUpdate {
  state: SequenceState;
  confirmed?: boolean;
}

/**
 * Beweging als anti-foptruc: de figuur moet een reeks standen doorlopen, bv.
 * `['vlinder', 'vlinder-dicht', 'vlinder']` (vleugels open → dicht → open) binnen 3 seconden.
 * Een foto of een stilstaand scherm toont maar één stand en kan dit dus niet nadoen.
 *
 * Elke stand is een aparte klasse in Teachable Machine.
 */
export class SequenceTrigger {
  readonly threshold: number;
  readonly stepMs: number;
  readonly windowMs: number;
  private completed = 0;
  private stepSince: number | null = null;
  private startedAt: number | null = null;

  constructor(
    readonly steps: readonly string[],
    options: SequenceTriggerOptions = {},
  ) {
    if (steps.length < 2) throw new Error('Een beweging heeft minstens 2 stappen nodig.');
    if (steps.some((step, i) => i > 0 && step === steps[i - 1])) {
      throw new Error('Twee opeenvolgende stappen mogen niet dezelfde klasse zijn.');
    }
    this.threshold = options.threshold ?? 0.9;
    this.stepMs = options.stepMs ?? 300;
    this.windowMs = options.windowMs ?? 3000;
  }

  reset(): void {
    this.completed = 0;
    this.stepSince = null;
    this.startedAt = null;
  }

  update(predictions: readonly Prediction[], now: number): SequenceUpdate {
    if (this.startedAt !== null && now - this.startedAt > this.windowMs) {
      this.reset(); // te traag: de hele beweging opnieuw
    }

    const expected = this.steps[this.completed];
    const top = topPrediction(predictions);
    const seesExpected = top !== undefined && top.className === expected && top.probability >= this.threshold;

    if (!seesExpected) {
      this.stepSince = null;
      return { state: this.state() };
    }

    this.stepSince ??= now;
    if (now - this.stepSince < this.stepMs) return { state: this.state() };

    this.completed++;
    this.stepSince = null;
    if (this.completed === 1) this.startedAt = now;

    if (this.completed === this.steps.length) {
      this.reset();
      return { state: this.state(), confirmed: true };
    }
    return { state: this.state() };
  }

  private state(): SequenceState {
    return { completed: this.completed, total: this.steps.length, expected: this.steps[this.completed] };
  }
}
