import type { Prediction } from '../classifier/types';
import { topPrediction } from '../classes';

export interface HoldTriggerOptions {
  /** Minimale zekerheid (0–1) voor een frame telt. Standaard 0.9 = 90%. */
  threshold?: number;
  /** Hoe lang de figuur onafgebroken herkend moet worden. Standaard 1500 ms. */
  holdMs?: number;
  /**
   * Hoe lang de herkenning even mag wegvallen zonder dat de teller herbegint.
   * Een model flikkert soms één frame; zonder marge is 1,5 s vasthouden bijna onmogelijk.
   */
  graceMs?: number;
  /** Welke klassen mogen triggeren. Standaard alles; de app sluit de controleklassen uit. */
  isEligible?: (className: string) => boolean;
}

export type TriggerState =
  | { status: 'idle' }
  | { status: 'holding'; className: string; progress: number }
  | { status: 'confirmed'; className: string };

export interface TriggerUpdate {
  state: TriggerState;
  /** Enkel in het frame waarin de figuur bevestigd wordt. */
  confirmed?: string;
}

type Internal =
  | { status: 'idle' }
  | { status: 'holding'; className: string; since: number; lastSeen: number }
  | { status: 'confirmed'; className: string; lastSeen: number };

/**
 * Drempel + tijdsvenster: een figuur telt pas als ze de hoogste voorspelling is,
 * met minstens `threshold` zekerheid, gedurende `holdMs` aan één stuk.
 * Eén toevallige frame van 95% volstaat dus niet.
 *
 * Na een bevestiging moet de figuur eerst verdwijnen voor ze opnieuw kan tellen,
 * zodat één keer de figuur tonen niet tien keer punten geeft.
 */
export class HoldTrigger {
  readonly threshold: number;
  readonly holdMs: number;
  readonly graceMs: number;
  private readonly isEligible: (className: string) => boolean;
  private target: string | null = null;
  private state: Internal = { status: 'idle' };

  constructor(options: HoldTriggerOptions = {}) {
    this.threshold = options.threshold ?? 0.9;
    this.holdMs = options.holdMs ?? 1500;
    this.graceMs = options.graceMs ?? 250;
    this.isEligible = options.isEligible ?? (() => true);
    if (this.threshold <= 0 || this.threshold > 1) throw new Error('threshold moet tussen 0 en 1 liggen');
    if (this.holdMs < 0 || this.graceMs < 0) throw new Error('holdMs en graceMs mogen niet negatief zijn');
  }

  /** Enkel deze figuur telt (bv. de figuur van het huidige level); null = elke figuur. */
  setTarget(className: string | null): void {
    this.target = className;
    this.reset();
  }

  reset(): void {
    this.state = { status: 'idle' };
  }

  update(predictions: readonly Prediction[], now: number): TriggerUpdate {
    const candidate = this.candidate(predictions);
    const s = this.state;

    if (s.status === 'confirmed') {
      if (candidate === s.className) {
        s.lastSeen = now;
        return { state: this.publicState(now) };
      }
      if (now - s.lastSeen <= this.graceMs) return { state: this.publicState(now) };
      this.state = { status: 'idle' }; // losgelaten: vanaf nu mag het opnieuw tellen
    }

    if (this.state.status === 'holding') {
      const holding = this.state;
      if (candidate === holding.className) {
        holding.lastSeen = now;
        if (now - holding.since >= this.holdMs) {
          this.state = { status: 'confirmed', className: holding.className, lastSeen: now };
          return { state: this.publicState(now), confirmed: holding.className };
        }
        return { state: this.publicState(now) };
      }
      if (candidate === null && now - holding.lastSeen <= this.graceMs) {
        return { state: this.publicState(now) };
      }
      this.state = { status: 'idle' }; // weggevallen of een andere figuur: opnieuw beginnen
    }

    if (candidate !== null) {
      this.state = { status: 'holding', className: candidate, since: now, lastSeen: now };
      if (this.holdMs === 0) {
        this.state = { status: 'confirmed', className: candidate, lastSeen: now };
        return { state: this.publicState(now), confirmed: candidate };
      }
    }
    return { state: this.publicState(now) };
  }

  private candidate(predictions: readonly Prediction[]): string | null {
    const top = topPrediction(predictions);
    if (!top || top.probability < this.threshold) return null;
    if (!this.isEligible(top.className)) return null;
    if (this.target !== null && top.className !== this.target) return null;
    return top.className;
  }

  private publicState(now: number): TriggerState {
    const s = this.state;
    switch (s.status) {
      case 'idle':
        return { status: 'idle' };
      case 'holding':
        return {
          status: 'holding',
          className: s.className,
          progress: Math.min(1, (now - s.since) / this.holdMs),
        };
      case 'confirmed':
        return { status: 'confirmed', className: s.className };
    }
  }
}
