---
name: review-repo
description: Review the quality of this repo as a whole, covering the MCP server's architecture, redundant code or instructions, unsupported or outdated game facts in skills (hallucination risks), and drift between saved data and live sources. Use when the player asks for a repo review, a quality check, a cleanup, or whether the tools and skills can still be trusted, and after a patch or a large change.
---

# Review the repo

The standard is `.claude/rules/repo-quality.md`. This skill is how to check it. A full review takes many
steps: follow `.claude/rules/long-data-tasks.md` first.

## 1. Baseline

From `mcp/`: `npm run build`, `npm run lint`, `npm run typecheck`, `npx prettier . --check --end-of-line auto`
and `npm test`. Note every failure. Note `git status`, so the review doesn't mix with unfinished work.

## 2. Architecture and redundancy

Split this across subagents when the player agrees, one area each: `mcp/src/services`, `mcp/src/tools`,
the skills and rules.

- Map each tool to its services and data sources. Look for the same logic or numbers in two places, tools
  that overlap, and code nothing calls.
- Compare the tool table and repo layout in `CLAUDE.md` with the tools that `mcp/src/index.ts` registers.

## 3. Data drift

- Run `npm run affixes -- status`, or `poe2_data_status`. List tables older than two weeks or older than the
  current game version.
- For each live source, make one real call through its tool and compare the result's shape with the test
  fixtures. A field that's missing, renamed or always empty is drift.
- Search the code for hard-coded league names, versions and IDs.

## 4. Hallucination risks in skills

- List game facts in `.claude/skills/` and `CLAUDE.md` with no source tag, or with a date before the last
  patch.
- Check a sample against the tools: `poe2_gem_data`, `poe2_affix_search`, `poe2_keyword`, `poe2_wiki_page`.
  Check every fact that decides money or an irreversible craft.
- Find facts that contradict each other or a tool result.

## 5. Report

- Start with what's broken, then risks, then cleanups. For each: file and line, what's wrong, why it matters,
  and the fix.
- Fix only what the player approves. Small, certain fixes to skills (a wrong fact, a dead reference) can be
  made directly and listed.
- Add anything new worth checking every time to `.claude/rules/repo-quality.md`.
