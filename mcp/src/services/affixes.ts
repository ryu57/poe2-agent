/**
 * Local database of item modifiers (affixes), built from the game data RePoE publishes, and of unique
 * items, built from Path of Building's lists. Roll chances are estimates from poe2db.
 *
 * It answers "which items can roll X?" and "what can this item roll?" without downloading anything.
 * Modifiers change between patches, so the file records when it was downloaded and from which game
 * version, and every search result says so.
 *
 * Location: `mcp/.cache/affixes.db` (gitignored), or the path in `POE2_AFFIX_DB`.
 *
 * @see https://repoe-fork.github.io/poe2/
 */

import { mkdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { USER_AGENT } from './http.js';
import {
  parseUniques,
  POB_UNIQUES_COMMITS_URL,
  POB_UNIQUES_URL,
  UNIQUE_FILES,
  type UniqueMod,
} from './uniqueMods.js';
import { downloadWeights, weightKey, weightsFor, type PageWeights } from './weights.js';

const REPOE_BASE = 'https://repoe-fork.github.io/poe2';
const DOWNLOAD_TIMEOUT_MS = 60 * 1000;

/** Raise when the tables change, so an old file is rebuilt instead of failing. */
const SCHEMA_VERSION = '3';

/** After this long, results warn that a patch may have changed the data. */
export const AFFIX_STALE_MS = 14 * 24 * 60 * 60 * 1000;

// ─── Types ────────────────────────────────────────────────────────────

export type AffixSource = 'normal' | 'desecrated' | 'bloodmark' | 'corrupted';
export type AffixType = 'prefix' | 'suffix' | 'corrupted';

interface RawMod {
  domain: string;
  generation_type: string;
  groups: string[];
  name: string;
  required_level: number;
  spawn_weights: Array<{ tag: string; weight: number }>;
  text: string | null;
}

interface RawBase {
  domain: string;
  drop_level: number;
  item_class: string;
  name: string;
  release_state: string;
  tags: string[];
}

interface RawAugment {
  categories: Record<string, { stat_text?: string[] }>;
  required_level?: number;
  type_name?: string;
}

/** The data the database is built from. */
export interface AffixData {
  mods: Record<string, RawMod>;
  bases: Record<string, RawBase>;
  augments: Record<string, RawAugment>;
  /** Text of PoB's unique item files. */
  uniqueFiles: string[];
  /** Estimated roll weights, by poe2db page. */
  weights: Record<string, PageWeights>;
  /** When PoB last changed its unique items, if known. */
  uniquesUpdatedAt: number | null;
  /** When RePoE last updated its files, if it says so. */
  sourceUpdatedAt: number | null;
  /** Game version the data was taken from, if known. */
  gameVersion: string | null;
}

/** Where the data came from and how old it is. */
export interface AffixInfo {
  downloadedAt: number;
  sourceUpdatedAt: number | null;
  gameVersion: string | null;
  uniquesUpdatedAt: number | null;
  mods: number;
  bases: number;
  uniques: number;
}

/** One strength of a modifier. */
export interface AffixTier {
  name: string;
  level: number;
  text: string;
  /** Estimated chance from 0 to 1 that a new normal prefix, or suffix, is this tier. */
  chance?: number;
}

/** A modifier with all its tiers, on one or more item classes. Tiers are ordered best first. */
export interface AffixResult {
  family: string;
  source: AffixSource;
  type: AffixType;
  tiers: AffixTier[];
  /** Item classes with these exact tiers, their base types, and how many of that class were searched. */
  items: Array<{ itemClass: string; bases: string[]; totalBases: number }>;
}

/** A rune, soul core or similar socketable. */
export interface AugmentResult {
  name: string;
  slot: string;
  text: string;
  level: number;
}

/** A unique item with the modifiers that matched the search. */
export interface UniqueResult {
  name: string;
  base: string;
  itemClass: string;
  source: string;
  mods: UniqueMod[];
}

export interface AffixQuery {
  /** Words the modifier text must all contain. */
  text?: string;
  /** Base type ("Prismatic Ring"), item class ("Ring") or unique item ("Blood Price"). */
  item?: string;
  itemLevel?: number;
  /** Lowest modifier level the currency can add, such as 44 for a Greater Orb of Transmutation. */
  minModifierLevel?: number;
  type?: AffixType;
  source?: AffixSource | 'unique';
}

export interface AffixSearch {
  info: AffixInfo;
  /** What `item` matched, or null when every item was searched. */
  matched: string | null;
  /** Item class the odds were measured on, or null when there are none for the item. */
  oddsFrom: string | null;
  affixes: AffixResult[];
  augments: AugmentResult[];
  uniques: UniqueResult[];
}

// ─── Building ─────────────────────────────────────────────────────────

/** Names players know, where the game data uses another. */
const CLASS_NAMES: Record<string, string> = {
  Warstaff: 'Quarterstaff',
  TowerShield: 'Tower Shield',
  CrestShield: 'Crest Shield',
  TrapTool: 'Trap',
  LifeFlask: 'Life Flask',
  ManaFlask: 'Mana Flask',
  UtilityFlask: 'Charm',
};

const SKIPPED_CLASSES = new Set(['HiddenItem', 'FishingRod']);

/** Domains whose modifiers belong to an item of the same domain: gear, jewels, and flasks. */
const ITEM_DOMAINS = new Set(['item', 'misc', 'flask']);

/** Text looks like "[Resistances|Fire Resistance]": keep what the player sees. */
function cleanText(text: string): string {
  return text.replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, '$1').replace(/\s*\n\s*/g, ' / ');
}

