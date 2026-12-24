---
name: build-ideas
description: Known Path of Exile 2 build ideas and popular passive clusters, such as warcries that empower hits, Glory buffs, Ready Stance combos and what ladder players share. Use when the player asks how to get more damage or survival, what other builds do, which skills, supports or clusters fit together, or which passives are popular. Add new ideas here as they come up.
argument-hint: "[goal or skill]"
---

# Build ideas

Request: $ARGUMENTS

## How to use this

1. Read the build file, then pick the ideas below that fit its skills, supports and preferences.
2. Check the numbers with `poe2_gem_data` at the gem's real level, and clusters with
   `poe2_passive_planner`. This file says what to look at, not what it's worth.
3. Count the full cost: a skill slot, Spirit, passives, an extra button, time spent not attacking.
4. Say whether it helps **each** main skill. Supports can cancel an idea, such as Brutality II halving
   added fire damage.

## Adding an idea

Add one when a guide, ladder build or the player shows a combination that isn't here. Tell the player in
one line. Keep the format: what it does, what it needs, when it's a bad fit, and the evidence. For ladder
evidence write counts ("5 of 7"), never player names. Correct entries after a patch instead of adding a
second version. Mechanics belong in `game-mechanics`.

## Warcries that empower hits

The warcry gives the next few attacks a bonus. It suits slow, heavy attacks, because only a small number
of attacks is empowered.

| Warcry         | Empowered attacks get                                   | Note                                    |
| -------------- | ------------------------------------------------------- | --------------------------------------- |
| Infernal Cry   | 47% of damage as extra fire (level 18); enemies explode | Melee attacks. Weak if fire is reduced  |
| Intimidate     | A shockwave on hit; also Intimidates nearby enemies     | Melee attacks                           |
| Seismic Cry    | An extra aftershock                                     | Slams only, needs a Heavy Stunned enemy |
| Ancestral Cry  | Ancestral Boost and Volcanic Eruption for its duration  | Needs Glory from igniting               |
| Fortifying Cry | Shield Wave, and Guard for you                          | Needs an armoured shield                |

- **How many attacks**: Infernal Cry, Intimidate and Seismic Cry empower one per 10 enemy Power, up to 5. A normal pack or a boss is about 15 to 20 Power, so expect 1 or 2. Weapon Mastery: Ruin adds one.
- **Is it worth the time?** A warcry takes 0.8 of every 8 seconds, about 10% of attack time. On a boss it empowers 2
  attacks, so Infernal Cry on a skill used twice a second adds little on average. Intimidate's debuff (10% increased
  damage taken, 10% reduced damage dealt) lasts the full 8 seconds, but doesn't add to other Intimidate sources, such
  as Weapon Mastery: Determination (on kill). [data, estimate, 2026-12-22]
- **More often**: an Endurance Charge skips the cooldown. Enraged Warcry II spends 15 Rage instead.
- **As a Rage source**: Raging Cry gives 4 Rage per 5 Power, a large burst at the start of a fight.
- **With Ready Stance**: warcries don't end it, so cry while holding it, then release the big hit.
- **Amplified**: Ferocious Roar can trigger a socketed warcry with 81% increased damage for its empowered
  attacks (level 18). It needs a Talisman and shapeshifts you.
- **Clusters**: Weapon Mastery: Ruin; Urgent Call (warcry speed, cooldown, life and mana on use).
- **Bad fit**: fast attacks with small hits, no free skill slot, or supports that cut the added element.
- **Evidence**: 5 of 7 ladder Master at Arms (level 92 to 96, December 2026) used a warcry: 3 Infernal
  Cry, 2 Intimidate. An Eviscerate guide pairs Ferocious Roar with Infernal Cry.

## Boosted strikes

- Ancestral Call II boosts a strike every 3 seconds: two spirits repeat it for 50% damage each.
- The boost is also a trigger for passives: **For Justice** (Intimidate), **For Battle** (Onslaught on
  kill), **For Honour** (Glory), and **Channelled Heritage** and **Guided Hand** (bigger, stronger
  boosts).
- **Bad fit**: triggered skills and skills with a usage condition such as Glory can't be boosted.
- **Evidence**: 5 of 7 ladder Master at Arms had For Justice, 4 had For Battle, 3 had For Honour.

## Glory buffs kept running

- Shock and Awe, War Banner and similar skills are used as buffs. Support them with Prolonged Duration II
  and, on Shock and Awe, Glorious Carnage.
- **Subjugation** on War Banner adds 2% Elemental Exposure per 1,000 armour, up to 50%. Strong for
  high-armour elemental builds. Costs 10 Spirit.
- **Evidence**: Shock and Awe 7 of 7, War Banner 5 of 7, Subjugation on 4 of those 5.
- **Craving Slaughter**: +15 maximum Rage if you used a Glory skill in the past 20 seconds. Far on the tree (13
  points for a Master at Arms), but an instill costs about 27 chaos (Ire, Despair, Fear). With Berserk it is worth
  about 15% more attack damage at 44 base Rage. [data, poe2db]
