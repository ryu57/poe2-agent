/**
 * Saved poe.ninja price overviews.
 *
 * Responses are kept in memory and on disk, so a new session doesn't download them again.
 * Currency prices move slowly enough that a day-old copy is fine; pass `refresh` when it isn't.
 *
 * Location: `mcp/.cache/prices` (gitignored), or the folder in `POE2_PRICE_CACHE_DIR`.
 * Set that variable to `off` to keep prices in memory only.
 */

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type RateLimiter, fetchJson } from './http.js';

const HOUR_MS = 60 * 60 * 1000;

/** How long saved prices are used before asking poe.ninja again. */
export const PRICE_MAX_AGE_MS = 24 * HOUR_MS;

/** A category without prices is probably a new league or a wrong name, so check it again sooner. */
const EMPTY_MAX_AGE_MS = HOUR_MS;

/** Longest wait for the request limit before giving up, so a lookup never hangs for minutes. */
const MAX_LIMIT_WAIT_MS = 10 * 1000;

/** Options accepted by every price lookup. */
export interface PriceOptions {
  /** Ignore saved prices and download new ones. */
  refresh?: boolean;
}

/** Price data with the time it was downloaded. */
export interface SavedPrices<T> {
  fetchedAt: number;
  data: T;
}

interface SavedFile<T> extends SavedPrices<T> {
  url: string;
}

const memory = new Map<string, SavedPrices<unknown>>();
const inFlight = new Map<string, Promise<SavedPrices<unknown>>>();

/** Forget prices held in memory (for tests). Files on disk are kept. */
export function clearPriceMemory(): void {
  memory.clear();
  inFlight.clear();
}

/** Folder for saved prices, or null when saving is turned off. */
function priceDir(): string | null {
  const configured = process.env['POE2_PRICE_CACHE_DIR'];
  if (configured === 'off') return null;
  return configured || fileURLToPath(new URL('../../.cache/prices', import.meta.url));
}

/** File for a price URL, named after its league and type. The URL inside is the real key. */
function priceFile(dir: string, url: string): string {
  const { pathname, searchParams } = new URL(url);
  const source = pathname.includes('/stash/') ? 'stash' : 'exchange';
  const name = [source, searchParams.get('league'), searchParams.get('type')].join('-');
  return path.join(dir, `${name.replace(/[^A-Za-z0-9]+/g, '-').slice(0, 120)}.json`);
}

async function readSaved<T>(url: string): Promise<SavedPrices<T> | null> {
  const dir = priceDir();
  if (!dir) return null;
  try {
    const saved = JSON.parse(await readFile(priceFile(dir, url), 'utf8')) as SavedFile<T>;
    if (saved.url !== url || typeof saved.fetchedAt !== 'number' || !saved.data) return null;
    return { fetchedAt: saved.fetchedAt, data: saved.data };
  } catch {
    return null; // Missing or damaged file: download again
  }
}

async function writeSaved<T>(url: string, entry: SavedPrices<T>): Promise<void> {
  const dir = priceDir();
  if (!dir) return;
  const file = priceFile(dir, url);
  // Write then rename, so another session never reads half a file
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(temporary, JSON.stringify({ url, ...entry }));
    await rename(temporary, file);
  } catch (err) {
    console.error('Could not save prices:', err instanceof Error ? err.message : String(err));
  }
}

function isFresh(entry: SavedPrices<{ lines?: unknown[] }>): boolean {
  const maxAge = entry.data.lines?.length ? PRICE_MAX_AGE_MS : EMPTY_MAX_AGE_MS;
  const age = Date.now() - entry.fetchedAt;
  return age >= 0 && age < maxAge;
}

/**
 * Get a poe.ninja price overview, from the saved copy when it is recent enough.
 * If the download fails, an older saved copy is returned; check `fetchedAt` for its age.
 * @param url - Full overview URL with `league` and `type` parameters
 * @param limiter - Request limiter for poe.ninja
 * @throws When the download fails and nothing is saved
 */
export async function fetchPrices<T extends { lines?: unknown[] }>(
  url: string,
  limiter: RateLimiter,
  { refresh = false }: PriceOptions = {},
): Promise<SavedPrices<T>> {
  // Lookups that arrive together share one download, but a refresh never shares a saved copy
  const key = refresh ? `refresh ${url}` : url;
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<SavedPrices<T>>;

  const load = async (): Promise<SavedPrices<T>> => {
    let saved = (memory.get(url) as SavedPrices<T> | undefined) ?? null;
    if (!saved || !isFresh(saved)) saved = (await readSaved<T>(url)) ?? saved;
    if (saved && isFresh(saved) && !refresh) {
      memory.set(url, saved);
      return saved;
    }

    try {
      const data = await fetchJson<T>(url, limiter, MAX_LIMIT_WAIT_MS);
      const entry = { fetchedAt: Date.now(), data };
      memory.set(url, entry);
      await writeSaved(url, entry);
      return entry;
    } catch (err) {
      if (saved) return saved;
      throw err;
    }
  };

  const request = load().finally(() => inFlight.delete(key));
  inFlight.set(key, request);
  return request;
}

/**
 * Say how old prices are, e.g. "Prices from 5 hours ago."
 * @param times - Download times; the oldest is reported and missing ones are ignored
 * @returns Null when no time is known
 */
export function describePriceAge(...times: (number | undefined)[]): string | null {
  const known = times.filter((t) => t !== undefined);
  if (known.length === 0) return null;

  const age = Date.now() - Math.min(...known);
  const hours = Math.round(age / HOUR_MS);
  if (hours < 1) return 'Prices from within the last hour.';
  const text = `Prices from ${hours} hour${hours === 1 ? '' : 's'} ago`;
  return age < PRICE_MAX_AGE_MS
    ? `${text}.`
    : `${text}. poe.ninja couldn't be reached for newer ones.`;
}
