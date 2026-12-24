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
- **Shock chance** is 25% for each 100% of the enemy's ailment threshold the hit deals, after resistance,
  then multiplied by chance modifiers such as Charged Slash's 325% more. So bigger hits and penetration shock
  more often. Shock makes the enemy take 20% increased damage for 8 seconds, and doesn't stack. [wiki]
- **Penetration** can't lower a resistance below 0, so it does nothing against monsters with 0%. Exposure
  (-30%) and curses can go below 0, but exposure is 50% weaker on unique enemies. [wiki]
- No support gives lightning penetration alone in 1.0. Elemental Penetration gives 30% to all three. [data]
- Path of Building assumes 0% elemental resistance for normal monsters, 30% for map bosses and 50% for
  pinnacle bosses. [data]
- Elemental Focus stops a skill inflicting elemental ailments. That includes shock, which Shock and Awe
  needs to build Glory. [data]

## Curses

- Curses are spells and need no wand. Below gem level 19 they don't apply to enemies above a level: Elemental
  Weakness level 14 stops at monster level 72, level 17 at 78, level 19 and up has no limit. So a curse for maps
  needs a gem of level 19 or more, which needs character level 84. [data]
- Intelligence gems need about 1.75 Intelligence per character level of the gem's requirement (wiki table up to
  level 18: 35 Intelligence). Extrapolated, level 19-20 needs roughly 150-160. Confirm in game. [wiki, estimate]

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
- A life flask that recovers over time can't be used at full life, and its effect ends when life is full.
  Overflowing life (Abundance) counts as full. Instant Recovery flasks are a reported exception, not confirmed
  in 1.0. Olroth's Resolve has no instant recovery in 1.0 (it turns Runic Ward into Guard). [wiki, forum, data]
- Blood of the Warrior can be used at full or overflowing life, unlike normal life flasks (tested 2026-12-22). It heals
  90% less, so it isn't an emergency heal. [player, data]
