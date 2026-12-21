---
paths:
  - "mcp/**"
---

# MCP server code

- Run commands from `mcp/`.
- `npm run build`, `npm test`, `npm run lint` and `npm run typecheck` before calling a change done. The
  MCP client must reconnect to pick up a new build.
- On Windows run Prettier with `--end-of-line auto`.
- The affix database is `mcp/.cache/affixes.db`, built by `npm run affixes`. Never edit or commit it. Raise
  `SCHEMA_VERSION` in `affixes.ts` when its tables or their contents change, so old copies are rebuilt.
- `mcp/README.md` covers installation, architecture, data sources and adding a tool.
