// Lists what a build review needs but the normal decode leaves out: missed quest bonuses, Spirit use,
// socketed supports, ascendancy options, nearby passives and refunds.
// Usage: node inspect-build.mjs <build.xml> [furthest passive, default 4]
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const dist = join(root, "mcp", "dist", "services");
const [file, range = "4"] = process.argv.slice(2);

if (!file || !existsSync(file)) {
  console.error("Usage: node inspect-build.mjs <build.xml> [furthest passive]");
  process.exit(1);
}
if (!existsSync(dist)) {
  console.error(
    'The MCP server is not built. Run "npm install" and "npm run build" in mcp/.',
  );
  process.exit(1);
}

const load = (name) => import(pathToFileURL(join(dist, name)).href);
const { parsePobXml, getPassiveTree } = await load("api.js");
const { findReachable, findRefunds } = await load("planner.js");

const xml = readFileSync(file, "utf8");
const build = parsePobXml(xml, "code");
const nodes = await getPassiveTree(build.tree.version);
const { className, ascendancy, level } = build.metadata;
const classes = [className, ascendancy];
const taken = new Set(build.tree.allocatedNodes);

console.log("### Quest bonuses the character doesn't have");
const missing = [
  ...xml.matchAll(/<Input boolean="false" name="quest([^"]+)"/g),
];
for (const [, quest] of missing) {
  console.log(`- ${quest.replaceAll("&apos;", "'")}`);
}
if (missing.length === 0) console.log("- None reported");

const { Spirit, SpiritUnreserved } = build.stats;
console.log(
  `\n### Spirit\n- ${Spirit} total, ${SpiritUnreserved} free if everything is on`,
);

console.log("\n### Skills");
for (const { gems } of build.skills) {
  const [skill, ...supports] = gems;
  if (!skill?.name) continue;
  const names = supports.map((gem) => gem.name).join(", ") || "no supports";
  console.log(
    `- ${skill.name} ${skill.level}, ${skill.quality}% quality: ${names}`,
  );
}

const points = { passives: 0, ascendancy: 0 };
for (const id of taken) {
  const node = nodes.get(id);
  if (!node || node.isClassStart || node.name === ascendancy) continue;
  points[node.ascendancy ? "ascendancy" : "passives"] += 1;
}
console.log(
  `\n### Points\n- ${points.passives} passives at level ${level}, ${points.ascendancy} ascendancy (8 points at most; some are free choices)`,
);

console.log(`\n### ${ascendancy} (* taken)`);
for (const [id, node] of nodes) {
  if (node.ascendancy !== ascendancy || node.name === ascendancy) continue;
  const choices = node.options.map((option) => option.name).join(" / ");
  const text = [...node.stats, choices].filter(Boolean).join("; ");
  console.log(`- ${taken.has(id) ? "* " : ""}${node.name}: ${text}`);
}

console.log(`\n### Passives within ${range} points`);
const reachable = findReachable(
  build.tree,
  nodes,
  classes,
  [""],
  Number(range),
);
for (const { cost, name, totals } of reachable.sort(
  (a, b) => a.cost - b.cost,
)) {
  console.log(`- ${cost}: ${name}: ${totals.join("; ")}`);
}

console.log("\n### Refunds that lose nothing else");
for (const { name, stats, alsoLost } of findRefunds(
  build.tree,
  nodes,
  classes,
)) {
  if (alsoLost.length === 0) console.log(`- ${name}: ${stats.join("; ")}`);
}
