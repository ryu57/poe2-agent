import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import {
  AFFIX_STALE_MS,
  findAffixes,
  type AffixInfo,
  type AffixResult,
  type AffixSearch,
} from '../services/api.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const day = (time: number) => new Date(time).toISOString().slice(0, 10);

const SOURCE_LABELS: Record<AffixResult['source'], string> = {
  normal: 'Normal',
  desecrated: 'Desecrated only',
  bloodmark: 'Bloodmark only',
  corrupted: 'Corrupted (Vaal Orb)',
};
const SOURCES = Object.keys(SOURCE_LABELS);

/** Say how old the data is, so an answer never relies on it without noticing. */
function formatInfo(info: AffixInfo): string[] {
  const age = Date.now() - info.downloadedAt;
  const days = Math.max(0, Math.floor(age / DAY_MS));
  const ago = days === 0 ? 'within the last day' : `${days} day${days === 1 ? '' : 's'} ago`;
  const version = info.gameVersion ? `, game version ${info.gameVersion}` : '';
  const lines = [`*Modifier data downloaded ${day(info.downloadedAt)} (${ago})${version}.*`];
  if (age >= AFFIX_STALE_MS) {
    lines.push('**This copy is old. If there was a patch since, pass `refresh: true`.**');
  }
  return lines;
}

/** Name the base types when only a few of a class can roll it, and count them otherwise. */
function formatItems(items: AffixResult['items'], singleClass: boolean): string {
  const names = items.map(({ itemClass, bases, totalBases }) => {
    if (bases.length >= totalBases) return singleClass ? '' : itemClass;
    const some =
      bases.length <= 4
        ? `only ${bases.join(', ')}`
        : `only ${bases.length} of ${totalBases} base types, such as ${bases[0]}`;
    return singleClass ? some : `${itemClass} (${some})`;
  });
  const text = names.filter(Boolean).join('; ');
  return text && ` | ${text}`;
}

function formatAffix(affix: AffixResult, allTiers: boolean, singleClass: boolean): string[] {
  const { tiers } = affix;
  const best = tiers[0]!;
  const count = tiers.length === 1 ? '1 tier' : `best of ${tiers.length} tiers`;
  const items = formatItems(affix.items, singleClass);
  const lines = [`- ${best.text} (${count}, modifier level ${best.level})${items}`];
  if (allTiers && tiers.length > 1) {
    lines.push(
      ...tiers
        .slice(1)
        .map((tier, i) => `  - Tier ${i + 2}: ${tier.text} (modifier level ${tier.level})`),
    );
  }
  return lines;
}

function formatSearch(search: AffixSearch, title: string, allTiers: boolean, limit: number) {
  const lines = [`## Affixes: ${title}`, ...formatInfo(search.info), ''];
  if (search.matched) lines.push(`Item: ${search.matched}`, '');
  const affixes = [...search.affixes].sort(
    (a, b) => SOURCES.indexOf(a.source) - SOURCES.indexOf(b.source) || a.type.localeCompare(b.type),
  );
  let heading = '';
  for (const affix of affixes.slice(0, limit)) {
    const type = affix.type === 'corrupted' ? '' : ` ${affix.type}`;
    const next = `### ${SOURCE_LABELS[affix.source]}${type}`;
    if (next !== heading) lines.push(...(heading ? [''] : []), next);
    heading = next;
    lines.push(...formatAffix(affix, allTiers, search.matched !== null));
  }
  if (affixes.length === 0) lines.push('No modifiers match.');
  if (affixes.length > limit) {
    lines.push('', `${affixes.length - limit} more not shown. Narrow the search or raise limit.`);
  }

  if (search.augments.length > 0) {
    lines.push('', '### Runes, soul cores and other socketables');
    lines.push(...search.augments.slice(0, limit).map((a) => `- ${a.name}, ${a.slot}: ${a.text}`));
    if (search.augments.length > limit) {
      lines.push(`- ${search.augments.length - limit} more not shown`);
    }
  }
  lines.push(
    '',
    '*Not covered: essences, unique items, and roll chances. The data only says what can roll.*',
  );
  return lines.join('\n');
}

export function registerAffixTools(server: McpServer): void {
  // ── poe2_affix_search ──────────────────────────────────────────────
  server.registerTool(
    'poe2_affix_search',
    {
      title: 'PoE2 Affix Search',
      description: `Search item modifiers (affixes): which items can roll one, or what an item can roll.

Covers prefixes and suffixes with every tier, desecrated, Bloodmark and corrupted modifiers, and
runes and soul cores. Uses a local copy of the game data, so repeat searches are instant.
Modifiers change between patches: check the download date and game version in the result.

Args:
  - text (string): Words the modifier must contain, e.g. "mana leech" or "mana per enemy killed"
  - item (string): Base type ("Prismatic Ring") or item class ("Ring", "Two Hand Sword")
  - item_level (number): Hide modifiers this item level can't roll
  - type (string): prefix, suffix or corrupted
  - source (string): normal, desecrated, bloodmark or corrupted
  - all_tiers (boolean): List every tier instead of only the best (default: false)
  - limit (number): Modifiers to show (default: 60)
  - refresh (boolean): Download the data again first, such as after a patch (default: false)

Give text, item, or both. Results can't tell how likely a modifier is.

Examples:
  - "What can roll mana leech?" → text="mana leech"
  - "What suffixes can my level 81 ring get?" → item="Amethyst Ring", item_level=81, type="suffix"`,
      inputSchema: {
        text: z.string().trim().min(1).optional().describe('Words the modifier must contain'),
        item: z.string().trim().min(1).optional().describe('Base type or item class'),
        item_level: z.number().int().min(1).max(100).optional().describe('Item level'),
        type: z.enum(['prefix', 'suffix', 'corrupted']).optional().describe('Kind of modifier'),
        source: z
          .enum(['normal', 'desecrated', 'bloodmark', 'corrupted'])
          .optional()
          .describe('How the modifier is added'),
        all_tiers: z.boolean().default(false).describe('List every tier'),
        limit: z.number().int().min(1).max(200).default(60).describe('Modifiers to show'),
        refresh: z.boolean().default(false).describe('Download the data again first'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ text, item, item_level, type, source, all_tiers, limit, refresh }) => {
      try {
        if (!text && !item) throw new Error('Give text, item, or both.');
        const query = { text, item, itemLevel: item_level, type, source };
        const search = await findAffixes(query, { refresh });
        const title = [
          text && `"${text}"`,
          item && `on ${item}`,
          item_level && `item level ${item_level}`,
        ]
          .filter(Boolean)
          .join(', ');
        return {
          content: [{ type: 'text', text: formatSearch(search, title, all_tiers, limit) }],
        };
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        return {
          isError: true,
          content: [{ type: 'text', text: `Affix search failed: ${msg}` }],
        };
      }
    },
  );
}
