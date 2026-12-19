---
paths:
  - "mcp/**"
---

# MCP server code

- Run commands from `mcp/`.
- `npm run build`, `npm test`, `npm run lint` and `npm run typecheck` before calling a change done. The
  MCP client must reconnect to pick up a new build.
- On Windows run Prettier with `--end-of-line auto`.
- `mcp/README.md` covers installation, architecture, data sources and adding a tool.
