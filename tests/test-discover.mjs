// Discovery of candidates (scripts/discover.mjs): the pick per theme, the issue text and the failed searches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { issueBody, outcome, pickSections, runSearches, searches } from "../scripts/discover.mjs";

const repo = (name, extra = {}) => ({ full_name: name, html_url: `https://github.com/${name}`, stargazers_count: 900, pushed_at: "2026-11-20T00:00:00Z", license: { spdx_id: "MIT" }, description: "x", ...extra });
const names = (s) => s.itens.map((r) => r.full_name);

test("a project past the cut of one theme still shows in the next one; one already shown does not repeat", () => {
  const first = Array.from({ length: 9 }, (_, n) => repo(`a/p${n + 1}`));
  const second = [repo("a/p9"), repo("a/p1"), repo("b/new")];
  const { sections } = pickSections([{ tema: "T1", itens: first }, { tema: "T2", itens: second }]);
  assert.deepEqual(names(sections[0]), first.slice(0, 8).map((r) => r.full_name));
  assert.deepEqual(names(sections[1]), ["a/p9", "b/new"], "p9 was ninth in T1 (not shown); p1 was shown");
});

test("forks, archived, catalog and ignored projects are left out", () => {
  const { sections } = pickSections([{ tema: "T", itens: [repo("a/fork", { fork: true }), repo("a/old", { archived: true }), repo("A/In"), repo("a/no"), repo("a/ok")] }], { alreadyHas: new Set(["a/in"]), ignore: new Set(["a/no"]) });
  assert.deepEqual(names(sections[0]), ["a/ok"]);
});

test("every search failing exits with 1; some failing goes in the issue; none found prints nothing", () => {
  const failedAll = pickSections([{ tema: "A", erro: "403" }, { tema: "B", erro: "403" }]);
  assert.equal(outcome(failedAll, 2).code, 1);
  const some = pickSections([{ tema: "A", erro: "403" }, { tema: "B", itens: [repo("a/ok")] }]);
  const result = outcome(some, 2);
  assert.equal(result.code, 0);
  assert.match(result.text, /1 search\(es\) failed · 1 busca\(s\) falharam: A/);
  // English first, then the Portuguese translation (github-surfaces R1).
  assert.ok(result.text.indexOf("Popular projects") < result.text.indexOf("Projetos populares"));
  assert.match(result.text, /### B\n- \[ \] \[a\/ok\]/);
  assert.deepEqual(outcome(pickSections([{ tema: "A", itens: [] }]), 1), { code: 0, text: "", error: "" });
  assert.equal(issueBody({ sections: [], failed: ["A"] }), "");
});

test("the searches go through the given fetch, with the token, and an error becomes a failed theme", async () => {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push([url, init.headers.authorization]);
    if (calls.length === 2) return { ok: false, status: 403, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => ({ items: [repo(`x/${calls.length}`)] }) };
  };
  const results = await runSearches({ token: "t", fetchFn, wait: 0, log: () => {} });
  assert.equal(results.length, searches().length);
  assert.equal(calls[0][1], "bearer t");
  assert.ok(results[1].erro);
  assert.deepEqual(pickSections(results).failed, [results[1].tema]);
});
