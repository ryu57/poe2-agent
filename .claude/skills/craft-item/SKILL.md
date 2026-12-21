---
name: craft-item
description: Decide whether and how to craft on a Path of Exile 2 item, and what each step costs. Use when the player asks whether to keep crafting an item, has open prefixes or suffixes, wants to replace a bad modifier, or asks which orb, omen, essence, bone or Forgemark to use.
argument-hint: "[item and goal]"
---

# Craft on an item

Request: $ARGUMENTS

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
- Essences aren't in the data. Look those up on the wiki.
- The data has no real weights. Give odds as "if every family were equally likely", never as fact.

## 4. Take the cheapest safe step first

Read [currencies.md](currencies.md) for what each currency does. Get live prices with
`poe2_currency_prices`, and `poe2_exchange_top` for `Ritual` (omens), `Abyss` (bones) and `Essences`.

1. **Open slot:** adding a modifier can't hurt the others. Desecrate first, because you choose one of
   three. Then use Greater Exalted Orbs. Skip prefix or suffix omens when only one side is open.
2. **Full item with a bad suffix:** Forgemark or Bloodmark it, because the player picks the modifier.
3. **Full item with a bad prefix:** usually stop. Removing it safely needs an expensive omen.
4. **Avoid** a plain Chaos Orb, Orb of Annulment, Perfect Essence or Alloy on an item with modifiers worth
   keeping: they remove one at random. Never use a Vaal Orb on gear the player relies on.

Do one step, then have the player report the result before planning the next.

## 5. Answer

- Start with keep crafting, stop, or buy instead.
- Give a short table: step, price, what could happen, and whether it can damage the item.
- Name the modifiers to pick, in order, and say **when to stop**.
- Update the build file with the result.
