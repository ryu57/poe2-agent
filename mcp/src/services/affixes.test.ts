import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { affixDataset, downloadAffixData, findAffixes, type AffixData } from './affixes.js';
import { rebuildDataset, writeDataset } from './gameDb.js';
import { UNIQUE_FILES } from './uniqueMods.js';
import { WEIGHT_PAGES, weightKey } from './weights.js';

const mod = (
  text: string | null,
  level: number,
  tags: Record<string, number>,
  extra: Partial<AffixData['mods'][string]> = {},
) => ({
  domain: 'item',
  generation_type: 'suffix',
  groups: ['ManaLeech'],
  name: `of Level ${level}`,
  required_level: level,
  spawn_weights: Object.entries(tags).map(([tag, weight]) => ({ tag, weight })),
  text,
  ...extra,
});

const base = (
  name: string,
  item_class: string,
  tags: string[],
  extra: Partial<AffixData['bases'][string]> = {},
) => ({
  domain: 'item',
  drop_level: 1,
  item_class,
  name,
  release_state: 'released',
  tags,
  ...extra,
});

const LEECH = '[ManaLeech|Leech] (6-7)% of [Physical|Physical] Attack Damage as Mana';

const DATA: AffixData = {
  mods: {
    Leech1: mod(LEECH.replace('6-7', '4-5'), 20, { ring: 1, gloves: 1, default: 0 }),
    Leech2: mod(LEECH, 38, { ring: 1, gloves: 1, default: 0 }),
    Leech3: mod(LEECH.replace('6-7', '8-9'), 65, { gloves: 1, default: 0 }),
    LeechWeapon: mod('Leeches 5% of Physical Damage as Mana', 10, { weapon: 1, default: 0 }),
    Evasion: mod(
      '+(10-20) to Evasion Rating',
      5,
      { no_evasion: 0, default: 1 },
      {
        generation_type: 'prefix',
        groups: ['Evasion'],
      },
    ),
    IntOnly: mod(
      '+(1-2) Energy Shield',
      5,
      { int_armour: 1, default: 0 },
      {
        generation_type: 'prefix',
        groups: ['EnergyShield'],
      },
    ),
    Desecrated: mod(
      'Recover (2-3)% of maximum Mana on Kill',
      65,
      { ring: 1, default: 0 },
      {
        domain: 'desecrated',
        groups: ['ManaOnKill'],
      },
    ),
    Bloodmark: mod(
      'Skill\nSpeed',
      65,
      { ring: 1, default: 0 },
      {
        domain: 'conquerors',
        groups: [],
      },
    ),
    Corrupted: mod('+1 Ring thing', 1, { ring: 1, default: 0 }, { generation_type: 'corrupted' }),
    Jewel: mod('1% increased amount of Mana Leeched', 1, { default: 1 }, { domain: 'misc' }),
    NoText: mod(null, 1, { ring: 1 }, { groups: ['Hidden'] }),
    UniqueMod: mod('Unique Mana', 1, { default: 1 }, { generation_type: 'unique' }),
    MonsterMod: mod('Monster Mana', 1, { default: 1 }, { domain: 'monster' }),
    Impossible: mod('Never', 1, { default: 0 }),
  },
  bases: {
    r1: base('Gold Ring', 'Ring', ['ring', 'default', 'no_evasion']),
    r2: base('Iron Ring', 'Ring', ['default', 'ring', 'no_evasion']),
    g1: base('Silk Gloves', 'Gloves', ['gloves', 'int_armour', 'default']),
    g2: base('Plate Gloves', 'Gloves', ['gloves', 'default']),
    w1: base('Long Quarterstaff', 'Warstaff', ['weapon', 'default', 'no_evasion']),
    j1: base('Ruby', 'Jewel', ['jewel', 'default'], { domain: 'misc' }),
    hidden: base('Hidden', 'HiddenItem', ['ring', 'default']),
    random: base('Random Ring', 'Ring', ['ring', 'default']),
    old: base('Old Ring', 'Ring', ['ring', 'default'], { release_state: 'unreleased' }),
    rune: base('Mind Rune', 'SoulCore', ['default'], { domain: 'undefined' }),
  },
  augments: {
    rune: {
      type_name: 'Rune',
      required_level: 30,
      categories: {
        'Martial Weapon': { stat_text: ['Leeches 6% of [Physical] Damage as Mana'] },
        Armour: { stat_text: ['+30 to maximum Mana'] },
        Wand: {},
      },
    },
    unnamed: { categories: { Armour: { stat_text: ['+1 Mana'] } } },
  },
  uniqueFiles: [
    `-- Item data
return {
-- Ring
[[
Mana Loop
Gold Ring
Version: Pre 1.0.0
Version: Current
Source: Drops from unique{The Boss} in normal{The Arena}
Requires Level 20
Implicits: 1
{tags:drop}(6-15)% increased Rarity of Items found
{version:1}{tags:mana}Gain 5 Mana per enemy killed
{version:2}{tags:mana}Gain (10-20) Mana per enemy killed
]],[[
Blank Silk
Silk Gloves
Sockets: S S
]],
}`,
  ],
  weights: {
    Rings: {
      [weightKey('suffix', 'ManaLeech', 20, 'of Level 20')]: 300,
      [weightKey('suffix', 'ManaLeech', 38, 'of Level 38')]: 100,
    },
  },
  uniquesUpdatedAt: Date.UTC(2026, 11, 19),
  sourceUpdatedAt: Date.UTC(2026, 11, 20),
  gameVersion: '1.0.0.5.3',
};

