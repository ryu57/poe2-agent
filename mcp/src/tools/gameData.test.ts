import { beforeEach, describe, expect, it, vi } from 'vitest';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';

vi.mock('../services/api.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../services/api.js')>();
  return {
    ...actual,
    dataStatus: vi.fn(),
    refreshDatasets: vi.fn().mockResolvedValue([]),
    searchKeyword: vi.fn(),
    searchGems: vi.fn(),
    searchPassives: vi.fn(),
    latestGameVersion: vi.fn().mockResolvedValue('1.0.0'),
  };
});

import {
  dataStatus,
  refreshDatasets,
  searchGems,
  searchKeyword,
  searchPassives,
  type GemEntry,
  type KeywordSearch,
  type PassiveEntry,
  type TableInfo,
  type TermResults,
} from '../services/api.js';
import { registerGameDataTools } from './gameData.js';

type ToolHandler = (args: Record<string, unknown>) => Promise<{
  content: Array<{ type: string; text: string }>;
  isError?: boolean;
}>;

function handlers(): Record<string, ToolHandler> {
  const found: Record<string, ToolHandler> = {};
  const registerTool = (name: string, _config: unknown, handler: ToolHandler) => {
    found[name] = handler;
  };
  registerGameDataTools({ registerTool } as unknown as McpServer);
  return found;
}

const run = async (tool: string, args: Record<string, unknown>) => {
  const result = await handlers()[tool]!(args);
  return { ...result, text: result.content[0]!.text };
};

const DAY = 24 * 60 * 60 * 1000;

const table = (name: string, extra: Partial<TableInfo> = {}): TableInfo => ({
  name,
  dataset: 'gems',
  source: 'https://example.com/gems',
  sourceVersion: 'RePoE 2026-12-20',
  gameVersion: '1.0.0',
  downloadedAt: Date.now(),
  rows: 10,
  ...extra,
});

const gem = (name: string, extra: Partial<GemEntry> = {}): GemEntry => ({
  name,
  kind: 'support',
  tags: ['support'],
  skillTypes: ['Cooldown'],
  description: 'Supports skills.',
  stats: ['Deals more damage if you used a Life Flask', 'Other stat', 'Three', 'Four', 'Five'],
  extraSkills: ['Bolt: Zap'],
  lineage: false,
  uniqueOnly: false,
  family: '',
  tier: null,
  maxLevel: 1,
  ...extra,
});

const passive = (name: string, extra: Partial<PassiveEntry> = {}): PassiveEntry => ({
  id: 1,
  name,
  kind: 'small',
  ascendancy: null,
  forClass: null,
  stats: ['10% increased Life Recovery from Flasks'],
  tree: 'character',
  ...extra,
});

const terms = (extra: Partial<TermResults> = {}): TermResults => ({
  term: 'Life Flask',
  affixes: [],
  augments: [],
  uniques: [],
  gems: [],
  passives: [],
  ...extra,
});

beforeEach(() => {
  vi.mocked(searchGems).mockReset();
  vi.mocked(searchPassives).mockReset();
  vi.mocked(searchKeyword).mockReset();
});

describe('poe2_data_status', () => {
  it('lists every table with its age and flags old ones', async () => {
    vi.mocked(dataStatus).mockResolvedValue({
      file: '/x/game.db',
      bytes: 5_800_000,
      tables: [
        table('gem'),
        table('mod', { dataset: 'affixes', downloadedAt: Date.now() - 20 * DAY }),
      ],
      missing: ['passives'],
      latestVersion: '1.0.0',
    });
    const { text } = await run('poe2_data_status', {});
    expect(text).toContain('File: /x/game.db (5.8 MB)');
    expect(text).toMatch(
      /\| gems \| gem \| 10 \| \d{4}-\d\d-\d\d \(within the last day\) \| 1\.0\.0 \| RePoE 2026-12-20 \| OK \|/,
    );
    expect(text).toContain('**Out of date: downloaded 20 days ago**');
    expect(text).toContain('Not built yet, or built by older code: passives');
    expect(text).toContain('- gem: https://example.com/gems');
    expect(refreshDatasets).not.toHaveBeenCalled();
  });

  it('refreshes one dataset or all first', async () => {
    await run('poe2_data_status', { refresh: 'gems' });
    expect(refreshDatasets).toHaveBeenLastCalledWith(['gems']);
    await run('poe2_data_status', { refresh: 'all' });
    expect(refreshDatasets).toHaveBeenLastCalledWith([]);
    vi.mocked(refreshDatasets).mockRejectedValueOnce(new Error('HTTP 503'));
    expect(await run('poe2_data_status', { refresh: 'all' })).toMatchObject({
      isError: true,
      text: 'Data status failed: HTTP 503',
    });
  });
});

