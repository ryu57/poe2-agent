import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadWeights, parseWeights, WEIGHT_PAGES, weightsFor } from './weights.js';

const mod = (extra: Record<string, unknown> = {}) => ({
  Name: 'of the Brute',
  Level: '1',
  ModGenerationTypeID: '2',
  ModFamilyList: ['Strength'],
  DropChance: '1000',
  str: '<span class="a]b">\\"</span>',
  ...extra,
});
const page = (mods: unknown[]) =>
  `<script>new Calc({"x":[1],"normal":${JSON.stringify(mods)},"y":[]})`;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseWeights', () => {
  it('reads weights and leaves out the unknown ones', () => {
    const html = page([
      mod(),
      mod({ ModGenerationTypeID: 1, ModFamilyList: ['A', 'B'], Level: 8, DropChance: 25 }),
      mod({ Name: 'Unknown', DropChance: 1 }),
    ]);
    expect(parseWeights(html)).toEqual({
      'suffix|Strength|1|of the Brute': 1000,
      'prefix|A+B|8|of the Brute': 25,
    });
  });

  it('rejects a page without a complete list', () => {
    expect(() => parseWeights('<html>')).toThrow('No modifier list');
    expect(() => parseWeights('"normal":[{"a":1}')).toThrow('never ends');
  });
});

describe('downloadWeights', () => {
  it('leaves out pages that fail', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.endsWith('/Belts')) throw new Error('offline');
      if (url.endsWith('/Bows')) return new Response('changed layout');
      return url.endsWith('/Rings')
        ? new Response(page([mod()]))
        : new Response('', { status: 500 });
    });
    vi.stubGlobal('fetch', fetchMock);
    expect(await downloadWeights()).toEqual({ Rings: { 'suffix|Strength|1|of the Brute': 1000 } });
    expect(fetchMock).toHaveBeenCalledTimes(WEIGHT_PAGES.length);
  });
});

describe('weightsFor', () => {
  const some = { a: 100 };

  it('uses the attributes of armour', () => {
    const pages = { Gloves_str_dex: some };
    expect(weightsFor(pages, 'Gloves', ['gloves', 'str_dex_armour'])).toEqual({
      weights: some,
      from: 'Gloves',
    });
    expect(weightsFor(pages, 'Gloves', ['str_armour'])).toBeNull();
    expect(weightsFor(pages, 'Gloves', [])).toBeNull();
  });

  it('borrows from a similar class only when a class has none', () => {
    const maces = { Two_Hand_Maces: some, Two_Hand_Swords: {} };
    expect(weightsFor(maces, 'Two Hand Sword', [])).toMatchObject({ from: 'Two Hand Mace' });
    expect(weightsFor({ ...maces, Two_Hand_Swords: { b: 5 } }, 'Two Hand Sword', [])).toEqual({
      weights: { b: 5 },
      from: 'Two Hand Sword',
    });
    expect(weightsFor(maces, 'Jewel', [])).toBeNull();
  });
});
