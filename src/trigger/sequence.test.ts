import { describe, expect, it } from 'vitest';
import type { Prediction } from '../classifier/types';
import { SequenceTrigger, type SequenceUpdate } from './sequence';

const sees = (className: string, probability = 0.95): Prediction[] => [
  { className, probability },
  { className: 'lege-muur', probability: 1 - probability },
];
const repeat = <T>(item: T, times: number): T[] => Array.from({ length: times }, () => item);
function play(trigger: SequenceTrigger, frames: Prediction[][], start = 0): SequenceUpdate[] {
  return frames.map((frame, i) => trigger.update(frame, start + i * 100));
}
const confirmedCount = (updates: SequenceUpdate[]) => updates.filter((u) => u.confirmed).length;

const flap = ['vlinder', 'vlinder-dicht', 'vlinder'];

describe('SequenceTrigger (beweging)', () => {
  it('bevestigt open → dicht → open', () => {
    const trigger = new SequenceTrigger(flap);
    const frames = [...repeat(sees('vlinder'), 5), ...repeat(sees('vlinder-dicht'), 5), ...repeat(sees('vlinder'), 5)];
    expect(confirmedCount(play(trigger, frames))).toBe(1);
  });

  it('een stilstaande figuur (zoals een foto) bevestigt nooit', () => {
    const trigger = new SequenceTrigger(flap);
    const updates = play(trigger, repeat(sees('vlinder'), 100));
    expect(confirmedCount(updates)).toBe(0);
    expect(updates.at(-1)!.state).toMatchObject({ completed: 1, expected: 'vlinder-dicht' });
  });

  it('te traag (buiten het tijdsvenster) telt niet', () => {
    const trigger = new SequenceTrigger(flap, { windowMs: 3000 });
    const frames = [...repeat(sees('vlinder'), 5), ...repeat(sees('vlinder-dicht'), 40), ...repeat(sees('vlinder'), 5)];
    expect(confirmedCount(play(trigger, frames))).toBe(0);
  });

  it('elke stap moet lang genoeg duren: één frame dicht is te kort', () => {
    const trigger = new SequenceTrigger(flap, { stepMs: 300 });
    const frames = [...repeat(sees('vlinder'), 5), sees('vlinder-dicht'), ...repeat(sees('vlinder'), 5)];
    expect(confirmedCount(play(trigger, frames))).toBe(0);
  });

  it('een stap onder de drempel telt niet', () => {
    const trigger = new SequenceTrigger(flap);
    const frames = [
      ...repeat(sees('vlinder'), 5),
      ...repeat(sees('vlinder-dicht', 0.8), 5),
      ...repeat(sees('vlinder'), 5),
    ];
    expect(confirmedCount(play(trigger, frames))).toBe(0);
  });

  it('herbegint na een bevestiging, zodat de beweging opnieuw kan', () => {
    const trigger = new SequenceTrigger(flap);
    const once = [...repeat(sees('vlinder'), 4), ...repeat(sees('vlinder-dicht'), 4), ...repeat(sees('vlinder'), 4)];
    const updates = play(trigger, [...once, ...repeat(sees('lege-muur'), 3), ...once]);
    expect(confirmedCount(updates)).toBe(2);
  });

  it('weigert een beweging van één stap of twee keer dezelfde stap na elkaar', () => {
    expect(() => new SequenceTrigger(['vlinder'])).toThrow();
    expect(() => new SequenceTrigger(['vlinder', 'vlinder'])).toThrow();
  });
});
