---
name: game-mechanics
description: Path of Exile 2 mechanics that are easy to get wrong, such as weapon set swapping and snapshots, triggers, Rage, leech, damage conversion, Glory, Spirit, warcry Power and armour. Use when the player asks how something works, why a skill or buff stopped, or before an answer depends on how effects combine. Add new findings here as they come up.
argument-hint: "[mechanic]"
---

# Game mechanics

Request: $ARGUMENTS

Checked against version 1.0 in December 2026. After a patch, look an entry up again before relying on it.

## Sources

Each entry ends with how it's known:

- **[wiki]** poe2wiki.net
- **[data]** game data, from `poe2_gem_data`
- **[tested]** a player tried it in game
- **[unproven]** a reasoned guess. Say so in the answer and offer a test.

## Adding an entry

Add one when a mechanic was surprising, took several lookups, or the player corrected it. Skip what a
tooltip already says. One or two lines, with a source. A test in game beats the wiki; replace the old
entry. Tell the player in one line. Facts about one player's build go in the build file.

## Weapon sets

- Character stats, including Spirit, change the moment you swap. A bonus on a weapon only counts while its
  set is active. [wiki]
- If the new set can't pay for every reserved skill, some of them turn off. So a skill that stops on one
  set is usually a Spirit problem. [wiki]
- A skill's own values (damage, duration, cooldown) are fixed when it's **used**. Example: a 10-second buff
  cast on a set with 50% duration lasts 15 seconds after swapping. [wiki]
- A **triggered** skill is a separate skill, so it probably takes its values when it triggers, from the
  set active then. [unproven]
- Glory only builds for a skill that's enabled on the current set. [wiki]
- Keystones and jewel sockets can't be set per weapon set. [wiki]

### Forge of the Molten One cast from another set

- Skill levels from the thrown weapon: players report that totems keep a weapon's +levels after swapping, so the
  sphere probably does too. Whether the flares do is untested. If they do, +3 is about 21% more. [unproven]
- Only the main-hand weapon is thrown. [tested]
- The sphere (duration, area, cooldown) keeps the values of the set it was cast from. [wiki, general rule]
- The flare deals the **thrown weapon's** damage, all converted to fire. So that weapon's own physical
  damage always counts, whichever set is active. [data]
- The flare is a separate triggered skill, fired by later strikes. Bonuses that work on the whole
  character, such as Elemental Damage with Attacks or attack area on the thrown weapon, probably stop when
  you swap away. [unproven]

## Damage

- Conversion has two steps: the skill's own first, then everything else on what is left. Converted damage
  only gets bonuses for its new type. [wiki]
- "Gain X% as extra" adds damage without removing any, and is worked out before increases. [wiki]
- Multipliers on the support still apply: an added fire bonus is halved by Brutality or Lightning
  Attunement. [data]
- Rage: 1% more attack damage per point, 30 maximum by default. All "Rage on hit" shares one gain every
  0.5 seconds, so a second source adds little. It drains after 4 seconds without gaining any. [wiki]
- Some parts of a skill can't shock even when the main hit can. Check each part. [data]

## Empowered and boosted attacks

- Being empowered gives nothing by itself; the source says what it adds. Different sources stack. [wiki]
- Warcries that empower a number of attacks expire after 15 seconds. Duration doesn't change that. [wiki]
- Enemy Power: 1 normal, 2 magic, 5 rare, 20 unique. Smaller or larger monsters have less or more. A pack
  and a boss are both about 15 to 20. [wiki]
- Ancestral Boost: a slam gets 30% more damage and 25% area; a strike gets two spirits that repeat it for
  50% damage each. Triggered skills can't be boosted. [wiki]
- Vampiric Boost: 30% more physical damage, and 30% of physical damage leeched as life. [wiki]

## Survival

- Armour reduces a hit by armour ÷ (armour + 10 × hit), up to 90%. It's strong against many small hits and
  weak against one big one. [wiki]
- It does nothing against damage over time, including Bleeding. [wiki]
- Only the strongest leech works at a time, for 1 second each, and it stops at full life. So one big hit
  leeches better than many small ones. [wiki]
- Leech counts the damage type after conversion. [wiki]

- **Rares that siphon mana**: the drain and lightning damage sit near the edge of the circle, and it also stops mana recovery. Move in
  close or leave the circle. Sword Slash costs no mana, so it still works. [wiki, data]
- **Berserk** costs 0.1% of maximum life per Rage each second while Rage isn't dropping: 44 Rage is 4.4% a second. [data]

## Defence keywords

- **Iron Reflexes** turns flat evasion into armour, so "increased Evasion" does nothing, including the
  "Evasion while Surrounded" passives. Only flat evasion and increased armour count.
- **Surrounded** means at least 5 enemies within 3 metres. "Increased Surrounded Area of Effect" widens that circle.
- Sources: https://www.poe2wiki.net/wiki/Iron_Reflexes, https://www.poe2wiki.net/wiki/Surrounded

## Atlas content

- The 1.0 atlas tree has 75 passives and can be filled completely. Points can't be refunded, but choice
  passives can be switched freely. Older guides and the wiki's node list still show removed passives.
- **Strongboxes** take currency like an item, before opening: up to 3 prefixes and 3 suffixes. Suffixes are the
  rewards, and prefixes are mostly danger. Gear rarity doesn't affect the contents. A Vaal Orb corrupts everything
  inside.
- **Essence monsters** can be corrupted with a Vaal Orb while still frozen. It can add, reroll or upgrade essences,
  do nothing, or free the monster at once.
- **Shrines** also buff the monsters around them. Kill those first, then click. The buff lasts about 45 seconds.
- **Delirium** meter: the main bar is how much of the map the fog covers, the bottom marker is the player's depth, the
  top markers are special mirrors, and the far right is the map boss. Fog flows towards the boss. Leaving it for more
  than 5 seconds ends the encounter. Deeper fog means harder monsters and better drops.
- **Ritual**: monsters killed inside the circle come back when the altar starts, and give tribute when killed again.
  Monsters dragged into the circle count. Finish every altar before spending. Deferring an item costs 15% of its price
  and it returns 10% cheaper. Leftover tribute goes towards An Audience with the King.
- Sources: https://www.poe2wiki.net/wiki/Strongbox, https://www.poe2wiki.net/wiki/Delirium, https://www.poe2wiki.net/wiki/Ritual, https://www.poe2wiki.net/wiki/Essence_(encounter),
  https://www.poe2wiki.net/wiki/Shrine, https://poe2db.tw/us/Atlas_passive_skill
