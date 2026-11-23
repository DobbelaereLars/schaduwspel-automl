import type { Classifier, ClassifierInput, Prediction } from './classifier/types';

export type PredictionListener = (predictions: Prediction[]) => void;

export interface PredictionLoopOptions {
  /** Minimale tijd tussen twee voorspellingen. 100 ms ≈ 10 voorspellingen per seconde. */
  intervalMs?: number;
  /** Mag er nu voorspeld worden? Standaard: enkel als de pagina zichtbaar is en de video beeld heeft. */
  isReady?: () => boolean;
}

/**
 * Laat de classifier continu op het camerabeeld lopen en stuurt elke voorspelling
 * naar de luisteraars. Latere features (drempel, levels, punten) abonneren zich hierop.
 * Er loopt nooit meer dan één voorspelling tegelijk, ook niet op een trage gsm.
 */
export class PredictionLoop {
  private readonly listeners = new Set<PredictionListener>();
  private readonly intervalMs: number;
  private readonly isReady: () => boolean;
  private running = false;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly classifier: Classifier,
    private readonly input: ClassifierInput,
    options: PredictionLoopOptions = {},
  ) {
    this.intervalMs = options.intervalMs ?? 100;
    this.isReady = options.isReady ?? (() => defaultIsReady(input));
  }

  get isRunning(): boolean {
    return this.running;
  }

  subscribe(listener: PredictionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    void this.tick();
  }

  stop(): void {
    this.running = false;
    clearTimeout(this.timer);
    this.timer = undefined;
  }

  private async tick(): Promise<void> {
    if (!this.running) return;
    const startedAt = performance.now();

    if (this.isReady()) {
      try {
        const predictions = await this.classifier.predict(this.input);
        if (this.running) this.listeners.forEach((listener) => listener(predictions));
      } catch (error) {
        console.error('Voorspelling mislukt', error);
      }
    }

    if (!this.running) return;
    const wait = Math.max(0, this.intervalMs - (performance.now() - startedAt));
    this.timer = setTimeout(() => void this.tick(), wait);
  }
}

function defaultIsReady(input: ClassifierInput): boolean {
  if (document.hidden) return false;
  if (input instanceof HTMLVideoElement) {
    return input.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
  }
  return true;
}
