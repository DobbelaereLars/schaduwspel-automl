import { DEFAULT_CLASSES } from '../classes';
import type { Classifier, ClassifierInput, Prediction } from './types';

/**
 * Nepmodel zolang het echte Teachable Machine-model nog niet getraind is.
 * Het geeft voorspellingen in exact hetzelfde formaat als het echte model.
 *
 * - Zonder doel: willekeurige, lage zekerheden met een lichte voorkeur voor "lege-muur",
 *   zoals een camera die naar een muur zonder schaduw kijkt.
 * - Met een doel (setTarget): die klasse krijgt 90–99% zekerheid, zodat je de drempel,
 *   levels en punten kan testen alsof je de figuur echt maakt.
 */
export class MockClassifier implements Classifier {
  readonly kind = 'mock' as const;
  private target: string | null = null;

  constructor(
    readonly classes: readonly string[] = DEFAULT_CLASSES,
    private readonly random: () => number = Math.random,
  ) {
    if (classes.length < 2) throw new Error('Een model heeft minstens 2 klassen nodig.');
  }

  get currentTarget(): string | null {
    return this.target;
  }

  setTarget(className: string | null): void {
    if (className !== null && !this.classes.includes(className)) {
      throw new Error(`Onbekende klasse: ${className}`);
    }
    this.target = className;
  }

  async predict(_input?: ClassifierInput): Promise<Prediction[]> {
    const weights = this.classes.map(() => this.random());

    if (this.target === null) {
      const emptyWall = this.classes.indexOf('lege-muur');
      if (emptyWall >= 0) weights[emptyWall] += 1.5;
      return this.toPredictions(normalize(weights));
    }

    const targetIndex = this.classes.indexOf(this.target);
    const targetProbability = 0.9 + this.random() * 0.09;
    weights[targetIndex] = 0;
    const rest = normalize(weights).map((w) => w * (1 - targetProbability));
    rest[targetIndex] = targetProbability;
    return this.toPredictions(rest);
  }

  private toPredictions(probabilities: number[]): Prediction[] {
    return this.classes.map((className, i) => ({ className, probability: probabilities[i] }));
  }
}

function normalize(values: number[]): number[] {
  const total = values.reduce((sum, v) => sum + v, 0);
  if (total === 0) return values.map(() => 1 / values.length);
  return values.map((v) => v / total);
}
