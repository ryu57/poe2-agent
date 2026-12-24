/**
 * Reads the modifiers of unique items from Path of Building's item lists.
 *
 * RePoE has the modifiers but not which unique they belong to. PoB lists every unique as text, with
 * the values of older game versions marked, so only the current ones are kept.
 *
 * @see https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/tree/dev/src/Data/Uniques
 */

export const POB_UNIQUES_URL =
  'https://raw.githubusercontent.com/PathOfBuildingCommunity/PathOfBuilding-PoE2/dev/src/Data/Uniques';

/** Says when PoB last changed its unique items. */
export const POB_UNIQUES_COMMITS_URL =
  'https://api.github.com/repos/PathOfBuildingCommunity/PathOfBuilding-PoE2/commits' +
  '?sha=dev&path=src/Data/Uniques&per_page=1';

/** PoB's files, one per kind of item. Some are still empty. */
export const UNIQUE_FILES = (
  'amulet axe belt body boots bow buckler claw crestshield crossbow dagger flail flask focus gloves ' +
  'helmet jewel mace quarterstaff quiver ring sceptre soulcore spear staff sword talisman targe ' +
  'tincture towershield traptool wand'
).split(' ');

/** PoB builds these with code because their modifiers vary too much, so they can't be read. */
export const MISSING_UNIQUES = [
  'Against the Darkness',
  'Flesh Crucible',
  'From Nothing',
  'Grip of Kulemak',
  'Heart of the Well',
  'Loreweave',
  'Megalomaniac',
  'Prism of Belief',
];

export interface UniqueMod {
  text: string;
  implicit: boolean;
  /** Versions of the item that have this modifier, or empty when all do. */
  variants: string[];
}

export interface UniqueItem {
  name: string;
  /** Usually one. Some uniques come on several base types. */
  bases: string[];
  /** Where it drops, when it isn't a general drop. */
  source: string;
  mods: UniqueMod[];
}

const HEADER =
  /^(Version|Variant|League|Source|LevelReq|Limited to|Sockets|Radius|Implicits|Base Type Id|Crafted|Selected [\w ]+|Has Alt [\w ]+|Allow Duplicate Variants): ?(.*)$/;
/** A line that can't be the end of a modifier, so the next line belongs to it. */
const UNFINISHED =
  /[:,]$|, you$|\b(?:on|with|of|the|and|or|every|by|for|to|other|to gain|a nearby|Added Physical)$/;
const OLD_VERSION = /\bPre \d/;

interface Line {
  text: string;
  versions: number[];
  variants: number[];
  implicit: boolean;
}

function readLine(raw: string): Line {
  const numbers = (tag: string) =>
    (raw.match(new RegExp(`\\{${tag}:([\\d,]+)\\}`))?.[1] ?? '')
      .split(',')
      .filter(Boolean)
      .map(Number);
  return {
    text: raw.replace(/^(\{[^}]*\})+/, '').trim(),
    versions: numbers('version'),
    variants: numbers('variant'),
    implicit: false,
  };
}

function parseUnique(block: string, isBase: (name: string) => boolean): UniqueItem | null {
  const [name, ...rest] = block
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (!name) return null;

  const versions: string[] = [];
  const variants: string[] = [];
  const bases: Line[] = [];
  const lines: Line[] = [];
  let source = '';
  let implicitsLeft = 0;
  for (const raw of rest) {
    const line = readLine(raw);
    const [, header, value = ''] = line.text.match(HEADER) ?? [];
    if (header) {
      if (header === 'Version') versions.push(value);
      else if (header === 'Variant') variants.push(value);
      else if (header === 'Source') source = value.replace(/(?:unique|normal)\{([^}]*)\}/g, '$1');
      else if (header === 'Implicits') implicitsLeft = Number(value);
      continue;
    }
    if (!line.text || /^Requires Level \d/.test(line.text)) continue;
    if (lines.length === 0 && isBase(line.text)) {
      bases.push(line);
      continue;
    }
    line.implicit = implicitsLeft > 0;
    if (implicitsLeft > 0) implicitsLeft--;

    // Long modifiers continue on the next line, which then usually starts in lower case
    const previous = lines.at(-1);
    if (
      previous &&
      (/^[a-z]/.test(line.text) || UNFINISHED.test(previous.text)) &&
      String(previous.versions) === String(line.versions) &&
      String(previous.variants) === String(line.variants)
    ) {
      previous.text += ` ${line.text}`;
    } else {
      lines.push(line);
    }
  }

  // Versions and variants are numbered from 1 in the order they are listed. Older items use
  // variants for versions too.
  const version = versions.indexOf('Current') + 1 || versions.length;
  const currentVariants = variants
    .map((label, i) => ({ label, id: i + 1 }))
    .filter(({ label }) => !OLD_VERSION.test(label));
  const variantsOf = (line: Line) => currentVariants.filter(({ id }) => line.variants.includes(id));
  const isCurrent = (line: Line) =>
    (line.versions.length === 0 || line.versions.includes(version)) &&
    (line.variants.length === 0 || variantsOf(line).length > 0);

  const mods = new Map<string, { line: Line; variants: Set<string> | null }>();
  for (const line of lines.filter(isCurrent)) {
    const key = `${line.implicit}|${line.text}`;
    const found = variantsOf(line);
    const all = line.variants.length === 0 || found.length === currentVariants.length;
    const mod = mods.get(key) ?? { line, variants: new Set<string>() };
    if (all) mod.variants = null;
    else for (const { label } of found) mod.variants?.add(label);
    mods.set(key, mod);
  }

  return {
    name,
    bases: [...new Set(bases.filter(isCurrent).map((line) => line.text))],
    source,
    mods: [...mods.values()].map(({ line, variants: only }) => ({
      text: line.text,
      implicit: line.implicit,
      variants: [...(only ?? [])],
    })),
  };
}

/**
 * Read the unique items in one of PoB's files.
 * @param lua - The file's text
 * @param isBase - Whether a name is a base type
 */
export function parseUniques(lua: string, isBase: (name: string) => boolean): UniqueItem[] {
  const blocks = lua.replace(/\r/g, '').matchAll(/\[\[\n([\s\S]*?)\]\]/g);
  return [...blocks].map((block) => parseUnique(block[1]!, isBase)).filter((item) => item !== null);
}