const DOWNLOADED = Date.UTC(2026, 11, 21, 12);
let dir: string;
let file: string;

const writeAffixDb = (data: AffixData, to = file, downloadedAt = DOWNLOADED) =>
  writeDataset(affixDataset, data, to, downloadedAt);
const downloadedAt = async () => (await findAffixes({ item: 'Gold Ring' })).tables[0]!.downloadedAt;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'affixes-'));
  file = path.join(dir, 'nested', 'game.db');
  vi.stubEnv('POE2_GAME_DB', file);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

/** Three RePoE files, its index page, poe2db's pages, PoB's last change and its unique item files. */
const DOWNLOADS = 5 + UNIQUE_FILES.length + WEIGHT_PAGES.length;

function stubDownload(
  options: { version?: boolean; lastModified?: boolean; status?: number } = {},
) {
  const { version = true, lastModified = true, status = 200 } = options;
  const fetchMock = vi.fn(async (url: string) => {
    const name = url.split('/').at(-1);
    if (url.startsWith('https://api.github.com')) {
      return version
        ? new Response('[{"commit":{"author":{"date":"2026-12-19T00:00:00Z"}}}]')
        : new Response('[]');
    }
    if (url.startsWith('https://poe2db.tw')) return new Response('', { status: 500 });
    if (name!.endsWith('.lua')) {
      return new Response(name === 'ring.lua' ? DATA.uniqueFiles[0] : 'return {\n}', { status });
    }
    if (name === '') {
      return version
        ? new Response('<p>Exported from version 1.0.0.5.3</p>')
        : new Response('', { status: 500 });
    }
    const body = { 'mods.min.json': DATA.mods, 'base_items.min.json': DATA.bases }[name!];
    const headers: Record<string, string> = lastModified
      ? { 'last-modified': 'Sun, 20 Dec 2026 00:00:00 GMT' }
      : {};
    return new Response(JSON.stringify(body ?? DATA.augments), { status, headers });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('writing the affix tables', () => {
  it('logs every table with its source, versions, download time and rows', async () => {
    const tables = await writeAffixDb(DATA);
    expect(tables.map((t) => [t.name, t.rows])).toEqual([
      ['augment', 2],
      ['base', 6],
      ['mod', 11],
      ['roll', expect.any(Number)],
      ['tag_set', 5],
      ['unique_item', 2],
      ['unique_mod', 2],
    ]);
    expect(tables.find((t) => t.name === 'mod')).toEqual({
      name: 'mod',
      dataset: 'affixes',
      source: 'https://repoe-fork.github.io/poe2/mods.min.json',
      sourceVersion: 'updated 2026-12-20',
      gameVersion: '1.0.0.5.3',
      downloadedAt: DOWNLOADED,
      rows: 11,
    });
    expect(tables.find((t) => t.name === 'unique_item')!.sourceVersion).toBe(
      'Path of Building 2026-12-19',
    );
  });

  it('keeps the old tables when the new data is unusable', async () => {
    await writeAffixDb(DATA);
    await expect(writeAffixDb({ ...DATA, mods: {} }, file)).rejects.toThrow('no usable modifiers');
    expect(await readdir(path.dirname(file))).toEqual(['game.db']);
    expect(await downloadedAt()).toBe(DOWNLOADED);
  });

  it('refuses data without uniques', async () => {
    await expect(writeAffixDb({ ...DATA, uniqueFiles: [''] }, file)).rejects.toThrow('no unique');
  });

  it('replaces existing tables', async () => {
    await writeAffixDb(DATA);
    const tables = await writeAffixDb(DATA, file, DOWNLOADED + 1000);
    expect(tables[0]!.downloadedAt).toBe(DOWNLOADED + 1000);
  });
});

describe('findAffixes', () => {
  beforeEach(async () => {
    await writeAffixDb(DATA);
  });

  it('finds which items can roll a modifier, with a separate entry when tiers differ', async () => {
    const { affixes, matched } = await findAffixes({ text: 'LEECH attack mana' });
    expect(matched).toBeNull();
    expect(
      affixes.map((a) => [a.items.map((i) => i.itemClass), a.tiers.map((t) => t.level)]),
    ).toEqual([
      [['Gloves'], [65, 38, 20]],
      [['Ring'], [38, 20]],
    ]);
    expect(affixes[0]!.tiers[0]!.text).toBe('Leech (8-9)% of Physical Attack Damage as Mana');
  });

  it('shows only gear modifiers on gear, and jewel modifiers on jewels', async () => {
    const jewel = await findAffixes({ item: 'jewels' });
    expect(jewel.affixes.map((a) => a.tiers[0]!.text)).toEqual([
      '1% increased amount of Mana Leeched',
    ]);
  });

  it('keeps base types apart when one class has different tiers', async () => {
    const small = mod(
      '1% increased amount of Mana Leeched',
      1,
      { radius: 1, default: 0 },
      { domain: 'misc' },
    );
    const large = mod(
      '9% increased amount of Mana Leeched',
      1,
      { radius: 0, default: 1 },
      { domain: 'misc' },
    );
    const lost = base('Time-Lost Ruby', 'Jewel', ['radius', 'jewel', 'default'], {
      domain: 'misc',
    });
    await writeAffixDb({ ...DATA, mods: { small, large }, bases: { ...DATA.bases, lost } }, file);
    const { affixes } = await findAffixes({ item: 'Jewel' });
    expect(affixes.map((a) => [a.tiers.map((t) => t.text), a.items[0]!.bases])).toEqual([
      [['9% increased amount of Mana Leeched'], ['Ruby']],
      [['1% increased amount of Mana Leeched'], ['Time-Lost Ruby']],
    ]);
  });

  it('lists what a base type can roll, by source', async () => {
    const { affixes, matched } = await findAffixes({ item: 'gold ring' });
    expect(matched).toBe('Gold Ring (Ring)');
    expect(affixes.map((a) => `${a.source} ${a.type} ${a.family}`).sort()).toEqual([
      'bloodmark suffix Bloodmark',
      'corrupted corrupted ManaLeech',
      'desecrated suffix ManaOnKill',
      'normal suffix Hidden',
      'normal suffix ManaLeech',
    ]);
    expect(affixes.find((a) => a.source === 'bloodmark')!.tiers[0]!.text).toBe('Skill / Speed');
    expect(affixes.find((a) => a.family === 'Hidden')!.tiers[0]!.text).toBe('(no text) of Level 1');
  });

  it('lets the first matching tag decide', async () => {
    const { affixes } = await findAffixes({ text: 'evasion' });
    expect(affixes).toHaveLength(1);
    expect(affixes[0]!.items.map((i) => i.itemClass)).toEqual(['Gloves']);
  });

  it('says when only some base types of a class can roll it', async () => {
    const { affixes } = await findAffixes({ text: 'energy shield', item: 'Gloves' });
    expect(affixes[0]!.items).toEqual([
      { itemClass: 'Gloves', bases: ['Silk Gloves'], totalBases: 2 },
    ]);
  });

  it('filters by item level, type and source', async () => {
    const low = await findAffixes({ item: 'Silk Gloves', itemLevel: 40, type: 'suffix' });
    expect(low.affixes.map((a) => a.tiers.map((t) => t.level))).toEqual([[38, 20]]);
    const desecrated = await findAffixes({ item: 'Ring', source: 'desecrated' });
    expect(desecrated.affixes.map((a) => a.family)).toEqual(['ManaOnKill']);
  });

  it('uses the class names players know, and lists them when one is unknown', async () => {
    expect(await findAffixes({ item: 'quarterstaves' }).catch((e: Error) => e.message)).toContain(
      'Quarterstaff',
    );
    expect((await findAffixes({ item: 'Quarterstaff' })).matched).toBe('any Quarterstaff');
  });

  it('estimates odds from everything that can roll, whatever the search text is', async () => {
    const odds = async (query: Parameters<typeof findAffixes>[0]) => {
      const { affixes, oddsFrom } = await findAffixes({
        text: 'leech',
        source: 'normal',
        ...query,
      });
      return [oddsFrom, affixes.map((a) => a.tiers.map((t) => t.chance))];
    };
    expect(await odds({ item: 'Ring' })).toEqual(['Ring', [[0.25, 0.75]]]);
    expect(await odds({ item: 'Ring', itemLevel: 30 })).toEqual(['Ring', [[1]]]);
    expect(await odds({ item: 'Ring', minModifierLevel: 35 })).toEqual(['Ring', [[1]]]);
    expect(await odds({ item: 'Plate Gloves' })).toEqual([
      null,
      [[undefined, undefined, undefined]],
    ]);
    expect((await odds({}))[0]).toBeNull();
  });

  it('gives no odds when they differ between the base types searched', async () => {
    const leech = (weight: number) => ({
      [weightKey('suffix', 'ManaLeech', 20, 'of Level 20')]: weight,
      [weightKey('suffix', 'ManaLeech', 38, 'of Level 38')]: 100,
    });
    const weights = { Gloves_int: leech(300), Gloves_str: leech(100) };
    const g2 = base('Plate Gloves', 'Gloves', ['gloves', 'str_armour', 'default']);
    await writeAffixDb({ ...DATA, weights, bases: { ...DATA.bases, g2 } }, file);
    const chance = async (item: string) =>
      (await findAffixes({ text: 'leech', item })).affixes[0]!.tiers.at(-1)!.chance;
    expect(await chance('Silk Gloves')).toBe(0.75);
    expect(await chance('Plate Gloves')).toBe(0.5);
    expect(await chance('Gloves')).toBeUndefined();
  });

  it('includes socketables that match the text', async () => {
    const { augments } = await findAffixes({ text: 'physical mana' });
    expect(augments).toEqual([
      {
        name: 'Mind Rune',
        slot: 'Martial Weapon',
        text: 'Leeches 6% of Physical Damage as Mana',
        level: 30,
      },
    ]);
    expect((await findAffixes({ item: 'Ring' })).augments).toEqual([]);
  });

  it('matches from the start of a word', async () => {
    const onKill = await findAffixes({ text: 'kill' });
    expect(onKill.affixes.map((a) => a.family)).toEqual(['ManaOnKill']); // Not "Skill"
    expect((await findAffixes({ text: '10-20' })).affixes).toHaveLength(1);
  });

  it('finds uniques by modifier, with only their current values', async () => {
    const { uniques } = await findAffixes({ text: 'mana kill' });
    expect(uniques).toEqual([
      {
        name: 'Mana Loop',
        base: 'Gold Ring',
        itemClass: 'Ring',
        source: 'Drops from The Boss in The Arena',
        mods: [{ text: 'Gain (10-20) Mana per enemy killed', implicit: false, variants: [] }],
        grantedSkills: [],
      },
    ]);
  });

  it('shows everything about a named unique, and nothing else', async () => {
    const { matched, uniques, affixes, augments } = await findAffixes({ item: 'mana loop' });
    expect(matched).toBe('Mana Loop (unique)');
    expect(uniques[0]!.mods.map((m) => m.implicit)).toEqual([true, false]);
    expect([...affixes, ...augments]).toEqual([]);
    const blank = await findAffixes({ item: 'Blank Silk' });
    expect(blank.uniques).toMatchObject([{ name: 'Blank Silk', mods: [] }]);
  });

  it('limits uniques to the searched item, and leaves them out when listing what can roll', async () => {
    const names = async (query: Parameters<typeof findAffixes>[0]) =>
      (await findAffixes(query)).uniques.map((u) => u.name);
    expect(await names({ text: 'mana', item: 'Gold Ring' })).toEqual(['Mana Loop']);
    expect(await names({ text: 'mana', item: 'Iron Ring' })).toEqual([]);
    expect(await names({ text: 'mana', item: 'Gloves' })).toEqual([]);
    expect(await names({ text: 'mana', type: 'suffix' })).toEqual([]);
    expect(await names({ item: 'Ring' })).toEqual([]);
    const only = await findAffixes({ item: 'Ring', source: 'unique' });
    expect(only.uniques.map((u) => u.name)).toEqual(['Mana Loop']);
    expect([...only.affixes, ...only.augments]).toEqual([]);
  });

  it('treats search text literally', async () => {
    expect((await findAffixes({ text: '%_' })).affixes).toEqual([]);
    expect((await findAffixes({ text: "' OR 1=1" })).affixes).toEqual([]);
  });

  it('suggests base types for an unknown item', async () => {
    await expect(findAffixes({ item: 'silk' })).rejects.toThrow(
      'Similar names: Blank Silk, Silk Gloves.',
    );
    await expect(findAffixes({ item: 'Doom Grip' })).rejects.toThrow('Item classes: Gloves, Jewel');
  });
});

describe('downloading', () => {
  it('builds the database when it is missing or damaged, then reuses it', async () => {
    const fetchMock = stubDownload();
    expect((await findAffixes({ text: 'leech' })).affixes.length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(DOWNLOADS);
    await findAffixes({ text: 'leech' });
    expect(fetchMock).toHaveBeenCalledTimes(DOWNLOADS);

    await writeFile(file, 'not a database');
    await findAffixes({ text: 'leech' });
    expect(fetchMock).toHaveBeenCalledTimes(DOWNLOADS * 2);
  });

  it('downloads again when asked', async () => {
    await writeAffixDb(DATA);
    stubDownload();
    const before = Date.now();
    const { tables } = await findAffixes({ text: 'leech' }, { refresh: true });
    expect(tables[0]!.downloadedAt).toBeGreaterThanOrEqual(before);
  });

  it('shares one download between rebuilds started together', async () => {
    const fetchMock = stubDownload();
    await Promise.all([rebuildDataset(affixDataset, file), rebuildDataset(affixDataset, file)]);
    expect(fetchMock).toHaveBeenCalledTimes(DOWNLOADS);
  });

  it('works without a version or update time', async () => {
    stubDownload({ version: false, lastModified: false });
    const data = await downloadAffixData();
    expect(data.gameVersion).toBeNull();
    expect(data.sourceUpdatedAt).toBeNull();
    expect(data.uniquesUpdatedAt).toBeNull();
    const tables = await writeAffixDb(data);
    expect(tables[0]).toMatchObject({ gameVersion: null, sourceVersion: null });
  });

  it('reports a failed download and keeps the old file', async () => {
    await writeAffixDb(DATA);
    stubDownload({ status: 503 });
    await expect(findAffixes({ text: 'leech' }, { refresh: true })).rejects.toThrow('HTTP 503');
    expect(await downloadedAt()).toBe(DOWNLOADED);
  });
});
