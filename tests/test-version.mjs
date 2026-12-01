// Automatic version rules: what releases the app and npm on every new feature.
import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, notes, nextVersion, bump } from "../scripts/version.mjs";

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
  assert.deepEqual(nextVersion({ atual: "3.0.0", tags: ["2.5.0"], commits: [] }), { lancar: true, versao: "3.0.0" });
  assert.deepEqual(nextVersion({ atual: "3.0.0", tags: ["3.0.0"], commits: ["docs: x", "ci: y"] }), { lancar: false, versao: "3.0.0" });
  assert.deepEqual(nextVersion({ atual: "3.0.0", tags: ["3.0.0"], commits: ["fix: a", "feat: b"] }), { lancar: true, versao: "3.1.0" });
  assert.deepEqual(nextVersion({ atual: "3.1.0", tags: ["3.1.0"], commits: ["fix: a"] }), { lancar: true, versao: "3.1.1" });
  assert.deepEqual(nextVersion({ atual: "3.1.1", tags: ["3.1.1"], commits: ["docs: a"], tipo: "minor" }), { lancar: true, versao: "3.2.0" });
  assert.equal(bump("3.9.9", "major"), "4.0.0");
  assert.throws(() => bump("3.0", "patch"));
});

test("release notes in Portuguese, grouped", () => {
  const n = notes(["feat(site): vitrine da comunidade", "fix(app): botão de atualizar", "docs: readme"]);
  assert.match(n, /### Novidades\n\n- Vitrine da comunidade/);
  assert.match(n, /### Correções e melhorias\n\n- Botão de atualizar/);
  assert.doesNotMatch(n, /readme/);
});
