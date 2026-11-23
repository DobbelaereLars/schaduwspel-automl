// Test het echte SQL-schema in een Postgres-database in het geheugen (PGlite),
// zodat de controle op scores getest is zonder Supabase-account.
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';

const migration = readFileSync(new URL('./migrations/20261123000000_scores.sql', import.meta.url), 'utf8');

let db: PGlite;

beforeEach(async () => {
  db = new PGlite();
  // In Supabase bestaan deze rollen al.
  await db.exec(`create role anon nologin; create role authenticated nologin;`);
  await db.exec(migration);
});

const results = (...points: (number | null)[]) =>
  JSON.stringify(
    points.map((p, i) => ({ figure: `figuur${i}`, success: p !== null, points: p ?? 0, time_ms: p === null ? null : 1000 })),
  );

async function insertAsAnon(row: {
  player_name?: string;
  score: number;
  levels_won: number;
  levels_total: number;
  results: string;
  model_kind?: string;
}) {
  await db.exec('set role anon');
  try {
    await db.query(
      `insert into public.scores (player_name, score, levels_won, levels_total, results, model_kind)
       values ($1, $2, $3, $4, $5::jsonb, $6)`,
      [row.player_name ?? 'Lux', row.score, row.levels_won, row.levels_total, row.results, row.model_kind ?? 'teachable-machine'],
    );
  } finally {
    await db.exec('reset role');
  }
}

describe('scores-tabel', () => {
  it('aanvaardt een geldige score van een anonieme speler', async () => {
    await insertAsAnon({ score: 450, levels_won: 2, levels_total: 3, results: results(240, 210, null) });
    const { rows } = await db.query<{ score: number }>('select score from public.scores');
    expect(rows).toEqual([{ score: 450 }]);
  });

  it('weigert een score die niet de som van de punten is (valsspelen)', async () => {
    await expect(
      insertAsAnon({ score: 99_999, levels_won: 1, levels_total: 1, results: results(240) }),
    ).rejects.toThrow(/niet de som/);
  });

  it('weigert meer dan 250 punten voor één level', async () => {
    await expect(insertAsAnon({ score: 500, levels_won: 1, levels_total: 1, results: results(500) })).rejects.toThrow(
      /Ongeldig resultaat/,
    );
  });

  it('weigert punten voor een mislukt level', async () => {
    const cheat = JSON.stringify([{ figure: 'hond', success: false, points: 100, time_ms: null }]);
    await expect(insertAsAnon({ score: 100, levels_won: 0, levels_total: 1, results: cheat })).rejects.toThrow(
      /Ongeldig resultaat/,
    );
  });

  it('weigert een fout aantal levels of gewonnen levels', async () => {
    await expect(insertAsAnon({ score: 240, levels_won: 1, levels_total: 2, results: results(240) })).rejects.toThrow();
    await expect(insertAsAnon({ score: 240, levels_won: 0, levels_total: 1, results: results(240) })).rejects.toThrow(
      /levels_won/,
    );
  });

  it('weigert een te korte bijnaam en een onbekend model', async () => {
    await expect(
      insertAsAnon({ player_name: 'x', score: 0, levels_won: 0, levels_total: 1, results: results(null) }),
    ).rejects.toThrow();
    await expect(
      insertAsAnon({ model_kind: 'hack', score: 0, levels_won: 0, levels_total: 1, results: results(null) }),
    ).rejects.toThrow();
  });

  it('de server bepaalt het tijdstip', async () => {
    await db.exec('set role anon');
    await db.query(
      `insert into public.scores (player_name, score, levels_won, levels_total, results, model_kind, created_at)
       values ('Lux', 0, 0, 1, $1::jsonb, 'mock', '2000-01-01')`,
      [results(null)],
    );
    await db.exec('reset role');
    const { rows } = await db.query<{ year: number }>('select extract(year from created_at)::int as year from public.scores');
    expect(rows[0].year).toBeGreaterThan(2000);
  });

  it('anoniem mag lezen maar niet aanpassen of verwijderen', async () => {
    await insertAsAnon({ score: 240, levels_won: 1, levels_total: 1, results: results(240) });
    await db.exec('set role anon');
    try {
      const { rows } = await db.query('select * from public.scores');
      expect(rows).toHaveLength(1);
      await expect(db.query('update public.scores set score = 1140')).rejects.toThrow(/permission denied/);
      await expect(db.query('delete from public.scores')).rejects.toThrow(/permission denied/);
    } finally {
      await db.exec('reset role');
    }
  });
});
