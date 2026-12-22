import { beforeEach, describe, expect, it, vi } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

vi.mock('../services/api.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api.js')>();
  return {
    ...actual,
    findAffixes: vi.fn(),
    ensureDataset: vi.fn().mockResolvedValue(undefined),
    latestGameVersion: vi.fn().mockResolvedValue('1.0.0'),
  };
});

import {
  ensureDataset,
  findAffixes,
  latestGameVersion,
  type AffixResult,
  type AffixSearch,
  type TableInfo,
} from '../services/api.js';
import { registerAffixTools } from './affixes.js';

type ToolHandler = (args: Record<string, unknown>) => Promise<{
  content: Array<{ type: string; text: string }>;
  isError?: boolean;
}>;

function getHandler(): ToolHandler {
  const registerTool = vi.fn();
  registerAffixTools({ registerTool } as unknown as McpServer);
  return registerTool.mock.calls[0]![2] as ToolHandler;
}

const DAY = 24 * 60 * 60 * 1000;

const affix = (extra: Partial<AffixResult> = {}): AffixResult => ({
  family: 'ManaLeech',
  source: 'normal',
  type: 'suffix',
  tiers: [
    { name: 'A', level: 65, text: 'Leech 8% as Mana' },
    { name: 'B', level: 38, text: 'Leech 6% as Mana' },
  ],
  items: [{ itemClass: 'Gloves', bases: ['A', 'B', 'C', 'D', 'E'], totalBases: 5 }],
  ...extra,
});

const table = (name: string, extra: Partial<TableInfo> = {}): TableInfo => ({
  name,
  dataset: 'affixes',
  source: 'https://example.com',
  sourceVersion: 'updated 2026-12-20',
  gameVersion: '1.0.0',
  downloadedAt: Date.now(),
  rows: 1,
  ...extra,
});

function mockSearch(
  extra: Partial<AffixSearch> = {},
  age = 0,
  gameVersion: string | null = '1.0.0',
) {
  const downloadedAt = Date.now() - age;
  vi.mocked(findAffixes).mockResolvedValue({
    tables: [
      table('mod', { downloadedAt, gameVersion }),
      table('unique_item', {
        downloadedAt,
        gameVersion,
        sourceVersion: 'Path of Building 2026-12-20',
      }),
    ],
    matched: null,
    oddsFrom: null,
    affixes: [affix()],
    augments: [],
    uniques: [],
    ...extra,
  });
}

const run = async (args: Record<string, unknown>) => {
  const result = await getHandler()({ all_tiers: false, limit: 60, refresh: false, ...args });
  return { ...result, text: result.content[0]!.text };
};

beforeEach(() => {
  vi.mocked(findAffixes).mockReset();
  mockSearch();
});

