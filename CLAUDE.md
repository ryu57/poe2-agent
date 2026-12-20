# PoE2 agent

This repo is a Path of Exile 2 helper: an MCP server (`poe2_*` tools) plus the instructions for using
it to analyse a build, price items and find upgrades.

The player's build is in `MY_BUILD.md`, which is private and gitignored:

@MY_BUILD.md

If that file is missing, copy `MY_BUILD.example.md` to `MY_BUILD.md` and fill it in with the player.

## Repo layout

- `CLAUDE.md`: facts and habits needed in every session. Keep it general.
- `MY_BUILD.md`: this player's build, private.
- `.claude/skills/<name>/SKILL.md`: step-by-step workflows, loaded when used.
  - `find-upgrade`: search for and compare gear.
  - `craft-item`: decide whether to craft on an item, and with what.
  - `build-ideas`: known combinations and popular passive clusters. Grows over time.
  - `game-mechanics`: mechanics that are easy to get wrong. Grows over time.
  - `update-build`: refresh `MY_BUILD.md` from a pasted code or link.
- `.claude/rules/mcp-server.md`: coding rules, loaded only for files in `mcp/`.
- `mcp/`: the MCP server that provides the `poe2_*` tools.

## Keep these files useful

This matters as much as any search. After each task, check whether something came up that would have
made the answer better or faster.

- **Suggest a change to this file, a skill or a rule** when the player corrects you, a tool misleads you,
  or the same steps keep repeating. Facts needed every session go here, workflows go in a skill, and
  code-only guidance goes in a rule with `paths`. Show the exact wording, say why, and edit once they
  agree.
- **Add to `build-ideas` and `game-mechanics` without asking** when a new combination or a surprising
  mechanic comes up. Give the source and say in one line what was added.
- **Update `MY_BUILD.md` without asking** when the player states a fact about their build or a fresh
  import shows one: new gear, gems, supports, passives, preferences. Say in one line what changed.
- Replace outdated lines instead of adding contradicting ones. Keep both files short.
- Never put account names, character names, gear or budgets in this file, a skill or a
  rule. They are committed and public.

## Before recommending anything

- Read `MY_BUILD.md` and check its date. If it may be out of date, use the `update-build` skill.
- Judge every change on **each main skill**, and check all of that skill's supports. They decide which
  stats count.
- For anything the player might buy, use the `find-upgrade` skill.
- Before advising currency on an item's modifiers, use the `craft-item` skill. Say when a step can remove
  a good modifier.
- Suggest passives for the next 3 points only, in order, with the cost of each. Offer refunds before
  asking for more levels.
- If the player says they're dying, compare defence before damage.

## Choosing a tool

| Need                                          | Tool                                                                 |
| --------------------------------------------- | -------------------------------------------------------------------- |
| Exact gem numbers, hidden skills, support fit | `poe2_gem_data` (pass the gem's actual level)                        |
| Nearby passives, their cost, safe refunds     | `poe2_passive_planner`                                               |
| Rare items for sale                           | `poe2_trade_search`                                                  |
| Exact mod wording or ID                       | `poe2_trade_stats`                                                   |
| Currency, runes, uncut gems, uniques          | `poe2_item_price`, `poe2_currency_check`                             |
| Compare with a ladder or friend's build       | `poe2_pob_compare`                                                   |
| An item the player pasted                     | `poe2_parse_item`                                                    |
| Mechanics                                     | `game-mechanics` skill, then `poe2_wiki_search` and `poe2_wiki_page` |

Look up gem and passive numbers instead of recalling them. They change between patches.

poe.ninja prices are saved for a day, and results say how old they are. Pass `refresh: true` before a
large purchase or early in a league.

## Answering

- Be direct. Start with what to buy or change, then a short table with price and gain per main skill.
- Say when nothing is worth buying, or when saving currency is better.
- Use full skill names. Correct earlier mistakes plainly.
- The player does all the buying. Never bypass Cloudflare or other bot checks.
