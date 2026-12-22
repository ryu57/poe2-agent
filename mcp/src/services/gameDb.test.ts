import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearLatestGameVersion,
  describeAge,
  ensureDataset,
  isReady,
  latestGameVersion,
  readDb,
  readTables,
  staleReason,
  writeDataset,
  type Dataset,
  type TableInfo,
} from './gameDb.js';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 21);

interface Data {
  rows: string[];
  gameVersion: string | null;
}

function dataset(name: string, extra: Partial<Dataset<Data>> = {}): Dataset<Data> {
  return {
    name,
    schema: '1',
    tables: [`${name}_row`],
    description: name,
    download: vi.fn(async () => ({ rows: ['downloaded'], gameVersion: '1.0.0' })),
    fill(db: DatabaseSync, data: Data) {
      if (data.rows.length === 0) throw new Error('empty');
      db.exec(`CREATE TABLE ${name}_row (text TEXT)`);
      const add = db.prepare(`INSERT INTO ${name}_row VALUES (?)`);
      for (const row of data.rows) add.run(row);
      return [
        {
          name: `${name}_row`,
          source: 'https://example.com',
          sourceVersion: 'v1',
          rows: data.rows.length,
        },
      ];
    },
    ...extra,
  };
}

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'gamedb-'));
  file = path.join(dir, 'game.db');
  vi.stubEnv('POE2_GAME_DB', file);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  clearLatestGameVersion();
  await rm(dir, { recursive: true, force: true });
});

describe('writeDataset', () => {
  it('logs each table and keeps other datasets', async () => {
    const a = dataset('a');
    const b = dataset('b');
    await writeDataset(a, { rows: ['x', 'y'], gameVersion: '1.0.0' }, file, NOW);
    const tables = await writeDataset(b, { rows: ['z'], gameVersion: null }, file, NOW + 1);
    expect(tables).toEqual([
      {
        name: 'b_row',
        dataset: 'b',
        source: 'https://example.com',
        sourceVersion: 'v1',
        gameVersion: null,
        downloadedAt: NOW + 1,
        rows: 1,
      },
    ]);
    expect(readDb((db) => readTables(db), file).map((t) => [t.name, t.rows])).toEqual([
      ['a_row', 2],
      ['b_row', 1],
    ]);
  });

  it('keeps the old tables when filling fails', async () => {
    const a = dataset('a');
    await writeDataset(a, { rows: ['x'], gameVersion: null }, file, NOW);
    await expect(writeDataset(a, { rows: [], gameVersion: null }, file)).rejects.toThrow('empty');
    const rows = readDb((db) => db.prepare('SELECT text FROM a_row').all(), file);
    expect(rows).toEqual([{ text: 'x' }]);
    expect(readDb((db) => readTables(db), file)[0]!.downloadedAt).toBe(NOW);
  });

  it('starts over when the file is not a database', async () => {
    await writeFile(file, 'not a database');
    await writeDataset(dataset('a'), { rows: ['x'], gameVersion: null }, file);
    expect(isReady(dataset('a'), file)).toBe(true);
  });
});

describe('ensureDataset', () => {
  it('builds a dataset once, and again when its schema changes or when asked', async () => {
    const a = dataset('a');
    await ensureDataset(a);
    await ensureDataset(a);
    expect(a.download).toHaveBeenCalledTimes(1);
    await ensureDataset({ ...a, schema: '2' });
    expect(a.download).toHaveBeenCalledTimes(2);
    await ensureDataset({ ...a, schema: '2' }, { refresh: true });
    expect(a.download).toHaveBeenCalledTimes(3);
  });

  it('is not ready while missing', () => {
    expect(isReady(dataset('a'), file)).toBe(false);
  });
});

describe('age', () => {
  const table = (extra: Partial<TableInfo> = {}): TableInfo => ({
    name: 'mod',
    dataset: 'affixes',
    source: 'x',
    sourceVersion: 'updated 2026-12-20',
    gameVersion: '1.0.0.5',
    downloadedAt: NOW,
    rows: 1,
    ...extra,
  });

  it('flags tables older than two weeks or than the newest game version', () => {
    expect(staleReason(table(), '1.0.0.5', NOW + DAY)).toBeNull();
    expect(staleReason(table(), '1.0.0.10', NOW)).toBe(
      'game version 1.0.0.10 is out, this copy is from 1.0.0.5',
    );
    expect(staleReason(table(), '1.0.0.4', NOW)).toBeNull();
    expect(staleReason(table(), null, NOW + 15 * DAY)).toBe('downloaded 15 days ago');
    expect(staleReason(table({ gameVersion: null }), '2.0', NOW)).toBeNull();
  });

  it('describes tables downloaded together on one line', () => {
    vi.useFakeTimers({ now: NOW + 20 * DAY });
    try {
      const lines = describeAge(
        [
          table(),
          table({ name: 'base' }),
          table({ name: 'unique_item', sourceVersion: 'Path of Building 2026-12-19' }),
        ],
        null,
      );
      expect(lines).toEqual([
        '*affixes data downloaded 2026-12-21 (20 days ago), game version 1.0.0.5. Source: ' +
          'updated 2026-12-20 (mod, base); Path of Building 2026-12-19 (unique_item).*',
        '**affixes data may be out of date: downloaded 20 days ago. Pass `refresh: true` or run ' +
          '`npm run affixes -- affixes`.**',
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('checks the newest game version once and remembers it', async () => {
    const fetchMock = vi.fn(async () => new Response('<p>RePoE - PoE2 version 1.0.0.6</p>'));
    vi.stubGlobal('fetch', fetchMock);
    expect(await latestGameVersion()).toBe('1.0.0.6');
    expect(await latestGameVersion()).toBe('1.0.0.6');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('gives no game version when offline', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect(await latestGameVersion()).toBeNull();
  });
});
