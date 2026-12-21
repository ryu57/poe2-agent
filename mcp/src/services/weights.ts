/**
 * Estimates of how often each modifier rolls, read from poe2db.tw's crafting calculator.
 *
 * The game files only say whether a modifier can roll. These weights are community estimates, so
 * anything calculated from them is an estimate too. A few item classes have none yet and borrow
 * them from a similar class.
 */

import { USER_AGENT } from './http.js';

const BASE_URL = 'https://poe2db.tw/us';
const TIMEOUT_MS = 60 * 1000;
const PARALLEL = 6;

/** Weight of each modifier on one poe2db page, by `weightKey`. */
export type PageWeights = Record<string, number>;

const CLASS_PAGES: Record<string, string> = {
  Amulet: 'Amulets',
  Belt: 'Belts',
  Bow: 'Bows',
  Buckler: 'Bucklers',
  Claw: 'Claws',
  'Crest Shield': 'Crest_Shields',
  Crossbow: 'Crossbows',
  Dagger: 'Daggers',
  Flail: 'Flails',
  Focus: 'Foci',
  'One Hand Axe': 'One_Hand_Axes',
  'One Hand Mace': 'One_Hand_Maces',
  'One Hand Sword': 'One_Hand_Swords',
  Quarterstaff: 'Quarterstaves',
  Quiver: 'Quivers',
  Ring: 'Rings',
  Sceptre: 'Sceptres',
  Spear: 'Spears',
  Staff: 'Staves',
  Talisman: 'Talismans',
  Targe: 'Targes',
  'Tower Shield': 'Tower_Shields',
  Trap: 'Traps',
  'Two Hand Axe': 'Two_Hand_Axes',
  'Two Hand Mace': 'Two_Hand_Maces',
  'Two Hand Sword': 'Two_Hand_Swords',
  Wand: 'Wands',
};

/** Armour has a page for each combination of attributes. */
const ARMOUR_PAGES: Record<string, string> = {
  'Body Armour': 'Body_Armours',
  Helmet: 'Helmets',
  Gloves: 'Gloves',
  Boots: 'Boots',
};
const ATTRIBUTES = ['str', 'dex', 'int', 'str_dex', 'str_int', 'dex_int'];

/** Classes that poe2db had no weights for, and a class with nearly the same modifiers. */
const SIMILAR: Record<string, string> = {
  Claw: 'One Hand Mace',
  Flail: 'One Hand Mace',
  'One Hand Axe': 'One Hand Mace',
  'One Hand Sword': 'One Hand Mace',
  'Two Hand Axe': 'Two Hand Mace',
  'Two Hand Sword': 'Two Hand Mace',
};

export const WEIGHT_PAGES = [
  ...Object.values(CLASS_PAGES),
  ...Object.values(ARMOUR_PAGES).flatMap((page) => ATTRIBUTES.map((a) => `${page}_${a}`)),
];

/** Identifies one tier of a modifier in both poe2db and the game data. */
export function weightKey(type: string, family: string, level: number, name: string): string {
  return [type, family, level, name].join('|');
}

/** The JSON array that starts at `start`. */
function readArray(text: string, start: number): unknown {
  let depth = 0;
  let quoted = false;
  for (let i = start; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '\\') i++;
      else if (char === '"') quoted = false;
    } else if (char === '"') quoted = true;
    else if (char === '[') depth++;
    else if (char === ']' && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('The list never ends');
}

interface PageMod {
  Name: string;
  Level: string | number;
  ModGenerationTypeID: string | number;
  ModFamilyList: string[];
  DropChance: string | number;
}

/** Read the weights from a page. poe2db uses 1 when it doesn't know, so those are left out. */
export function parseWeights(html: string): PageWeights {
  const marker = '"normal":[';
  const start = html.indexOf(marker);
  if (start < 0) throw new Error('No modifier list on the page');
  const weights: PageWeights = {};
  for (const mod of readArray(html, start + marker.length - 1) as PageMod[]) {
    const weight = Number(mod.DropChance);
    if (!(weight > 1)) continue;
    const type = Number(mod.ModGenerationTypeID) === 1 ? 'prefix' : 'suffix';
    weights[weightKey(type, mod.ModFamilyList.join('+'), Number(mod.Level), mod.Name)] = weight;
  }
  return weights;
}

/**
 * Download every page. Odds are an extra, so a page that fails is left out instead of stopping the
 * rest of the affix database from being built.
 */
export async function downloadWeights(): Promise<Record<string, PageWeights>> {
  const result: Record<string, PageWeights> = {};
  const queue = [...WEIGHT_PAGES];
  const work = async () => {
    for (let page = queue.shift(); page; page = queue.shift()) {
      try {
        const response = await fetch(`${BASE_URL}/${page}`, {
          headers: { 'User-Agent': USER_AGENT },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (response.ok) result[page] = parseWeights(await response.text());
      } catch {
        // Left out: the search then says there are no odds for this item
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, work));
  return result;
}

/**
 * Find the weights for an item.
 * @param tags - The base type's tags, which give the attributes of armour
 * @returns The weights and the class they were measured on, or null when there are none
 */
export function weightsFor(
  pages: Record<string, PageWeights>,
  itemClass: string,
  tags: Iterable<string>,
): { weights: PageWeights; from: string } | null {
  const armour = ARMOUR_PAGES[itemClass];
  if (armour) {
    const attributes = [...tags].find((tag) => /^(?:(?:str|dex|int)_)+armour$/.test(tag));
    const weights = pages[`${armour}_${attributes?.replace('_armour', '')}`];
    return weights && Object.keys(weights).length > 0 ? { weights, from: itemClass } : null;
  }
  for (const from of [itemClass, SIMILAR[itemClass]]) {
    const weights = from && pages[CLASS_PAGES[from] ?? ''];
    if (weights && Object.keys(weights).length > 0) return { weights, from };
  }
  return null;
}
