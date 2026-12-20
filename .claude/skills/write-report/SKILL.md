---
name: write-report
description: Write a shareable HTML report about a Path of Exile 2 build, with fixes, gear, prices and links. Use when the player wants a report, a write-up or something to send to a friend, or wants an earlier report updated. The assess-build skill does the analysis first.
---

# Write a build report

Analyse the build with the `assess-build` skill first. Copy `template.html` from this folder to
`reports/<name>.html`, and fill it in. Keep its styles, and remove sections that don't apply.

## The main rule: missed bonuses first

1. **Open with permanent bonuses the character is missing**: quest rewards, then unspent passive and
   ascendancy points. They're free, and they change what gear is needed. For each, give where to get it,
   the bonus, why it matters and a wiki link.
2. **Plan everything after that as if they're collected**: Spirit, resistances, life and gear. Don't
   spend gear stats on a gap that a free bonus fills.
3. **Say so at the top of the gear section**, and show what each total is without the bonuses, such as
   "75% (70% without the Blackjaw bonus)".
4. Exports can be wrong, so ask the reader to check in game. If a bonus turns out to be collected already,
   its effect is already in their current stats: don't count it twice.
5. Unspent points are only a guess from a point count. Don't include them in the gear totals.

If nothing is missing, say so in one line and start with the next section.

## Order

1. Short version: what's wrong, then the steps in order with the cost of each
2. Missed bonuses, then other free fixes
3. Skills and supports
4. Passives: the next 3 points, then refunds
5. Gear to buy, as a set
6. Later upgrades, and what not to buy
7. What to keep
8. What couldn't be checked

## Gear section

- Start with a table of life, resistances and defences: now, and with the whole set.
- Add up the set in a script, not by hand. Leave out bonuses that aren't always on, such as charms.
- Each item gets its price, its important mods, what it replaces, its own link and the minimum stats to
  look for if it's sold. Follow the link rules in the `find-upgrade` skill.
- Check that swapping any one item for the next result still keeps every resistance capped.
- Do the searches last, and confirm each item is still listed. Cheap ones can sell within the hour.
- **Search budget: about 25 searches per report.** About 30 fit in 5 minutes, and going over costs a
  lockout of 10 to 30 minutes.
  1. One wide search per slot (`limit: 10`) to find candidates.
  2. Choose the set in a script from those results.
  3. Set each slot's link minimums from the stats the set needs, so any result in the link keeps the
     resistances capped. Then run one link search per slot. That search also confirms the item is still listed.
  - Never run the same slot twice because a minimum was guessed. Work it out from the first results.
- Run many searches from one script, through one MCP server process, one call at a time. Searches
  saved in the last 5 minutes are free. The server shares its count with other processes through
  `mcp/.cache/trade-limits.json`, so it waits instead of tripping a lockout.

## Writing

- The reader hasn't seen this conversation and may not know the tools. Use plain language and explain why
  each change matters.
- Mark estimates as estimates, and date the prices.
- Don't claim to know how they play or what kills them unless they said so.
- Leave out account names and anything about another player's build.

## Before sending

1. No `{{` is left in the file, and every link works.
2. The numbers agree between the short version, the tables and the item cards.
3. Take a screenshot of the page and look at it. It has to work without scripts or outside files.
4. Send the file, and tell the player what to confirm with the reader.
