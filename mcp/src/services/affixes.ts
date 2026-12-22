/**
 * The affixes dataset of the game database: item modifiers, built from the game data RePoE
 * publishes, and unique items, built from Path of Building's lists. Roll chances are estimates from
 * poe2db.
 *
 * It answers "which items can roll X?" and "what can this item roll?" without downloading anything.
 * Modifiers change between patches, so every search result says when the data was downloaded and
 * from which game version.
 *
 * @see https://repoe-fork.github.io/poe2/
 */

import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import {
  download,
  downloadGameVersion,
  downloadPobDate,
  ensureDataset,
  hasTable,
  readDb,
  readTables,
  REPOE_BASE,
  type Dataset,
  type TableInfo,
  type TableReport,
} from './gameDb.js';
import { findGrantedSkills, type GrantedSkill } from './gemIndex.js';
import {
  parseUniques,
  POB_UNIQUES_COMMITS_URL,
  POB_UNIQUES_URL,
  UNIQUE_FILES,
  type UniqueMod,
} from './uniqueMods.js';
import { downloadWeights, weightKey, weightsFor, type PageWeights } from './weights.js';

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
  /** Skills the unique grants, with their gem's text when the gem is known. */
  grantedSkills: GrantedSkill[];
}

export interface AffixQuery {
  /** Words the modifier text must all contain. */
  text?: string;
  /** Match `text` as one phrase instead of as separate words. */
  phrase?: boolean;
  /** Base type ("Prismatic Ring"), item class ("Ring") or unique item ("Blood Price"). */
  item?: string;
  itemLevel?: number;
  /** Lowest modifier level the currency can add, such as 44 for a Greater Orb of Transmutation. */
  minModifierLevel?: number;
  type?: AffixType;
  source?: AffixSource | 'unique';
}

export interface AffixSearch {
  /** The tables searched, with their age. */
  tables: TableInfo[];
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
    implicit INTEGER NOT NULL, variants TEXT NOT NULL,
    granted_skill TEXT -- Name of the skill a "Grants Skill" modifier gives
  );
  CREATE INDEX unique_name ON unique_item(name COLLATE NOCASE);
  CREATE INDEX unique_mod_item ON unique_mod(unique_id);
  CREATE INDEX base_name ON base(name COLLATE NOCASE);
  CREATE INDEX base_tag_set ON base(tag_set_id);
  CREATE INDEX roll_tag_set ON roll(tag_set_id);
