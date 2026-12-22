import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  ago,
  DATASET_NAMES,
  DATASETS,
  dataStatus,
  day,
  refreshDatasets,
  searchGems,
  searchKeyword,
  searchPassives,
  staleReason,
  type GemEntry,
  type PassiveEntry,
  type TermResults,
  type UniqueResult,
} from '../services/api.js';
import { formatGrantedSkill } from './affixes.js';
import { ageLines } from './dataAge.js';

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

const failure = (what: string, error: unknown) => ({
  isError: true,
  content: [
    {
      type: 'text' as const,
      text: `${what} failed: ${error instanceof Error ? error.message : String(error)}`,
    },
  ],
});
const success = (text: string) => ({ content: [{ type: 'text' as const, text }] });

/** Lines that contain the phrase, ignoring case, or all of them when none do. */
function linesWith(lines: string[], phrase: string): string[] {
  const lower = phrase.toLowerCase();
  const matching = lines.filter((line) => line.toLowerCase().includes(lower));
  return matching.length > 0 ? matching : lines;
}

function gemLabel(gem: GemEntry): string {
  const notes = [
    gem.kind,
    gem.lineage && 'Lineage',
    gem.uniqueOnly && 'from a unique only',
    gem.family && gem.family !== gem.name && `family ${gem.family}`,
    gem.tier !== null && gem.tier > 0 && `tier ${gem.tier}`,
  ].filter(Boolean);
  return `**${gem.name}** (${notes.join(', ')})`;
}

/** "atlas: Ritual" → "Ritual Atlas tree", "genesis" → "Genesis Tree". */
function treeLabel(tree: string): string {
  if (tree === 'genesis') return 'Genesis Tree';
  if (tree === 'atlas') return 'Atlas tree';
  return `${tree.replace(/^atlas: /, '')} Atlas tree`;
}

/** Passives often repeat, such as many small "Life Flask" nodes: show each once with a count. */
function groupPassives(passives: PassiveEntry[]): Array<{ passive: PassiveEntry; count: number }> {
  const groups = new Map<string, { passive: PassiveEntry; count: number }>();
  for (const passive of passives) {
    const key = [
      passive.name,
      passive.kind,
      passive.ascendancy,
      passive.forClass,
      passive.tree,
      ...passive.stats,
    ].join('|');
    const group = groups.get(key);
    if (group) group.count++;
    else groups.set(key, { passive, count: 1 });
  }
  return [...groups.values()];
}

function passiveLine({ passive, count }: { passive: PassiveEntry; count: number }): string {
  const where = [
    passive.tree !== 'character' && treeLabel(passive.tree),
    passive.kind,
    passive.ascendancy && `${passive.ascendancy} ascendancy`,
    passive.forClass && `${passive.forClass} version`,
    count > 1 && `${count} nodes`,
  ].filter(Boolean);
  return `- **${passive.name}** (${where.join(', ')}): ${passive.stats.join('; ') || 'jewel socket'}`;
}

/** Up to `limit` items, and a note on how many more there are. */
/** Names of hidden results to list, so a long list still shows what's in it. */
const MAX_HIDDEN_NAMES = 30;

/**
 * Up to `limit` items, and the names of the rest.
 * @param name - Short name of an item, or omit to only count the rest
 */
function capped<T>(
  items: T[],
  limit: number,
  format: (item: T) => string[],
  name?: (item: T) => string,
): string[] {
  const lines = items.slice(0, limit).flatMap(format);
  const rest = items.slice(limit);
  if (rest.length === 0) return lines;
  const names = name ? [...new Set(rest.map(name))] : [];
  if (names.length === 0) {
    lines.push(`- ${rest.length} more not shown`);
  } else {
    const shown = names.slice(0, MAX_HIDDEN_NAMES).join(', ');
    const extra =
      names.length > MAX_HIDDEN_NAMES ? ` and ${names.length - MAX_HIDDEN_NAMES} more` : '';
    lines.push(`- ${rest.length} more: ${shown}${extra}`);
  }
  return lines;
}

function formatUniqueMatch(unique: UniqueResult, term: string): string[] {
  const mods = linesWith(
    unique.mods.map((mod) => mod.text),
    term,
  ).slice(0, 3);
  const skillMatches = unique.grantedSkills.filter((skill) =>
    [skill.name, skill.gem?.description ?? '', ...(skill.gem?.stats ?? [])]
      .join(' ')
      .toLowerCase()
      .includes(term.toLowerCase()),
  );
  return [
    `- **${unique.name}** (${unique.base}, ${unique.itemClass}): ${mods.join('; ')}`,
    ...skillMatches.flatMap((skill) => formatGrantedSkill(skill, false)),
  ];
}