function classify(mod: RawMod): { source: AffixSource; type: AffixType } | null {
  const { domain, generation_type: generation } = mod;
  if (generation === 'corrupted' && ITEM_DOMAINS.has(domain)) {
    return { source: 'corrupted', type: 'corrupted' };
  }
  if (generation !== 'prefix' && generation !== 'suffix') return null;
  if (ITEM_DOMAINS.has(domain)) return { source: 'normal', type: generation };
  if (domain === 'desecrated') return { source: 'desecrated', type: generation };
  // The Conquerors of Wraeclast league's Bloodmark results
  if (domain === 'conquerors') return { source: 'bloodmark', type: generation };
  return null;
}

/** The first matching tag decides. Weight 0 means the modifier can't roll. */
function canRoll(mod: RawMod, tags: Set<string>): boolean {
  return (mod.spawn_weights.find((spawn) => tags.has(spawn.tag))?.weight ?? 0) > 0;
}

const SCHEMA = `
  CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  -- Base types with the same tags can roll the same modifiers, so rolls are stored per tag set
  CREATE TABLE tag_set (
    id INTEGER PRIMARY KEY, item_class TEXT NOT NULL, domain TEXT NOT NULL, tags TEXT NOT NULL,
    weights_from TEXT -- Item class the weights were measured on
  );
  CREATE TABLE base (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, drop_level INTEGER NOT NULL,
    tag_set_id INTEGER NOT NULL REFERENCES tag_set(id)
  );
  CREATE TABLE mod (
    id INTEGER PRIMARY KEY, key TEXT NOT NULL, name TEXT NOT NULL, source TEXT NOT NULL,
    type TEXT NOT NULL, family TEXT NOT NULL, level INTEGER NOT NULL, text TEXT NOT NULL
  );
  CREATE TABLE roll (
    mod_id INTEGER NOT NULL REFERENCES mod(id), tag_set_id INTEGER NOT NULL REFERENCES tag_set(id),
    weight INTEGER, -- Estimated, and null when unknown
    PRIMARY KEY (mod_id, tag_set_id)
  ) WITHOUT ROWID;
  CREATE TABLE augment (
    name TEXT NOT NULL, kind TEXT NOT NULL, slot TEXT NOT NULL, text TEXT NOT NULL,
    level INTEGER NOT NULL
  );
  CREATE TABLE unique_item (
    id INTEGER PRIMARY KEY, name TEXT NOT NULL, base TEXT NOT NULL, item_class TEXT NOT NULL,
    source TEXT NOT NULL
  );
  CREATE TABLE unique_mod (
    unique_id INTEGER NOT NULL REFERENCES unique_item(id), text TEXT NOT NULL,
    implicit INTEGER NOT NULL, variants TEXT NOT NULL
  );
  CREATE INDEX unique_name ON unique_item(name COLLATE NOCASE);
  CREATE INDEX unique_mod_item ON unique_mod(unique_id);
  CREATE INDEX base_name ON base(name COLLATE NOCASE);
  CREATE INDEX base_tag_set ON base(tag_set_id);
  CREATE INDEX roll_tag_set ON roll(tag_set_id);
`;

