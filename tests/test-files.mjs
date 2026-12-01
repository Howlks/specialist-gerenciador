// File names that differ only by upper or lower case get mixed up on Windows and Mac.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
