---
paths:
  - "mcp/**"
---

# MCP server code

- Run commands from `mcp/`.
- `npm run build`, `npm test`, `npm run lint` and `npm run typecheck` before calling a change done. The
  MCP client must reconnect to pick up a new build.
- On Windows run Prettier with `--end-of-line auto`.
- The game database is `mcp/data/game.db`, built by `npm run affixes` (all datasets) or
  `npm run affixes -- <dataset>`. It is committed: commit it after a refresh only when the player wants
  the new data shared. Never edit it by hand. Each dataset (`affixes`, `gems`, `keywords`, `passives`)
  has a `schema` value: raise it when that dataset's tables or their contents change, so old copies are
  rebuilt. Every table a dataset writes must be returned by its `fill`, so `data_table` logs it.
- Every tool result that reads the game database shows `ageLines(tables)` for the tables it used.
- Keyword variants and related mechanics live in `mcp/data/keyword-relations.json`. Keep them general.
- `mcp/README.md` covers installation, architecture, data sources and adding a tool.