describe('poe2_keyword', () => {
  const search = (extra: Partial<KeywordSearch> = {}): KeywordSearch => ({
    lookup: {
      tables: [],
      keywords: [{ id: 'Flask', term: 'Flasks', definition: 'Flasks recover Life.' }],
      group: {
        name: 'Life Flask',
        keywords: ['Flasks'],
        variants: ['used a Life Flask'],
        related: ['Overflow'],
      },
      mentions: ['Charges'],
      mentionedBy: Array.from({ length: 25 }, (_, i) => `K${i}`),
      similar: [],
    },
    results: [
      terms({
        affixes: [
          {
            family: 'F',
            source: 'normal',
            type: 'suffix',
            tiers: [{ name: 'A', level: 1, text: 'Life Flasks gain charges' }],
            items: [{ itemClass: 'Belt', bases: [], totalBases: 1 }],
          },
        ],
        augments: [{ name: 'Rune', slot: 'Armour', text: 'Life Flask thing', level: 1 }],
        uniques: [
          {
            name: 'Unique A',
            base: 'Belt',
            itemClass: 'Belt',
            source: '',
            mods: [
              { text: '+10 Strength', implicit: false, variants: [] },
              { text: 'if you have used a Life Flask Recently', implicit: false, variants: [] },
            ],
            grantedSkills: [],
          },
          ...['B', 'C'].map((letter) => ({
            name: `Unique ${letter}`,
            base: 'Belt',
            itemClass: 'Belt',
            source: '',
            mods: [],
            grantedSkills: [],
          })),
        ],
        gems: [gem("Uhtred's Rite", { lineage: true, family: 'Uhtred of Kalguur', tier: 0 })],
        passives: [
          passive('Flask Recovery'),
          passive('Flask Recovery', { id: 2 }),
          passive('Blood of Rage', { kind: 'notable', ascendancy: 'Titan' }),
        ],
      }),
      terms({ term: 'Overflow' }),
    ],
    related: ['Overflow'],
    tables: [table('gem')],
    ...extra,
  });

  it('gives the definition, the related terms and what each term finds', async () => {
    vi.mocked(searchKeyword).mockResolvedValue(search());
    const { text } = await run('poe2_keyword', {
      word: 'Life Flask',
      limit: 1,
      related: true,
      refresh: false,
    });
    expect(searchKeyword).toHaveBeenCalledWith('Life Flask', { refresh: false, related: true });
    expect(text).toContain('**Flasks** (in-game keyword): Flasks recover Life.');
    expect(text).toContain('- Searched as the same thing: Life Flask');
    expect(text).toContain('- Related mechanics, also searched: Overflow');
    expect(text).toContain('- Its definition mentions: Charges');
    expect(text).toContain('K19 and 5 more');
    expect(text).toContain('### "Life Flask"');
    expect(text).toContain('- Life Flasks gain charges (normal suffix; Belt)');
    expect(text).toContain('- Rune, Armour: Life Flask thing');
    expect(text).toContain('- **Unique A** (Belt, Belt): if you have used a Life Flask Recently\n');
    expect(text).toContain('- 2 more: Unique B, Unique C');
    expect(text).toContain(
      "- **Uhtred's Rite** (support, Lineage, family Uhtred of Kalguur): Deals more damage if you used a Life Flask",
    );
    expect(text).toContain(
      '- **Flask Recovery** (small, 2 nodes): 10% increased Life Recovery from Flasks',
    );
    expect(text).toContain('- 1 more: Blood of Rage');
    expect(text).not.toContain('### "Overflow"'); // Nothing found for it
    expect(text).toContain('*gems data downloaded');
  });

  it('says when the word is no keyword and has no relations', async () => {
    const base = search();
    vi.mocked(searchKeyword).mockResolvedValue(
      search({
        lookup: {
          ...base.lookup,
          keywords: [],
          group: null,
          similar: ['Flasks'],
          mentions: [],
          mentionedBy: [],
        },
        results: [terms({ term: 'Flsk' })],
        related: [],
      }),
    );
    const { text } = await run('poe2_keyword', {
      word: 'Flsk',
      limit: 8,
      related: true,
      refresh: false,
    });
    expect(text).toContain('No in-game keyword named "Flsk". Similar keywords: Flasks.');
    expect(text).toContain('Add them to mcp/data/keyword-relations.json');
    expect(text).toContain('Nothing matches.');
  });
});

