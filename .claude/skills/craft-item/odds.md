# Item levels and odds

Checked on 2026-12-21, patch 1.0. Look affixes up again after a patch.

## What needs a high item level

Item level 82 can roll every tier 1. Only these need more than 80:

| Item level  | Tier 1 affixes                                                                                                                                                                                                                                                                                           |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 82          | Fire, cold and lightning resistance (41-45%), 35% movement speed, 170-179% physical damage, accuracy on bows and crossbows, 23-24 all attributes and 180-189 mana on amulets, additional bow projectile, 2 additional crossbow bolts, projectile speed on quivers, Spirit and allies' damage on sceptres |
| 81          | 24-27% chaos resistance, flat elemental damage and Elemental Damage with Attacks on weapons, physical with accuracy, the highest skill levels on martial weapons, 44-50% armour to elemental on body armour, the best single attribute on some armour and belts, flask and charm charges on belts        |
| 80 or lower | Everything else, including all life rolls, +3 amulet skills, flat physical on rings and gloves, and everything on wands and staves                                                                                                                                                                       |

Item level 75 is often enough: 36-40% resistances and 155-169% physical damage. Some crafters avoid 82 when they plan to use
an Omen of Whittling, because level 82 resistances are the last thing it removes.

## Affix weights

A weight is how often a modifier comes up compared with the others that fit the same slot. The game files only say whether
something can roll, so every weight is a **community estimate**, from poe2db.tw.

`poe2_affix_search` turns them into odds. Pass `item`, `item_level` and `min_modifier_level` (44 for Greater Transmutation and
Augmentation, 35 for Greater Regal, Exalted and Chaos, 70 and 50 for Perfect). Swords, axes, claws and flails borrow the odds of maces.
Shields other than bucklers, jewels, flasks, charms and traps have none.

High damage tiers are rare, but every resistance, attribute and life tier on a ring is as common as the others. So
minimum-level orbs matter most for damage.

**Chance that the prefix of a magic weapon is 155% or more physical:**

| Orbs                       | Item level 75 | Item level 82 |
| -------------------------- | ------------- | ------------- |
| Normal                     | 1 in 870      | 1 in 600      |
| Greater (minimum level 44) | 1 in 310      | 1 in 220      |
| Perfect (minimum level 70) | 1 in 21       | 1 in 29       |

From there, adding tier 3 or better flat physical **and** physical with accuracy in the last two prefixes takes about 1 in 290 with
Greater Exalted Orbs, or 1 in 115 with Perfect ones, both aimed at prefixes. That is why strong physical weapons are expensive.

Work out **cost per try x tries per hit** and compare it with a realistic sale price, not the cheapest listing.

## Magic items worth selling

Asking prices on 2026-12-21, so check again. A Transmutation and an Augmentation always leave one prefix and one suffix.

| Roll                                    | Odds with Greater orbs | Cheapest listing |
| --------------------------------------- | ---------------------- | ---------------- |
| Amulet: +3 Melee Skills                 | 1 in 370 to 400        | 7 divine         |
| Amulet: +3 Spell or Projectile Skills   | 1 in 370 to 400 each   | 3 divine         |
| Amulet: +3 Minion Skills                | 1 in 370 to 400        | 5 chaos          |
| Two-handed sword: 155% or more physical | 1 in 220 to 310        | 3 divine         |
| Ring: tier 1 or 2 flat physical         | 1 in 30                | 0.1 to 0.4 chaos |
| Amulet: 7-8% life, or 47-50 Spirit      | 1 in 85 to 115         | 0.1 to 0.4 chaos |

- **Amulets are the best cheap gamble**: about 1 in 95 for any +3. They need item level 75, and 75 to 78 has slightly better odds than
  81, because fewer other suffixes can roll.
- Stop as soon as the wanted side is filled. If the Transmutation adds a bad suffix to an amulet, don't Augment it.
- A rare roll isn't always valuable. Search the exact roll before making more of something.

Sources: affix data in this repo, https://poe2db.tw/us/Two_Hand_Maces
