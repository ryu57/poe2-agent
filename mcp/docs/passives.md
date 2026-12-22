# Passive tree storage

Written 2026-12-21, from Path of Building's `TreeData/1_0` (game version 1.0.0.5.3).

## How Path of Building stores the tree

- One folder per tree version under `src/TreeData`: `0_1` to `0_5` and `1_0`, plus `legion` for timeless
  jewels. Each has `tree.lua` (3.2 MB) and `tree.json` (2.5 MB) with the same content, and image atlases.
- `tree.lua` has top-level `classes`, `groups`, `jewelSlots`, `constants` and `nodes`. Builds store the tree
  version, so older builds need older folders.
- `nodes` has 5,443 named nodes: 38 keystones, 1,326 notables, 66 jewel sockets, the rest small passives,
  attribute nodes and decoration (`isOnlyImage`). Nodes link with `connections`, 6,453 links in all, each
  stored on one end only. `group`, `orbit` and `orbitIndex` give positions for drawing.
- **The main tree is shared.** Six start nodes carry `classesStart`, each for two classes: Shadow and Monk,
  Marauder and Warrior, Ranger and Huntress, Duelist and Mercenary, Witch and Sorceress, Templar and
  Druid. A class only changes where you start. This is still true in 1.0.
- **Classes can see different passives in the same spot.** About 180 nodes have `options` keyed by a class
  or ascendancy (Shadow, Warrior, Duelist, Witch, Druid, Huntress, Abyssal Lich), which replace the node's
  name and stats for that class. Other `options` are choices (`effectId`), such as which skill a notable
  grants, and attribute nodes offer Strength, Dexterity or Intelligence.
- **Ascendancies are in the same `nodes` table**, marked with `ascendancyName`, each with an
  `isAscendancyStart` node and linked only within its own cluster. There are 27 ascendancy names.
- Some nodes can't be bought with normal points: `unlockConstraint`, `variantRequirement`,
  `isOnlyWeaponSet` (weapon set passives) and quest rewards.

`poe2_passive_planner` already reads all of this: `services/passives.ts` parses `tree.lua` once per session
and `services/planner.ts` walks the links in memory, with class versions, choices and restricted nodes
handled. A tree takes about a second to download and parse.

## Options

**A. Text index of nodes (chosen, built).** One row per node, plus one per class version and per choice:
ID, name, kind (keystone, notable, small, jewel socket), ascendancy, class, stats. It is the `passives`
dataset in `data/game.db`: about 5,100 rows and 0.5 MB, rebuilt with the other data. It answers "which
passives mention Life Flask?" for `poe2_passive_search` and `poe2_keyword`, without a build. Pathing stays
in `poe2_passive_planner`.

**B. Full graph store.** Nodes and links as tables, with positions, class starts and restrictions, and
recursive SQL for distances. It would allow questions across builds, such as "the nearest Life Flask
notable to each class start", without a build. But it duplicates what the planner reads from Path of
Building, and its rules (class versions, choices, weapon sets, unlock constraints) would have to match
the planner's exactly or the two would disagree. Path queries are already fast in memory.

## Recommendation

Keep option A, and keep Path of Building's `tree.lua` as the source for pathing. Build a graph store only
if a real need comes up that the planner can't meet, such as distances without a build, or analysis of
whole clusters. That needs the player's agreement first. If it is built, it should reuse `parseTreeLua`
and the planner's rules instead of a second reader.
