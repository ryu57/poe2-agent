/**
 * The passives dataset of the game database: a text index of the passive tree's nodes, for keyword
 * search. Pathing and point costs stay with `poe2_passive_planner`, which reads the whole tree. See
 * `mcp/docs/passives.md` for why.
 *
 * Built from Path of Building's newest tree.lua for the character tree, and from RePoE's passive tree
 * exports for the Atlas tree, its mechanic subtrees and the Genesis Tree.
 */

import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import {
  download,
  downloadGameVersion,
  downloadPobDate,
  ensureDataset,
  pobCommitsUrl,
  POB_RAW,
  POB_REPO,
  readDb,
  REPOE_BASE,
  readTables,
  type Dataset,
  type TableInfo,
  type TableReport,
} from './gameDb.js';
import { parseTreeLua } from './passives.js';

const TREE_LIST_URL = `https://api.github.com/repos/${POB_REPO}/contents/src/TreeData?ref=dev`;

export type PassiveKind = 'keystone' | 'notable' | 'small' | 'jewel socket';

/** Which tree a node is on: "character", "atlas", "atlas: Ritual" (a mechanic subtree) or "genesis". */
export type PassiveTreeFilter = 'character' | 'atlas' | 'all';

/** RePoE's passive tree exports for the Atlas, and the tree name each one gets. */
export const ATLAS_TREE_FILES = [
  { file: 'Atlas', tree: 'atlas' },
  { file: 'BrequelTree', tree: 'genesis' },
] as const;

export interface AtlasTreeFile {
  file: string;
  tree: string;
  /** The export's JSON text. */
  json: string;
}

export interface PassiveData {
  /** Tree version, such as "1_0". */
  version: string;
  treeLua: string;
  pobUpdatedAt: number | null;
  gameVersion: string | null;
  /** RePoE exports of the Atlas trees. */
  atlas: AtlasTreeFile[];
}

export interface PassiveEntry {
  id: number;
  name: string;
  kind: PassiveKind;
  ascendancy: string | null;
  /** Class that sees this version of the node instead of the usual one, if any. */
  forClass: string | null;
  stats: string[];
  /** "character", "atlas", "atlas: <mechanic>" or "genesis". */
  tree: string;
}

/** Compare "1_0" style versions. */
const versionKey = (version: string) => version.split('_').map(Number);
function newer(a: string, b: string): number {
  const [x, y] = [versionKey(a), versionKey(b)];
  return (x[0]! - y[0]!) * 1000 + (x[1]! - y[1]!);
}

/** The newest tree version Path of Building has. */
export async function downloadTreeVersion(): Promise<string> {
  const list = (await (await download(TREE_LIST_URL)).json()) as Array<{
    name: string;
    type: string;
  }>;
  const versions = list
    .filter((entry) => entry.type === 'dir' && /^\d+_\d+$/.test(entry.name))
    .map((entry) => entry.name)
    .sort(newer);
  const latest = versions.at(-1);
  if (!latest) throw new Error('Path of Building lists no passive tree versions.');
  return latest;
}

const SCHEMA = `
  CREATE TABLE passive (
    id INTEGER NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, ascendancy TEXT,
    for_class TEXT, -- Set on the version of a node one class sees instead
    stats TEXT NOT NULL, -- Joined with " / "
    tree TEXT NOT NULL -- "character", "atlas", "atlas: <mechanic>" or "genesis"
  );
  CREATE INDEX passive_name ON passive(name COLLATE NOCASE);
`;

function fillPassives(db: DatabaseSync, data: PassiveData): TableReport[] {
  db.exec(SCHEMA);
  const add = db.prepare("INSERT INTO passive VALUES (?, ?, ?, ?, ?, ?, 'character')");
  let rows = 0;
  for (const [id, node] of parseTreeLua(data.treeLua)) {
    if (!node.name || node.isClassStart) continue;
    const kind: PassiveKind = node.isKeystone
      ? 'keystone'
      : node.isNotable
        ? 'notable'
        : node.isJewelSocket
          ? 'jewel socket'
          : 'small';
    if (node.stats.length === 0 && kind !== 'jewel socket') continue; // Decoration and starts
    add.run(id, node.name, kind, node.ascendancy, null, node.stats.join(' / '));
    rows++;
    // Versions some classes see instead, and choices such as which skill a notable grants
    for (const option of node.options) {
      if (option.stats.length === 0 || (!option.forClass && option.effectId === null)) continue;
      const name = option.forClass ? option.name || node.name : `${node.name}: ${option.name}`;
      add.run(id, name, kind, node.ascendancy, option.forClass, option.stats.join(' / '));
      rows++;
    }
  }
  if (rows === 0)
    throw new Error('The downloaded passive tree is empty. Its format may have changed.');
  const date = data.pobUpdatedAt ? new Date(data.pobUpdatedAt).toISOString().slice(0, 10) : null;
  const atlasRows = fillAtlas(db, data.atlas);
  return [
    {
      name: 'passive',
      source: `${POB_RAW}/TreeData/${data.version}/tree.lua; ${data.atlas
        .map((tree) => atlasUrl(tree.file))
        .join('; ')}`,
      sourceVersion: `tree ${data.version}${date ? `, Path of Building ${date}` : ''}; RePoE ${
        data.gameVersion ?? 'unknown version'
      }`,
      rows: rows + atlasRows,
    },
  ];
}

const atlasUrl = (file: string) => `${REPOE_BASE}/passive_skill_trees/${file}.min.json`;

/** "[ContainsRitual|Ritual Altars]" in game text becomes "Ritual Altars". */
export const stripMarkup = (text: string) =>
  text.replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]]*)\]/g, '$1');

