import { describe, expect, it } from 'vitest';
import type { Prediction } from '../classifier/types';
import { HoldTrigger, type HoldTriggerOptions, type TriggerUpdate } from './hold';

/** Zoals in de app: controleklassen tellen nooit. */
const newTrigger = (options: HoldTriggerOptions = {}) =>
  new HoldTrigger({ isEligible: (c) => c !== 'lege-muur' && c !== 'geen-figuur', ...options });

/** Voorspellingen waarin `className` de gegeven zekerheid heeft (rest: 'lege-muur'). */
const sees = (className: string, probability: number): Prediction[] => [
  { className, probability },
  { className: 'lege-muur', probability: 1 - probability },
];
const nothing = sees('lege-muur', 0.95);

/** Speelt frames af om de 100 ms (zoals de app, ~10 per seconde). */
function play(trigger: HoldTrigger, frames: Prediction[][], start = 0): TriggerUpdate[] {
  return frames.map((frame, i) => trigger.update(frame, start + i * 100));
}
const repeat = <T>(item: T, times: number): T[] => Array.from({ length: times }, () => item);
const confirmations = (updates: TriggerUpdate[]) => updates.filter((u) => u.confirmed).map((u) => u.confirmed);

describe('HoldTrigger', () => {
  it('bevestigt pas na 1,5 s onafgebroken boven 90%', () => {
    const trigger = newTrigger({ graceMs: 0 });
    const updates = play(trigger, repeat(sees('vlinder', 0.95), 17)); // t = 0 … 1600 ms
    expect(updates[14].state).toMatchObject({ status: 'holding', progress: 1400 / 1500 });
    expect(updates[15].confirmed).toBe('vlinder'); // t = 1500
    expect(confirmations(updates)).toEqual(['vlinder']);
    expect(updates[16].state).toEqual({ status: 'confirmed', className: 'vlinder' });
  });

  it('één toevallige frame van 99% volstaat niet', () => {
    const trigger = newTrigger();
    const updates = play(trigger, [sees('hond', 0.99), ...repeat(nothing, 20)]);
    expect(confirmations(updates)).toEqual([]);
    expect(updates.at(-1)!.state).toEqual({ status: 'idle' });
  });

  it('net onder de drempel (89%) telt niet', () => {
    const trigger = newTrigger();
    expect(confirmations(play(trigger, repeat(sees('hond', 0.89), 30)))).toEqual([]);
  });

  it('precies op de drempel (90%) telt wel', () => {
    const trigger = newTrigger();
    expect(confirmations(play(trigger, repeat(sees('hond', 0.9), 16)))).toEqual(['hond']);
  });

  it('vergeeft één flikkerend frame binnen de marge', () => {
    const trigger = newTrigger({ graceMs: 250 });
    const frames = [...repeat(sees('slak', 0.95), 8), nothing, ...repeat(sees('slak', 0.95), 8)];
    expect(confirmations(play(trigger, frames))).toEqual(['slak']);
  });

  it('begint opnieuw als de figuur langer dan de marge wegvalt', () => {
    const trigger = newTrigger({ graceMs: 250 });
    const frames = [...repeat(sees('slak', 0.95), 10), ...repeat(nothing, 4), ...repeat(sees('slak', 0.95), 10)];
    const updates = play(trigger, frames);
    expect(confirmations(updates)).toEqual([]);
    expect(updates.at(-1)!.state).toMatchObject({ status: 'holding', className: 'slak' });
  });

  it('wisselen naar een andere figuur zet de teller terug op nul', () => {
    const trigger = newTrigger();
    const updates = play(trigger, [...repeat(sees('hond', 0.95), 10), ...repeat(sees('konijn', 0.95), 10)]);
    expect(confirmations(updates)).toEqual([]);
    expect(updates.at(-1)!.state).toMatchObject({ status: 'holding', className: 'konijn' });
  });

  it('geeft maar één bevestiging zolang je de figuur blijft tonen', () => {
    const trigger = newTrigger();
    expect(confirmations(play(trigger, repeat(sees('vogel', 0.95), 100)))).toEqual(['vogel']);
  });

  it('na loslaten kan dezelfde figuur opnieuw tellen', () => {
    const trigger = newTrigger({ graceMs: 250 });
    const frames = [
      ...repeat(sees('vogel', 0.95), 16),
      ...repeat(nothing, 5),
      ...repeat(sees('vogel', 0.95), 16),
    ];
    expect(confirmations(play(trigger, frames))).toEqual(['vogel', 'vogel']);
  });

  it('controleklassen kunnen nooit triggeren', () => {
    const trigger = newTrigger();
    const frames = [...repeat(nothing, 20), ...repeat(sees('geen-figuur', 0.99), 20)];
    expect(confirmations(play(trigger, frames))).toEqual([]);
  });

  it('met een doel telt enkel die figuur', () => {
    const trigger = newTrigger();
    trigger.setTarget('vlinder');
    expect(confirmations(play(trigger, repeat(sees('hond', 0.99), 20)))).toEqual([]);
    expect(confirmations(play(trigger, repeat(sees('vlinder', 0.99), 20), 5000))).toEqual(['vlinder']);
  });

  it('kijkt enkel naar de hoogste voorspelling', () => {
    const trigger = newTrigger();
    const frame: Prediction[] = [
      { className: 'lege-muur', probability: 0.02 },
      { className: 'hond', probability: 0.97 },
      { className: 'konijn', probability: 0.01 },
    ];
    expect(confirmations(play(trigger, repeat(frame, 16)))).toEqual(['hond']);
  });

  it('reset() wist een bezig vasthouden', () => {
    const trigger = newTrigger();
    play(trigger, repeat(sees('hond', 0.95), 10));
    trigger.reset();
    expect(trigger.update(nothing, 1000).state).toEqual({ status: 'idle' });
  });

  it('zonder isEligible mag elke klasse triggeren', () => {
    const trigger = new HoldTrigger();
    expect(confirmations(play(trigger, repeat(nothing, 16)))).toEqual(['lege-muur']);
  });

  it('weigert ongeldige instellingen', () => {
    expect(() => new HoldTrigger({ threshold: 0 })).toThrow();
    expect(() => new HoldTrigger({ threshold: 1.5 })).toThrow();
    expect(() => new HoldTrigger({ holdMs: -1 })).toThrow();
  });
});
