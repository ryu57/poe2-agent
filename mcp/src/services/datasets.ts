/**
 * Every dataset of the game database, their status, and the combined search behind `poe2_keyword`.
 */

import { stat } from 'node:fs/promises';
import {
  affixDataset,
  findAffixes,
  type AugmentResult,
  type AffixResult,
  type UniqueResult,
} from './affixes.js';
import {
  ensureDataset,
  gameDbPath,
  isReady,
  latestGameVersion,
  readDb,
  readTables,
  rebuildDataset,
  type Dataset,
  type TableInfo,
} from './gameDb.js';
import { gemDataset, searchGems, type GemEntry } from './gemIndex.js';
import { keywordDataset, lookupKeyword, type KeywordLookup } from './keywordIndex.js';
import { passiveDataset, searchPassives, type PassiveEntry } from './passiveIndex.js';

// Each dataset has its own data type, so the list can only be typed loosely
export const DATASETS = [affixDataset, gemDataset, keywordDataset, passiveDataset] as Array<
  Dataset<never>
>;
export const DATASET_NAMES = DATASETS.map((dataset) => dataset.name);

export interface DataStatus {
  file: string;
  /** File size in bytes, or null when it doesn't exist yet. */
  bytes: number | null;
  tables: TableInfo[];
  /** Datasets never built, or built by an older version of the code. */
  missing: string[];
  latestVersion: string | null;
}

/** Every table with its age, and which datasets need building. */
export async function dataStatus(): Promise<DataStatus> {
  const file = gameDbPath();
  const bytes = await stat(file).then(
    (info) => info.size,
    () => null,
  );
  const tables = bytes === null ? [] : readDb((db) => readTables(db), file);
  return {
    file,
    bytes,
    tables,
    missing: DATASETS.filter((dataset) => !isReady(dataset, file)).map((dataset) => dataset.name),
    latestVersion: await latestGameVersion(),
  };
}

/**
 * Download and rebuild datasets one after another.
 * @param names - Dataset names, or empty for all
 * @param onDone - Called after each one
 */
export async function refreshDatasets(
  names: string[] = [],
  onDone?: (dataset: string, tables: TableInfo[]) => void,
): Promise<TableInfo[]> {
  const unknown = names.filter((name) => !DATASET_NAMES.includes(name));
  if (unknown.length > 0) {
    throw new Error(
      `Unknown dataset ${unknown.join(', ')}. Datasets: ${DATASET_NAMES.join(', ')}.`,
    );
  }
  const chosen = names.length > 0 ? DATASETS.filter((d) => names.includes(d.name)) : DATASETS;
  const all: TableInfo[] = [];
  for (const dataset of chosen) {
    const tables = await rebuildDataset(dataset);
    onDone?.(dataset.name, tables);
    all.push(...tables);
  }
  return all;
}

// ─── Combined keyword search ──────────────────────────────────────────

/** Results for one searched term. */
export interface TermResults {
  term: string;
  affixes: AffixResult[];
  augments: AugmentResult[];
  uniques: UniqueResult[];
  gems: GemEntry[];
  passives: PassiveEntry[];
}

export interface KeywordSearch {
  lookup: KeywordLookup;
  /** The word, then its variants, then related mechanics. Each result appears under the first term that found it. */
  results: TermResults[];
  /** Related mechanics, searched after the variants. */
  related: string[];
  tables: TableInfo[];
}

/** Unique items of an item class, such as every Life Flask, or none if it isn't a class. */
async function uniquesOfClass(term: string): Promise<UniqueResult[]> {
  try {
    const search = await findAffixes({ item: term, source: 'unique' });
    return search.matched?.startsWith('any ') ? search.uniques : [];
  } catch {
    return []; // Not an item class
  }
}

/**
 * Define a keyword and search everything for it and its related terms. Each term is matched as a
 * phrase, so "Life Flask" doesn't find "Life Recovery from Flasks" unless that is a variant.
 */
export async function searchKeyword(
  word: string,
  { refresh = false, related: searchRelated = true }: { refresh?: boolean; related?: boolean } = {},
): Promise<KeywordSearch> {
  const lookup = await lookupKeyword(word, { refresh });
  const { group } = lookup;
  /** Each term once, ignoring case, keeping the first spelling. */
  const unique = (terms: string[]) => {
    const kept = new Map<string, string>();
    for (const term of terms) if (!kept.has(term.toLowerCase())) kept.set(term.toLowerCase(), term);
    return [...kept.values()];
  };
  const variants = unique([word, ...(group?.variants ?? [])]);
  const related = unique(group?.related ?? []).filter(
    (term) => !variants.some((v) => v.toLowerCase() === term.toLowerCase()),
  );

  const seen = new Set<string>();
  const fresh = <T>(kind: string, items: T[], key: (item: T) => string) =>
    items.filter((item) => {
      const id = `${kind}|${key(item)}`;
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });

  // Built first, so uniques can link to the skills they grant from the first term on
  await Promise.all([
    ensureDataset(affixDataset),
    ensureDataset(gemDataset),
    ensureDataset(passiveDataset),
  ]);

  const results: TermResults[] = [];
  let tables: TableInfo[] = lookup.tables;
  for (const term of [...variants, ...(searchRelated ? related : [])]) {
    const options = { refresh: false };
    const [affixSearch, classUniques, gemSearch, passiveSearch] = await Promise.all([
      findAffixes({ text: term, phrase: true }, options),
      uniquesOfClass(term),
      searchGems({ text: term, phrase: true }, options),
      searchPassives({ text: term, phrase: true }, options),
    ]);
    if (results.length === 0) {
      tables = [...tables, ...affixSearch.tables, ...passiveSearch.tables];
    }
    results.push({
      term,
      affixes: fresh('affix', affixSearch.affixes, (a) =>
        a.tiers.map((t) => t.name + t.text).join(),
      ),
      augments: fresh('augment', affixSearch.augments, (a) => `${a.name}|${a.slot}`),
      uniques: fresh('unique', [...classUniques, ...affixSearch.uniques], (u) => u.name),
      gems: fresh('gem', gemSearch.gems, (g) => `${g.name}|${g.uniqueOnly}`),
      passives: fresh('passive', passiveSearch.passives, (p) => `${p.tree}|${p.id}|${p.forClass}`),
    });
  }
  const byName = new Map(tables.map((table) => [table.name, table]));
  return { lookup, results, related, tables: [...byName.values()] };
}