- Meginord's Girdle's "Rage when any Life Flask effect ends": a normal flask whose effect is cut short because life
  filled up gave no Rage in a test, while Blood of the Warrior ("Effect is not removed when Unreserved Life is
  Filled") gave it every time. Probably "removed" doesn't count as "ends". Not confirmed as intended. [player, data]
- Players have a base Stun Threshold equal to maximum life, and normally only get Light Stuns (about half a second).
  Chance follows damage taken after armour as a share of that; low chances count as 0 (under 10% or 15%: the game's own
  texts differ). Monster physical damage has 100% more chance and melee 33% more. Each Light Stun in the past 4 seconds
  gives 50% more threshold. So high armour stops small hits from stunning at all. [data, wiki, 2026-12-22]
- Only the strongest leech works at a time, for 1 second each, and it stops at full life. So one big hit
  leeches better than many small ones. [wiki]
- Leech counts the damage type after conversion. [wiki]

- **Rares that siphon mana**: the drain and lightning damage sit near the edge of the circle, and it also stops mana recovery. Move in
  close or leave the circle. Sword Slash costs no mana, so it still works. [wiki, data]
- "Every Rage also grants X" (such as 1% increased Armour) is multiplied by Rage effect, so Berserk and Bladekeeper raise
  it. It's still "increased", so it adds to other increases: at 350% increased Armour, 100% more points gives about 22%
  more armour in total. [wiki, Path of Building code, 2026-12-22]
- **Berserk** costs 0.1% of maximum life per Rage each second while Rage isn't dropping: 44 Rage is 4.4% a second. [data]

## Sword base bonuses

- **Bejewelled** (Ornate Longsword and others): one jewel socket, but **no rune sockets**. Compare its damage without runes. [wiki]
- **Purifies on Killing Blow** (Holy and Regalia Longsword): undead and demons killed explode for 10% of their maximum life as lightning.
  Nothing can consume the corpse. [wiki]
- Sources: https://www.poe2wiki.net/wiki/Ornate_Longsword, https://www.poe2wiki.net/wiki/Holy_Longsword

## Defence keywords

- **Iron Reflexes** turns flat evasion into armour, so "increased Evasion" does nothing, including the
  "Evasion while Surrounded" passives. Only flat evasion and increased armour count.
- **Surrounded** means at least 5 enemies within 3 metres. "Increased Surrounded Area of Effect" widens that circle.
- **Guard** absorbs hit damage after mitigation until used up, up to 200% of maximum life. A smaller new Guard
  extends the current one instead of replacing it. [wiki]
- **Runic Ward** is a pool after life: damage that would take life below 1 comes from Ward instead (energy
  shield in reverse). It regenerates 5% a second and pays for Kalguuran skills. Animus Exchange (4 second
  cooldown, 101 mana) turns up to 800 life into 70% as overflowing Ward. [wiki, data]
- Overflow (any stat) can go at most 50% above that stat's maximum (in-game keyword), so Ward caps at 150%. With 0 maximum, Animus Exchange shows no Ward and does
  nothing useful (tested 2026-12-22: 169 maximum went to 254). Runeforging armour adds Ward to it but lowers
  its armour and evasion. [player, vaal.tools]
- **Armour Break**: Fully Broken Armour makes enemies take 25% increased physical damage for 15 seconds. 1.0
  removed armour break from the passive tree, so it comes from supports (Armour Break II, Shattering Parry,
  Breaking Pin, Rending Apex) and some skills. Breaking is tripled against normal monsters. [wiki, data]
- Sources: https://www.poe2wiki.net/wiki/Iron_Reflexes, https://www.poe2wiki.net/wiki/Surrounded,
  https://www.poe2wiki.net/wiki/Guard, https://www.poe2wiki.net/wiki/Armour_Break

## Atlas content

- Dying in endgame areas costs 10% of the current level's experience. An active Omen of Amelioration cuts that to
  2.5% and is only used up on death, but only one combat omen triggers per map: a second death there costs the full
  10%. Pinnacle areas don't take experience or the omen. [wiki, 2026-12-22]
- All combat omens share that limit of one per map. Omen of Resurgence (full life, mana and energy shield on reaching low
  life) usually triggers before death, so it uses up the map's omen and Amelioration then does nothing. Both can
  be active at once (tested 2026-12-22); the limit is on triggering. [wiki item text, player]
- Defeating a pinnacle boss grants 3 Atlas passive points for its own mechanic tree (not Expedition). Ritual's
  pinnacle is the Bodach, not the King in the Mists. Route: offered Tribute fills the bar for An Audience with the
  King; the King drops the Head of the King, which starts the Rite of the Nameless (5 linked maps) in Caer Tarth.
  Rite maps give Ritual tree points, and their 5 effigy pieces open the Bodach. Rite Rituals can't add Tribute to the
  bar. Royal Lenience lets offered Tribute still defer items; Invigorated Sacrifices halves the Tribute penalty for
  revived monsters. [wiki]
- Atlas strategy (1.0 guides): mechanic trees have their own points, earned only from that mechanic, so the usual
  advice is to fill the main tree, then specialise one mechanic before adding a second. Tablets of a mechanic drop
  from that mechanic, so a focused setup mostly sustains its own tablets; generic Precursor Tablets drop in maps.
  Check prices before deciding what to sell: the Head of the King has sold for more than the Audience (44 against 26
  chaos on 2026-12-22). [guides, poe.ninja]
- Atlas Masters (1.0): Jado, Doryani and Hilda each have 12 passives in four rows of three; one Master is active at a
  time, with up to 4 of its unlocked passives (several from one row is allowed [player]), and switching is free. Doryani's Disengaged Safeties ("Map Areas
  are Irradiated") replaces Irradiated tablets; Stitch the Flesh adds a map revival. Guides call Doryani the default
  for mapping, Hilda for bosses and tablets, Jado for strongboxes, uniques and anomalies. [guides, Dec 2026]
- Ritual boss drops. King in the Mists: Head of the King always, Pragmatism about 6% (rates from 0.3.0, before the 1.0
  rework of that armour). Bodach (100 kills in 0.5.0): always one unique, usually a cheap one; Carved Majesty 2%,
  Periphery 5%. On 2026-12-23 the money was in the Head (41 chaos), Pragmatism (380+) and Carved Majesty (307). [wiki, poe.ninja]
- Bodach entry with five Call of the Shadows gave the player unlimited revives (2026-12-23), although the wiki says
  repeatable pinnacle keys allow only 2. That kill raised their Ritual points; whether repeat kills do too is unconfirmed. [player, wiki]
- Delirium quest: The Withered Willow, then foggy maps (1 Delirium point each, kill the map boss while the fog is up),
  fog to 100%, Simulacrum (7 waves), then the Raven Trickster, opened with Raven's Reflection. The wiki says he gives 3
  points, Maxroll says 2 each time he's killed. Repeats come from Grand Mirrors, whose fog can't cover maps that give
  Atlas points. A tradable Reflection was 88 chaos on 2026-12-23. [wiki, Maxroll, poe.ninja]
- Ritual Atlas tree nodes for Audiences: Royal Tithe (15% increased progress when offering Tribute), Prayer and
  Pledge (10% of Tribute spent also counts towards an Audience), 18 small Increased Tribute nodes (5% each), Ancient
  Enmities (25% more Tribute from Spirit-Influenced or Possessed monsters). [data, RePoE 1.0.0.5.3]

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
