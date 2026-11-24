import { describe, expect, it } from 'vitest';
import { DEFAULT_CLASSES, topPrediction } from '../classes';
import { seededRandom } from '../test/random';
import { MockClassifier } from './mock';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

describe('MockClassifier', () => {
  it('geeft één voorspelling per klasse, in hetzelfde formaat als Teachable Machine', async () => {
    const mock = new MockClassifier(DEFAULT_CLASSES, seededRandom(1));
    const predictions = await mock.predict();
    expect(predictions.map((p) => p.className)).toEqual([...DEFAULT_CLASSES]);
    for (const p of predictions) {
      expect(p.probability).toBeGreaterThanOrEqual(0);
      expect(p.probability).toBeLessThanOrEqual(1);
    }
  });

  it('zekerheden tellen op tot 100%, met en zonder doel', async () => {
    const mock = new MockClassifier(DEFAULT_CLASSES, seededRandom(2));
    for (const target of [null, 'hond', 'lege-muur']) {
      mock.setTarget(target);
      for (let i = 0; i < 50; i++) {
        expect(sum((await mock.predict()).map((p) => p.probability))).toBeCloseTo(1, 10);
      }
    }
  });

  it('met een doel krijgt die klasse 90–99% en wint altijd', async () => {
    const mock = new MockClassifier(DEFAULT_CLASSES, seededRandom(3));
    mock.setTarget('vogel');
    for (let i = 0; i < 100; i++) {
      const predictions = await mock.predict();
      const top = topPrediction(predictions)!;
      expect(top.className).toBe('vogel');
      expect(top.probability).toBeGreaterThanOrEqual(0.9);
      expect(top.probability).toBeLessThan(0.99);
    }
  });

  it('zonder doel haalt geen enkele figuur de drempel van 90%', async () => {
    const mock = new MockClassifier(DEFAULT_CLASSES, seededRandom(4));
    for (let i = 0; i < 200; i++) {
      const predictions = await mock.predict();
      const figures = predictions.filter((p) => p.className !== 'lege-muur');
      expect(Math.max(...figures.map((p) => p.probability))).toBeLessThan(0.9);
    }
  });

  it('weigert een onbekende klasse en minder dan 2 klassen', () => {
    const mock = new MockClassifier();
    expect(() => mock.setTarget('olifant')).toThrow('Onbekende klasse');
    expect(() => new MockClassifier(['hond'])).toThrow('minstens 2 klassen');
  });

  it('setTarget(null) zet terug op willekeurig', () => {
    const mock = new MockClassifier();
    mock.setTarget('slak');
    expect(mock.currentTarget).toBe('slak');
    mock.setTarget(null);
    expect(mock.currentTarget).toBeNull();
  });
});