- **Glory sources** (1.0): Glorious Carnage (1 per kill, one skill), Weapon Mastery: Ruin (1 per kill), sword and
  mace suffix "2 Glory when you kill an enemy" (modifier level 75), Glorious Anticipation (1 every 2 seconds per
  rare or unique in Presence), For Honour (1 per Boosted Skill), Meginord's Girdle (10 a second after a life flask),
  Fury of the King talisman, Daresso's Defiance (1 when hit). Rune of Renown (gloves), Caged Mammoth and a desecrated
  helmet suffix raise generation. A 0.5 second cooldown per enemy applies. [data, wiki]
- **Meginord's Girdle with overflowing life** (Abundance): use Blood of the Warrior, which works at
  full life. With a normal life flask you must drop below full to press it. Ways to
  lose life: Lifetap on a main skill that leeches little, Atziri's Impatience (25% of life and mana per cooldown
  skill), Uhtred's Chalice (5% life a second without Runic Ward), the mana flask prefix "Removes 15% of Mana
  Recovered from Life", Berserk without Vitality II. [data]
- **Animus Exchange + Olroth's Resolve**: Animus Exchange sacrifices up to 800 life for 70% as overflowing Runic
  Ward (4 second cooldown). That drops you below full for the life flask, and Olroth's Resolve turns 50% of the Ward
  into twice as much Guard for 10 seconds when its effect ends. Uhtred's Chalice drains only without Ward, so don't
  pair them. [data]
- **More skill slots**: Unset Ring (+1, white ones cost a transmute) or the instill-only Augmented Flesh (+2:
  Contempt, Suffering, Suffering; ancient emotions don't work for instilling). [data, poe2db]
- **Lineage supports for melee** (prices 2026-12-21): Daresso's Passion (Banner needs 50% less Glory, under 1
  chaos), Rakiata's Flow (inverts elemental resistance: big against bosses, nothing against 0% monsters, bad with
  exposure; about 556 chaos), Atalui's Bloodletting (mana cost to life cost, 2% extra physical per 20 life cost up to
  40%; about 950), Rigwald's Ferocity (set 1: 30% attack speed, 15% less damage; set 2: 30% more damage, 10% less
  speed; about 957), Meginord's Pride (20% more damage but a 30 Glory requirement; poor on spammed skills). Uhtred's
  Omen and Augury give only +2 levels. [data, poe.ninja]
- **The Fallen Formation** (Lamellar Mail, about 110 chaos 2026-12-22): grants Enduring Legacy, a meta gem that keeps
  socketed banners' auras on permanently with no Glory, at 50% less aura magnitude and 41% less area, for 60 Spirit
  per banner. Several banners can be socketed. The body gives +60 Spirit, 15-20% cooldown recovery and 90-125%
  armour and evasion, but no life or resistances. [data]
- **Warcries and curses for melee** (1.0): warcries can be used while holding a Ready Stance. Intimidate and Infernal
  Cry (49% extra fire on empowered attacks) suit any melee attack; Ancestral Cry needs Glory from ignites, Seismic Cry
  needs slams, Fortifying Cry needs a shield. Curses cost 178 mana at level 20 and land after 1.5 seconds: Elemental
  Weakness -59% elemental resistances, Enfeeble 29% less damage dealt, Vulnerability ignores about 19,000 armour.
  [data]
- **Life flask synergies** (1.0): Uhtred's Rite (Lineage, about 2 chaos) gives cooldown skills 20% more damage if a
  Life Flask was used in the past 8 seconds; it works on Rain of Blades and its Falling Blades, and on Forge of the
  Molten One's eruptions (not its flares). Blood of the Warrior holds Rage and gives Rage when hit, which suits
  Craving Slaughter and Meginord's Girdle. Life Bounty (support) gives more flask charges on kill. Little else in
  1.0 keys off an active life flask. [data, poe.ninja]
- **Small Ward for Animus Exchange**: a Runeforged armour piece (or Warding Rune of Heart in body armour) gives a
  small maximum Ward. Animus Exchange then fills it to 150%. With about 250 Ward, Rain of Blades costs 59 plus 27
  per Falling Blade, so about 7 blades per buff, plus one more Animus Exchange refill during it. [player, data]
- **Runic Ward skills for melee** (1.0): Rain of Blades (blades fall on enemies hit by your projectile attacks),
  Refutation (spend all Ward to block every blockable hit for a short time), Runeforged Blades support (consume
  Fully Broken Armour for a projectile nova), Concussive Runes support (shockwave on Heavy Stun), Runic Infusion
  support (Ward cost, added physical), Detonate Living (cull explosion), Remnants of Kalguur (Ward on kill).
  Sources of Ward: Animus Exchange, Remnants of Kalguur. Unset Rings with life and two resistances cost about
  1 chaos and aren't in demand. [data, trade 2026-12-22]

## Buried Blades near you

- Rain of Steel drops 15 blades for 8 seconds, and its limit is also 15. The 4 extra blades from 20% quality are
  wasted until the limit is at least 19. The blades hit on landing, and hits from chaining
  lightning, such as Charged Slash, charge them so they zap nearby enemies too.
