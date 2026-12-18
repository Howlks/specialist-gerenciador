// English docs and their pt-BR copies: docs/specs/planned/english-names.md R30.
//   node --test tests/test-docs.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");
const MAP = JSON.parse(read("docs/en-map.json"));

test("every user doc has its pt-BR copy next to it, and each links to the other (R30)", () => {
  const pairs = Object.entries(MAP.ptBR);
  assert.ok(pairs.length >= 5, `only ${pairs.length} user docs`);
  for (const [english, copy] of pairs) {
    assert.equal(copy, english.replace(/\.md$/, ".pt-BR.md"), `${english}: the copy is named after it`);
    assert.ok(existsSync(join(ROOT, english)), `${english} is missing`);
    assert.ok(existsSync(join(ROOT, copy)), `${copy} is missing`);
    assert.ok(read(english).includes(`${basename(copy)})`), `${english} does not link to ${basename(copy)}`);
    assert.ok(read(copy).includes(`](${basename(english)})`), `${copy} does not link back to ${basename(english)}`);
  }
});

test("an English user doc keeps no Portuguese summary of its own (R30)", () => {
  for (const english of Object.keys(MAP.ptBR)) {
    assert.doesNotMatch(read(english), /^## (Em português|Resumo em português)/m, english);
  }
});

test("a moved doc or file leaves nothing at its old path (R14, R30)", () => {
  for (const [old, now] of Object.entries({ ...MAP.folders, ...MAP.files })) {
    if (old !== now) assert.ok(!existsSync(join(ROOT, old)), `${old} is still there`);
  }
});