describe('poe2_gem_search', () => {
  it('shows every stat for a few gems, and fewer for many', async () => {
    vi.mocked(searchGems).mockResolvedValue({
      tables: [table('gem')],
      gems: [gem('One', { uniqueOnly: true })],
    });
    const one = await run('poe2_gem_search', {
      text: 'life flask',
      phrase: false,
      limit: 20,
      refresh: false,
      lineage: true,
    });
    expect(searchGems).toHaveBeenCalledWith(
      {
        text: 'life flask',
        phrase: false,
        tags: undefined,
        kind: undefined,
        lineage: true,
        uniqueOnly: undefined,
      },
      { refresh: false },
    );
    expect(one.text).toContain('## Gems: "life flask", Lineage');
    expect(one.text).toContain('- **One** (support, from a unique only) [support]');
    expect(one.text).toContain('  - Five\n  - Also grants Bolt: Zap\n  - Skill types: Cooldown');

    const many = Array.from({ length: 5 }, (_, i) => gem(`Gem ${i}`));
    vi.mocked(searchGems).mockResolvedValue({ tables: [], gems: many });
    const list = await run('poe2_gem_search', { phrase: false, limit: 4, refresh: false });
    expect(list.text).toContain('## Gems: all');
    expect(list.text).toContain('  - 1 more stats');
    expect(list.text).toContain('- 1 more: Gem 4');
    expect(list.text).not.toContain('Skill types');

    vi.mocked(searchGems).mockResolvedValue({ tables: [], gems: [] });
    expect(
      (await run('poe2_gem_search', { phrase: false, limit: 4, refresh: false })).text,
    ).toContain('No gems match.');
  });
});

describe('poe2_passive_search', () => {
  it('groups repeated passives and needs something to search for', async () => {
    vi.mocked(searchPassives).mockResolvedValue({
      tables: [table('passive', { dataset: 'passives' })],
      passives: [
        passive('Jewel Socket', { kind: 'jewel socket', stats: [] }),
        passive('Choice', { forClass: 'Monk', kind: 'notable' }),
      ],
    });
    const { text } = await run('poe2_passive_search', {
      text: 'flask',
      phrase: false,
      limit: 30,
      refresh: false,
    });
    expect(text).toContain('- **Jewel Socket** (jewel socket): jewel socket');
    expect(text).toContain('- **Choice** (notable, Monk version)');
    expect(
      await run('poe2_passive_search', { phrase: false, limit: 30, refresh: false }),
    ).toMatchObject({
      isError: true,
      text: 'Passive search failed: Give text, kind or ascendancy.',
    });
    vi.mocked(searchPassives).mockResolvedValue({ tables: [], passives: [] });
    expect(
      (
        await run('poe2_passive_search', {
          ascendancy: 'Titan',
          phrase: false,
          limit: 30,
          refresh: false,
        })
      ).text,
    ).toContain('No passives match.');
  });
});
