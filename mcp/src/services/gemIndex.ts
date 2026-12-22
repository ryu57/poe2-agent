/**
 * The gems dataset of the game database: every skill and support gem, searchable by text, tag and
 * stat. Unique items link to it for the skills they grant.
 *
 * Text comes from RePoE's export of the game data, which has the stat wording already filled in.
 * Gem families and tiers come from Path of Building's gem list. Exact numbers at a given gem level
 * stay with `poe2_gem_data`, which reads Path of Building's skill files directly.
 *
 * @see https://repoe-fork.github.io/poe2/skill_gems.json
 */

import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import {
  download,
  downloadGameVersion,
  downloadPobDate,
  ensureDataset,
  pobCommitsUrl,
  POB_RAW,
  readDb,
  readTables,
  REPOE_BASE,
  type Dataset,
  type TableInfo,
  type TableReport,
} from './gameDb.js';
import { luaNumber, luaString, parseLuaTable } from './lua.js';

const GEMS_LUA = `${POB_RAW}/Data/Gems.lua`;

interface RawGem {
  base_item: { display_name: string; release_state: string } | null;
  gem_type: string;
  grants_skills: string[];
  is_lineage?: boolean;
  support_text?: string;
  tags: string[];
}

interface RawStatSet {
  label?: Array<string | boolean>;
  per_level?: Record<string, { stat_text?: Record<string, string> }>;
  static?: { stat_text?: Record<string, string> };
}

interface RawSkill {
  active_skill?: { description?: string; display_name?: string; types?: string[] };
  is_support: boolean;
  per_level: Record<string, unknown>;
  stat_sets: RawStatSet[];
  support_gem?: { allowed_types?: string[]; added_types?: string[] };
}

/** What Path of Building adds about a gem. */
interface PobGem {
  family: string;
  tier: number | null;
  maxLevel: number | null;
}

export interface GemData {
  gems: Record<string, RawGem>;
  skills: Record<string, RawSkill>;
  /** Path of Building's Gems.lua. */
  pobGems: string;
  /** When RePoE last updated its files, if it says so. */
  sourceUpdatedAt: number | null;
  /** When Path of Building last changed its gem list, if known. */
  pobUpdatedAt: number | null;
  gameVersion: string | null;
}

export type GemKind = 'skill' | 'support' | 'spirit';

/** One gem, as stored. */
export interface GemEntry {
  name: string;
  kind: GemKind;
  tags: string[];
  /** Skill types of the skills it grants, which decide which supports work. */
  skillTypes: string[];
  description: string;
  /** Stat wording at the gem's highest level. */
  stats: string[];
  /** Further skills the gem grants, such as a triggered explosion. */
  extraSkills: string[];
  lineage: boolean;
  /** Only granted by a unique item, never dropped as a gem. */
  uniqueOnly: boolean;
  /** Path of Building's gem family, such as "Uhtred of Kalguur". */
  family: string;
  /** Gem tier. Higher tiers need higher level uncut gems. */
  tier: number | null;
  maxLevel: number | null;
}

/** A skill a unique grants, with the gem it matches if there is one. */
export interface GrantedSkill {
  name: string;
  gem: GemEntry | null;
}

/** Text looks like "[Resistances|Fire Resistance]": keep what the player sees. */
export function cleanGameText(text: string): string {
  return text
    .replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, '$1')
    .replace(/\s*\r?\n\s*/g, ' ')
    .trim();
}

/** Read family, tier and maximum level from Path of Building's gem list, by game ID and name. */
export function parsePobGems(lua: string): Map<string, PobGem> {
  const found = new Map<string, PobGem>();
  for (const gem of parseLuaTable(lua, lua.indexOf('return')).values()) {
    if (!(gem instanceof Map)) continue;
    const entry: PobGem = {
      family: luaString(gem, 'gemFamily'),
      tier: luaNumber(gem, 'Tier'),
      maxLevel: luaNumber(gem, 'naturalMaxLevel'),
    };
    found.set(luaString(gem, 'gameId'), entry);
    const name = luaString(gem, 'name').toLowerCase();
    if (!found.has(name)) found.set(name, entry);
  }
  return found;
}

