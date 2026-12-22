import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KEYWORD_DATA } from './gameData.fixtures.js';
import { writeDataset } from './gameDb.js';
import { findGroup, keywordDataset, lookupKeyword, readRelations } from './keywordIndex.js';

let dir: string;
let relations: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'keywords-'));
  const file = path.join(dir, 'game.db');
  relations = path.join(dir, 'relations.json');
  vi.stubEnv('POE2_GAME_DB', file);
  vi.stubEnv('POE2_KEYWORD_RELATIONS', relations);
  await writeFile(
    relations,
    JSON.stringify({
      groups: [
        {
          name: 'Life Flask',
          keywords: ['Flasks'],
          variants: ['Life Flask', 'during effect'],
          related: ['Overflow'],
        },
        { name: 'Overflow', keywords: ['Overflow'], variants: ['Overflowing'] },
      ],
    }),
  );
  await writeDataset(keywordDataset, KEYWORD_DATA, file, Date.UTC(2026, 11, 21));
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

describe('lookupKeyword', () => {
  it('gives the in-game definition and the keywords linked to and from it', async () => {
    const found = await lookupKeyword('overflow');
    expect(found.keywords).toEqual([
      {
        id: 'Overflow',
        term: 'Overflow',
        definition:
          'Recovery which Overflows its maximum can be recovered up to 1.5 times that maximum.',
      },
    ]);
    expect(found.mentionedBy).toEqual(['Runic Ward']);
    expect(found.mentions).toEqual([]);
    expect(found.group).toMatchObject({ name: 'Overflow', related: [] });
    expect(found.tables.map((t) => [t.name, t.rows])).toEqual([
      ['keyword', 4],
      ['keyword_link', 1],
    ]);
  });

  it('keeps lines apart and drops markup and unknown links', async () => {
    const ward = await lookupKeyword('Ward');
    expect(ward.keywords[0]!.definition).toBe(
      'Runic Ward absorbs fatal damage. Recovery can Overflow it. +1 to Missing.',
    );
    expect(ward.mentions).toEqual(['Overflow']);
    expect((await lookupKeyword('Ward Rune')).keywords[0]!.definition).toBe('Ward Rune.');
  });

  it('uses the hand-written group to find the game keyword, and plurals', async () => {
    const flask = await lookupKeyword('life flask');
    expect(flask.keywords.map((k) => k.term)).toEqual(['Flasks']);
    expect(flask.group?.variants).toEqual(['Life Flask', 'during effect']);
    expect((await lookupKeyword('Flask')).keywords.map((k) => k.term)).toEqual(['Flasks']);
  });

  it('suggests similar keywords when none match', async () => {
    const found = await lookupKeyword('ward');
    expect(found.keywords.map((k) => k.term)).toEqual(['Runic Ward']);
    const none = await lookupKeyword('Wa');
    expect(none.keywords).toEqual([]);
    expect(none.similar).toEqual(['Ward Rune', 'Runic Ward']);
  });
});

describe('relations', () => {
  it('finds a group by name, keyword or variant, ignoring case', async () => {
    const groups = await readRelations(relations);
    expect(findGroup(groups, 'DURING EFFECT')?.name).toBe('Life Flask');
    expect(findGroup(groups, 'flasks')?.name).toBe('Life Flask');
    expect(findGroup(groups, 'Rage')).toBeNull();
  });

  it('treats a missing file as no relations', async () => {
    expect(await readRelations(path.join(dir, 'missing.json'))).toEqual([]);
  });

  it('keeps the committed relation file valid', async () => {
    vi.unstubAllEnvs();
    const groups = await readRelations();
    expect(groups.length).toBeGreaterThan(5);
    for (const group of groups) {
      expect(group.name).not.toBe('');
      expect(group.variants.length).toBeGreaterThan(0);
    }
    expect(findGroup(groups, 'Life Flask')?.variants).toContain('used a Life Flask');
  });
});
