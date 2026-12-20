// List the modifiers an item can roll, from the game data published by RePoE.
// Usage: node list-mods.mjs "<base type>" <item level> [prefix|suffix]
const [, , baseName, levelText, only] = process.argv;
const itemLevel = Number(levelText);
if (
  !baseName ||
  !Number.isInteger(itemLevel) ||
  (only && !["prefix", "suffix"].includes(only))
) {
  console.error(
    'Usage: node list-mods.mjs "<base type>" <item level> [prefix|suffix]',
  );
  process.exit(1);
}

const DATA = "https://repoe-fork.github.io/poe2";
async function load(file) {
  const response = await fetch(`${DATA}/${file}.min.json`, {
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
  return response.json();
}

const [bases, mods] = await Promise.all([load("base_items"), load("mods")]);
const base = Object.values(bases).find(
  (b) => b.name.toLowerCase() === baseName.toLowerCase(),
);
if (!base) {
  console.error(
    `No base type named "${baseName}". Use the base type, not the item's own name.`,
  );
  process.exit(1);
}

// Jewels use the "misc" domain, so follow the base. "conquerors" holds the Bloodmark results.
const pools = [
  [base.domain ?? "item", "Normal"],
  ["desecrated", "Desecrated only"],
  ["conquerors", "Bloodmark only"],
];
// Text looks like "[Resistances|Fire Resistance]": keep what the player sees.
const clean = (text) =>
  text.replace(/\[(?:[^\]|]*\|)?([^\]]*)\]/g, "$1").replace(/\n/g, " / ");

console.log(
  `${base.name}, item level ${itemLevel}. Tags: ${base.tags.join(", ")}`,
);
for (const [domain, label] of pools) {
  for (const type of only ? [only] : ["prefix", "suffix"]) {
    const families = new Map();
    for (const mod of Object.values(mods)) {
      if (mod.domain !== domain || mod.generation_type !== type) continue;
      if (mod.required_level > itemLevel) continue;
      // The first matching tag decides; weight 0 means the modifier cannot roll.
      const spawn = mod.spawn_weights.find((s) => base.tags.includes(s.tag));
      if (!spawn?.weight) continue;
      const family = mod.groups.filter(Boolean).join("+") || "Unnamed";
      if (!families.has(family)) families.set(family, []);
      families
        .get(family)
        .push([mod.required_level, clean(mod.text ?? mod.name)]);
    }
    if (families.size === 0) continue;
    console.log(`\n${label} ${type}: ${families.size} families`);
    for (const [family, tiers] of families) {
      tiers.sort((a, b) => a[0] - b[0]);
      const [level, text] = tiers.at(-1);
      console.log(
        `- ${family} (${tiers.length} tiers): ${text} [modifier level ${level}]`,
      );
    }
  }
}