- Galvanising Blades II gives 20% more melee damage with 5 blades within 2 metres.
- Blade Eruption (support, for melee attacks you use yourself) has a 5% chance on hit to create a blade, at most
  one every 0.15 seconds, with a base limit of 10. Good on packs, slow on a single target. Whether it shares
  Rain of Steel's limit is untested.
- **Clusters**: Bladekeeper (2% Rage effect per blade, best with high maximum Rage), Throne of Blades (35%
  damage with 5 blades), Blade Capacitor (35% lightning damage with 5 blades). The small passives on the way
  to the first two need a blade near you.
- **Limit passives**: two small ones (+1 each) lead to Blademaster (+3), which connects to Throne of Blades. Going
  through them costs 1 point more than the direct route to Throne, and skips two 12% damage passives.
- **Gear**: only swords roll these, and only as desecrated modifiers, so one per sword. Two-handed: 86 to 99%
  damage with 5 blades near you (prefix), or 2 to 4 blade limit (suffix). The damage one is usually better.
  Jewels can't roll either.
- **Needs**: steady Glory, and fighting inside your own Presence, where the blades are.
- **Bad fit**: mapping at speed, where you leave the blades behind.
- **Evidence**: gem and passive data, December 2026. Not seen in the ladder sample.

## Ready Stance payoff

- Gladiator's Prowess sets up Ready Stance, then a skill such as Charged Slash uses its stronger
  version.
- **Defensive Stance** on the setup skill gives Guard worth 5% of life on each entry, a cheap defensive
  support.
- **Evidence**: 5 of 7 used Gladiator's Prowess, 4 of them with Defensive Stance.

## A weapon set just for utility

- Two Greentusks on a spare set to Parry and then Engage for instant Frenzy Charges. Their damage doesn't
  matter.
- **Evidence**: Greentusk on 5 of 7.

## Popular clusters: Master at Arms with swords

Counts from 7 ladder characters, level 92 to 96, December 2026. A small sample: use it for ideas, and
check the route cost for each build. It lists what one melee build was missing, so common passives that
build already had, such as basic sword nodes, aren't here.

| Passive                   | Count | Gives                                                      |
| ------------------------- | ----- | ---------------------------------------------------------- |
| Formative Years           | 7     | Ascendancy choice; 6 took Pit Fighter                      |
| Defensive Styles          | 7     | Ascendancy choice; 4 took Abundance, 2 Restraint           |
| Traditions of Combat      | 6     | Ascendancy choice, mostly Karui Artefacts for life         |
| Extra jewel sockets       | 6     | Often the best single point                                |
| Blade Catcher             | 5     | 200% of armour against critical hits                       |
| Mass Hysteria             | 4     | Attack speed                                               |
| Singular Purpose          | 4     | 40% two-handed damage, 5% less attack speed                |
| Gem Enthusiast            | 4     | Life, mana or movement speed for 10 supports of one colour |
| Weapon Mastery: Ruin      | 4     | Splash, Glory on kill, one more empowered attack           |
| Crushing Verdict          | 3     | 50% attack damage, 5% less attack speed                    |
| Devastation               | 3     | Attack area                                                |
| Shockproof, Polished Iron | 3     | Armour against lightning; armour and stun threshold        |

- **Heart of the Well** (3) and **Prism of Belief** (3) were the common unique jewels. Prism of Belief
  raises one skill's level, so look for the main skill.
- The ladder characters had 10,000 to 34,000 armour, apart from one evasion build at 932.

## Charms

- Charms are only normal, magic or unique, so one prefix and one suffix at most. They fire by themselves. [wiki]
- 15 ladder Duelists (level 87 to 100, December 2026): 13 used a Thawing Charm, 9 Stone, 8 Silver, none Grounding. Most magic
  ones had middling rolls. Common uniques: For Utopia (200% of Armour, 5 players), The Fall of the Axe (Onslaught, 3).
- The same 15 also used Dousing (3), Golden (3), Staunching (2), Antidote (2), Topaz (2) and Amethyst (1).
- **Bleeding ignores armour**: 30% of the hit's physical damage before mitigation, per second for 5 seconds, doubled while
  moving. So a Staunching Charm suits armour builds. Ignite is 20% of fire damage and is cut by fire resistance. [data]
- Good prefixes: Guard (up to 500), Duration, Life. Good suffixes: 0.25 charges a second (works on bosses), chance to gain
  a charge on kill (mapping), reduced charges per use. [data, 2026-12-22]
- Pick charms by what actually happens to the player: ask first. A Stone Charm does nothing for someone never stunned.
- Charges, out of 40: Thawing uses 40 (3 seconds), Staunching 30 (3 seconds), Silver, Ruby and Topaz 20 (3, 4 and 4 seconds). At 0.25 charges
  a second, Thawing needs 160 seconds to refill, so charges on kill suit mapping better. [wiki, 2026-12-22]
- Cheap uniques for melee: Ngamahu's Chosen (Ruby, up to maximum Rage on a fire hit) and Valako's Roar (Topaz, a Frenzy Charge
  on a lightning hit). Untested. More Rage also raises Berserk's life drain. [data, 2026-12-22]
- For Utopia starts after the hit that stuns, so it protects from the following hits, not the first. [wiki]
