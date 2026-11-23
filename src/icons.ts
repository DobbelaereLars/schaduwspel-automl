import {
  ArrowLeft,
  BrainCircuit,
  BrickWall,
  Bird,
  Camera,
  CameraOff,
  CircleCheck,
  CircleHelp,
  CircleX,
  CloudOff,
  CloudUpload,
  createElement,
  createIcons,
  Dog,
  FlaskConical,
  Hand,
  LampDesk,
  Medal,
  Play,
  Rabbit,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Smartphone,
  Snail,
  Star,
  Timer,
  TriangleAlert,
  Trophy,
  WifiOff,
} from 'lucide';

export type IconNode = Parameters<typeof createElement>[0];

/**
 * Lucide heeft geen vlinder, dus dit is een eigen icoon in dezelfde stijl
 * (24×24, lijndikte 2, ronde uiteinden), gebaseerd op het logo.
 */
const Butterfly: IconNode = [
  ['path', { d: 'M12 8v11' }],
  ['path', { d: 'm12 8-2-4' }],
  ['path', { d: 'm12 8 2-4' }],
  ['path', { d: 'M12 11C10.5 7.5 7.5 6 5 6 3 6 2.5 7.5 3 9c.6 2 3.5 3.5 9 3' }],
  ['path', { d: 'M12 11c1.5-3.5 4.5-5 7-5 2 0 2.5 1.5 2 3-.6 2-3.5 3.5-9 3' }],
  ['path', { d: 'M12 13c-3 0-5.5 1-6 3s1 3.5 3 3c1.5-.4 2.5-2 3-4' }],
  ['path', { d: 'M12 13c3 0 5.5 1 6 3s-1 3.5-3 3c-1.5-.4-2.5-2-3-4' }],
];

/** Enkel de iconen die we gebruiken, zodat de bundel klein blijft. */
export const icons = {
  ArrowLeft,
  BrainCircuit,
  BrickWall,
  Bird,
  Butterfly,
  Camera,
  CameraOff,
  CircleCheck,
  CircleHelp,
  CircleX,
  CloudOff,
  CloudUpload,
  Dog,
  FlaskConical,
  Hand,
  LampDesk,
  Medal,
  Play,
  Rabbit,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Shuffle,
  Smartphone,
  Snail,
  Star,
  Timer,
  TriangleAlert,
  Trophy,
  WifiOff,
} satisfies Record<string, IconNode>;

/** Maakt een Lucide-icoon als SVG-element (decoratief, dus verborgen voor schermlezers). */
export function icon(node: IconNode, className = 'icon'): SVGElement {
  return createElement(node, { class: className, 'aria-hidden': 'true' });
}

/** Vervangt alle <i data-lucide="..."> in de HTML door het juiste icoon. */
export function renderStaticIcons(): void {
  createIcons({ icons, attrs: { class: 'icon', 'aria-hidden': 'true' } });
}
