---
name: update-build
description: Refresh MY_BUILD.md from the player's current Path of Exile 2 build. Use when the player pastes a Path of Building code or build link, says they changed gear, gems or passives, or when MY_BUILD.md looks out of date.
argument-hint: "[Path of Building code or link]"
---

# Update the build file

## 1. Get the build

- **A pasted code** (long text starting with `eN`): never retype it, because long codes get corrupted.
  From the repo root, run the script below. It finds the last code the player pasted in this
  conversation and decodes it.

  ```bash
  node .claude/skills/update-build/scripts/decode-pasted.mjs
  ```

- **A pobb.in or poe.ninja link**: use `poe2_pob_decode`.
- **Nothing given**: use `poe2_character` with the names in `MY_BUILD.md`. Its copy is cached and can be
  hours old even after the player presses update. Check the age it reports; polling doesn't refresh it.
  If it's old, ask for a pasted code.

Check the class, level and gear look like this player's. They sometimes paste a friend's build: never
write that to `MY_BUILD.md`.

## 2. Compare with `MY_BUILD.md`

Look for changes in level, gems, gem levels, **supports**, gear, quality, sockets, passives, attributes,
resistances and Spirit.

## 3. Update the file

- Replace outdated lines and update the date, level and stat limits.
- Remove finished items from the to-do list.
- Keep what only the player can tell you: how they use skills, what weapon sets are for, preferences and
  budget. A build export doesn't show these.
- If `MY_BUILD.md` is missing, copy `MY_BUILD.example.md` and ask about those parts.

## 4. Report

List what changed in a few lines. Point out anything broken: a resistance below its cap, an attribute
requirement no longer met, or unspent passive points.
