import { MockClassifier } from './mock';
import type { Classifier } from './types';

export type { Classifier, ClassifierInput, Prediction } from './types';
export { MockClassifier } from './mock';

export interface LoadClassifierOptions {
  /** Map met de Teachable Machine-export, eindigt op "/". */
  modelBaseUrl: string;
  /** Gebruik altijd het nepmodel (bv. via ?mock in de URL). */
  forceMock?: boolean;
  fetchFn?: typeof fetch;
}

export interface LoadedClassifier {
  classifier: Classifier;
  /** Waarom het nepmodel gebruikt wordt; leeg bij het echte model. */
  fallbackReason?: string;
}

/**
 * Laadt het echte model als public/model/ een Teachable Machine-export bevat,
 * en valt anders terug op het nepmodel. TensorFlow.js wordt enkel ingeladen als er
 * echt een model is, zodat de app in nepmodus snel start.
 */
export async function loadClassifier(options: LoadClassifierOptions): Promise<LoadedClassifier> {
  const { modelBaseUrl, forceMock = false, fetchFn = fetch } = options;

  if (forceMock) {
    return { classifier: new MockClassifier(), fallbackReason: 'Nepmodel gekozen via ?mock in de URL.' };
  }

  try {
    const response = await fetchFn(`${modelBaseUrl}metadata.json`, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    // Een ontbrekend bestand geeft op sommige hosts index.html terug: dat faalt hier.
    const metadata: unknown = await response.json();
    if (!hasLabels(metadata)) throw new Error('metadata.json bevat geen labels');
  } catch {
    return {
      classifier: new MockClassifier(),
      fallbackReason: 'Nog geen model gevonden in public/model/, dus het nepmodel draait.',
    };
  }

  try {
    const { TeachableMachineClassifier } = await import('./teachable');
    return { classifier: await TeachableMachineClassifier.load(modelBaseUrl) };
  } catch (error) {
    console.error('Model laden mislukt', error);
    return {
      classifier: new MockClassifier(),
      fallbackReason: 'Het model in public/model/ kon niet geladen worden, dus het nepmodel draait.',
    };
  }
}

function hasLabels(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { labels?: unknown }).labels) &&
    (value as { labels: unknown[] }).labels.length >= 2
  );
}
