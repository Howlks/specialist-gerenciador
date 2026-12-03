// Stats update (scripts/update.mjs): the merge with the old data, the REST search with a rename and the review list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeStats, reviewBody, viaSearch } from "../scripts/update.mjs";

const previous = { repos: { "a/x": { estrelas: 10, contribuidores: 4, apoio: true, licenca: "MIT", push: "2026-01-01", criado: "2020-01-01", linguagem: "Go", tamanho: 50 } } };

test("a field that came null becomes null; one that did not come keeps the old value", () => {
  const added = { "a/x": { nomeAtual: "a/x", estrelas: 12, licenca: null, push: "2026-11-01", criado: "2020-01-01", arquivado: false, linguagem: null, tamanho: 60 } };
  const { final } = mergeStats(previous, added, [], ["a/x"], "2026-12-01");
  assert.deepEqual(final.repos["a/x"], { estrelas: 12, contribuidores: 4, apoio: true, licenca: null, push: "2026-11-01", criado: "2020-01-01", linguagem: null, tamanho: 60 });
  assert.equal(final.atualizadoEm, "2026-12-01");
});

test("the report lists renamed, newly archived and not found repositories, and the review text has them", () => {
  const added = { "a/x": { nomeAtual: "b/x", estrelas: 10, arquivado: true } };
  const { final, report } = mergeStats({ repos: { ...previous.repos, "a/gone": { estrelas: 3 } } }, added, [], ["a/x", "a/gone"], "2026-12-01");
  assert.deepEqual(report.renomeados, ["a/x -> b/x"]);
  assert.deepEqual(report.arquivados, ["a/x"]);
  assert.deepEqual(report.sumiram, ["a/gone"]);
  assert.deepEqual(final.repos["a/gone"], { estrelas: 3 });
  assert.equal(final.repos["a/x"].arquivado, true);
  const body = reviewBody(report);
  assert.match(body, /- \[ \] a\/x -> b\/x/);
  assert.match(body, /Arquivados[^\n]*\n- \[ \] a\/x/);
  assert.match(body, /Não encontrados[^\n]*\n- \[ \] a\/gone/);
  assert.equal(reviewBody({ subiram: [["a/x", 3]], arquivados: [], sumiram: [], renomeados: [] }), "", "nothing to review");
});

test("a repository never seen and not found gets no entry, so the validation stops it (R8)", () => {
  const { final, report } = mergeStats(previous, {}, [], ["a/x", "new/repo"], "2026-12-01");
  assert.deepEqual(report.sumiram, ["a/x", "new/repo"]);
  assert.deepEqual(final.repos["a/x"], previous.repos["a/x"]);
  assert.equal(Object.hasOwn(final.repos, "new/repo"), false);
});

test("REST search: a renamed repository stays under the catalog name and goes into Renomeados", async () => {
  const calls = [];
  const req = async (url) => {
    calls.push(url);
    const reply = (status, body) => ({ ok: status === 200, status, json: async () => body });
    if (url.includes("/search/repositories")) return reply(200, { items: [{ full_name: "A/Same", stargazers_count: 5, license: { spdx_id: "MIT" }, pushed_at: "2026-11-01T00:00:00Z", created_at: "2020-01-01T00:00:00Z", language: "TS", size: 9 }] });
    if (url.endsWith("/repos/old/name")) return reply(200, { full_name: "new/name", stargazers_count: 7, license: null, pushed_at: "2026-10-01T00:00:00Z", created_at: "2021-01-01T00:00:00Z", language: null, size: 3, archived: false });
    return reply(404, {});
  };
  const data = await viaSearch(["a/same", "old/name", "gone/repo"], { req, wait: 0 });
  assert.deepEqual(Object.keys(data).sort(), ["a/same", "old/name"]);
  assert.equal(data["old/name"].nomeAtual, "new/name");
  assert.equal(data["old/name"].licenca, null);
  assert.ok(calls.some((u) => u.endsWith("/repos/gone/repo")), "the missing one is asked by name");
  assert.ok(!calls.some((u) => u.endsWith("/repos/a/same")), "a repository the search found is not asked again");
  const { report } = mergeStats({ repos: {} }, data, [], ["a/same", "old/name", "gone/repo"], "2026-12-01");
  assert.deepEqual(report.renomeados, ["old/name -> new/name"]);
  assert.deepEqual(report.sumiram, ["gone/repo"]);
});