function formatTerm(results: TermResults, limit: number): string[] {
  const { term } = results;
  const lines: string[] = [];
  const section = (title: string, items: string[]) => {
    if (items.length > 0) lines.push(`**${title}**`, ...items);
  };
  section(
    'Modifiers',
    capped(results.affixes, limit, (affix) => {
      const classes = affix.items.map((item) => item.itemClass).join(', ');
      return [`- ${affix.tiers[0]!.text} (${affix.source} ${affix.type}; ${classes})`];
    }),
  );
  section(
    'Runes and socketables',
    capped(results.augments, limit, (a) => [`- ${a.name}, ${a.slot}: ${a.text}`]),
  );
  section(
    'Uniques',
    capped(
      results.uniques,
      limit,
      (unique) => formatUniqueMatch(unique, term),
      (unique) => unique.name,
    ),
  );
  section(
    'Gems',
    capped(
      results.gems,
      limit,
      (gem) => [
        `- ${gemLabel(gem)}: ${linesWith([gem.description, ...gem.stats].filter(Boolean), term)
          .slice(0, 2)
          .join('; ')}`,
      ],
      (gem) => gem.name,
    ),
  );
  section(
    'Passives',
    capped(
      groupPassives(results.passives),
      limit,
      (p) => [passiveLine(p)],
      (p) => p.passive.name,
    ),
  );
  return lines.length > 0 ? [`### "${term}"`, ...lines] : [];
}

function formatGem(gem: GemEntry, full: boolean): string[] {
  const lines = [`- ${gemLabel(gem)}${gem.tags.length > 0 ? ` [${gem.tags.join(', ')}]` : ''}`];
  if (gem.description) lines.push(`  ${gem.description}`);
  const stats = full ? gem.stats : gem.stats.slice(0, 4);
  lines.push(...stats.map((stat) => `  - ${stat}`));
  if (gem.stats.length > stats.length)
    lines.push(`  - ${gem.stats.length - stats.length} more stats`);
  if (full) {
    lines.push(...gem.extraSkills.map((extra) => `  - Also grants ${extra}`));
    if (gem.skillTypes.length > 0) lines.push(`  - Skill types: ${gem.skillTypes.join(', ')}`);
  }
  return lines;
}

