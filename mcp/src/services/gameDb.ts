/**
 * The local game database: one SQLite file holding several datasets (affixes, gems, keywords,
 * passives), each downloaded and rebuilt on its own.
 *
 * Every table is listed in `data_table` with its source, the source's version, the game version
 * and the time it was downloaded, so every result can say how old its data is.
 *
 * Location: `mcp/data/game.db`, committed so a fresh copy of the repo has data with a known date, or
 * the path in `POE2_GAME_DB`. Each rebuild compacts the file, so committing a refresh stays small.
 */

import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { USER_AGENT } from './http.js';

export const REPOE_BASE = 'https://repoe-fork.github.io/poe2';
const DOWNLOAD_TIMEOUT_MS = 60 * 1000;
/** How long to wait for another process that is writing the file. */
const BUSY_TIMEOUT_MS = 30 * 1000;

/** After this long, results warn that a patch may have changed the data. */
export const DATA_STALE_MS = 14 * 24 * 60 * 60 * 1000;

/** One row of the update log. */
export interface TableInfo {
  /** Table name, such as "mod" or "gem". */
  name: string;
  /** Dataset that builds it, such as "affixes". */
  dataset: string;
  /** URL or file it comes from. */
  source: string;
  /** Version of the source: a game version, a Path of Building tree version or a commit date. */
  sourceVersion: string | null;
  /** Game version RePoE reported when the table was downloaded. */
  gameVersion: string | null;
  downloadedAt: number;
  rows: number;
}

/** What a dataset's fill function reports for each table it wrote. */
export type TableReport = Pick<TableInfo, 'name' | 'source' | 'sourceVersion' | 'rows'>;

/** A group of tables downloaded and rebuilt together. */
export interface Dataset<D> {
  name: string;
  /** Raise when the tables or their contents change, so old copies are rebuilt. */
  schema: string;
  /** Tables it owns, dropped before each rebuild. */
  tables: string[];
  /** One-line description, for the status tool. */
  description: string;
  download(): Promise<D & { gameVersion: string | null }>;
  /** Create and fill the tables. Runs inside a transaction. */
  fill(db: DatabaseSync, data: D): TableReport[];
}

/** Path of the database file. */
export function gameDbPath(): string {
  return (
    process.env['POE2_GAME_DB'] || fileURLToPath(new URL('../../data/game.db', import.meta.url))
  );
}

const LOG_SCHEMA = `
  CREATE TABLE IF NOT EXISTS data_table (
    name TEXT PRIMARY KEY, dataset TEXT NOT NULL, schema TEXT NOT NULL, source TEXT NOT NULL,
    source_version TEXT, game_version TEXT, downloaded_at TEXT NOT NULL, rows INTEGER NOT NULL
  );
`;

// ─── Reading ──────────────────────────────────────────────────────────

/** Open the file for one task. It's never kept open, so other processes can write to it. */
export function readDb<T>(task: (db: DatabaseSync) => T, file = gameDbPath()): T {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
    return task(db);
  } finally {
    db.close();
  }
}

/** Whether a table exists, so optional links between datasets can be skipped. */
export function hasTable(db: DatabaseSync, name: string): boolean {
  return db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(name)
    ? true
    : false;
}

function toInfo(row: Record<string, unknown>): TableInfo {
  return {
    name: String(row['name']),
    dataset: String(row['dataset']),
    source: String(row['source']),
    sourceVersion: row['source_version'] ? String(row['source_version']) : null,
    gameVersion: row['game_version'] ? String(row['game_version']) : null,
    downloadedAt: Date.parse(String(row['downloaded_at'])),
    rows: Number(row['rows']),
  };
}

/**
 * The update log.
 * @param datasets - Only these datasets, or all when empty
 */
export function readTables(db: DatabaseSync, datasets: string[] = []): TableInfo[] {
  if (!hasTable(db, 'data_table')) return [];
  return db
    .prepare(
      `SELECT * FROM data_table
       WHERE json_array_length(?1) = 0 OR dataset IN (SELECT value FROM json_each(?1))
       ORDER BY dataset, name`,
    )
    .all(JSON.stringify(datasets))
    .map(toInfo);
}

