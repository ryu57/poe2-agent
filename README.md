# PoE2 agent

A Path of Exile 2 helper for [Claude Code](https://claude.com/claude-code): it analyses a build, prices items and finds upgrades.

| Path                                         | What it is                                                  |
| -------------------------------------------- | ----------------------------------------------------------- |
| [`CLAUDE.md`](CLAUDE.md)                     | Rules the agent follows                                     |
| [`MY_BUILD.example.md`](MY_BUILD.example.md) | Template for your private build notes                       |
| [`mcp/`](mcp/README.md)                      | MCP server with the game data, price and trade search tools |

## Setup

1. Install and register the MCP server: see [`mcp/README.md`](mcp/README.md).
2. Copy `MY_BUILD.example.md` to `MY_BUILD.md` and fill in your skills, supports, gear and preferences. It is gitignored, so your build stays private.
3. Open this folder in Claude Code and ask about your build.

## Credits

The MCP server is based on [sergeyklay/poe2-mcp-server](https://github.com/sergeyklay/poe2-mcp-server). MIT licensed, see [`LICENSE`](LICENSE).

This project isn't affiliated with or endorsed by Grinding Gear Games.
