#!/usr/bin/env node
// Builds the hosted connector (docs/specs/core/hosted-connector.md R7): the public catalog and the skills that pass the
// filter of the site's .zip files (scripts/zip-skills.mjs), at the analyzed commit, into workers/connector/dist.
// It publishes nothing. Usage: npm run connector:build [-- --no-skills]
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "./is-main.mjs";
import { zipSkills } from "./zip-skills.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = join(ROOT, "workers", "connector", "dist");
/** Cloudflare refuses an asset above 25 MiB; a skill is far below it. */
const MAX_ASSET = 25 * 1024 * 1024;

/** `name` and `description` of a SKILL.md header, each on one line. */
export function skillHeader(text) {
  const lines = (/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "").split(/\r?\n/);
  const field = (key) => {
    const at = lines.findIndex((l) => l.startsWith(`${key}:`));
    if (at < 0) return "";
    const first = lines[at].slice(key.length + 1).trim();
    // A folded or literal block, or a value that goes on in the indented lines.
    const parts = /^[>|][+-]?\d?$/.test(first) ? [] : [first];
    for (let i = at + 1; i < lines.length && (/^\s/.test(lines[i]) || lines[i] === ""); i++) parts.push(lines[i].trim());
    const value = parts.filter(Boolean).join(" ");
    const quoted = /^(["'])(.*)\1$/.exec(value);
    if (!quoted) return value;
    return quoted[1] === '"' ? quoted[2].replace(/\\(["\\])/g, "$1") : quoted[2].replaceAll("''", "'");
  };
  return { name: field("name"), summary: field("description") };
}

/** One skill of the list and the text of its files, from what the .zip step kept. The names come as `<skill>/<path>`. */
export function skillEntry(item, skill, files) {
  const texts = Object.fromEntries(files.map((f) => [f.name.slice(skill.length + 1), Buffer.from(f.data).toString("utf8")]));
  const { name, summary } = skillHeader(texts["SKILL.md"] ?? "");
  return { entry: { id: `${item.id}/${skill}`, item: item.id, name: name || skill, summary, license: item.gh.license, commit: item.security.commit, files: Object.keys(texts) }, texts };
}

/** Writes `data.json`, `entry.mjs` and one asset for each skill. `collect` gives the skills (zipSkills in a real build). */
export function buildConnector({ catalog, site, version, collect, dist = DIST, log = console.log }) {
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(join(dist, "assets", "skills"), { recursive: true });
  const skills = [];
  collect(({ item, skill, files }) => {
    const { entry, texts } = skillEntry(item, skill, files);
    const json = JSON.stringify(texts);
    if (Buffer.byteLength(json) > MAX_ASSET) return log(`${entry.id}: left out, above ${MAX_ASSET} bytes`);
    const file = join(dist, "assets", "skills", `${entry.id}.json`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, json);
    skills.push(entry);
  });
  skills.sort((a, b) => (a.id < b.id ? -1 : 1));
  writeFileSync(join(dist, "data.json"), JSON.stringify({ catalog, skills, site, version }));
  writeFileSync(join(dist, "entry.mjs"), 'import { createConnector } from "../src/worker.ts";\nimport data from "./data.json";\n\nexport default createConnector(data);\n');
  return skills;
}

if (isMain(import.meta.url)) {
  const read = (path) => JSON.parse(readFileSync(join(ROOT, path), "utf8"));
  const catalog = read("catalog/catalog.json");
  const out = mkdtempSync(join(tmpdir(), "sa-connector-"));
  try {
    const collect = process.argv.includes("--no-skills") ? () => {} : (onSkill) => zipSkills({ catalog, out, onSkill });
    const skills = buildConnector({ catalog, site: read("data/config.json").brand.url, version: read("package.json").version, collect });
    console.log(`workers/connector/dist: ${catalog.items.length} items, ${catalog.packs.length} packs, ${skills.length} skills`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
