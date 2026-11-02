// Regras da versão automática: o que lança app e npm a cada funcionalidade nova.
import { test } from "node:test";
import assert from "node:assert/strict";
import { classificar, notas, proximaVersao, somar } from "../scripts/versao.mjs";

test("peso de cada commit", () => {
  assert.equal(classificar("feat(app): conta com Google"), "minor");
  assert.equal(classificar("fix: link do download"), "patch");
  assert.equal(classificar("refactor(site): componentes"), "patch");
  assert.equal(classificar("feat!: troca o formato do catálogo"), "major");
  assert.equal(classificar("feat: x\n\nBREAKING CHANGE: muda tudo"), "major");
  assert.equal(classificar("docs: arquitetura"), null);
  assert.equal(classificar("chore(release): v3.0.0"), null);
  assert.equal(classificar("Merge branch 'v3-web'"), null);
});

test("próxima versão", () => {
  assert.deepEqual(proximaVersao({ atual: "3.0.0", tags: ["2.5.0"], commits: [] }), { lancar: true, versao: "3.0.0" });
  assert.deepEqual(proximaVersao({ atual: "3.0.0", tags: ["3.0.0"], commits: ["docs: x", "ci: y"] }), { lancar: false, versao: "3.0.0" });
  assert.deepEqual(proximaVersao({ atual: "3.0.0", tags: ["3.0.0"], commits: ["fix: a", "feat: b"] }), { lancar: true, versao: "3.1.0" });
  assert.deepEqual(proximaVersao({ atual: "3.1.0", tags: ["3.1.0"], commits: ["fix: a"] }), { lancar: true, versao: "3.1.1" });
  assert.deepEqual(proximaVersao({ atual: "3.1.1", tags: ["3.1.1"], commits: ["docs: a"], tipo: "minor" }), { lancar: true, versao: "3.2.0" });
  assert.equal(somar("3.9.9", "major"), "4.0.0");
  assert.throws(() => somar("3.0", "patch"));
});

test("notas da versão em português, agrupadas", () => {
  const n = notas(["feat(site): vitrine da comunidade", "fix(app): botão de atualizar", "docs: readme"]);
  assert.match(n, /### Novidades\n\n- Vitrine da comunidade/);
  assert.match(n, /### Correções e melhorias\n\n- Botão de atualizar/);
  assert.doesNotMatch(n, /readme/);
});
