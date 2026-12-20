// Decodes the last Path of Building code the player pasted into Claude Code.
// Usage: node decode-pasted.mjs [--xml output.xml] [transcript.jsonl]
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../..");
const dist = join(root, "mcp", "dist");

if (!existsSync(dist)) {
  console.error(
    'The MCP server is not built. Run "npm install" and "npm run build" in mcp/.',
  );
  process.exit(1);
}

/** Transcripts of sessions opened in this repo or its parent folder, newest first. */
function findTranscripts() {
  const projects = join(
    process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude"),
    "projects",
  );
  return [root, dirname(root)]
    .map((dir) => join(projects, dir.replace(/[^a-zA-Z0-9]/g, "-")))
    .filter((dir) => existsSync(dir))
    .flatMap((dir) => readdirSync(dir).map((file) => join(dir, file)))
    .filter((file) => file.endsWith(".jsonl"))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
}

const load = (path) => import(pathToFileURL(join(dist, path)).href);
const { decodePobCode, parsePobXml, withResolvedPassives } =
  await load("services/api.js");
const { formatBuildMarkdown } = await load("tools/pob.js");

/** Decoded XML, or null when the text only looks like a code. */
function decode(text) {
  try {
    const xml = decodePobCode(text);
    return xml.includes("<PathOfBuilding") ? xml : null;
  } catch {
    return null;
  }
}

/** The last build in a transcript, ignoring Claude's own messages and tool output. */
function lastBuild(file) {
  for (const line of readFileSync(file, "utf8").split("\n").reverse()) {
    if (line.includes('"type":"assistant"') || line.includes('"tool_result"'))
      continue;
    const texts = line.match(/eN[\w+/=-]{2000,}/g) ?? [];
    for (const text of texts.reverse()) {
      const xml = decode(text);
      if (xml) return xml;
    }
  }
  return null;
}

const { values, positionals } = parseArgs({
  options: { xml: { type: "string" } },
  allowPositionals: true,
});
const files = positionals.length > 0 ? positionals : findTranscripts();

let xml = null;
for (const file of files) {
  xml = lastBuild(file);
  if (xml) break;
}

if (!xml) {
  console.error(
    `No pasted Path of Building code found in ${files.length} transcript(s).`,
  );
  process.exit(1);
}

if (values.xml) {
  mkdirSync(dirname(resolve(values.xml)), { recursive: true });
  writeFileSync(values.xml, xml);
}

const build = await withResolvedPassives(parsePobXml(xml, "code"));
console.log(formatBuildMarkdown(build, "pasted code"));

console.log("\n### Gem levels");
for (const { gems } of build.skills) {
  for (const gem of gems.filter((g) => !g.isSupport)) {
    console.log(`- ${gem.name}: level ${gem.level}, ${gem.quality}% quality`);
  }
}

console.log("\n### Item quality and sockets");
for (const item of build.items) {
  console.log(
    `- ${item.slot}: ${item.name ?? item.base}, ${item.quality}%, sockets: ${item.sockets ?? "none"}`,
  );
}
