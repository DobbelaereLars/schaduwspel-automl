/** Eén voorspelling: de naam van een klasse en hoe zeker het model is (0–1). */
export interface Prediction {
  className: string;
  probability: number;
}

/** Wat een classifier kan bekijken: het live camerabeeld of een stilstaand beeld. */
export type ClassifierInput = HTMLVideoElement | HTMLCanvasElement | HTMLImageElement;

/**
 * Gemeenschappelijke interface voor het echte Teachable Machine-model en het nepmodel.
 * De rest van de app (trigger, levels, punten) kent enkel deze interface, dus het
 * nepmodel vervangen door het echte model verandert niets aan de spellogica.
 */
export interface Classifier {
  readonly kind: 'teachable-machine' | 'mock';
  readonly classes: readonly string[];
  predict(input: ClassifierInput): Promise<Prediction[]>;
  dispose?(): void;
}
