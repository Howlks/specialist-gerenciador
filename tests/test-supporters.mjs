// The repository's supporters list has no problem (docs/specs/site/supporters.md R3).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { supporterProblems } from "../packages/core/src/supporters.ts";

test("data/supporters.json has no problem (R3)", () => {
  const data = JSON.parse(readFileSync(new URL("../data/supporters.json", import.meta.url), "utf8"));
  assert.deepEqual(supporterProblems(data, new Date().toISOString().slice(0, 10)), []);
});