/** Whether the dataset's tables exist and were built by this version of the code. */
export function isReady(dataset: Pick<Dataset<unknown>, 'name' | 'schema'>, file = gameDbPath()) {
  try {
    return readDb((db) => {
      if (!hasTable(db, 'data_table')) return false;
      const row = db
        .prepare(
          'SELECT COUNT(*) AS n, MIN(schema) AS low, MAX(schema) AS high FROM data_table WHERE dataset = ?',
        )
        .get(dataset.name);
      return (
        Number(row?.['n']) > 0 && row?.['low'] === dataset.schema && row['high'] === dataset.schema
      );
    }, file);
  } catch {
    return false; // Missing or damaged file
  }
}

// ─── Writing ──────────────────────────────────────────────────────────

/** Open the file for writing, starting over if it isn't a database. */
async function openWritable(file: string): Promise<DatabaseSync> {
  await mkdir(path.dirname(file), { recursive: true });
  const open = () => {
    const db = new DatabaseSync(file);
    try {
      db.exec(`PRAGMA busy_timeout = ${BUSY_TIMEOUT_MS}`);
      // Tables are dropped and rebuilt as a whole, in any order
      db.exec('PRAGMA foreign_keys = OFF');
      db.exec(LOG_SCHEMA);
      return db;
    } catch (error) {
      db.close();
      throw error;
    }
  };
  try {
    return open();
  } catch {
    await rm(file, { force: true });
    return open();
  }
}

/**
 * Replace a dataset's tables with new data, and log them. Other datasets are kept. If anything
 * fails, the old tables stay as they were.
 */
