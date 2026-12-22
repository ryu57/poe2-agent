import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { affixDataset, findAffixes } from './affixes.js';
import { dataStatus, DATASET_NAMES, refreshDatasets, searchKeyword } from './datasets.js';
import { AFFIX_DATA, GEM_DATA, KEYWORD_DATA, TREE_DATA } from './gameData.fixtures.js';
import { clearLatestGameVersion, writeDataset } from './gameDb.js';
import { gemDataset } from './gemIndex.js';
import { keywordDataset } from './keywordIndex.js';
import { passiveDataset } from './passiveIndex.js';

const DOWNLOADED = Date.UTC(2026, 11, 21);
let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'datasets-'));
  file = path.join(dir, 'game.db');
  vi.stubEnv('POE2_GAME_DB', file);
  // Never download in these tests, not even the newest game version
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
  clearLatestGameVersion();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

async function writeAll(): Promise<void> {
  await writeDataset(affixDataset, AFFIX_DATA, file, DOWNLOADED);
  await writeDataset(gemDataset, GEM_DATA, file, DOWNLOADED);
  await writeDataset(keywordDataset, KEYWORD_DATA, file, DOWNLOADED);
  await writeDataset(passiveDataset, TREE_DATA, file, DOWNLOADED);
}

describe('dataStatus', () => {
  it('says what is missing before anything is built', async () => {
    const status = await dataStatus();
    expect(status).toMatchObject({ bytes: null, tables: [], latestVersion: null });
    expect(status.missing).toEqual(DATASET_NAMES);
  });

  it('lists every table once built', async () => {
    await writeAll();
    const status = await dataStatus();
    expect(status.missing).toEqual([]);
    expect(status.bytes).toBeGreaterThan(0);
    expect(new Set(status.tables.map((t) => t.dataset))).toEqual(new Set(DATASET_NAMES));
    expect(status.tables.every((t) => t.downloadedAt === DOWNLOADED)).toBe(true);
  });
});

describe('refreshDatasets', () => {
  it('refuses unknown datasets', async () => {
    await expect(refreshDatasets(['affixes', 'spells'])).rejects.toThrow('Unknown dataset spells');
  });

  it('reports a failed download', async () => {
    await expect(refreshDatasets(['keywords'])).rejects.toThrow('offline');
  });
});

describe('unique items and the skills they grant', () => {
  beforeEach(writeAll);

  it("shows a unique's granted skill, and finds the unique by that skill's text", async () => {
    const named = await findAffixes({ item: 'The Coming Calamity' });
    expect(named.uniques[0]!.grantedSkills.map((s) => [s.name, s.gem?.stats])).toEqual([
      ['Herald of Ash', ['Ignites as though dealing 69%']],
    ]);
    const byText = await findAffixes({ text: 'overkill' });
    expect(byText.uniques.map((u) => u.name)).toEqual(['The Coming Calamity']);
    expect(byText.uniques[0]!.mods.map((m) => m.text)).toEqual([
      'Grants Skill: Level (1-20) Herald of Ash',
    ]);
    expect(named.tables.map((t) => t.dataset)).toContain('gems');
  });
});

describe('searchKeyword', () => {
  beforeEach(writeAll);

  it('searches the word, its variants and related mechanics, each result once', async () => {
    vi.stubEnv('POE2_KEYWORD_RELATIONS', path.join(dir, 'none.json'));
    const plain = await searchKeyword('Life Flask');
    expect(plain.results.map((r) => r.term)).toEqual(['Life Flask']);

    vi.unstubAllEnvs();
    vi.stubEnv('POE2_GAME_DB', file);
    const search = await searchKeyword('life flask');
    expect(search.lookup.keywords.map((k) => k.term)).toEqual(['Flasks']);
    const first = search.results[0]!;
    expect(first.term).toBe('life flask');
    expect(first.uniques.map((u) => u.name)).toEqual(['Blood of the Warrior', "Meginord's Girdle"]);
    expect(first.gems.map((g) => g.name)).toEqual(["Uhtred's Rite"]);
    expect(first.affixes.map((a) => a.tiers[0]!.text)).toEqual([
      'Life Flasks gain (0.1-0.2) charges per Second',
    ]);
    expect(first.passives.map((p) => p.name)).toEqual([
      'Blood of Rage',
      'Mountain Splitter: Choice',
      'Flask Hoard', // Atlas tree
    ]);

    const all = search.results.flatMap((r) => r.uniques.map((u) => `${r.term}: ${u.name}`));
    // Blood of the Warrior also says "during effect", but is listed once
    expect(all).toEqual(['life flask: Blood of the Warrior', "life flask: Meginord's Girdle"]);
    expect(search.related).toContain('Overflow');
    expect(new Set(search.tables.map((t) => t.dataset))).toEqual(new Set(DATASET_NAMES));

    const narrow = await searchKeyword('life flask', { related: false });
    expect(narrow.results.map((r) => r.term)).not.toContain('Overflow');
  });

  it('includes every unique of an item class', async () => {
    vi.stubEnv('POE2_KEYWORD_RELATIONS', path.join(dir, 'none.json'));
    const search = await searchKeyword('Life Flask');
    expect(search.results[0]!.uniques.map((u) => u.name)).toEqual([
      'Blood of the Warrior',
      "Meginord's Girdle",
    ]);
  });
});
