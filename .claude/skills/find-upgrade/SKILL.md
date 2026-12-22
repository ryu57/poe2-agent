---
name: find-upgrade
description: Find and compare Path of Exile 2 gear upgrades for the player's build within a budget. Use when the player asks what to buy or upgrade, whether an item is better, how to spend currency, or pastes an item or trade listing to compare.
argument-hint: "[slot or item] [budget]"
---

# Find an upgrade

Request: $ARGUMENTS

## 1. Check the build

Read the build file. If its date is old or the player mentions new gear, gems or levels, run the
`update-build` skill first. Note the main skills, every support on them, the stat limits and the
player's preferences.

## 2. Price the cheap fixes

Quality, rune sockets, runes, gem levels and supports often beat a new item. Compare any purchase with
the current item in its **finished** state, not only as it is now.

## 3. Search

- Set `max_level` to the character's level and `max_price_chaos` to the budget. Check the divine rate
  first with `poe2_currency_check`.
- The trade site allows about 30 searches per 5 minutes, counted across every process on this machine.
  Going over costs a 10 to 30 minute lockout. Plan a few good ones: the ideal item, a cheaper version,
  and the base or mod the player prefers. Use `limit: 10`, because more listings cost no extra search.
- If a search says "Try again in N seconds", wait that long. Never retry sooner.
- Check each listing's price yourself, because the site's budget filter lets some over-budget items
  through.
- Check body armour and amulet prices before spending most of the budget on a weapon.
- The cheapest high-damage crossbows are Trarthan Cannons. They **can't load or fire bolts**, only
  grenades. Search by `base_type` for any other crossbow build.
- If a search finds nothing, check the wording with `poe2_trade_stats` before saying the item doesn't
  exist. "Allocates X" on amulets is an enchant: `enchant.stat_2954116742|<passive id>`.
- "to Level of all Attack Skills" and "to Level of all Melee Skills" are different mods.

## 4. Check it can be equipped

Level, Strength, Dexterity and Intelligence, including stats lost from the item being replaced. Then
resistance caps, Spirit and any minimums listed in the build file.

## 5. Compare on every main skill

Weapons:

- Listed DPS assumes **20% quality** and already includes runes. Runes are cheap, so compare items as if
  both had them.
- Use the average hit: DPS divided by attacks per second, including attack speed on the item. Don't rank
  by total DPS, because it counts elements the build can't use.
- Mods on a weapon only work while its weapon set is active.

Damage:

- **Conversion**: flat physical follows the skill's conversion. Flat elemental damage does not convert to
  another element.
- **Lightning Attunement** gives 50% less cold and fire, so that damage is halved, not removed.
- **Brutality** halves elemental damage but adds physical damage based on all damage.
- **Elemental Damage with Attacks** boosts both weapons. Flat damage only adds to its own weapon.
- **Leech** counts only the damage type it names, after conversion.
- Some skill parts can't shock. Check each part in `poe2_gem_data` before relying on shocks.
- List conditional bonuses (surrounded, on shock, on kill) apart from the steady gain.

## 6. Answer

- Start with what to buy, then a short table: item, price and gain for each main skill.
- Say when the cheap fix wins, or when saving is better.
- Hand-made numbers are estimates. Say so, and say what they leave out.

### Links

Every item you recommend gets its own link, in this format:

```
**[Item name, Base type](URL)**: price, listed YYYY-MM-DD
If it's sold, look for: minimum stats
```

- A trade link opens a search, not one item. Run a separate search for each item, with minimums just
  below its important mods, until it is the first or second result. A search that finds dozens of items
  is not that item's link.
- Set those minimums from what the build needs, so the next results also fit if the item sells.
- Copy the URL from the tool result exactly. Never retype or shorten it.
- In tables, link the item's name the same way. A wide search for comparison goes on its own line, labelled
  "Wider search".
- In reports, have a script write the links to the page, and check that each one decodes.

When the player decides or buys something, update the build file.