export function registerGameDataTools(server: McpServer): void {
  // ── poe2_data_status ───────────────────────────────────────────────
  server.registerTool(
    'poe2_data_status',
    {
      title: 'PoE2 Game Data Status',
      description: `List every table of the local game database with its source, version, download date and row count, and refresh them.

Datasets: ${DATASETS.map((d) => `${d.name} (${d.description})`).join('; ')}.

Check this before relying on game data. Refresh after a patch, or when a table is two weeks old.
A full refresh downloads about 40 MB and takes a minute or two.

Args:
  - refresh (string): "all", or one dataset name, to download and rebuild first (default: none)`,
      inputSchema: {
        refresh: z
          .enum(['all', ...DATASET_NAMES] as [string, ...string[]])
          .optional()
          .describe('Dataset to rebuild first, or all'),
      },
      annotations: { ...READ_ONLY, readOnlyHint: false },
    },
    async ({ refresh }) => {
      try {
        if (refresh) await refreshDatasets(refresh === 'all' ? [] : [refresh]);
        const status = await dataStatus();
        const size =
          status.bytes === null ? 'not built yet' : `${(status.bytes / 1e6).toFixed(1)} MB`;
        const lines = [
          '## Game data',
          `File: ${status.file} (${size})`,
          `Newest game version: ${status.latestVersion ?? 'unknown (offline?)'}`,
          '',
          '| Dataset | Table | Rows | Downloaded | Game version | Source version | Status |',
          '| --- | --- | --- | --- | --- | --- | --- |',
        ];
        for (const table of status.tables) {
          const stale = staleReason(table, status.latestVersion);
          lines.push(
            `| ${table.dataset} | ${table.name} | ${table.rows} | ${day(table.downloadedAt)} ` +
              `(${ago(table.downloadedAt)}) | ${table.gameVersion ?? '?'} | ` +
              `${table.sourceVersion ?? '?'} | ${stale ? `**Out of date: ${stale}**` : 'OK'} |`,
          );
        }
        if (status.missing.length > 0) {
          lines.push(
            '',
            `Not built yet, or built by older code: ${status.missing.join(', ')}. They build ` +
              'on first use, or pass `refresh`.',
          );
        }
        lines.push(
          '',
          'Sources:',
          ...[...new Set(status.tables.map((t) => `- ${t.name}: ${t.source}`))],
        );
        return success(lines.join('\n'));
      } catch (error) {
        return failure('Data status', error);
      }
    },
  );

  // ── poe2_keyword ───────────────────────────────────────────────────
  server.registerTool(
    'poe2_keyword',
    {
      title: 'PoE2 Keyword',
      description: `Define a game keyword and find everything that works with it, in one search.

Returns the in-game keyword popup (such as Overflow, Recoup, Runic Ward, Glory, Rage, Pinned),
wording variants and related mechanics, keywords linked from its definition, and then, for the
word and each variant and related term: item modifiers, runes, uniques (including the skills they
grant, and every unique of that item class), gems (including Lineage and unique-only ones), and
passives (including ascendancies). Terms are matched as whole phrases.

Use it to look for synergies, e.g. "what works with a life flask?". Use poe2_affix_search,
poe2_gem_search or poe2_passive_search to narrow down afterwards.

Args:
  - word (string): Keyword or phrase, e.g. "Overflow", "Life Flask", "Glory"
  - limit (number): Results per kind and term (default: 8)
  - related (boolean): Also search related mechanics, not only variants (default: true)
  - refresh (boolean): Download the keyword data again first (default: false)`,
      inputSchema: {
        word: z.string().trim().min(2).describe('Keyword or phrase'),
        limit: z.number().int().min(1).max(50).default(8).describe('Results per kind and term'),
        related: z.boolean().default(true).describe('Also search related mechanics'),
        refresh: z.boolean().default(false).describe('Download the keyword data again first'),
      },
      annotations: READ_ONLY,
    },
    async ({ word, limit, related, refresh }) => {
      try {
        const search = await searchKeyword(word, { refresh, related });
        const { lookup } = search;
        const lines = [`## Keyword: ${word}`, ...(await ageLines(search.tables)), ''];
        if (lookup.keywords.length > 0) {
          lines.push(
            ...lookup.keywords.map((k) => `**${k.term}** (in-game keyword): ${k.definition}`),
          );
        } else {
          lines.push(
            `No in-game keyword named "${word}".` +
              (lookup.similar.length > 0 ? ` Similar keywords: ${lookup.similar.join(', ')}.` : ''),
          );
        }
        const variants = search.results
          .map((r) => r.term)
          .filter((t) => !search.related.includes(t));
        lines.push('', '### Related terms');
        lines.push(`- Searched as the same thing: ${variants.join(', ')}`);
        if (search.related.length > 0) {
          lines.push(
            `- Related mechanics${related ? ', also searched' : ''}: ${search.related.join(', ')}`,
          );
        }
        if (lookup.mentions.length > 0)
          lines.push(`- Its definition mentions: ${lookup.mentions.join(', ')}`);
        if (lookup.mentionedBy.length > 0) {
          const shown = lookup.mentionedBy.slice(0, 20);
          const more = lookup.mentionedBy.length - shown.length;
          lines.push(`- Mentioned by: ${shown.join(', ')}${more > 0 ? ` and ${more} more` : ''}`);
        }
        if (!lookup.group) {
          lines.push(
            '- No hand-written relations for this word yet. Add them to mcp/data/keyword-relations.json.',
          );
        }
        lines.push('', '## Found');
        const found = search.results.flatMap((results) => formatTerm(results, limit));
        lines.push(...(found.length > 0 ? found : ['Nothing matches.']));
        lines.push(
          '',
          '*Each result is listed once, under the first term that found it. Not covered: essences, ' +
            'unique tablets and relics.*',
        );
        return success(lines.join('\n'));
      } catch (error) {
        return failure('Keyword search', error);
      }
    },
  );

  // ── poe2_gem_search ────────────────────────────────────────────────
  server.registerTool(
    'poe2_gem_search',
    {
      title: 'PoE2 Gem Search',
      description: `Search every skill and support gem by text, tag or skill type: Lineage supports, gems only granted by uniques, and endgame gems included.

Text matches the gem's name, description and stat wording at its highest level. For exact numbers at
a given level and whether a support fits a skill, use poe2_gem_data.

Args:
  - text (string): Words that must all appear, e.g. "life flask" or "more damage cooldown"
  - phrase (boolean): Match text as one phrase (default: false)
  - tags (array): Gem tags or skill types that must all be present, e.g. ["herald"], ["Cooldown"]
  - kind (string): skill, support or spirit
  - lineage (boolean): Only Lineage gems (true) or only others (false)
  - unique_only (boolean): Only gems granted by uniques (true) or only real gems (false)
  - limit (number): Gems to show (default: 20)
  - refresh (boolean): Download the gem data again first (default: false)

Examples:
  - "Which support works off life flasks?" → text="life flask", kind="support"
  - "Which Lineage supports are there for spells?" → lineage=true, tags=["spell"]`,
      inputSchema: {
        text: z.string().trim().min(1).optional().describe('Words that must all appear'),
        phrase: z.boolean().default(false).describe('Match text as one phrase'),
        tags: z.array(z.string().trim().min(1)).optional().describe('Tags or skill types'),
        kind: z.enum(['skill', 'support', 'spirit']).optional().describe('Kind of gem'),
        lineage: z.boolean().optional().describe('Only Lineage gems, or only others'),
        unique_only: z
          .boolean()
          .optional()
          .describe('Only gems granted by uniques, or only others'),
        limit: z.number().int().min(1).max(200).default(20).describe('Gems to show'),
        refresh: z.boolean().default(false).describe('Download the gem data again first'),
      },
      annotations: READ_ONLY,
    },
    async ({ text, phrase, tags, kind, lineage, unique_only, limit, refresh }) => {
      try {
        const search = await searchGems(
          { text, phrase, tags, kind, lineage, uniqueOnly: unique_only },
          { refresh },
        );
        const full = search.gems.length <= 3;
        const lines = [
          `## Gems: ${[text && `"${text}"`, tags?.join(', '), kind, lineage && 'Lineage', unique_only && 'from uniques'].filter(Boolean).join(', ') || 'all'}`,
          ...(await ageLines(search.tables)),
          '',
          ...capped(
            search.gems,
            limit,
            (gem) => formatGem(gem, full),
            (gem) => gem.name,
          ),
        ];
        if (search.gems.length === 0) lines.push('No gems match.');
        return success(lines.join('\n'));
      } catch (error) {
        return failure('Gem search', error);
      }
    },
  );

  // ── poe2_passive_search ────────────────────────────────────────────
  server.registerTool(
    'poe2_passive_search',
    {
      title: 'PoE2 Passive Search',
      description: `Search the passive tree, every ascendancy and the Atlas trees by text, without a build.

Uses Path of Building's newest tree for characters, and RePoE's export of the Atlas tree, its mechanic
subtrees (Ritual, Breach, Delirium, Expedition, Abyss, Incursion) and Breach's Genesis Tree. For what a build can reach and what it costs, use
poe2_passive_planner.

Args:
  - text (string): Words that must all appear in the name or stats, e.g. "life flask"
  - phrase (boolean): Match text as one phrase (default: false)
  - kind (string): keystone, notable, small or jewel socket
  - ascendancy (string): One ascendancy, e.g. "Titan", or "none" for the shared tree only
  - tree (string): character, atlas or all (default: all)
  - limit (number): Passives to show (default: 30)
  - refresh (boolean): Download the tree again first (default: false)`,
      inputSchema: {
        text: z.string().trim().min(1).optional().describe('Words that must all appear'),
        phrase: z.boolean().default(false).describe('Match text as one phrase'),
        kind: z.enum(['keystone', 'notable', 'small', 'jewel socket']).optional().describe('Kind'),
        ascendancy: z.string().trim().min(1).optional().describe('Ascendancy, or "none"'),
        tree: z.enum(['character', 'atlas', 'all']).default('all').describe('Which trees'),
        limit: z.number().int().min(1).max(200).default(30).describe('Passives to show'),
        refresh: z.boolean().default(false).describe('Download the tree again first'),
      },
      annotations: READ_ONLY,
    },
    async ({ text, phrase, kind, ascendancy, tree, limit, refresh }) => {
      try {
        if (!text && !kind && !ascendancy) throw new Error('Give text, kind or ascendancy.');
        const search = await searchPassives({ text, phrase, kind, ascendancy, tree }, { refresh });
        const groups = groupPassives(search.passives);
        const lines = [
          `## Passives: ${[text && `"${text}"`, kind, ascendancy, tree !== 'all' && `${tree} tree`]
            .filter(Boolean)
            .join(', ')}`,
          ...(await ageLines(search.tables)),
          '',
          ...capped(
            groups,
            limit,
            (group) => [passiveLine(group)],
            (group) => group.passive.name,
          ),
        ];
        if (groups.length === 0) lines.push('No passives match.');
        return success(lines.join('\n'));
      } catch (error) {
        return failure('Passive search', error);
      }
    },
  );
}
