# PoE2 agent

This repo is a Path of Exile 2 helper: an MCP server (`poe2_*` tools) plus the instructions for using
it to analyse a build, price items and find upgrades.

Builds are in `builds/`, one private, gitignored file per character. The player's main character:

@builds/my-build.md

If that file is missing, copy `builds/example.md` to it and fill it in with the player.

**The build file** means `builds/my-build.md`, unless the question is about another character, such as a
friend's. Then read that character's file and ignore the main character's stats, budget and preferences.

## Repo layout

- `CLAUDE.md`: facts and habits needed in every session. Keep it general.
- `builds/`: one file per character, private. `builds/xml/` keeps the Path of Building export of each.
- `reports/`: reports made for the player or a friend, private.
- `.claude/skills/<name>/SKILL.md`: step-by-step workflows, loaded when used.
  - `find-upgrade`: search for and compare gear.
  - `craft-item`: decide whether to craft on an item, and with what.
  - `build-ideas`: known combinations and popular passive clusters. Grows over time.
  - `game-mechanics`: mechanics that are easy to get wrong. Grows over time.
  - `assess-build`: review a whole character.
  - `write-report`: turn a review into an HTML report to send, with prices and links.
  - `update-build`: refresh the build file from a pasted code or link.
  - `review-repo`: review the repo's quality: architecture, redundancy, unsupported facts, data drift.
- `.claude/rules/mcp-server.md`: coding rules, loaded only for files in `mcp/`.
- `.claude/rules/long-data-tasks.md`: what to say before a long data task.
- `.claude/rules/repo-quality.md`: the quality standard `review-repo` checks. Edit it freely.
- `mcp/data/game.db`: saved game data (modifiers, uniques, gems, keywords, passives), committed.
- `mcp/`: the MCP server that provides the `poe2_*` tools.

## Keep these files useful

This matters as much as any search. After each task, check whether something came up that would have
made the answer better or faster.

- **Suggest a change to this file, a skill or a rule** when the player corrects you, a tool misleads you,
  or the same steps keep repeating. Facts needed every session go here, workflows go in a skill, and
  code-only guidance goes in a rule with `paths`. Show the exact wording, say why, and edit once they
  agree.
- **Add to `build-ideas`, `game-mechanics` and `craft-item` without asking** when a new combination, a surprising
  mechanic or a useful crafting fact comes up. Give the source and say in one line what was added.
- **Add to `mcp/data/keyword-relations.json` without asking** when a search missed something because of
  wording (a variant such as "used a Life Flask Recently") or because two mechanics turned out to work
  together (Overflow and Runic Ward). Run its tests, and say in one line what was added.
- **Update the build file without asking** when the player states a fact about a build or a fresh
  import shows one: new gear, gems, supports, passives, preferences. Say in one line what changed.
- Replace outdated lines instead of adding contradicting ones. Keep both files short.
- Never put account names, character names, gear or budgets in this file, a skill or a
  rule. They are committed and public.

## Before recommending anything

- Read the build file and check its date. If it may be out of date, use the `update-build` skill.
- Judge every change on **each main skill**, and check all of that skill's supports. They decide which
  stats count.
- For anything the player might buy, use the `find-upgrade` skill.
- Before advising currency on an item's modifiers, use the `craft-item` skill. Say when a step can remove
  a good modifier.
- Suggest passives for the next 3 points only, in order, with the cost of each. Offer refunds before
  asking for more levels.
- If the player says they're dying, compare defence before damage.

## Choosing a tool

| Need                                                  | Tool                                                                 |
| ----------------------------------------------------- | -------------------------------------------------------------------- |
| Exact gem numbers, hidden skills, support fit         | `poe2_gem_data` (pass the gem's actual level)                        |
| Nearby passives, their cost, safe refunds             | `poe2_passive_planner`                                               |
| Rare items for sale                                   | `poe2_trade_search`                                                  |
| Exact mod wording or ID                               | `poe2_trade_stats`                                                   |
| Which items can roll a mod, and what an item can roll | `poe2_affix_search`                                                  |
| What a unique does, or which uniques have a mod       | `poe2_affix_search` (`item` or `source: unique`)                     |
| What a keyword means, and what works with it          | `poe2_keyword` (modifiers, runes, uniques, gems and passives)        |
| Gems by text or tag, Lineage and unique-only ones     | `poe2_gem_search`                                                    |
| Passives anywhere on the tree or Atlas trees          | `poe2_passive_search` (`tree: atlas` for Atlas and mechanic trees)   |
| How old the saved game data is, or refreshing it      | `poe2_data_status`                                                   |
| Currency, runes, uncut gems, uniques                  | `poe2_item_price`, `poe2_currency_check`                             |
| Compare with a ladder or friend's build               | `poe2_pob_compare`                                                   |
| An item the player pasted                             | `poe2_parse_item`                                                    |
| Mechanics                                             | `game-mechanics` skill, then `poe2_wiki_search` and `poe2_wiki_page` |

Look up gem and passive numbers instead of recalling them. They change between patches.

poe.ninja prices are saved for a day, and results say how old they are. Pass `refresh: true` before a
large purchase or early in a league.

### Game data can change

A patch can add, remove or change modifiers, gems, keywords and passives. The tools above read a saved copy,
and every result shows each table's download date and game version, with a warning when it is older than
two weeks or than the newest game version. Uniques and passives come from Path of Building, which can lag
behind a patch, so check its date too. `poe2_data_status` lists every table.

- Check those dates before relying on game data. After a patch, or when a table is two weeks old, pass
  `refresh: true` or refresh it with `poe2_data_status`.
- Before an expensive or irreversible craft, confirm the modifier on the trade site or wiki too, and tell the
  player the date of the data.
- Don't advise holding an item for a future craft as if its modifiers will stay the same. Items that already
  exist may keep old values that can't roll any more.
- Skills and build files are notes from their date. Look up affixes, gems and passives again before relying
  on them.

## Answering

- Be direct. Start with what to buy or change, then a short table with price and gain per main skill.
- Say when nothing is worth buying, or when saving currency is better.
- Use full skill names. Correct earlier mistakes plainly.
- The player does all the buying. Never bypass Cloudflare or other bot checks.