`;

/** "Grants Skill: Level (1-20) Herald of Ash" */
const GRANTS_SKILL = /^Grants Skill: (?:Level \S+ )?(.+)$/;

/** Add the unique items, and return how many there are. */
function fillUniques(db: DatabaseSync, data: AffixData): number {
  const classes = new Map<string, string>();
  for (const base of Object.values(data.bases)) {
    if (!ITEM_DOMAINS.has(base.domain)) continue;
    classes.set(base.name, CLASS_NAMES[base.item_class] ?? base.item_class);
  }
  const addItem = db.prepare('INSERT INTO unique_item VALUES (?, ?, ?, ?, ?)');
  const addMod = db.prepare('INSERT INTO unique_mod VALUES (?, ?, ?, ?, ?)');
  let id = 0;
  for (const file of data.uniqueFiles) {
    for (const item of parseUniques(file, (name) => classes.has(name))) {
      const itemClass = classes.get(item.bases[0] ?? '') ?? 'Unknown';
      addItem.run(++id, item.name, item.bases.join(' / '), itemClass, item.source);
      for (const mod of item.mods) {
        const granted = GRANTS_SKILL.exec(mod.text)?.[1] ?? null;
        addMod.run(id, mod.text, mod.implicit ? 1 : 0, JSON.stringify(mod.variants), granted);
      }
    }
  }
  return id;
}

function fillAffixes(db: DatabaseSync, data: AffixData): TableReport[] {
  db.exec(SCHEMA);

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
  db.exec(
    'CREATE INDEX unique_mod_granted ON unique_mod(granted_skill) WHERE granted_skill IS NOT NULL',
  );

  if (mods === 0 || bases === 0) {
    throw new Error('The downloaded data has no usable modifiers. Its format may have changed.');
  }
  if (uniques === 0) {
    throw new Error('The downloaded data has no unique items. Its format may have changed.');
  }

  const date = (time: number | null) => (time ? new Date(time).toISOString().slice(0, 10) : null);
  const repoe = date(data.sourceUpdatedAt);
  const count = (table: string) =>
    Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.['n']);
  const fromRepoe = (name: string, file: string): TableReport => ({
    name,
    source: `${REPOE_BASE}/${file}`,
    sourceVersion: repoe && `updated ${repoe}`,
    rows: count(name),
  });
  const pob = date(data.uniquesUpdatedAt);
  const fromPob = (name: string): TableReport => ({
    name,
    source: POB_UNIQUES_URL,
    sourceVersion: pob && `Path of Building ${pob}`,
    rows: count(name),
  });
  return [
    fromRepoe('mod', 'mods.min.json'),
    fromRepoe('base', 'base_items.min.json'),
    fromRepoe('tag_set', 'base_items.min.json'),
    { ...fromRepoe('roll', 'mods.min.json'), source: `${REPOE_BASE}/mods.min.json and poe2db.tw` },
    fromRepoe('augment', 'augments.min.json'),
    fromPob('unique_item'),
    fromPob('unique_mod'),
  ];
}

/** Download everything the affixes dataset needs. */
export async function downloadAffixData(): Promise<AffixData> {
  const [mods, bases, augments, gameVersion, uniquesUpdatedAt, weights, uniqueFiles] =
    await Promise.all([
      download(`${REPOE_BASE}/mods.min.json`),
      download(`${REPOE_BASE}/base_items.min.json`),
      download(`${REPOE_BASE}/augments.min.json`),
      downloadGameVersion(),
      downloadPobDate(POB_UNIQUES_COMMITS_URL),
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

/** Item modifiers, base types, runes and unique items. */
export const affixDataset: Dataset<AffixData> = {
  name: 'affixes',
  schema: '4',
  tables: ['mod', 'base', 'tag_set', 'roll', 'augment', 'unique_item', 'unique_mod'],
  description: 'Item modifiers, base types and runes (RePoE), unique items (Path of Building)',
  download: downloadAffixData,
  fill: fillAffixes,
};

// ─── Reading ──────────────────────────────────────────────────────────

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
  withSkills: boolean,
): UniqueResult[] {
  // A modifier matches on its own text, or on the text of the skill it grants
  const ownText = words.map(() => hasWord('m.text')).join(' AND ');
  const skillText = words.map(() => hasWord('g.search_text')).join(' AND ');
  const where: string[] = [];
  const params: SQLInputValue[] = [...words];
  if (words.length > 0) {
    if (withSkills) {
      where.push(
        `((${ownText}) OR (m.granted_skill IS NOT NULL AND EXISTS (
           SELECT 1 FROM gem g WHERE g.name = m.granted_skill COLLATE NOCASE AND ${skillText})))`,
      );
      params.push(...words);
    } else {
      where.push(ownText);
    }
  }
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
      `SELECT u.*, m.text, m.implicit, m.variants, m.granted_skill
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
      grantedSkills: [],
    };
    results.set(id, result);
    if (row['text'] === null) continue; // Tabula Rasa has no modifiers
    result.mods.push({
      text: String(row['text']),
      implicit: row['implicit'] === 1,
      variants: JSON.parse(String(row['variants'])) as string[],
    });
  }

  // Every skill a matched unique grants, even when the search matched another of its modifiers
  if (withSkills && results.size > 0) {
    const granted = db
      .prepare(
        `SELECT unique_id, granted_skill FROM unique_mod
         WHERE granted_skill IS NOT NULL AND unique_id IN (SELECT value FROM json_each(?))
         ORDER BY rowid`,
      )
      .all(JSON.stringify([...results.keys()]));
    const names = new Map<number, string[]>();
    for (const row of granted) {
      const id = Number(row['unique_id']);
      names.set(id, [...(names.get(id) ?? []), String(row['granted_skill'])]);
    }
    for (const [id, skills] of names) {
      results.get(id)!.grantedSkills = findGrantedSkills(db, skills);
    }
  }
  return [...results.values()];
}

/** Datasets the affix search reads. */
export const AFFIX_DATASETS = ['affixes', 'gems'];

/**
 * Search the affix tables. They're built first when they don't exist yet. Uniques show the skills
 * they grant when the gem tables exist: build them first with `ensureDataset(gemDataset)`.
 * @param query - What to look for. Give `text`, `item`, or both.
 * @param options.refresh - Download the data again first
 * @throws When the item isn't known, or the data has to be downloaded and can't be
 */
export async function findAffixes(
  query: AffixQuery,
  { refresh = false }: { refresh?: boolean } = {},
): Promise<AffixSearch> {
  await ensureDataset(affixDataset, { refresh });

  const text = (query.text ?? '').toLowerCase().trim();
  const words = query.phrase ? [text].filter(Boolean) : text.split(/\s+/).filter(Boolean);
  return readDb((db) => {
    const item = query.item ? matchItem(db, query.item) : null;
    // Prefix, suffix and source filters are about modifiers that roll, which rules the others out
    const rollsOnly = query.type !== undefined || query.source !== undefined;
    const named = item?.uniques.column === 'name';
    const withUniques = query.source === 'unique' || (!rollsOnly && (words.length > 0 || named));
    const withSkills = hasTable(db, 'gem');
    return {
      tables: readTables(db, withSkills ? AFFIX_DATASETS : ['affixes']),
      matched: item?.label ?? null,
      oddsFrom: readOddsSource(db, item),
      affixes: query.source === 'unique' || named ? [] : searchAffixes(db, query, words, item),
      augments: rollsOnly || named ? [] : searchAugments(db, words),
      uniques: withUniques ? searchUniques(db, words, item, withSkills) : [],
    };
  });
}
