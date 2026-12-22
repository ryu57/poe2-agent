/**
 * The keywords dataset of the game database: the game's own keyword popups (Overflow, Recoup,
 * Runic Ward, Glory and so on), and how keywords relate.
 *
 * Two kinds of relation:
 * - mentions, derived from the data: a keyword's definition links to another keyword
 * - variants and related mechanics, written by hand in `mcp/data/keyword-relations.json`, which is
 *   read on every lookup so edits take effect without a rebuild
 *
 * @see https://repoe-fork.github.io/poe2/keywords.json
 */

import { readFile } from 'node:fs/promises';
import type { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  download,
  downloadGameVersion,
  ensureDataset,
  readDb,
  readTables,
  REPOE_BASE,
  type Dataset,
  type TableInfo,
  type TableReport,
} from './gameDb.js';
import { cleanGameText } from './gemIndex.js';

interface RawKeyword {
  term: string;
  definition: string;
}

export interface KeywordData {
  keywords: Record<string, RawKeyword>;
  sourceUpdatedAt: number | null;
  gameVersion: string | null;
}

/** A group of terms in the hand-written relation file. */
export interface RelationGroup {
  name: string;
  /** The game's keyword terms that define it. */
  keywords: string[];
  /** Other wordings of the same thing. */
  variants: string[];
  /** Mechanics that work with it. */
  related: string[];
}

export interface Keyword {
  id: string;
  term: string;
  definition: string;
}

export interface KeywordLookup {
  tables: TableInfo[];
  /** What the word matched: game keywords, and a hand-written group if any. */
  keywords: Keyword[];
  group: RelationGroup | null;
  /** Keywords the definitions link to. */
  mentions: string[];
  /** Keywords whose definitions link to these. */
  mentionedBy: string[];
  /** Other keyword terms containing the word, when there was no exact match. */
  similar: string[];
}

/** "[Pinned|Pin]" links to the keyword with ID Pinned. */
const LINK = /\[([^\]|]+)(?:\|[^\]]*)?\]/g;

/** Markup in a few definitions, such as Expedition rune popups. */
function plainDefinition(text: string): string {
  const plain = text.replace(/<<[^>]*>>|<[^<>{}]*>/g, '').replace(/[{}]/g, '');
  // Lines are separate sentences or list items, so keep them apart once joined
  const lines = plain
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*•\s*/, '').trim())
    .filter(Boolean);
  return cleanGameText(
    lines.map((line) => (/[.:!?]$/.test(line) ? line : `${line};`)).join(' '),
  ).replace(/;$/, '.');
}

const SCHEMA = `
  CREATE TABLE keyword (id TEXT PRIMARY KEY, term TEXT NOT NULL, definition TEXT NOT NULL);
  CREATE TABLE keyword_link (
    from_id TEXT NOT NULL REFERENCES keyword(id), to_id TEXT NOT NULL REFERENCES keyword(id),
    PRIMARY KEY (from_id, to_id)
  ) WITHOUT ROWID;
  CREATE INDEX keyword_term ON keyword(term COLLATE NOCASE);
  CREATE INDEX keyword_link_to ON keyword_link(to_id);
`;

function fillKeywords(db: DatabaseSync, data: KeywordData): TableReport[] {
  db.exec(SCHEMA);
  const add = db.prepare('INSERT INTO keyword VALUES (?, ?, ?)');
  const entries = Object.entries(data.keywords).filter(([, k]) => k.term && k.definition);
  for (const [id, keyword] of entries)
    add.run(id, keyword.term, plainDefinition(keyword.definition));

  const known = new Set(entries.map(([id]) => id));
  const link = db.prepare('INSERT OR IGNORE INTO keyword_link VALUES (?, ?)');
  let links = 0;
  for (const [id, keyword] of entries) {
    for (const [, target] of keyword.definition.matchAll(LINK)) {
      if (target && target !== id && known.has(target))
        links += Number(link.run(id, target).changes);
    }
  }
  if (entries.length === 0) {
    throw new Error('The downloaded keyword data is empty. Its format may have changed.');
  }
  const updated = data.sourceUpdatedAt
    ? `updated ${new Date(data.sourceUpdatedAt).toISOString().slice(0, 10)}`
    : null;
  const source = `${REPOE_BASE}/keywords.min.json`;
  return [
    { name: 'keyword', source, sourceVersion: updated, rows: entries.length },
    { name: 'keyword_link', source, sourceVersion: updated, rows: links },
  ];
}