interface RepoePassive {
  name?: string;
  is_keystone?: boolean;
  is_notable?: boolean;
  is_jewel_socket?: boolean;
  is_atlas_root?: boolean;
  stat_text?: string[];
  stats?: Record<string, number>;
  atlas_subtree?: { id?: string };
}

/** Atlas tree nodes. Nodes with no stat text show their stat IDs, which RePoE leaves untranslated. */
function fillAtlas(db: DatabaseSync, files: AtlasTreeFile[]): number {
  const add = db.prepare('INSERT INTO passive VALUES (?, ?, ?, NULL, NULL, ?, ?)');
  let rows = 0;
  for (const file of files) {
    const parsed = JSON.parse(file.json) as { passives?: Record<string, RepoePassive> };
    if (!parsed.passives)
      throw new Error(`RePoE's ${file.file} tree has no passives. Its format may have changed.`);
    let fileRows = 0;
    for (const [id, node] of Object.entries(parsed.passives)) {
      const name = node.name?.trim();
      if (!name || node.is_atlas_root || /DNT/.test(name)) continue;
      const kind: PassiveKind = node.is_keystone
        ? 'keystone'
        : node.is_notable
          ? 'notable'
          : node.is_jewel_socket
            ? 'jewel socket'
            : 'small';
      const stats = node.stat_text?.length
        ? node.stat_text.map(stripMarkup)
        : Object.entries(node.stats ?? {}).map(
            ([stat, value]) => `${stat.replace(/_/g, ' ')}: ${value}`,
          );
      if (stats.length === 0 && kind !== 'jewel socket') continue;
      const tree = node.atlas_subtree?.id ? `${file.tree}: ${node.atlas_subtree.id}` : file.tree;
      add.run(Number(id), name, kind, stats.join(' / '), tree);
      fileRows++;
    }
    if (fileRows === 0) throw new Error(`RePoE's ${file.file} tree has no usable passives.`);
    rows += fileRows;
  }
  return rows;
}

export async function downloadPassiveData(): Promise<PassiveData> {
  const version = await downloadTreeVersion();
  const [treeLua, pobUpdatedAt, gameVersion, ...atlasJson] = await Promise.all([
    download(`${POB_RAW}/TreeData/${version}/tree.lua`).then((response) => response.text()),
    downloadPobDate(pobCommitsUrl(`TreeData/${version}/tree.lua`)),
    downloadGameVersion(),
    ...ATLAS_TREE_FILES.map(({ file }) =>
      download(atlasUrl(file)).then((response) => response.text()),
    ),
  ]);
  const atlas = ATLAS_TREE_FILES.map(({ file, tree }, i) => ({ file, tree, json: atlasJson[i]! }));
  return { version, treeLua, pobUpdatedAt, gameVersion, atlas };
}

/** Passive tree nodes, as text. */
export const passiveDataset: Dataset<PassiveData> = {
  name: 'passives',
  schema: '3',
  tables: ['passive'],
  description:
    "Passive tree nodes and ascendancy passives (Path of Building's newest tree), and Atlas tree nodes (RePoE)",
  download: downloadPassiveData,
  fill: fillPassives,
};

// ─── Reading ──────────────────────────────────────────────────────────

export interface PassiveQuery {
  /** Words that must all appear in the name or stats. */
  text?: string;
  phrase?: boolean;
  kind?: PassiveKind;
  /** Ascendancy name, or "none" for the shared tree only. */
  ascendancy?: string;
  /** Which trees to search (default: all). */
  tree?: PassiveTreeFilter;
}

export interface PassiveSearch {
  tables: TableInfo[];
  passives: PassiveEntry[];
}

const hasWord = (column: string, param: string) =>
  `instr(' ' || replace(replace(lower(${column}), '(', ' '), '+', ' '), ' ' || ${param}) > 0`;

/** Search the passive index, building it first if needed. */
export async function searchPassives(
  query: PassiveQuery,
  { refresh = false }: { refresh?: boolean } = {},
): Promise<PassiveSearch> {
  await ensureDataset(passiveDataset, { refresh });
  const text = (query.text ?? '').toLowerCase().trim();
  const words = query.phrase ? [text].filter(Boolean) : text.split(/\s+/).filter(Boolean);
  const where: string[] = [];
  const params: SQLInputValue[] = [];
  const param = (value: SQLInputValue) => `?${params.push(value)}`;
  for (const word of words) where.push(hasWord("name || ' / ' || stats", param(word)));
  if (query.kind) where.push(`kind = ${param(query.kind)}`);
  if (query.ascendancy === 'none') where.push('ascendancy IS NULL');
  else if (query.ascendancy) where.push(`ascendancy = ${param(query.ascendancy)} COLLATE NOCASE`);
  if (query.tree === 'character') where.push("tree = 'character'");
  else if (query.tree === 'atlas') where.push("tree <> 'character'");
  return readDb((db) => ({
    tables: readTables(db, ['passives']),
    passives: db
      .prepare(
        `SELECT * FROM passive ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
         ORDER BY tree <> 'character', tree, CASE kind WHEN 'keystone' THEN 0 WHEN 'notable' THEN 1 WHEN 'jewel socket' THEN 2
           ELSE 3 END, ascendancy IS NOT NULL, ascendancy, name, rowid`,
      )
      .all(...params)
      .map((row) => ({
        id: Number(row['id']),
        name: String(row['name']),
        kind: String(row['kind']) as PassiveKind,
        ascendancy: row['ascendancy'] === null ? null : String(row['ascendancy']),
        forClass: row['for_class'] === null ? null : String(row['for_class']),
        stats: String(row['stats']).split(' / ').filter(Boolean),
        tree: String(row['tree']),
      })),
  }));
}
