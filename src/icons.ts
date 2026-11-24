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
 * Lucide heeft geen zwaan, dus dit is een eigen icoon in dezelfde stijl
 * (24×24, lijndikte 2, ronde uiteinden, kijkt naar rechts zoals Lucide's Bird):
 * kop met snavel, S-vormige hals, lijf en vleugellijn.
 */
const Swan: IconNode = [
  ['path', { d: 'M16.5 10.2C14.4 9.5 13 8 13 6a3 3 0 0 1 5.8-1.1L21 6l-2 .9' }],
  ['path', { d: 'M3 11c0 5 3.5 8 9 8 4.4 0 7-2.5 7-5.5 0-1.6-.9-2.8-2.5-3.3' }],
  ['path', { d: 'M3 11c2.6 1.7 6.2 2.3 10.5 1.4' }],
];

/** Enkel de iconen die we gebruiken, zodat de bundel klein blijft. */
export const icons = {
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
  Swan,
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
