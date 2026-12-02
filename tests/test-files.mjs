// File names that differ only by upper or lower case get mixed up on Windows and Mac.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, dirname } from "node:path";

test("no pair of files in the same folder with the same name in different letter case", () => {
  const files = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
  const seen = new Map();
  const conflicts = [];
  for (const f of files) {
    const name = basename(f).split(".")[0];
    const key = `${dirname(f)}/${name.toLowerCase()}`;
    const other = seen.get(key);
    if (other && other !== name) conflicts.push(`${dirname(f)}: ${other} e ${name}`);
    else seen.set(key, name);
  }
  assert.deepEqual(conflicts, []);
});

// The rename maps in docs/renames record old names: a symbol or test title entry names its file by the path it had
// before the rename, so a reader can map every old name to its new one.
test("rename maps name the files of symbols and test titles by their old path", () => {
  const maps = execFileSync("git", ["ls-files", "docs/renames/*.json"], { encoding: "utf8" }).split("\n").filter(Boolean);
  const newPaths = [];
  for (const path of maps) {
    const map = JSON.parse(readFileSync(path, "utf8"));
    const files = map.files || {};
    const targets = new Set(Object.values(files));
    for (const entry of [...(map.symbols || []), ...(map.testTitles || [])]) {
      if (targets.has(entry.file) && !(entry.file in files)) newPaths.push(`${path}: ${entry.file} ${entry.name || entry.from}`);
    }
  }
  assert.ok(maps.length > 0);
  assert.deepEqual(newPaths, []);
});
