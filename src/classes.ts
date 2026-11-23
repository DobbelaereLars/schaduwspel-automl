import type { Prediction } from './classifier/types';
import { icons, type IconNode } from './icons';

/**
 * Klassenamen zoals je ze in Teachable Machine invult. Gebruik exact deze namen,
 * dan herkent de app ze en toont ze een mooi label.
 */
export const DEFAULT_CLASSES = [
  'hond',
  'konijn',
  'vogel',
  'slak',
  'vlinder',
  'lege-muur',
  'geen-figuur',
] as const;

export interface ClassInfo {
  label: string;
  /** Lucide-icoon voor deze klasse. */
  icon: IconNode;
  /** true voor de controleklassen: die leveren nooit punten op. */
  control: boolean;
}

const CLASS_INFO: Record<string, ClassInfo> = {
  hond: { label: 'Hond', icon: icons.Dog, control: false },
  konijn: { label: 'Konijn', icon: icons.Rabbit, control: false },
  vogel: { label: 'Vogel', icon: icons.Bird, control: false },
  slak: { label: 'Slak', icon: icons.Snail, control: false },
  vlinder: { label: 'Vlinder', icon: icons.Butterfly, control: false },
  'lege-muur': { label: 'Lege muur', icon: icons.BrickWall, control: true },
  'geen-figuur': { label: 'Geen figuur', icon: icons.Hand, control: true },
};

/** Label en icoon voor een klasse; onbekende namen (bv. een extra klasse) tonen we zoals ze zijn. */
export function describeClass(className: string): ClassInfo {
  return CLASS_INFO[className.trim().toLowerCase()] ?? { label: className, icon: icons.CircleHelp, control: false };
}

/** Voorspellingen van hoog naar laag, zonder de originele lijst te wijzigen. */
export function sortPredictions(predictions: readonly Prediction[]): Prediction[] {
  return [...predictions].sort((a, b) => b.probability - a.probability);
}

export function topPrediction(predictions: readonly Prediction[]): Prediction | undefined {
  return sortPredictions(predictions)[0];
}
