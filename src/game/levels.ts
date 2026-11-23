export interface LevelDef {
  /** Klassenaam uit Teachable Machine die je moet maken. */
  figure: string;
  /** Tijd om de figuur te maken (inclusief de 1,5 s vasthouden). */
  timeLimitMs: number;
}

/**
 * De route: van makkelijke figuren met veel tijd naar moeilijkere met minder tijd.
 * Hond en konijn lukken met één hand; vogel en vlinder vragen twee handen.
 */
export const LEVELS: readonly LevelDef[] = [
  { figure: 'hond', timeLimitMs: 15_000 },
  { figure: 'konijn', timeLimitMs: 15_000 },
  { figure: 'slak', timeLimitMs: 12_000 },
  { figure: 'vogel', timeLimitMs: 12_000 },
  { figure: 'vlinder', timeLimitMs: 10_000 },
];

export const POINTS = {
  /** Punten voor een gelukte figuur. */
  base: 100,
  /** Extra punten per seconde die je over hebt. */
  perSecondLeft: 10,
} as const;

/** Punten voor een gelukt level: basis + bonus per (begonnen) seconde die overblijft. */
export function scoreForLevel(remainingMs: number): number {
  return POINTS.base + Math.ceil(Math.max(0, remainingMs) / 1000) * POINTS.perSecondLeft;
}

/**
 * Enkel levels waarvan het model de figuur kent. Train je bv. geen slak,
 * dan valt dat level weg in plaats van onmogelijk te zijn.
 * De figuur krijgt de exacte schrijfwijze van het model (bv. "Hond"), want de trigger
 * vergelijkt letterlijk met de klassenaam.
 */
export function levelsFor(classes: readonly string[], levels: readonly LevelDef[] = LEVELS): LevelDef[] {
  const byKey = new Map(classes.map((c) => [c.trim().toLowerCase(), c]));
  return levels.flatMap((level) => {
    const actual = byKey.get(level.figure);
    return actual === undefined ? [] : [{ ...level, figure: actual }];
  });
}
