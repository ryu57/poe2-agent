import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readDb, writeDataset } from './gameDb.js';
import { GEM_DATA } from './gameData.fixtures.js';
import {
  cleanGameText,
  findGrantedSkills,
  gemDataset,
  parsePobGems,
  searchGems,
} from './gemIndex.js';

let dir: string;
let file: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'gems-'));
  file = path.join(dir, 'game.db');
  vi.stubEnv('POE2_GAME_DB', file);
  await writeDataset(gemDataset, GEM_DATA, file, Date.UTC(2026, 11, 21));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe('the gem index', () => {
  it('cleans the game markup', () => {
    expect(cleanGameText('[Resistances|Fire Resistance] and [Flask]\nnext')).toBe(
      'Fire Resistance and Flask next',
    );
  });

  it('reads family, tier and maximum level from Path of Building', () => {
    const gems = parsePobGems(GEM_DATA.pobGems);
    expect(gems.get('Metadata/Items/Gem/SupportGemUhtredsRite')).toEqual({
      family: 'Uhtred of Kalguur',
      tier: 0,
      maxLevel: 1,
    });
    expect(gems.get('herald of ash')!.tier).toBe(4);
  });

  it('finds a support by what it works off, with its Lineage flag and family', async () => {
    const { gems, tables } = await searchGems({ text: 'life flask', phrase: true });
    expect(gems).toEqual([
      {
        name: "Uhtred's Rite",
        kind: 'support',
        tags: ['support', 'lineage'],
        skillTypes: [],
        description: 'Supports Skills with Cooldowns.',
        stats: [
          "Supported Skills deal 20% more damage if you've used a Life Flask in the past 8 seconds",
        ],
        extraSkills: [],
        lineage: true,
        uniqueOnly: false,
        family: 'Uhtred of Kalguur',
        tier: 0,
        maxLevel: 1,
      },
    ]);
    expect(tables[0]).toMatchObject({
      name: 'gem',
      rows: 3,
      sourceVersion: 'RePoE 2026-12-20, Path of Building 2026-12-19',
    });
  });

  it('keeps stats at the highest level, further skills and skill types', async () => {
    const { gems } = await searchGems({ text: 'herald', uniqueOnly: false });
    expect(gems).toHaveLength(1);
    expect(gems[0]).toMatchObject({
      kind: 'spirit',
      tags: ['buff', 'persistent', 'herald', 'fire'],
      skillTypes: ['Buff', 'Herald', 'Area'],
      stats: ['Ignites as though dealing 49%', 'Explosion radius is 1.2 metres'],
      extraSkills: ['Explosion: Boom.'],
      tier: 4,
    });
  });

  it('filters by tag or skill type, kind, Lineage and uniques', async () => {
    const names = async (query: Parameters<typeof searchGems>[0]) =>
      (await searchGems(query)).gems.map((g) => `${g.name}${g.uniqueOnly ? ' (unique)' : ''}`);
    expect(await names({ tags: ['HERALD'] })).toEqual(['Herald of Ash', 'Herald of Ash (unique)']);
    expect(await names({ tags: ['Cooldown'] })).toEqual([]);
    expect(await names({ tags: ['area'] })).toEqual(['Herald of Ash']);
    expect(await names({ kind: 'support' })).toEqual(["Uhtred's Rite"]);
    expect(await names({ lineage: true })).toEqual(["Uhtred's Rite"]);
    expect(await names({ uniqueOnly: true })).toEqual(['Herald of Ash (unique)']);
    expect(await names({ text: 'overkill explode' })).toHaveLength(2);
    expect(await names({ text: "' OR 1=1" })).toEqual([]);
  });

  it("prefers a unique's own version of a granted skill", () => {
    const skills = readDb((db) => findGrantedSkills(db, ['herald of ash', 'Unknown']), file);
    expect(skills[0]!.gem!.stats).toEqual(['Ignites as though dealing 69%']);
    expect(skills[1]).toEqual({ name: 'Unknown', gem: null });
  });
});