export async function downloadKeywordData(): Promise<KeywordData> {
  const [keywords, gameVersion] = await Promise.all([
    download(`${REPOE_BASE}/keywords.min.json`),
    downloadGameVersion(),
  ]);
  const updated = Date.parse(keywords.headers.get('last-modified') ?? '');
  return {
    keywords: (await keywords.json()) as KeywordData['keywords'],
    sourceUpdatedAt: Number.isNaN(updated) ? null : updated,
    gameVersion,
  };
}

/** The game's keyword popups. */
export const keywordDataset: Dataset<KeywordData> = {
  name: 'keywords',
  schema: '1',
  tables: ['keyword', 'keyword_link'],
  description: "The game's keyword popups and the links between them (RePoE)",
  download: downloadKeywordData,
  fill: fillKeywords,
};

// ─── Reading ──────────────────────────────────────────────────────────

/** Path of the hand-written relation file. */
export function relationsPath(): string {
  return (
    process.env['POE2_KEYWORD_RELATIONS'] ||
    fileURLToPath(new URL('../../data/keyword-relations.json', import.meta.url))
  );
}

/** Read the hand-written relations. A missing file means none. */
export async function readRelations(file = relationsPath()): Promise<RelationGroup[]> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    return [];
  }
  const parsed = JSON.parse(text) as { groups?: Partial<RelationGroup>[] };
  return (parsed.groups ?? []).map((group) => ({
    name: group.name ?? '',
    keywords: group.keywords ?? [],
    variants: group.variants ?? [],
    related: group.related ?? [],
  }));
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The hand-written group a word belongs to: by name first, then by keyword or variant. */
export function findGroup(groups: RelationGroup[], word: string): RelationGroup | null {
  return (
    groups.find((g) => same(g.name, word)) ??
    groups.find((g) => [...g.keywords, ...g.variants].some((term) => same(term, word))) ??
    null
  );
}

function toKeyword(row: Record<string, unknown>): Keyword {
  return {
    id: String(row['id']),
    term: String(row['term']),
    definition: String(row['definition']),
  };
}

/** Game keywords by term or ID, ignoring case, and "Flasks" for "Flask". */
function keywordsNamed(db: DatabaseSync, names: string[]): Keyword[] {
  const find = db.prepare(
    `SELECT * FROM keyword WHERE term = ?1 COLLATE NOCASE OR id = ?1 COLLATE NOCASE
       OR term = ?1 || 's' COLLATE NOCASE OR term = ?1 || ' Skills' COLLATE NOCASE
     ORDER BY length(term) LIMIT 1`,
  );
  const found = new Map<string, Keyword>();
  for (const name of names) {
    const row = find.get(name);
    if (row) found.set(String(row['id']), toKeyword(row));
  }
  return [...found.values()];
}

/**
 * Look up a keyword: its definition, its hand-written variants and related mechanics, and the
 * keywords linked in its definition.
 */
export async function lookupKeyword(
  word: string,
  { refresh = false }: { refresh?: boolean } = {},
): Promise<KeywordLookup> {
  await ensureDataset(keywordDataset, { refresh });
  const group = findGroup(await readRelations(), word);
  return readDb((db) => {
    const keywords = keywordsNamed(db, [word, ...(group?.keywords ?? [])]);
    const ids = JSON.stringify(keywords.map((k) => k.id));
    const terms = (sql: string) =>
      db
        .prepare(sql)
        .all(ids)
        .map((row) => String(row['term']));
    const mentions = terms(
      `SELECT DISTINCT k.term FROM keyword_link l JOIN keyword k ON k.id = l.to_id
       WHERE l.from_id IN (SELECT value FROM json_each(?)) ORDER BY k.term`,
    );
    const mentionedBy = terms(
      `SELECT DISTINCT k.term FROM keyword_link l JOIN keyword k ON k.id = l.from_id
       WHERE l.to_id IN (SELECT value FROM json_each(?)) ORDER BY k.term`,
    );
    const similar =
      keywords.length > 0
        ? []
        : db
            .prepare(
              `SELECT term FROM keyword WHERE instr(lower(term), lower(?)) > 0
               ORDER BY length(term) LIMIT 10`,
            )
            .all(word)
            .map((row) => String(row['term']));
    return {
      tables: readTables(db, ['keywords']),
      keywords,
      group,
      mentions,
      mentionedBy,
      similar,
    };
  });
}
