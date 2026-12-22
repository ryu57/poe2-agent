import { RateLimiter, fetchJson } from './http.js';
import { type PriceOptions, fetchPrices } from './prices.js';

/** Title-case a poe.ninja slug id for display (e.g. "alch" → "Alch"). */
export function displayNinjaName(id: string, coreNames: Map<string, string>): string {
  return coreNames.get(id) ?? id.charAt(0).toUpperCase() + id.slice(1);
}

/** Whether a poe.ninja id such as "auric-gold" contains a name as a player would type it. */
export function matchesNinjaId(id: string, query: string): boolean {
  const slug = query
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug !== '' && id.toLowerCase().includes(slug);
}

// ─── poe.ninja PoE2 Exchange API ──────────────────────────────────────

// poe.ninja: 12 req / 5 min
const ninjaLimiter = new RateLimiter(10, 5 * 60 * 1000);

interface NinjaExchangeCoreItem {
  id: string;
  name: string;
  image: string;
  category: string;
  detailsId: string;
}

interface NinjaExchangeCore {
  items: NinjaExchangeCoreItem[];
  rates: Record<string, number>;
  primary: string;
  secondary: string;
}

interface NinjaExchangeLine {
  id: string;
  primaryValue: number;
  volumePrimaryValue: number;
  maxVolumeCurrency: string;
  maxVolumeRate: number;
  sparkline: { totalChange: number; data: number[] };
}

export interface NinjaExchangeResponse {
  core: NinjaExchangeCore;
  lines: NinjaExchangeLine[];
  /** When these prices were downloaded (added by this server). */
  fetchedAt?: number;
}

// ─── poe.ninja Build Index API ────────────────────────────────────────

export interface BuildClassStatistic {
  class: string;
  percentage: number;
  trend: number;
}

export interface BuildLeagueEntry {
  leagueName: string;
  leagueUrl: string;
  total: number;
  status: number;
  category?: number;
  hardcore?: boolean;
  frozen?: boolean;
  statistics: BuildClassStatistic[];
}

export interface BuildIndexStateResponse {
  leagueBuilds: BuildLeagueEntry[];
}

const NINJA_POE2_BASE = 'https://poe.ninja/poe2/api/economy';

/**
 * Fetch PoE2 exchange overview from poe.ninja.
 * @param league — Full league display name, e.g. "Fate of the Vaal"
 * @param type — Exchange category, e.g. "Currency", "Fragments", "Essences"
 * @param options — Set `refresh` to skip saved prices
 */
export async function getNinjaExchangeOverview(
  league: string,
  type: string,
  options?: PriceOptions,
): Promise<NinjaExchangeResponse> {
  const url = `${NINJA_POE2_BASE}/exchange/current/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(type)}`;
  const { data, fetchedAt } = await fetchPrices<NinjaExchangeResponse>(url, ninjaLimiter, options);
  return { ...data, fetchedAt };
}

/**
 * Fetch PoE2 build index state from poe.ninja.
 * Returns class distribution statistics for all leagues.
 */
export async function getNinjaBuildIndex(): Promise<BuildIndexStateResponse> {
  const url = 'https://poe.ninja/poe2/api/data/build-index-state';
  return fetchJson<BuildIndexStateResponse>(url, ninjaLimiter);
}

// ─── poe.ninja PoE2 Item Overview API ──────────────────────────────────

/** poe.ninja item overview line (unique equipment, not exchange). */
export interface NinjaItemLine {
  id: number;
  name: string;
  icon: string;
  baseType: string;
  itemClass: number;
  chaosValue: number;
  divineValue: number;
  listingCount: number;
  sparkline: { totalChange: number; data: number[] };
}

/** Response shape for poe.ninja item overview endpoint. */
export interface NinjaItemOverviewResponse {
  lines: NinjaItemLine[];
}

/**
 * Fetch unique equipment prices from poe.ninja.
 * PoE2 uses the Currency Exchange for all tradeable items, including uniques.
 * This function queries the exchange endpoint and maps the response to the
 * item overview format for a consistent interface.
 *
 * @param league - League name, e.g. "Fate of the Vaal"
 * @param type - Item category: "UniqueArmour", "UniqueWeapon", "UniqueAccessory", "UniqueJewel", "UniqueFlask"
 * @throws On HTTP error.
 */
export async function getNinjaItemOverview(
  league: string,
  type: string,
): Promise<NinjaItemOverviewResponse> {
  const raw = await getNinjaExchangeOverview(league, type);

  const coreNames = new Map<string, NinjaExchangeCoreItem>();
  for (const item of raw.core.items) {
    coreNames.set(item.id, item);
  }

  const chaosRate = raw.core.rates[raw.core.secondary] ?? 1;

  const lines: NinjaItemLine[] = raw.lines.map((line) => {
    const coreItem = coreNames.get(line.id);
    return {
      id: parseInt(line.id, 10) || 0,
      name: coreItem?.name ?? line.id,
      icon: coreItem?.image ?? '',
      baseType: coreItem?.category ?? '',
      itemClass: 0,
      chaosValue: line.primaryValue * chaosRate,
      divineValue: 0,
      listingCount: line.volumePrimaryValue ?? 0,
      sparkline: line.sparkline,
    };
  });

  return { lines };
}

// ─── Current league detection ─────────────────────────────────────────

/** Build-index league entry fields used for current-league detection. */
export interface LeagueIndexEntry {
  leagueName: string;
  total: number;
  status?: number;
  category?: number;
  hardcore?: boolean;
  frozen?: boolean;
}

/**
 * Pick the current trade challenge league from poe.ninja's build index:
 * category 0 (challenge), softcore, not SSF, not frozen, most characters.
 * @returns League display name, or null if none qualifies
 */
export function pickCurrentLeague(entries: LeagueIndexEntry[]): string | null {
  const candidates = entries.filter(
    (e) =>
      e.category === 0 &&
      !e.hardcore &&
      !e.frozen &&
      (e.status ?? 0) === 0 &&
      !/\bssf\b/i.test(e.leagueName),
  );
  if (candidates.length === 0) return null;
  return candidates.reduce((a, b) => (b.total > a.total ? b : a)).leagueName;
}

/**
 * Detect the current trade challenge league from poe.ninja.
 * @param timeoutMs - Give up after this long so server startup is never blocked for long
 * @returns League display name, or null on failure/timeout
 */
export async function detectCurrentLeague(timeoutMs = 5000): Promise<string | null> {
  const timeout = new Promise<null>((resolve) => {
    setTimeout(() => resolve(null), timeoutMs).unref?.();
  });
  const detect = getNinjaBuildIndex()
    .then((index) => pickCurrentLeague(index.leagueBuilds))
    .catch(() => null);
  return Promise.race([detect, timeout]);
}
