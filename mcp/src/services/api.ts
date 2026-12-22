/**
 * Barrel re-export for all PoE2 API service modules.
 * Preserves backward compatibility — all consumers can continue importing from './api.js'.
 */

export { fetchJson } from './http.js';
export * from './ninja.js';
export * from './prices.js';
export * from './poe2db.js';
export * from './uniques.js';
export * from './wiki.js';
export * from './repoe.js';
export * from './logfile.js';
export * from './pob.js';
export * from './character.js';
export * from './trade.js';
export * from './passives.js';
export * from './gems.js';
export * from './planner.js';
export * from './affixes.js';
export * from './uniqueMods.js';
export * from './weights.js';
export * from './gameDb.js';
export * from './gemIndex.js';
export * from './keywordIndex.js';
export * from './passiveIndex.js';
export * from './datasets.js';
