import { describe, expect, it } from 'vitest';
import { describeClass, sortPredictions, topPrediction } from './classes';
import { icons } from './icons';

describe('describeClass', () => {
  it('kent de figuren en de controleklassen', () => {
    expect(describeClass('hond')).toMatchObject({ label: 'Hond', control: false, icon: icons.Dog });
    expect(describeClass('vlinder')).toMatchObject({ label: 'Vlinder', control: false, icon: icons.Butterfly });
    expect(describeClass('lege-muur')).toMatchObject({ label: 'Lege muur', control: true });
    expect(describeClass('geen-figuur').control).toBe(true);
  });

  it('negeert hoofdletters en spaties uit Teachable Machine', () => {
    expect(describeClass(' Konijn ').label).toBe('Konijn');
  });

  it('toont een onbekende klasse zoals ze is, met een vraagteken-icoon', () => {
    expect(describeClass('hert')).toEqual({ label: 'hert', icon: icons.CircleHelp, control: false });
  });
});

describe('sortPredictions / topPrediction', () => {
  const predictions = [
    { className: 'hond', probability: 0.2 },
    { className: 'vogel', probability: 0.7 },
    { className: 'slak', probability: 0.1 },
  ];

  it('sorteert van hoog naar laag zonder de lijst te wijzigen', () => {
    expect(sortPredictions(predictions).map((p) => p.className)).toEqual(['vogel', 'hond', 'slak']);
    expect(predictions[0].className).toBe('hond');
  });

  it('geeft de hoogste voorspelling, of undefined bij een lege lijst', () => {
    expect(topPrediction(predictions)?.className).toBe('vogel');
    expect(topPrediction([])).toBeUndefined();
  });
});
