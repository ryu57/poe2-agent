/**
 * Download game data and rebuild the local game database.
 *
 * `npm run affixes` rebuilds every dataset. `npm run affixes -- gems keywords` rebuilds only those.
 * `npm run affixes -- status` lists every table with its age, without downloading.
 */

import { DATASET_NAMES, dataStatus, refreshDatasets } from './services/datasets.js';
import { ago, day, gameDbPath, staleReason, type TableInfo } from './services/gameDb.js';

const print = (line: string) => process.stdout.write(`${line}\n`);

function printTables(tables: TableInfo[], latest: string | null): void {
  for (const table of tables) {
    const version = table.gameVersion ? `game ${table.gameVersion}` : 'game version unknown';
    const source = table.sourceVersion ? `, ${table.sourceVersion}` : '';
    const stale = staleReason(table, latest);
    print(
      `  ${table.dataset}/${table.name}: ${table.rows} rows, ${day(table.downloadedAt)} ` +
        `(${ago(table.downloadedAt)}), ${version}${source}${stale ? ` - OUT OF DATE: ${stale}` : ''}`,
    );
  }
}

try {
  const args = process.argv.slice(2);
  if (args[0] === 'status') {
    const status = await dataStatus();
    print(
      `${status.file}: ${status.bytes === null ? 'missing' : `${(status.bytes / 1e6).toFixed(1)} MB`}`,
    );
    print(`Latest game version: ${status.latestVersion ?? 'unknown'}`);
    printTables(status.tables, status.latestVersion);
    if (status.missing.length > 0) print(`Not built: ${status.missing.join(', ')}`);
  } else {
    print(
      `Rebuilding ${args.length > 0 ? args.join(', ') : `every dataset (${DATASET_NAMES.join(', ')})`}...`,
    );
    await refreshDatasets(args, (name, tables) => {
      print(`${name}: done`);
      printTables(tables, null);
    });
    print(`Saved to ${gameDbPath()}`);
  }
} catch (error) {
  console.error('Could not build the game database:', error);
  process.exitCode = 1;
}
