---
name: update-build
description: Refresh a saved build file from a character's current Path of Exile 2 build. Use when the player pastes a Path of Building code or build link, says they changed gear, gems or passives, or when the build file looks out of date.
argument-hint: "[Path of Building code or link]"
---

# Update the build file

## 1. Get the build

- **A pasted code** (long text starting with `eN`): never retype it, because long codes get corrupted.
  From the repo root, run the script below. It finds the last code the player pasted in this
  conversation and decodes it.

  ```bash
  node .claude/skills/update-build/scripts/decode-pasted.mjs --xml builds/xml/<name>.xml
  ```

  `--xml` also saves the build there, which the `assess-build` script needs.

- **A pobb.in or poe.ninja link**: use `poe2_pob_decode`.
- **Nothing given**: use `poe2_character` with the names in the build file. Its copy is cached and can be
  hours old even after the player presses update. Check the age it reports; polling doesn't refresh it.
  If it's old, ask for a pasted code.

Check the class, level and gear match the character you're about to update. A friend's build goes in its
own file, `builds/<name>.md`, never in `builds/my-build.md`.

## 2. Compare with the build file

Look for changes in level, gems, gem levels, **supports**, gear, quality, sockets, passives, attributes,
resistances and Spirit.

## 3. Update the file

- Replace outdated lines and update the date, level and stat limits.
- Remove finished items from the to-do list.
- Keep what only the player can tell you: how they use skills, what weapon sets are for, preferences and
  budget. A build export doesn't show these.
- If the file is missing, copy `builds/example.md` and ask about those parts.

## 4. Report

List what changed in a few lines. Point out anything broken: a resistance below its cap, an attribute
requirement no longer met, or unspent passive points.
