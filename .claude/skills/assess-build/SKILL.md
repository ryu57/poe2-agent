---
name: assess-build
description: Review a whole Path of Exile 2 character, covering missed bonuses, skills, passives, gear and prices. Use when the player asks what state a build is in, or wants a general review of their own or a friend's character. Use write-report to turn the result into a file to send. For one item or slot use find-upgrade instead.
---

# Assess a build

## 1. Save the build

1. Decode it with the `update-build` skill, and save the export with `--xml builds/xml/<name>.xml`.
2. Write `builds/<name>.md` from `builds/example.md`. Use a label such as `friend-witchhunter`.
3. Ask for, or mark as unknown: budget, how they play, what kills them. Don't copy these from another
   build file.

## 2. Find what's broken

```bash
node .claude/skills/assess-build/scripts/inspect-build.mjs builds/xml/<name>.xml
```

It lists missed quest bonuses, Spirit use, supports, ascendancy options, nearby passives and refunds.
Check in this order, because the first ones are free:

1. **Missed quest bonuses.** Ask the player to confirm in game. Some exports don't report them. Plan all
   Spirit, resistances and gear below as if they're collected, and say so.
2. **Spirit.** Skills that need more than the total can't all be on. Say which to keep.
3. **Resistances** below the cap, chaos resistance, and attributes against requirements. An export can
   count an active charm, such as 25% lightning from a Topaz Charm. Leave that out.
4. **Unspent points.** A point count alone can't prove any are missing, so ask them to check.
5. **Largest hit by damage type.** The smallest is the weak spot.

## 3. Review skills

- Work out the combo first: what each skill sets up or uses.
- Check every support with `poe2_gem_data` and its `supports` option. Look for supports that reduce the
  skill's main damage type, such as Brutality on a skill that converts to cold.
- Look for supports with a better tier, missing quality, under-levelled gems and skills nothing uses.

## 4. Passives

Give the next 3 points in order, with the cost of each, then refunds. Include the ascendancy.

## 5. Gear

- Rank slots by what they lack: life, resistances, then damage. Keep good items and say so.
- Choose the items **as a set**. Replacing several at once can drop a resistance below its cap, so add up
  the totals for the final set, and for each step if they can't buy everything at once.
- Use the `find-upgrade` skill for searches, prices and links. Each item needs its own link with the item
  at the top, plus the stats to look for and a wider search for when it's sold.
- Group by cost: free, cheap, then expensive. Without a budget, show all of them.

## 6. Report

To send the result to someone or keep it, use the `write-report` skill. Otherwise answer in the chat, in the
same order.
