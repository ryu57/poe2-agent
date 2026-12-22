import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TREE_DATA } from './gameData.fixtures.js';
import { writeDataset } from './gameDb.js';
import { downloadTreeVersion, passiveDataset, searchPassives } from './passiveIndex.js';

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'passives-'));
  const file = path.join(dir, 'game.db');
  vi.stubEnv('POE2_GAME_DB', file);
  await writeDataset(passiveDataset, TREE_DATA, file, Date.UTC(2026, 11, 21));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

describe('searchPassives', () => {
  it('lists keystones, then notables, then small passives, with choices as their own rows', async () => {
    const { passives, tables } = await searchPassives({ text: 'flask' });
    expect(passives.map((p) => [p.name, p.kind, p.ascendancy])).toEqual([
      ['Eternal Youth', 'keystone', null],
      ['Blood of Rage', 'notable', null],
      ['Mountain Splitter: Choice', 'notable', 'Titan'],
      ['Flask Recovery', 'small', null],
      ['Flask Recovery', 'small', null],
    ]);
    expect(tables[0]).toMatchObject({
      name: 'passive',
      rows: 7,
      sourceVersion: 'tree 1_0, Path of Building 2026-12-19',
    });
  });

  it('matches phrases and filters by kind and ascendancy', async () => {
    const names = async (query: Parameters<typeof searchPassives>[0]) =>
      (await searchPassives(query)).passives.map((p) => p.name);
    expect(await names({ text: 'life flask', phrase: true })).toEqual([
      'Blood of Rage',
      'Mountain Splitter: Choice',
    ]);
    expect(await names({ text: 'life flask', phrase: true, ascendancy: 'none' })).toEqual([
      'Blood of Rage',
    ]);
    expect(await names({ ascendancy: 'titan' })).toEqual([
      'Mountain Splitter',
      'Mountain Splitter: Choice',
    ]);
    expect(await names({ kind: 'jewel socket' })).toEqual(['Jewel Socket']);
    expect(await names({ text: 'WARRIOR' })).toEqual([]); // Class starts are left out
  });
});

describe('downloadTreeVersion', () => {
  it("picks Path of Building's newest tree", async () => {
    const list = ['0_9', '1_0', '0_10', 'legion'].map((name) => ({ name, type: 'dir' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(list))),
    );
    expect(await downloadTreeVersion()).toBe('1_0');
  });

  it('fails when there is none', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('[]')),
    );
    await expect(downloadTreeVersion()).rejects.toThrow('no passive tree versions');
  });
});