export async function writeDataset<D>(
  dataset: Dataset<D>,
  data: D & { gameVersion: string | null },
  file = gameDbPath(),
  downloadedAt = Date.now(),
): Promise<TableInfo[]> {
  const db = await openWritable(file);
  try {
    db.exec('BEGIN IMMEDIATE');
    try {
      for (const table of dataset.tables) db.exec(`DROP TABLE IF EXISTS ${table}`);
      const reports = dataset.fill(db, data);
      db.prepare('DELETE FROM data_table WHERE dataset = ?').run(dataset.name);
      const log = db.prepare('INSERT OR REPLACE INTO data_table VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
      for (const report of reports) {
        log.run(
          report.name,
          dataset.name,
          dataset.schema,
          report.source,
          report.sourceVersion,
          data.gameVersion,
          new Date(downloadedAt).toISOString(),
          report.rows,
        );
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    // Rebuilt tables leave free pages behind: drop them, so the committed file stays small
    db.exec('VACUUM');
    return readTables(db, [dataset.name]);
  } finally {
    db.close();
  }
}

const building = new Map<string, Promise<TableInfo[]>>();

/** Download a dataset and rebuild its tables. Calls made at the same time share one download. */
export function rebuildDataset<D>(dataset: Dataset<D>, file = gameDbPath()): Promise<TableInfo[]> {
  const key = `${file}|${dataset.name}`;
  let pending = building.get(key);
  if (!pending) {
    pending = dataset
      .download()
      .then((data) => writeDataset(dataset, data, file))
      .finally(() => building.delete(key));
    building.set(key, pending);
  }
  return pending;
}

/** Build the dataset if it is missing or out of date, or always when `refresh` is set. */
export async function ensureDataset<D>(
  dataset: Dataset<D>,
  { refresh = false }: { refresh?: boolean } = {},
): Promise<void> {
  const file = gameDbPath();
  if (refresh || !isReady(dataset, file)) await rebuildDataset(dataset, file);
}

// ─── Downloads ────────────────────────────────────────────────────────

export async function download(url: string): Promise<Response> {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT },
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${url}`);
  return response;
}

/** RePoE's index page names the game version. It's only shown to the player, so it may be missing. */
export async function downloadGameVersion(): Promise<string | null> {
  try {
    const page = await (await download(`${REPOE_BASE}/`)).text();
    return page.match(/version (\d+(?:\.\d+)+)/i)?.[1] ?? null;
  } catch {
    return null;
  }
}

/** Date of the last commit that changed a path in Path of Building, or null if unknown. */
export async function downloadPobDate(commitsUrl: string): Promise<number | null> {
  try {
    const commits = await (await download(commitsUrl)).text();
    const time = Date.parse(commits.match(/"date":\s*"([^"]+)"/)?.[1] ?? '');
    return Number.isNaN(time) ? null : time;
  } catch {
    return null;
  }
}

export const POB_REPO = 'PathOfBuildingCommunity/PathOfBuilding-PoE2';
export const POB_RAW = `https://raw.githubusercontent.com/${POB_REPO}/dev/src`;

/** GitHub's list of the last commit to change a path in Path of Building. */
export const pobCommitsUrl = (srcPath: string) =>
  `https://api.github.com/repos/${POB_REPO}/commits?sha=dev&path=src/${srcPath}&per_page=1`;

const LATEST_CHECK_MS = 6 * 60 * 60 * 1000;
let latest: { checkedAt: number; version: Promise<string | null> } | null = null;

/** The newest game version RePoE knows, checked at most every 6 hours. Null when offline. */
export function latestGameVersion(): Promise<string | null> {
  if (!latest || Date.now() - latest.checkedAt > LATEST_CHECK_MS) {
    latest = { checkedAt: Date.now(), version: downloadGameVersion() };
  }
  return latest.version;
}

/** Forget the checked game version (for tests). */
export function clearLatestGameVersion(): void {
  latest = null;
}

// ─── Age ──────────────────────────────────────────────────────────────

const DAY_MS = 24 * 60 * 60 * 1000;
export const day = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Compare dotted version numbers. */
function compareVersions(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const diff = (x[i] ?? 0) - (y[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/** Why a table may be out of date, or null if it looks current. */
export function staleReason(
  table: Pick<TableInfo, 'downloadedAt' | 'gameVersion'>,
  latestVersion: string | null,
  now = Date.now(),
): string | null {
  if (latestVersion && table.gameVersion && compareVersions(table.gameVersion, latestVersion) < 0) {
    return `game version ${latestVersion} is out, this copy is from ${table.gameVersion}`;
  }
  if (now - table.downloadedAt >= DATA_STALE_MS) {
    return `downloaded ${Math.floor((now - table.downloadedAt) / DAY_MS)} days ago`;
  }
  return null;
}

/** "5 days ago" or "within the last day". */
export function ago(time: number, now = Date.now()): string {
  const days = Math.max(0, Math.floor((now - time) / DAY_MS));
  return days === 0 ? 'within the last day' : `${days} day${days === 1 ? '' : 's'} ago`;
}

/**
 * One line per dataset saying how old its tables are, with a warning when they may be out of date.
 * Tables of one dataset downloaded together share a line.
 */
export function describeAge(tables: TableInfo[], latestVersion: string | null): string[] {
  const lines: string[] = [];
  const groups = new Map<string, TableInfo[]>();
  for (const table of tables) {
    const key = `${table.dataset}|${table.downloadedAt}|${table.gameVersion}`;
    groups.set(key, [...(groups.get(key) ?? []), table]);
  }
  for (const group of groups.values()) {
    const first = group[0]!;
    const version = first.gameVersion ? `, game version ${first.gameVersion}` : '';
    // Tables from one source share a version, so name each version once
    const byVersion = new Map<string, string[]>();
    for (const table of group) {
      if (!table.sourceVersion) continue;
      byVersion.set(table.sourceVersion, [
        ...(byVersion.get(table.sourceVersion) ?? []),
        table.name,
      ]);
    }
    const sources = [...byVersion].map(([source, names]) =>
      byVersion.size === 1 ? source : `${source} (${names.join(', ')})`,
    );
    const extra = sources.length > 0 ? ` Source: ${sources.join('; ')}.` : '';
    lines.push(
      `*${first.dataset} data downloaded ${day(first.downloadedAt)} ` +
        `(${ago(first.downloadedAt)})${version}.${extra}*`,
    );
    const reason = staleReason(first, latestVersion);
    if (reason) {
      lines.push(
        `**${first.dataset} data may be out of date: ${reason}. Pass \`refresh: true\` or run ` +
          `\`npm run affixes -- ${first.dataset}\`.**`,
      );
    }
  }
  return lines;
}
