import * as tmImage from '@teachablemachine/image';
import type { Classifier, ClassifierInput, Prediction } from './types';

/**
 * Het echte model, geëxporteerd uit Teachable Machine (Export → TensorFlow.js → Download).
 * Het model draait volledig in de browser met TensorFlow.js: camerabeelden verlaten
 * het toestel nooit.
 */
export class TeachableMachineClassifier implements Classifier {
  readonly kind = 'teachable-machine' as const;
  readonly classes: readonly string[];

  private constructor(private readonly model: tmImage.CustomMobileNet) {
    this.classes = model.getClassLabels();
  }

  /** @param baseUrl map met model.json, metadata.json en weights.bin (eindigt op "/"). */
  static async load(baseUrl: string): Promise<TeachableMachineClassifier> {
    const model = await tmImage.load(`${baseUrl}model.json`, `${baseUrl}metadata.json`);
    return new TeachableMachineClassifier(model);
  }

  async predict(input: ClassifierInput): Promise<Prediction[]> {
    // flipped = false: de achtercamera spiegelt niet. Train je in Teachable Machine met
    // de webcam (die wel spiegelt), test dan of true betere resultaten geeft.
    return this.model.predict(input, false);
  }

  dispose(): void {
    this.model.dispose();
  }
}
