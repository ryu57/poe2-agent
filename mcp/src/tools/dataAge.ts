import { describeAge, latestGameVersion, type TableInfo } from '../services/api.js';

/** Don't hold up a result for long to learn the newest game version. */
const LATEST_WAIT_MS = 3000;

/** Lines saying how old the tables behind a result are, with a warning when they may be out of date. */
export async function ageLines(tables: TableInfo[]): Promise<string[]> {
  const latest = await Promise.race([
    latestGameVersion().catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), LATEST_WAIT_MS).unref()),
  ]);
  return describeAge(tables, latest);
}
