# Repo quality

The standard the `review-repo` skill checks against. **Edit this list freely, without asking**, when a
review, a bug or a wrong answer shows something worth checking every time. Say in one line what was added,
and remove items that no longer apply.

## Architecture and code

- Each fact or behaviour lives in one place. A tool, a service and a skill don't repeat the same logic or
  the same game numbers.
- Tools stay thin: fetching and parsing in `mcp/src/services/`, wording of results in `mcp/src/tools/`.
- No dead code, unused exports, stale scripts or tools that `CLAUDE.md` doesn't mention.
- Tests cover parsing of live data with saved fixtures, not live calls.
- Build, lint, typecheck, Prettier and tests pass.

## Data drift

- Every saved dataset has an entry in the update log, and every result shows its age.
- Live sources (poe.ninja, the trade site, Path of Building on GitHub, RePoE, the wiki) can change shape.
  Parsers fail loudly on missing fields instead of returning empty or zero values.
- Hard-coded game values in code (league name, tree version, currency names, stat IDs) are either read
  from data or listed in one place with a date.

## Instructions and knowledge

- Skills and `CLAUDE.md` don't contradict each other, the tools, or each other's facts. Outdated lines are
  replaced, not added to.
- Every game fact in a skill has a source tag (`[data]`, `[wiki]`, `[player]`, ...) and, where it can
  change with a patch, a date. Facts with no source, or that a tool now contradicts, are hallucination
  risks: check them or remove them.
- Tool names, options and file paths mentioned in skills and rules exist.
- Committed files contain no account names, character names, gear or budgets.
