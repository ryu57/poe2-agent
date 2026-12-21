/** Download the item modifier data and rebuild the affix database: `npm run affixes`. */

import { affixDbPath, rebuildAffixDb } from './services/affixes.js';

const print = (line: string) => process.stdout.write(`${line}\n`);

try {
  const info = await rebuildAffixDb();
  print(`Saved to ${affixDbPath()}`);
  print(`${info.mods} modifiers, ${info.bases} base types, ${info.uniques} uniques`);
  print(`Downloaded: ${new Date(info.downloadedAt).toISOString()}`);
  print(`Game version: ${info.gameVersion ?? 'unknown'}`);
} catch (error) {
  console.error('Could not build the affix database:', error);
  process.exitCode = 1;
}
