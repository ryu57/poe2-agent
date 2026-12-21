import { describe, expect, it } from 'vitest';
import { parseUniques } from './uniqueMods.js';

const BASES = new Set(['Linen Belt', 'Rawhide Belt', 'Ruby', 'Long Quarterstaff']);
const parse = (...lines: string[]) =>
  parseUniques(`return {\n[[\n${lines.join('\n')}\n]],\n}`, (name) => BASES.has(name))[0]!;
const texts = (...lines: string[]) => parse(...lines).mods.map((mod) => mod.text);

describe('parseUniques', () => {
  it('keeps the current version, also of the base type', () => {
    const item = parse(
      'Midnight Braid',
      '{version:1}Rawhide Belt',
      '{version:2}Linen Belt',
      'Version: Pre 1.0.0',
      'Version: Current',
      'Implicits: 2',
      '{version:1}Has 1 Charm Slot',
      '{version:2}{tags:charm}Has 2 Charm Slot',
      '{version:1,2}+5 to maximum Mana',
      '{version:1}+9 to Spirit',
    );
    expect(item.bases).toEqual(['Linen Belt']);
    expect(item.mods).toEqual([
      { text: 'Has 2 Charm Slot', implicit: true, variants: [] },
      { text: '+5 to maximum Mana', implicit: false, variants: [] },
    ]);
  });

  it('finds the current version wherever it is listed, and a base type after the headers', () => {
    const lines = ['Staff', 'Version: Current', 'Version: Pre 0.4.0', 'Long Quarterstaff'];
    const item = parse(...lines, '{version:1}New', '{version:2}Old');
    expect(item.bases).toEqual(['Long Quarterstaff']);
    expect(item.mods.map((mod) => mod.text)).toEqual(['New']);
  });

  it('names the variants that have a modifier, without the ones from old versions', () => {
    const item = parse(
      'Split',
      'Ruby',
      'Variant: Fire (Pre 0.2.1 )',
      'Variant: Fire',
      'Variant: Cold',
      'Variant: Lightning',
      '{variant:1}Old fire',
      '{variant:2}Fire',
      '{variant:3}Cold or Lightning',
      '{variant:4}Cold or Lightning',
      '{variant:2,3,4}Always',
    );
    expect(item.mods.map((mod) => [mod.text, mod.variants])).toEqual([
      ['Fire', ['Fire']],
      ['Cold or Lightning', ['Cold', 'Lightning']],
      ['Always', []],
    ]);
  });

  it('joins modifiers that are split over lines', () => {
    expect(
      texts(
        'Belt',
        'Linen Belt',
        'Version: Current',
        '{version:1}Skills generate 10 Glory every',
        '{version:1}second',
        'Sundered Armour on enemies with',
        'Fully Broken Armour',
        '+1 to Dexterity',
        '+1 to Strength',
      ),
    ).toEqual([
      'Skills generate 10 Glory every second',
      'Sundered Armour on enemies with Fully Broken Armour',
      '+1 to Dexterity',
      '+1 to Strength',
    ]);
  });

  it('skips empty lines, blocks and details that are not modifiers', () => {
    expect(
      texts('Belt', 'Linen Belt', 'League: X', 'Requires Level 5', 'LevelReq: 5', '{variant:1}'),
    ).toEqual([]);
    expect(parseUniques('return {\n[[\n]],\n}', () => true)).toEqual([]);
  });
});
