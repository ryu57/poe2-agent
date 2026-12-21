---
name: craft-item
description: Decide whether and how to craft on a Path of Exile 2 item, and what each step costs. Use when the player asks whether to keep crafting an item, has open prefixes or suffixes, wants to replace a bad modifier, or asks what a currency, omen, essence, bone, Forgemark, catalyst, rune or soul core does and when to use it.
argument-hint: "[item and goal]"
---

# Craft on an item

Request: $ARGUMENTS

Reference files, to read as needed:

- [strategy.md](strategy.md): how to choose a step, the right order, and recipes. **Read it before planning a craft.**
- [currencies.md](currencies.md): every crafting currency, when to use it and when not to.
- [runes.md](runes.md): runes, soul cores and idols.

Tested so far on melee Strength/Dexterity armour. The steps work for other items, but check their
modifiers the same way.

## 1. Read the item

- Read the build file for the main skills, limits and budget.
- Note the base type, **item level**, and whether it's corrupted, mirrored or sanctified (most crafting
  stops there). Note any desecrated, crafted or fractured modifier.
- Count prefixes and suffixes. A rare item holds 3 of each; a rare jewel holds 2 of each. One modifier
  can give two stats, so check the count against the tiers, or have the player hold Alt in game.

## 2. Price the finished item first

Search for an item that already has the wanted modifiers (`find-upgrade`). If one costs about the same as
the next crafting step, buy it: the result is certain. Trade listings show armour and damage at 20%
quality, so compare the player's item at 20% too.

Crafting wins when the item already has strong modifiers, the next step can't damage them, and a finished
one costs clearly more. Never craft from scratch on a small budget.

## 3. List what can roll

Use `poe2_affix_search` with `item` (the base type), `item_level` and `type`. Check the download date in the
result, because a patch can change what rolls. If there was one since, pass `refresh: true`.

- Sort the families into **good**, **usable** and **useless** for this build. An item can't have two
  modifiers from the same family, so leave out the ones it already has.
- Essences aren't in the data. The common ones are in [currencies.md](currencies.md), the rest on the wiki.
- With an item, results include estimated odds. Pass `min_modifier_level` for Greater and Perfect orbs. [odds.md](odds.md) explains
  them, what needs item level 82 and which magic items sell. Always call odds estimates.

## 4. Take the cheapest safe step first

Choose it from the table in [strategy.md](strategy.md). Get live prices with
`poe2_currency_prices`, and `poe2_exchange_top` for `Ritual` (omens), `Abyss` (bones) and `Essences`.

1. **Open slot:** adding a modifier can't hurt the others. Desecrate first, because you choose one of
   three. Then use Greater Exalted Orbs. Skip prefix or suffix omens when only one side is open.
2. **Full item with a useless modifier:** Forgemark it, because the player picks which one goes, prefix or suffix.
   Bloodvials replace suffixes only. Above item level 64 a mark can cost more than the item gains, so price it first.
3. **Already has a fractured modifier:** it can't be marked. Removing a bad modifier safely then needs an expensive
   omen, so usually stop.
4. **Avoid** a plain Chaos Orb, Orb of Annulment, Perfect Essence or Alloy on an item with modifiers worth
   keeping: they remove one at random. Never use a Vaal Orb on gear the player relies on.

Do one step, then have the player report the result before planning the next.

## 5. Answer

- Start with keep crafting, stop, or buy instead.
- Give a short table: step, price, what could happen, and whether it can damage the item.
- Name the modifiers to pick, in order, and say **when to stop**.
- Update the build file with the result.
