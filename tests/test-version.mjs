// Automatic version rules: what releases the app and npm on every new feature.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classify, notes, nextVersion, bump, pinConnector, CONNECTOR, FILES } from "../scripts/version.mjs";

test("weight of each commit", () => {
  assert.equal(classify("feat(app): conta com Google"), "minor");
  assert.equal(classify("fix: link do download"), "patch");
  assert.equal(classify("refactor(site): componentes"), "patch");
  assert.equal(classify("feat!: troca o formato do catálogo"), "major");
  assert.equal(classify("feat: x\n\nBREAKING CHANGE: muda tudo"), "major");
  assert.equal(classify("docs: arquitetura"), null);
  assert.equal(classify("chore(release): v3.0.0"), null);
  assert.equal(classify("Merge branch 'v3-web'"), null);
});

test("next version", () => {
  assert.deepEqual(nextVersion({ current: "3.0.0", tags: ["2.5.0"], commits: [] }), { release: true, version: "3.0.0" });
  assert.deepEqual(nextVersion({ current: "3.0.0", tags: ["3.0.0"], commits: ["docs: x", "ci: y"] }), { release: false, version: "3.0.0" });
  assert.deepEqual(nextVersion({ current: "3.0.0", tags: ["3.0.0"], commits: ["fix: a", "feat: b"] }), { release: true, version: "3.1.0" });
  assert.deepEqual(nextVersion({ current: "3.1.0", tags: ["3.1.0"], commits: ["fix: a"] }), { release: true, version: "3.1.1" });
  assert.deepEqual(nextVersion({ current: "3.1.1", tags: ["3.1.1"], commits: ["docs: a"], weight: "minor" }), { release: true, version: "3.2.0" });
  assert.equal(bump("3.9.9", "major"), "4.0.0");
  assert.throws(() => bump("3.0", "patch"));
});

test("release notes grouped, with English-first headings (versioning-and-release R6)", () => {
  const n = notes(["feat(site): vitrine da comunidade", "fix(app): botão de atualizar", "docs: readme"]);
  assert.match(n, /### New features · Novidades\n\n- Vitrine da comunidade/);
  assert.match(n, /### Fixes and improvements · Correções e melhorias\n\n- Botão de atualizar/);
  assert.match(notes(["feat!: novo formato"]), /^### Breaking changes · Mudanças grandes\n/);
  assert.doesNotMatch(n, /readme/);
});

test("the release pins the plugin launcher to the new CLI version", () => {
  const text = readFileSync(new URL(`../${CONNECTOR}`, import.meta.url), "utf8");
  const pinned = pinConnector(text, "9.8.7");
  assert.match(pinned, /^export const CLI_VERSION = '9\.8\.7'$/m);
  assert.equal(pinned.split("\n").length, text.split("\n").length);
  assert.throws(() => pinConnector("const ARGS = []", "9.8.7"), /CLI_VERSION/);
  assert.throws(() => pinConnector(text, "latest"));
});

test("the release commit stages every file the version script writes", () => {
  const workflow = readFileSync(new URL("../.github/workflows/release.yml", import.meta.url), "utf8");
  const lines = workflow.split(/\r?\n/).map((l) => l.trim());
  const apply = lines.findIndex((l) => l.startsWith("node scripts/version.mjs --apply"));
  assert.ok(apply >= 0, "the release runs version.mjs --apply");
  const add = lines.slice(apply).find((l) => l.startsWith("git add "));
  assert.ok(add, "the release runs git add after --apply");
  const staged = add.split(/\s+/).slice(2);
  for (const file of [...FILES, CONNECTOR]) assert.ok(staged.includes(file), `${file} is not in the release git add`);
});
