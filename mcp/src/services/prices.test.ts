import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RateLimiter } from './http.js';
import { PRICE_MAX_AGE_MS, clearPriceMemory, describePriceAge, fetchPrices } from './prices.js';

const URL_A = 'https://poe.ninja/poe2/api/economy/exchange/current/overview?league=L&type=Currency';
const URL_B = 'https://poe.ninja/poe2/api/economy/exchange/current/overview?league=L&type=Runes';
const HOUR = 60 * 60 * 1000;
const START = new Date('2026-01-01T00:00:00Z').getTime();

const limiter = () => new RateLimiter(100, 1000);
let dir: string;

function stubFetch(...lines: unknown[]) {
  const fn = vi.fn();
  for (const line of lines) {
    fn.mockResolvedValueOnce({ ok: true, json: () => Promise.resolve({ lines: [line] }) });
  }
  fn.mockResolvedValue({ ok: false, status: 500, text: () => Promise.resolve('') });
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'poe2-prices-'));
  vi.stubEnv('POE2_PRICE_CACHE_DIR', dir);
  vi.useFakeTimers({ toFake: ['Date'], now: START });
  clearPriceMemory();
});

afterEach(async () => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(dir, { recursive: true, force: true });
});

describe('fetchPrices', () => {
  it('reuses saved prices from disk in a new session', async () => {
    const fetchFn = stubFetch('old', 'new');
    await fetchPrices(URL_A, limiter());

    clearPriceMemory();
    vi.setSystemTime(START + 5 * HOUR);
    const result = await fetchPrices(URL_A, limiter());

    expect(result).toEqual({ fetchedAt: START, data: { lines: ['old'] } });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('downloads again once the saved prices are too old', async () => {
    stubFetch('old', 'new');
    await fetchPrices(URL_A, limiter());

    vi.setSystemTime(START + PRICE_MAX_AGE_MS);
    expect((await fetchPrices(URL_A, limiter())).data).toEqual({ lines: ['new'] });
  });

  it('downloads again when asked to refresh', async () => {
    stubFetch('old', 'new');
    await fetchPrices(URL_A, limiter());

    const result = await fetchPrices(URL_A, limiter(), { refresh: true });
    expect(result.data).toEqual({ lines: ['new'] });
  });

  it('falls back to old prices when the download fails', async () => {
    stubFetch('old');
    await fetchPrices(URL_A, limiter());

    clearPriceMemory();
    vi.setSystemTime(START + 50 * HOUR);
    expect(await fetchPrices(URL_A, limiter())).toEqual({
      fetchedAt: START,
      data: { lines: ['old'] },
    });
  });

  it('throws when the download fails and nothing is saved', async () => {
    stubFetch();
    await expect(fetchPrices(URL_A, limiter())).rejects.toThrow('HTTP 500');
  });

  it('keeps categories apart', async () => {
    stubFetch('a', 'b');
    await fetchPrices(URL_A, limiter());
    await fetchPrices(URL_B, limiter());

    clearPriceMemory();
    expect((await fetchPrices(URL_A, limiter())).data).toEqual({ lines: ['a'] });
    expect((await fetchPrices(URL_B, limiter())).data).toEqual({ lines: ['b'] });
  });

  it('shares one download between lookups made together', async () => {
    const fetchFn = stubFetch('a');
    await Promise.all([fetchPrices(URL_A, limiter()), fetchPrices(URL_A, limiter())]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('checks empty categories again after an hour', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue({ ok: true, json: () => Promise.resolve({ lines: [] }) });
    vi.stubGlobal('fetch', fetchFn);
    await fetchPrices(URL_A, limiter());
    await fetchPrices(URL_A, limiter());
    expect(fetchFn).toHaveBeenCalledTimes(1);

    vi.setSystemTime(START + 2 * HOUR);
    await fetchPrices(URL_A, limiter());
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('downloads again when a saved file is damaged', async () => {
    stubFetch('old', 'new');
    await fetchPrices(URL_A, limiter());
    const [file] = await readdir(dir);
    await writeFile(path.join(dir, file!), '{"url":');

    clearPriceMemory();
    expect((await fetchPrices(URL_A, limiter())).data).toEqual({ lines: ['new'] });
  });

  it('fails quickly when the request limit is reached', async () => {
    stubFetch('a', 'b');
    const strict = new RateLimiter(1, 5 * 60 * 1000);
    await fetchPrices(URL_A, strict);
    await expect(fetchPrices(URL_B, strict)).rejects.toThrow('Request limit reached');
  });

  it('writes nothing when saving is off', async () => {
    vi.stubEnv('POE2_PRICE_CACHE_DIR', 'off');
    stubFetch('a');
    await fetchPrices(URL_A, limiter());
    expect(await readdir(dir)).toEqual([]);
  });
});

describe('describePriceAge', () => {
  it.each([
    [0, 'Prices from within the last hour.'],
    [HOUR, 'Prices from 1 hour ago.'],
    [20 * HOUR, 'Prices from 20 hours ago.'],
    [30 * HOUR, "Prices from 30 hours ago. poe.ninja couldn't be reached for newer ones."],
  ])('describes an age of %i ms', (age, expected) => {
    expect(describePriceAge(START - age)).toBe(expected);
  });

  it('reports the oldest known time, or nothing', () => {
    expect(describePriceAge(START, undefined, START - 3 * HOUR)).toContain('3 hours');
    expect(describePriceAge(undefined)).toBeNull();
  });
});