describe('poe2_affix_search', () => {
  it('shows the download date, game version and item classes', async () => {
    const { text } = await run({ text: 'leech' });
    const today = new Date().toISOString().slice(0, 10);
    expect(text).toContain(`downloaded ${today} (within the last day), game version 1.0.0`);
    expect(text).toContain('### Normal suffix');
    expect(text).toContain('- Leech 8% as Mana (best of 2 tiers, modifier level 65) | Gloves');
    expect(text).not.toContain('Leech 6%');
    expect(text).not.toContain('may be out of date');
    expect(ensureDataset).toHaveBeenCalled();
  });

  it('warns when the data is old', async () => {
    mockSearch({}, 20 * DAY);
    const { text } = await run({ text: 'leech' });
    expect(text).toContain('(20 days ago)');
    expect(text).toContain('affixes data may be out of date: downloaded 20 days ago');
  });

  it('warns when a newer game version is out', async () => {
    vi.mocked(latestGameVersion).mockResolvedValueOnce('1.0.1');
    const { text } = await run({ text: 'leech' });
    expect(text).toContain('game version 1.0.1 is out, this copy is from 1.0.0');
  });

  it('leaves the version out when it is unknown', async () => {
    mockSearch({}, DAY, null);
    const { text } = await run({ text: 'leech' });
    expect(text).toContain('(1 day ago). Source:');
  });

  it('still searches when the gem data cannot be built', async () => {
    vi.mocked(ensureDataset).mockRejectedValueOnce(new Error('offline'));
    expect((await run({ text: 'leech' })).isError).toBeUndefined();
  });

  it('lists every tier when asked', async () => {
    const { text } = await run({ text: 'leech', all_tiers: true });
    expect(text).toContain('  - Tier 2: Leech 6% as Mana (modifier level 38)');
  });

  it('shows estimated odds for an item', async () => {
    const tiers = [
      { name: 'A', level: 65, text: 'Leech 8%', chance: 0.01 },
      { name: 'B', level: 38, text: 'Leech 6%', chance: 0.24 },
    ];
    mockSearch({ matched: 'any Ring', oddsFrom: 'Ring', affixes: [affix({ tiers })] });
    const { text } = await run({ item: 'Ring', all_tiers: true, min_modifier_level: 35 });
    expect(text).toContain('modifier level 65) | any tier 1 in 4, this tier 1 in 100');
    expect(text).toContain('Tier 2: Leech 6% (modifier level 38) | 1 in 4.2');
    expect(text).toContain('community estimates');
    expect(text).toContain('modifier level 35 or higher');
    expect(text).not.toContain('has none yet');

    mockSearch({
      matched: 'any Two Hand Sword',
      oddsFrom: 'Two Hand Mace',
      affixes: [affix({ tiers: tiers.slice(0, 1) })],
    });
    const sword = await run({ item: 'Two Hand Sword' });
    expect(sword.text).toContain('they come from the Two Hand Mace class');
    expect(sword.text).toContain('(1 tier, modifier level 65) | 1 in 100');
  });

  it('says when an item has no odds', async () => {
    mockSearch({ matched: 'any Jewel' });
    expect((await run({ item: 'Jewel' })).text).toContain('No estimated odds are known');
    mockSearch({ matched: 'any Jewel', affixes: [affix({ source: 'desecrated' })] });
    expect((await run({ item: 'Jewel' })).text).not.toContain('odds are known');
  });

  it('passes the filters on and only names partial coverage for one item', async () => {
    mockSearch({
      matched: 'any Gloves',
      affixes: [
        affix(),
        affix({ items: [{ itemClass: 'Gloves', bases: ['Silk', 'Mail'], totalBases: 9 }] }),
        affix({
          items: [{ itemClass: 'Gloves', bases: ['A', 'B', 'C', 'D', 'E'], totalBases: 9 }],
        }),
      ],
    });
    const { text } = await run({
      item: 'Gloves',
      item_level: 70,
      min_modifier_level: 35,
      type: 'suffix',
      source: 'normal',
      refresh: true,
    });
    expect(findAffixes).toHaveBeenCalledWith(
      {
        text: undefined,
        item: 'Gloves',
        itemLevel: 70,
        minModifierLevel: 35,
        type: 'suffix',
        source: 'normal',
      },
      { refresh: true },
    );
    expect(text).toContain('## Affixes: on Gloves, item level 70');
    expect(text).toContain('modifier level 65)\n');
    expect(text).toContain('modifier level 65) | only Silk, Mail\n');
    expect(text).toContain('modifier level 65) | only 5 of 9 base types, such as A\n');
  });

  it('groups by source and cuts long lists', async () => {
    const one = affix().tiers.slice(0, 1);
    mockSearch({
      affixes: [
        affix({ source: 'corrupted', type: 'corrupted', tiers: one }),
        affix({ source: 'desecrated' }),
        affix(),
      ],
      augments: [
        { name: 'Mind Rune', slot: 'Armour', text: '+30 Mana', level: 1 },
        { name: 'Other Rune', slot: 'Armour', text: '+40 Mana', level: 1 },
      ],
    });
    const all = await run({ text: 'mana' });
    expect(all.text.match(/^### .*/gm)).toEqual([
      '### Normal suffix',
      '### Desecrated only suffix',
      '### Corrupted (Vaal Orb)',
      '### Runes, soul cores and other socketables',
    ]);
    expect(all.text).toContain('(1 tier, modifier level 65)');
    const cut = await run({ text: 'mana', limit: 1 });
    expect(cut.text).toContain('2 more not shown. Narrow the search');
    expect(cut.text).toContain('- 1 more not shown');
  });

  it('names the class next to partly matching base types', async () => {
    const items = [{ itemClass: 'Jewel', bases: ['Ruby'], totalBases: 8 }];
    mockSearch({ affixes: [affix({ items })] });
    expect((await run({ text: 'leech' })).text).toContain('| Jewel (only Ruby)');
  });

  it('shows uniques with their implicits, versions and source', async () => {
    const mod = (text: string, extra = {}) => ({ text, implicit: false, variants: [], ...extra });
    const unique = {
      name: 'Mana Loop',
      base: 'Gold Ring',
      itemClass: 'Ring',
      source: 'No longer obtainable',
      mods: [
        mod('Rarity', { implicit: true }),
        mod('Fire', { variants: ['Red', 'Orange'] }),
        mod('Any', { variants: ['A', 'B', 'C', 'D'] }),
      ],
      grantedSkills: [],
    };
    mockSearch({ affixes: [], uniques: [unique] });
    const { text } = await run({ text: 'x' });
    expect(text).toContain('Path of Building 2026-12-20 (unique_item)');
    expect(text).toContain('- **Mana Loop** (Gold Ring, Ring). No longer obtainable\n');
    expect(text).toContain('  - Rarity (implicit)\n  - Fire [only: Red or Orange]\n');
    expect(text).toContain('  - Any [only: 4 versions]\n');
    expect(text).not.toContain('No modifiers match');

    const long = { ...unique, mods: Array.from({ length: 20 }, (_, i) => mod(`Mod ${i}`)) };
    mockSearch({ uniques: [long] });
    expect((await run({ text: 'x' })).text).toContain('Mod 19');
    mockSearch({ uniques: [long, unique] });
    expect((await run({ text: 'x' })).text).toContain('  - 5 more. Search for this unique');
    expect((await run({ text: 'x', limit: 1 })).text).toContain('- 1 more not shown');
  });

  it('shows what the skills a unique grants do', async () => {
    const gem = {
      name: 'Herald of Ash',
      kind: 'spirit' as const,
      tags: ['herald', 'fire'],
      skillTypes: [],
      description: 'Ignites on Overkill.',
      stats: ['One', 'Two', 'Three', 'Four', 'Five'],
      extraSkills: ['Explosion: Boom'],
      lineage: false,
      uniqueOnly: true,
      family: '',
      tier: null,
      maxLevel: 20,
    };
    const unique = {
      name: 'The Coming Calamity',
      base: 'Heroic Armour',
      itemClass: 'Body Armour',
      source: '',
      mods: [{ text: 'Grants Skill: Level (1-20) Herald of Ash', implicit: true, variants: [] }],
      grantedSkills: [
        { name: 'Herald of Ash', gem },
        { name: 'Lost Skill', gem: null },
      ],
    };
    mockSearch({ affixes: [], uniques: [unique] });
    const one = (await run({ item: 'The Coming Calamity' })).text;
    expect(one).toContain('  - Grants **Herald of Ash** [herald, fire]: Ignites on Overkill.\n');
    expect(one).toContain('    - Five\n    - Also: Explosion: Boom\n');
    expect(one).toContain('  - Grants **Lost Skill** (no gem data found for it)');
    mockSearch({ affixes: [], uniques: [unique, { ...unique, name: 'Other' }] });
    const many = (await run({ text: 'herald' })).text;
    expect(many).toContain('    - Four\n    - 1 more. Search for this unique to see them.');
    expect(many).not.toContain('Also: Explosion');
  });

  it('says when nothing matches', async () => {
    mockSearch({ affixes: [] });
    expect((await run({ text: 'nothing' })).text).toContain('No modifiers match.');
  });

  it('needs text or an item, and reports errors', async () => {
    expect(await run({})).toMatchObject({ isError: true });
    vi.mocked(findAffixes).mockRejectedValue(new Error('No base type'));
    const { isError, text } = await run({ item: 'x' });
    expect(isError).toBe(true);
    expect(text).toBe('Affix search failed: No base type');
  });
});