/** Add the unique items, and return how many there are. */
function fillUniques(db: DatabaseSync, data: AffixData): number {
  const classes = new Map<string, string>();
  for (const base of Object.values(data.bases)) {
    if (!ITEM_DOMAINS.has(base.domain)) continue;
    classes.set(base.name, CLASS_NAMES[base.item_class] ?? base.item_class);
  }
  const addItem = db.prepare('INSERT INTO unique_item VALUES (?, ?, ?, ?, ?)');
  const addMod = db.prepare('INSERT INTO unique_mod VALUES (?, ?, ?, ?)');
  let id = 0;
  for (const file of data.uniqueFiles) {
    for (const item of parseUniques(file, (name) => classes.has(name))) {
      const itemClass = classes.get(item.bases[0] ?? '') ?? 'Unknown';
      addItem.run(++id, item.name, item.bases.join(' / '), itemClass, item.source);
      for (const mod of item.mods) {
        addMod.run(id, mod.text, mod.implicit ? 1 : 0, JSON.stringify(mod.variants));
      }
    }
  }
  return id;
}

function fillDatabase(db: DatabaseSync, data: AffixData, downloadedAt: number): void {
  db.exec(SCHEMA);
  db.exec('BEGIN');

  const addTagSet = db.prepare('INSERT INTO tag_set VALUES (?, ?, ?, ?, ?)');
  const addBase = db.prepare('INSERT INTO base (name, drop_level, tag_set_id) VALUES (?, ?, ?)');
  const tagSets = new Map<
    string,
    { id: number; domain: string; tags: Set<string>; weights: PageWeights | null }
  >();
  let bases = 0;
  for (const base of Object.values(data.bases)) {
    if (!ITEM_DOMAINS.has(base.domain) || base.release_state !== 'released') continue;
    // "Random Helmet" and similar are placeholders, not items
    if (SKIPPED_CLASSES.has(base.item_class) || base.name.startsWith('Random ')) continue;
    const itemClass = CLASS_NAMES[base.item_class] ?? base.item_class;
    const tags = [...base.tags].sort().join(',');
    const key = `${itemClass}|${base.domain}|${tags}`;
    let tagSet = tagSets.get(key);
    if (!tagSet) {
      const found = weightsFor(data.weights, itemClass, base.tags);
      tagSet = {
        id: tagSets.size + 1,
        domain: base.domain,
        tags: new Set(base.tags),
        weights: found?.weights ?? null,
      };
      tagSets.set(key, tagSet);
      addTagSet.run(tagSet.id, itemClass, base.domain, tags, found?.from ?? null);
    }
    addBase.run(base.name, base.drop_level, tagSet.id);
    bases++;
  }

  const addMod = db.prepare('INSERT INTO mod VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const addRoll = db.prepare('INSERT INTO roll VALUES (?, ?, ?)');
  let mods = 0;
  for (const [key, mod] of Object.entries(data.mods)) {
    const kind = classify(mod);
    if (!kind) continue;
    const rollsOn = [...tagSets.values()].filter(
      (set) =>
        (!ITEM_DOMAINS.has(mod.domain) || mod.domain === set.domain) && canRoll(mod, set.tags),
    );
    if (rollsOn.length === 0) continue;
    const id = ++mods;
    const family = mod.groups.filter(Boolean).join('+') || key;
    const text = mod.text ? cleanText(mod.text) : `(no text) ${mod.name || key}`;
    addMod.run(id, key, mod.name, kind.source, kind.type, family, mod.required_level, text);
    const weight = weightKey(kind.type, family, mod.required_level, mod.name);
    for (const set of rollsOn) {
      addRoll.run(id, set.id, kind.source === 'normal' ? (set.weights?.[weight] ?? null) : null);
    }
  }

  const addAugment = db.prepare('INSERT INTO augment VALUES (?, ?, ?, ?, ?)');
  for (const [key, augment] of Object.entries(data.augments)) {
    const name = data.bases[key]?.name;
    if (!name) continue;
    for (const [slot, { stat_text: lines }] of Object.entries(augment.categories)) {
      if (!lines?.length) continue;
      const text = cleanText(lines.join('\n'));
      addAugment.run(name, augment.type_name ?? '', slot, text, augment.required_level ?? 0);
    }
  }

  const uniques = fillUniques(db, data);

  if (mods === 0 || bases === 0) {
    throw new Error('The downloaded data has no usable modifiers. Its format may have changed.');
  }
  if (uniques === 0) {
    throw new Error('The downloaded data has no unique items. Its format may have changed.');
  }

  const addMeta = db.prepare('INSERT INTO meta VALUES (?, ?)');
  const date = (time: number | null) => (time ? new Date(time).toISOString() : '');
  const meta = {
    schema: SCHEMA_VERSION,
    downloaded_at: new Date(downloadedAt).toISOString(),
    source: REPOE_BASE,
    source_updated_at: date(data.sourceUpdatedAt),
    uniques_source: POB_UNIQUES_URL,
    uniques_updated_at: date(data.uniquesUpdatedAt),
    game_version: data.gameVersion ?? '',
    mods: String(mods),
    bases: String(bases),
    uniques: String(uniques),
  };
  for (const [key, value] of Object.entries(meta)) addMeta.run(key, value);
  db.exec('COMMIT');
}

/** Path of the database file. */
export function affixDbPath(): string {
  return (
    process.env['POE2_AFFIX_DB'] ||
    fileURLToPath(new URL('../../.cache/affixes.db', import.meta.url))
  );
}

/**
 * Write a new database file, replacing the old one only once the new one is complete.
 * @param data - RePoE data, from `downloadAffixData`
 * @param file - Where to write it
 * @param downloadedAt - When the data was downloaded
 */
export async function writeAffixDb(
  data: AffixData,
  file = affixDbPath(),
  downloadedAt = Date.now(),
): Promise<AffixInfo> {
  await mkdir(path.dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  await rm(temporary, { force: true });
  try {
    const db = new DatabaseSync(temporary);
    try {
      fillDatabase(db, data, downloadedAt);
    } finally {
      db.close();
    }
    await rename(temporary, file);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
  return withDatabase(file, readInfo);
}

async function download(url: string): Promise<Response> {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response;
}

/** RePoE's index page names the game version. It's only shown to the player, so it may be missing. */
async function downloadGameVersion(): Promise<string | null> {
  try {
    const page = await (await download(`${REPOE_BASE}/`)).text();
    return page.match(/version (\d+(?:\.\d+)+)/i)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** When PoB last changed its unique items. Also only shown to the player. */
async function downloadUniquesDate(): Promise<number | null> {
  try {
    const commits = await (await download(POB_UNIQUES_COMMITS_URL)).text();
    const time = Date.parse(commits.match(/"date":\s*"([^"]+)"/)?.[1] ?? '');
    return Number.isNaN(time) ? null : time;
  } catch {
    return null;
  }
}

/** Download everything the database needs. */
export async function downloadAffixData(): Promise<AffixData> {
  const [mods, bases, augments, gameVersion, uniquesUpdatedAt, weights, uniqueFiles] =
    await Promise.all([
      download(`${REPOE_BASE}/mods.min.json`),
      download(`${REPOE_BASE}/base_items.min.json`),
      download(`${REPOE_BASE}/augments.min.json`),
      downloadGameVersion(),
      downloadUniquesDate(),
      downloadWeights(),
      Promise.all(
        UNIQUE_FILES.map(async (file) => (await download(`${POB_UNIQUES_URL}/${file}.lua`)).text()),
      ),
    ]);
  const updated = Date.parse(mods.headers.get('last-modified') ?? '');
  return {
    mods: (await mods.json()) as AffixData['mods'],
    bases: (await bases.json()) as AffixData['bases'],
    augments: (await augments.json()) as AffixData['augments'],
    uniqueFiles,
    weights,
    uniquesUpdatedAt,
    sourceUpdatedAt: Number.isNaN(updated) ? null : updated,
    gameVersion,
  };
}

let building: Promise<AffixInfo> | null = null;

/** Download the data and rebuild the database. Calls made at the same time share one download. */
export function rebuildAffixDb(): Promise<AffixInfo> {
  building ??= downloadAffixData()
    .then((data) => writeAffixDb(data))
    .finally(() => {
      building = null;
    });
  return building;
}

// ─── Reading ──────────────────────────────────────────────────────────

/** Open the file for one task. It's never kept open, because Windows can't replace an open file. */
function withDatabase<T>(file: string, task: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return task(db);
  } finally {
    db.close();
  }
}

function readMeta(db: DatabaseSync): Map<string, string> {
  const rows = db.prepare('SELECT key, value FROM meta').all();
  return new Map(rows.map((row) => [String(row['key']), String(row['value'])]));
}

function readInfo(db: DatabaseSync): AffixInfo {
  const meta = readMeta(db);
  const time = (key: string) => Date.parse(meta.get(key) ?? '');
  const optionalTime = (key: string) => (meta.get(key) ? time(key) : null);
  return {
    downloadedAt: time('downloaded_at'),
    sourceUpdatedAt: optionalTime('source_updated_at'),
    gameVersion: meta.get('game_version') || null,
    uniquesUpdatedAt: optionalTime('uniques_updated_at'),
    mods: Number(meta.get('mods')),
    bases: Number(meta.get('bases')),
    uniques: Number(meta.get('uniques')),
  };
}

async function isUsable(file: string): Promise<boolean> {
  try {
    await stat(file);
    return withDatabase(file, (db) => readMeta(db).get('schema') === SCHEMA_VERSION);
  } catch {
    return false; // Missing or damaged file: build it again
  }
}

interface MatchedItem {
  label: string;
  tagSets: number[];
  /** Which column of the unique items this matches, and its value. */
  uniques: { column: 'name' | 'base' | 'item_class'; value: string };
}

/** Resolve a base type, item class or unique item to what it covers. */
function matchItem(db: DatabaseSync, item: string): MatchedItem {
  const bases = db
    .prepare(
      `SELECT DISTINCT b.name, b.tag_set_id AS id, t.item_class AS item_class
       FROM base b JOIN tag_set t ON t.id = b.tag_set_id WHERE b.name = ? COLLATE NOCASE`,
    )
    .all(item);
  if (bases.length > 0) {
    const name = String(bases[0]!['name']);
    return {
      label: `${name} (${String(bases[0]!['item_class'])})`,
      tagSets: bases.map((row) => Number(row['id'])),
      uniques: { column: 'base', value: name },
    };
  }

  const plain = (text: string) => text.toLowerCase().replace(/[^a-z]/g, '');
  const singular = (text: string) => plain(text).replace(/s$/, '');
  const sets = db.prepare('SELECT id, item_class FROM tag_set').all();
  const matching = sets.filter((row) => singular(String(row['item_class'])) === singular(item));
  if (matching.length > 0) {
    const itemClass = String(matching[0]!['item_class']);
    return {
      label: `any ${itemClass}`,
      tagSets: matching.map((row) => Number(row['id'])),
      uniques: { column: 'item_class', value: itemClass },
    };
  }

  const unique = db.prepare('SELECT name FROM unique_item WHERE name = ? COLLATE NOCASE').get(item);
  if (unique) {
    const name = String(unique['name']);
    return { label: `${name} (unique)`, tagSets: [], uniques: { column: 'name', value: name } };
  }

  const similar = db
    .prepare(
      `SELECT name FROM base WHERE instr(lower(name), lower(?1)) > 0
       UNION SELECT name FROM unique_item WHERE instr(lower(name), lower(?1)) > 0 LIMIT 8`,
    )
    .all(item)
    .map((row) => String(row['name']));
  const classes = [...new Set(sets.map((row) => String(row['item_class'])))].sort();
  throw new Error(
    `No base type, item class or unique named "${item}". For a rare item, use its base type. ` +
      (similar.length > 0
        ? `Similar names: ${similar.join(', ')}.`
        : `Item classes: ${classes.join(', ')}.`),
  );
}

/** Text with every number replaced, so tiers of one modifier look the same. */
function template(text: string): string {
  return text.replace(/\(-?[\d.]+-+[\d.]+\)|-?\d+(?:\.\d+)?/g, '#');
}

/** Condition that a word starts somewhere in the text, so "kill" doesn't find "Skill". */
const hasWord = (column: string) =>
  `instr(' ' || replace(replace(lower(${column}), '(', ' '), '+', ' '), ' ' || ?) > 0`;

/** Total weight of everything that can roll, by tag set and type. The search text doesn't limit it. */
function weightTotals(db: DatabaseSync, query: AffixQuery): Map<string, number> {
  const rows = db
    .prepare(
      `SELECT r.tag_set_id AS tag_set, m.type, SUM(r.weight) AS total
       FROM roll r JOIN mod m ON m.id = r.mod_id
       WHERE r.weight IS NOT NULL AND m.level BETWEEN ? AND ? GROUP BY r.tag_set_id, m.type`,
    )
    .all(query.minModifierLevel ?? 0, query.itemLevel ?? 100);
  return new Map(rows.map((row) => [`${row['tag_set']}|${row['type']}`, Number(row['total'])]));
}

/** Keep the odds only if they are the same on every base type the result stands for. */
function mergeOdds(tiers: AffixTier[], others: Iterable<AffixTier>): void {
  let i = 0;
  for (const other of others) {
    const tier = tiers[i++]!;
    if (tier.chance !== other.chance) delete tier.chance;
  }
}

function searchAffixes(
  db: DatabaseSync,
  query: AffixQuery,
  words: string[],
  item: MatchedItem | null,
): AffixResult[] {
  const where: string[] = [];
  const params: SQLInputValue[] = [];
  const add = (condition: string, value: SQLInputValue) => {
    where.push(condition);
    params.push(value);
  };
  for (const word of words) add(hasWord('m.text'), word);
  if (item) add('t.id IN (SELECT value FROM json_each(?))', JSON.stringify(item.tagSets));
  if (query.itemLevel !== undefined) add('m.level <= ?', query.itemLevel);
  if (query.minModifierLevel !== undefined) add('m.level >= ?', query.minModifierLevel);
  if (query.type) add('m.type = ?', query.type);
  if (query.source) add('m.source = ?', query.source);

  const rows = db
    .prepare(
      `SELECT m.id, m.name, m.source, m.type, m.family, m.level, m.text, r.weight,
         t.item_class, t.id AS tag_set
       FROM mod m JOIN roll r ON r.mod_id = m.id JOIN tag_set t ON t.id = r.tag_set_id
       ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY m.level DESC, m.id DESC`,
    )
    .all(...params);

  // The base types behind each tag set, and how many each class has in this search
  const namesPerSet = new Map<number, string[]>();
  const namesPerClass = new Map<string, Set<string>>();
  const bases = db.prepare(
    `SELECT DISTINCT b.name, t.id, t.item_class FROM base b JOIN tag_set t ON t.id = b.tag_set_id
     ORDER BY b.name`,
  );
  for (const row of bases.all()) {
    const id = Number(row['id']);
    const itemClass = String(row['item_class']);
    const name = String(row['name']);
    if (item && !item.tagSets.includes(id)) continue;
    namesPerSet.set(id, [...(namesPerSet.get(id) ?? []), name]);
    namesPerClass.set(itemClass, (namesPerClass.get(itemClass) ?? new Set()).add(name));
  }

  // Base types of one class can have different tiers, such as normal and Time-Lost jewels. So make
  // one entry per tag set first, then merge the ones that share exactly the same tiers.
  interface Entry extends Omit<AffixResult, 'items' | 'tiers'> {
    itemClass: string;
    tagSet: number;
    tiers: Map<number, AffixTier>;
  }
  const totals = item ? weightTotals(db, query) : new Map<string, number>();
  const entries = new Map<string, Entry>();
  for (const row of rows) {
    const text = String(row['text']);
    const family = String(row['family']);
    const source = String(row['source']) as AffixSource;
    const type = String(row['type']) as AffixType;
    const tagSet = Number(row['tag_set']);
    const key = [source, type, family, template(text), tagSet].join('|');
    let entry = entries.get(key);
    if (!entry) {
      const itemClass = String(row['item_class']);
      entry = { family, source, type, itemClass, tagSet, tiers: new Map() };
      entries.set(key, entry);
    }
    const total = row['weight'] === null ? undefined : totals.get(`${tagSet}|${type}`);
    entry.tiers.set(Number(row['id']), {
      name: String(row['name']),
      level: Number(row['level']),
      text,
      ...(total ? { chance: Number(row['weight']) / total } : {}),
    });
  }

  const results = new Map<
    string,
    Omit<AffixResult, 'items'> & { names: Map<string, Set<string>> }
  >();
  for (const { itemClass, tagSet, tiers, ...kind } of entries.values()) {
    const key = [...tiers.keys()].join('|');
    let result = results.get(key);
    if (!result) {
      result = { ...kind, tiers: [...tiers.values()], names: new Map() };
      results.set(key, result);
    } else {
      mergeOdds(result.tiers, tiers.values());
    }
    const names = result.names.get(itemClass) ?? new Set<string>();
    for (const name of namesPerSet.get(tagSet) ?? []) names.add(name);
    result.names.set(itemClass, names);
  }
  return [...results.values()].map(({ names, ...result }) => ({
    ...result,
    items: [...names]
      .map(([itemClass, baseNames]) => ({
        itemClass,
        bases: [...baseNames],
        totalBases: namesPerClass.get(itemClass)?.size ?? baseNames.size,
      }))
      .sort((a, b) => a.itemClass.localeCompare(b.itemClass)),
  }));
}

/** Item class behind the odds of the matched base types, if they have any. */
function readOddsSource(db: DatabaseSync, item: MatchedItem | null): string | null {
  const row = db
    .prepare(
      `SELECT weights_from FROM tag_set
       WHERE weights_from IS NOT NULL AND id IN (SELECT value FROM json_each(?)) LIMIT 1`,
    )
    .get(JSON.stringify(item?.tagSets ?? []));
  return row ? String(row['weights_from']) : null;
}

function searchAugments(db: DatabaseSync, words: string[]): AugmentResult[] {
  if (words.length === 0) return [];
  const where = words.map(() => hasWord('text')).join(' AND ');
  return db
    .prepare(
      `SELECT name, slot, text, level FROM augment WHERE ${where} ORDER BY slot, level, name`,
    )
    .all(...words)
    .map((row) => ({
      name: String(row['name']),
      slot: String(row['slot']),
      text: String(row['text']),
      level: Number(row['level']),
    }));
}

function searchUniques(
  db: DatabaseSync,
  words: string[],
  item: MatchedItem | null,
): UniqueResult[] {
  const where = words.map(() => hasWord('m.text'));
  const params: SQLInputValue[] = [...words];
  if (item) {
    where.push(
      item.uniques.column === 'base'
        ? "instr(' / ' || u.base || ' / ', ' / ' || ? || ' / ') > 0" // Some have several bases
        : `u.${item.uniques.column} = ?`,
    );
    params.push(item.uniques.value);
  }
  const rows = db
    .prepare(
      `SELECT u.*, m.text, m.implicit, m.variants
       FROM unique_item u LEFT JOIN unique_mod m ON m.unique_id = u.id
       ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY u.item_class, u.name, u.id, m.rowid`,
    )
    .all(...params);

  const results = new Map<number, UniqueResult>();
  for (const row of rows) {
    const id = Number(row['id']);
    const result = results.get(id) ?? {
      name: String(row['name']),
      base: String(row['base']),
      itemClass: String(row['item_class']),
      source: String(row['source']),
      mods: [],
    };
    results.set(id, result);
    if (row['text'] === null) continue; // Tabula Rasa has no modifiers
    result.mods.push({
      text: String(row['text']),
      implicit: row['implicit'] === 1,
      variants: JSON.parse(String(row['variants'])) as string[],
    });
  }
  return [...results.values()];
}

/**
 * Search the affix database. It's built first when it doesn't exist yet.
 * @param query - What to look for. Give `text`, `item`, or both.
 * @param options.refresh - Download the data again first
 * @throws When the item isn't known, or the data has to be downloaded and can't be
 */
export async function findAffixes(
  query: AffixQuery,
  { refresh = false }: { refresh?: boolean } = {},
): Promise<AffixSearch> {
  const file = affixDbPath();
  if (refresh || !(await isUsable(file))) await rebuildAffixDb();

  const words = (query.text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return withDatabase(file, (db) => {
    const item = query.item ? matchItem(db, query.item) : null;
    // Prefix, suffix and source filters are about modifiers that roll, which rules the others out
    const rollsOnly = query.type !== undefined || query.source !== undefined;
    const named = item?.uniques.column === 'name';
    const withUniques = query.source === 'unique' || (!rollsOnly && (words.length > 0 || named));
    return {
      info: readInfo(db),
      matched: item?.label ?? null,
      oddsFrom: readOddsSource(db, item),
      affixes: query.source === 'unique' || named ? [] : searchAffixes(db, query, words, item),
      augments: rollsOnly || named ? [] : searchAugments(db, words),
      uniques: withUniques ? searchUniques(db, words, item) : [],
    };
  });
}