/** Stat wording of one skill at its highest level, each line once. */
function skillStats(skill: RawSkill): string[] {
  const lines = new Set<string>();
  for (const set of skill.stat_sets) {
    const levels = Object.keys(set.per_level ?? {}).map(Number);
    const top = levels.length > 0 ? set.per_level![String(Math.max(...levels))] : undefined;
    const text = { ...set.static?.stat_text, ...top?.stat_text };
    for (const line of Object.values(text)) {
      if (line) lines.add(cleanGameText(line));
    }
  }
  return [...lines];
}

const SCHEMA = `
  CREATE TABLE gem (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, tags TEXT NOT NULL,
    skill_types TEXT NOT NULL, description TEXT NOT NULL,
    stats TEXT NOT NULL, -- JSON list
    extra_skills TEXT NOT NULL, -- JSON list
    lineage INTEGER NOT NULL, unique_only INTEGER NOT NULL, family TEXT NOT NULL,
    tier INTEGER, max_level INTEGER,
    search_text TEXT NOT NULL -- Name, description, stats and further skills, for text search
  );
  CREATE INDEX gem_name ON gem(name COLLATE NOCASE);
`;

function fillGems(db: DatabaseSync, data: GemData): TableReport[] {
  db.exec(SCHEMA);
  const pob = parsePobGems(data.pobGems);
  const add = db.prepare('INSERT INTO gem VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  let rows = 0;
  for (const [id, gem] of Object.entries(data.gems)) {
    const name = gem.base_item?.display_name;
    if (!name || gem.base_item?.release_state !== 'released') continue;
    const skills = gem.grants_skills
      .map((skill) => data.skills[skill])
      .filter((s) => s !== undefined);
    const [main, ...rest] = skills;
    const kind: GemKind =
      gem.gem_type === 'support' ? 'support' : gem.tags.includes('persistent') ? 'spirit' : 'skill';
    const description = cleanGameText(gem.support_text ?? main?.active_skill?.description ?? '');
    const stats = [...new Set(skills.flatMap(skillStats))];
    const extraSkills = rest
      .map((skill) => {
        const label = skill.active_skill?.display_name ?? '';
        const text = cleanGameText(skill.active_skill?.description ?? '');
        return label && text ? `${label}: ${text}` : label;
      })
      .filter(Boolean);
    const types = new Set(skills.flatMap((skill) => skill.active_skill?.types ?? []));
    const info = pob.get(id) ?? pob.get(name.toLowerCase());
    const tags = gem.tags.filter((tag) => tag !== 'grants_active_skill');
    const uniqueOnly = /\/(?:Unique\w*Gem|SkillGemUnique)/.test(id);
    const searchText = [name, description, ...stats, ...extraSkills].join(' / ');
    add.run(
      id,
      name,
      kind,
      tags.join(', '),
      [...types].join(', '),
      description,
      JSON.stringify(stats),
      JSON.stringify(extraSkills),
      gem.is_lineage || tags.includes('lineage') ? 1 : 0,
      uniqueOnly ? 1 : 0,
      info?.family ?? '',
      info?.tier ?? null,
      info?.maxLevel ?? null,
      searchText,
    );
    rows++;
  }
  if (rows === 0) throw new Error('The downloaded gem data is empty. Its format may have changed.');
  const date = (time: number | null) => (time ? new Date(time).toISOString().slice(0, 10) : null);
  const repoe = date(data.sourceUpdatedAt);
  const pobDate = date(data.pobUpdatedAt);
  return [
    {
      name: 'gem',
      source: `${REPOE_BASE}/skill_gems.min.json, skills.min.json and ${GEMS_LUA}`,
      sourceVersion:
        [repoe && `RePoE ${repoe}`, pobDate && `Path of Building ${pobDate}`]
          .filter(Boolean)
          .join(', ') || null,
      rows,
    },
  ];
}

export async function downloadGemData(): Promise<GemData> {
  const [gems, skills, pobGems, gameVersion, pobUpdatedAt] = await Promise.all([
    download(`${REPOE_BASE}/skill_gems.min.json`),
    download(`${REPOE_BASE}/skills.min.json`),
    download(GEMS_LUA).then((response) => response.text()),
    downloadGameVersion(),
    downloadPobDate(pobCommitsUrl('Data/Gems.lua')),
  ]);
  const updated = Date.parse(gems.headers.get('last-modified') ?? '');
  return {
    gems: (await gems.json()) as GemData['gems'],
    skills: (await skills.json()) as GemData['skills'],
    pobGems,
    sourceUpdatedAt: Number.isNaN(updated) ? null : updated,
    pobUpdatedAt,
    gameVersion,
  };
}

/** Skill and support gems. */
export const gemDataset: Dataset<GemData> = {
  name: 'gems',
  schema: '1',
  tables: ['gem'],
  description:
    'Skill and support gems with their text (RePoE), families and tiers (Path of Building)',
  download: downloadGemData,
  fill: fillGems,
};

// ─── Reading ──────────────────────────────────────────────────────────

function toEntry(row: Record<string, unknown>): GemEntry {
  const list = (key: string) => String(row[key]).split(', ').filter(Boolean);
  return {
    name: String(row['name']),
    kind: String(row['kind']) as GemKind,
    tags: list('tags'),
    skillTypes: list('skill_types'),
    description: String(row['description']),
    stats: JSON.parse(String(row['stats'])) as string[],
    extraSkills: JSON.parse(String(row['extra_skills'])) as string[],
    lineage: row['lineage'] === 1,
    uniqueOnly: row['unique_only'] === 1,
    family: String(row['family']),
    tier: row['tier'] === null ? null : Number(row['tier']),
    maxLevel: row['max_level'] === null ? null : Number(row['max_level']),
  };
}

/**
 * The gems behind skills that uniques grant. A unique's version of a gem is preferred, since its
 * numbers can differ from the gem's.
 */
export function findGrantedSkills(db: DatabaseSync, names: string[]): GrantedSkill[] {
  const find = db.prepare(
    'SELECT * FROM gem WHERE name = ? COLLATE NOCASE ORDER BY unique_only DESC, id LIMIT 1',
  );
  return names.map((name) => {
    const row = find.get(name);
    return { name, gem: row ? toEntry(row) : null };
  });
}

export interface GemQuery {
  /** Words that must all appear in the name, description or stats. */
  text?: string;
  /** Match `text` as one phrase. */
  phrase?: boolean;
  /** Gem tags or skill types that must all be present, such as "herald" or "Cooldown". */
  tags?: string[];
  kind?: GemKind;
  lineage?: boolean;
  uniqueOnly?: boolean;
}

export interface GemSearch {
  tables: TableInfo[];
  gems: GemEntry[];
}

/** Condition that a word starts somewhere in the text, so "kill" doesn't find "Skill". */
const hasWord = (column: string, param = '?') =>
  `instr(' ' || replace(replace(lower(${column}), '(', ' '), '+', ' '), ' ' || ${param}) > 0`;

/** Condition that a comma-separated list has an entry, ignoring case. */
const hasEntry = (column: string, param: string) =>
  `instr(', ' || lower(${column}) || ', ', ', ' || lower(${param}) || ', ') > 0`;

/** Search the gem table, building it first if needed. */
export async function searchGems(
  query: GemQuery,
  { refresh = false }: { refresh?: boolean } = {},
): Promise<GemSearch> {
  await ensureDataset(gemDataset, { refresh });
  const text = (query.text ?? '').toLowerCase().trim();
  const words = query.phrase ? [text].filter(Boolean) : text.split(/\s+/).filter(Boolean);
  const where: string[] = [];
  const params: SQLInputValue[] = [];
  /** Add a parameter and return its numbered placeholder. */
  const param = (value: SQLInputValue) => `?${params.push(value)}`;
  for (const word of words) where.push(hasWord('search_text', param(word)));
  for (const tag of query.tags ?? []) {
    const p = param(tag.trim());
    where.push(`(${hasEntry('tags', p)} OR ${hasEntry('skill_types', p)})`);
  }
  if (query.kind) where.push(`kind = ${param(query.kind)}`);
  if (query.lineage !== undefined) where.push(`lineage = ${query.lineage ? 1 : 0}`);
  if (query.uniqueOnly !== undefined) where.push(`unique_only = ${query.uniqueOnly ? 1 : 0}`);
  return readDb((db) => ({
    tables: readTables(db, ['gems']),
    gems: db
      .prepare(
        `SELECT * FROM gem ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY lineage DESC, name`,
      )
      .all(...params)
      .map(toEntry),
  }));
}
