/**
 * Unique item pricing for PoE2 via poe.ninja's stash item overview.
 *
 * Endpoint: https://poe.ninja/poe2/api/economy/stash/current/item/overview?league=..&type=UniqueArmours
 * Each line's `primaryValue` is denominated in `core.primary` (divine); `core.rates[x]`
 * is how many of currency x one primary unit is worth.
 *
 * Replaces the poe2scout.com client, whose /api routes no longer return JSON.
 */

import { RateLimiter } from './http.js';
import { type PriceOptions, fetchPrices } from './prices.js';

// Shares poe.ninja's conservative budget; responses are saved, so this is rarely hit.
const ninjaUniqueLimiter = new RateLimiter(10, 5 * 60 * 1000);

/** Unique categories, mapped to poe.ninja overview types. */
export type UniqueCategory = 'armour' | 'weapon' | 'accessory' | 'jewel' | 'flask' | 'charm';

const CATEGORY_TO_NINJA_TYPE: Record<UniqueCategory, string> = {
  armour: 'UniqueArmours',
  weapon: 'UniqueWeapons',
  accessory: 'UniqueAccessories',
  jewel: 'UniqueJewels',
  flask: 'UniqueFlasks',
  charm: 'UniqueCharms',
};

interface NinjaUniqueLine {
  name: string;
  baseType: string;
  icon?: string;
  category?: string;
  primaryValue: number;
  listingCount: number;
  corrupted?: boolean;
}

interface NinjaUniqueOverview {
  core: { rates: Record<string, number>; primary: string; secondary: string };
  lines: NinjaUniqueLine[];
  /** When these prices were downloaded (added by this server). */
  fetchedAt?: number;
}

/** Normalized unique item price result. */
export interface UniqueItemPrice {
  name: string;
  baseType: string;
  chaos: number;
  /** Number of trade listings poe.ninja saw (a liquidity signal). */
  volume: number;
  iconUrl: string | null;
  category: string;
  /** When the price was downloaded. */
  fetchedAt?: number;
}

/**
 * Fetch (or reuse the saved) poe.ninja unique overview for a category.
 * @param category - Unique category
 * @param league - League display name, e.g. "Conquerors of Wraeclast"
 * @param options - Set `refresh` to skip saved prices
 */
export async function getNinjaUniqueOverview(
  category: UniqueCategory,
  league: string,
  options?: PriceOptions,
): Promise<NinjaUniqueOverview> {
  const type = CATEGORY_TO_NINJA_TYPE[category];
  const url =
    `https://poe.ninja/poe2/api/economy/stash/current/item/overview` +
    `?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`;
  const { data, fetchedAt } = await fetchPrices<NinjaUniqueOverview>(
    url,
    ninjaUniqueLimiter,
    options,
  );
  return { ...data, fetchedAt };
}

/** Convert a line's primary-currency value to chaos using the response rates. */
function toChaos(value: number, core: NinjaUniqueOverview['core']): number {
  if (core.primary === 'chaos') return value;
  return value * (core.rates['chaos'] ?? 0);
}

function toPrice(line: NinjaUniqueLine, overview: NinjaUniqueOverview, category: string) {
  return {
    name: line.name,
    baseType: line.baseType,
    chaos: toChaos(line.primaryValue, overview.core),
    volume: line.listingCount ?? 0,
    iconUrl: line.icon ?? null,
    category,
    fetchedAt: overview.fetchedAt,
  };
}

/** Map an item class string to a unique category. */
export function mapItemClassToUniqueCategory(itemClass: string): UniqueCategory | null {
  if (/charm/i.test(itemClass)) return 'charm';
  if (/flask/i.test(itemClass)) return 'flask';
  if (/jewel/i.test(itemClass)) return 'jewel';
  if (/ring|amulet|belt/i.test(itemClass)) return 'accessory';
  if (/body armour|helmet|glove|boot|shield|buckler|quiver|focus|foci/i.test(itemClass)) {
    return 'armour';
  }
  if (
    /bow|stave|staff|wand|sceptre|mace|sword|axe|claw|dagger|flail|spear|crossbow|talisman|weapon/i.test(
      itemClass,
    )
  ) {
    return 'weapon';
  }
  return null;
}

/**
 * Search poe.ninja for unique items matching a query in one category.
 * Variants (e.g. Runemastered bases) are returned as separate entries.
 * @param category - Unique category slug
 * @param query - Case-insensitive partial match on name or base type
 * @param league - League display name
 * @param options - Set `refresh` to skip saved prices
 */
export async function searchUniquePrices(
  category: string,
  query: string,
  league: string,
  options?: PriceOptions,
): Promise<UniqueItemPrice[]> {
  if (!(category in CATEGORY_TO_NINJA_TYPE)) return [];
  const overview = await getNinjaUniqueOverview(category as UniqueCategory, league, options);
  const q = query.toLowerCase();
  return overview.lines
    .filter((l) => l.name.toLowerCase().includes(q) || l.baseType.toLowerCase().includes(q))
    .map((l) => toPrice(l, overview, category));
}

/**
 * Look up a single unique item price by exact name.
 * When several variants exist, the most-listed one (normally the regular base) wins.
 * @param name - Exact unique name, e.g. "Blood Price"
 * @param itemClass - Item class for category mapping, e.g. "Helmets"
 * @param league - League display name
 * @returns Price and listing count, or null if not found
 */
export async function lookupUniquePrice(
  name: string,
  itemClass: string,
  league: string,
): Promise<{ chaos: number; volume: number; fetchedAt?: number } | null> {
  const category = mapItemClassToUniqueCategory(itemClass);
  if (!category) return null;

  try {
    const overview = await getNinjaUniqueOverview(category, league);
    const lower = name.toLowerCase();
    const matches = overview.lines.filter((l) => l.name.toLowerCase() === lower && !l.corrupted);
    if (matches.length === 0) return null;
    const best = matches.reduce((a, b) => ((b.listingCount ?? 0) > (a.listingCount ?? 0) ? b : a));
    return {
      chaos: toChaos(best.primaryValue, overview.core),
      volume: best.listingCount ?? 0,
      fetchedAt: overview.fetchedAt,
    };
  } catch (err) {
    console.error(
      `poe.ninja: failed to look up unique "${name}":`,
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }
}
