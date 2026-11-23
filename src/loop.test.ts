import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Classifier, ClassifierInput, Prediction } from './classifier/types';
import { PredictionLoop } from './loop';

const input = {} as ClassifierInput;

function fakeClassifier(predict: () => Promise<Prediction[]>): Classifier {
  return { kind: 'mock', classes: ['a', 'b'], predict: vi.fn(predict) };
}

const result: Prediction[] = [
  { className: 'a', probability: 0.8 },
  { className: 'b', probability: 0.2 },
];

describe('PredictionLoop', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('voorspelt herhaaldelijk en stuurt elk resultaat naar de luisteraars', async () => {
    const classifier = fakeClassifier(async () => result);
    const loop = new PredictionLoop(classifier, input, { intervalMs: 100, isReady: () => true });
    const listener = vi.fn();
    loop.subscribe(listener);

    loop.start();
    await vi.advanceTimersByTimeAsync(350);
    loop.stop();

    expect(listener).toHaveBeenCalledTimes(4); // t = 0, 100, 200, 300
    expect(listener).toHaveBeenLastCalledWith(result);
  });

  it('start nooit een tweede voorspelling terwijl de eerste nog loopt', async () => {
    let active = 0;
    let maxActive = 0;
    const classifier = fakeClassifier(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 250)); // trage gsm
      active--;
      return result;
    });
    const loop = new PredictionLoop(classifier, input, { intervalMs: 50, isReady: () => true });
    loop.start();
    loop.start(); // dubbel starten mag geen tweede lus maken
    await vi.advanceTimersByTimeAsync(1000);
    loop.stop();
    expect(maxActive).toBe(1);
  });

  it('voorspelt niet zolang de camera niet klaar is', async () => {
    let ready = false;
    const classifier = fakeClassifier(async () => result);
    const loop = new PredictionLoop(classifier, input, { intervalMs: 100, isReady: () => ready });
    loop.start();
    await vi.advanceTimersByTimeAsync(300);
    expect(classifier.predict).not.toHaveBeenCalled();
    ready = true;
    await vi.advanceTimersByTimeAsync(100);
    loop.stop();
    expect(classifier.predict).toHaveBeenCalled();
  });

  it('stuurt na stop() niets meer, ook niet van een voorspelling die nog bezig was', async () => {
    const classifier = fakeClassifier(
      () => new Promise((resolve) => setTimeout(() => resolve(result), 200)),
    );
    const loop = new PredictionLoop(classifier, input, { intervalMs: 100, isReady: () => true });
    const listener = vi.fn();
    loop.subscribe(listener);
    loop.start();
    await vi.advanceTimersByTimeAsync(50);
    loop.stop();
    await vi.advanceTimersByTimeAsync(1000);
    expect(listener).not.toHaveBeenCalled();
    expect(loop.isRunning).toBe(false);
  });

  it('blijft draaien als een voorspelling faalt', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    let calls = 0;
    const classifier = fakeClassifier(async () => {
      if (++calls === 1) throw new Error('kapot frame');
      return result;
    });
    const loop = new PredictionLoop(classifier, input, { intervalMs: 100, isReady: () => true });
    const listener = vi.fn();
    loop.subscribe(listener);
    loop.start();
    await vi.advanceTimersByTimeAsync(150);
    loop.stop();
    expect(error).toHaveBeenCalledOnce();
    expect(listener).toHaveBeenCalledWith(result);
    error.mockRestore();
  });

  it('unsubscribe stopt de meldingen voor die luisteraar', async () => {
    const loop = new PredictionLoop(fakeClassifier(async () => result), input, {
      intervalMs: 100,
      isReady: () => true,
    });
    const listener = vi.fn();
    const unsubscribe = loop.subscribe(listener);
    unsubscribe();
    loop.start();
    await vi.advanceTimersByTimeAsync(250);
    loop.stop();
    expect(listener).not.toHaveBeenCalled();
  });
});
