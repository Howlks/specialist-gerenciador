// Stats update (scripts/update.mjs): the merge with the old data, the REST search with a rename and the review list.
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { SPIKE_FACTOR, SPIKE_MIN, mergeStats, reviewBody, usualPace, viaSearch } from "../scripts/update.mjs";
import { buildPublicCatalog } from "../scripts/public-catalog.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const previous = { repos: { "a/x": { estrelas: 10, contribuidores: 4, apoio: true, licenca: "MIT", push: "2026-01-01", criado: "2020-01-01", linguagem: "Go", tamanho: 50 } } };

test("a field that came null becomes null; one that did not come keeps the old value", () => {
  const added = { "a/x": { nomeAtual: "a/x", estrelas: 12, licenca: null, push: "2026-11-01", criado: "2020-01-01", arquivado: false, linguagem: null, tamanho: 60 } };
  const { final } = mergeStats(previous, added, [], ["a/x"], "2026-12-01");
  assert.deepEqual(final.repos["a/x"], { estrelas: 12, contribuidores: 4, apoio: true, licenca: null, push: "2026-11-01", criado: "2020-01-01", linguagem: null, tamanho: 60, weekGain: 2 });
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

test("weekly gain: the star difference is stored per repository, unknown for a repository seen for the first time (R21)", () => {
  const added = { "a/x": { nomeAtual: "a/x", estrelas: 7 }, "new/one": { nomeAtual: "new/one", estrelas: 900 } };
  const { final, report } = mergeStats({ atualizadoEm: "2026-11-24", repos: previous.repos }, added, [], ["a/x", "new/one"], "2026-12-01");
  assert.equal(final.repos["a/x"].weekGain, -3, "a loss is stored too");
  assert.equal(Object.hasOwn(final.repos["new/one"], "weekGain"), false, "no previous count, no gain");
  assert.deepEqual(report.subiram, [], "only known gains above zero go to the log");
});

test("weekly gain: a repository not found loses the stale gain; a second run on the same day adds to the first (R21)", () => {
  const before = { atualizadoEm: "2026-12-01", repos: { "a/x": { ...previous.repos["a/x"], weekGain: 30 }, "a/gone": { estrelas: 3, weekGain: 9 } } };
  const { final } = mergeStats(before, { "a/x": { nomeAtual: "a/x", estrelas: 15 } }, [], ["a/x", "a/gone"], "2026-12-01");
  assert.equal(final.repos["a/x"].weekGain, 35);
  assert.deepEqual(final.repos["a/gone"], { estrelas: 3 });
  const nextWeek = mergeStats(before, { "a/x": { nomeAtual: "a/x", estrelas: 15 } }, [], ["a/x"], "2026-12-08");
  assert.equal(nextWeek.final.repos["a/x"].weekGain, 5, "a new week starts from the previous count");
});

test("a gain far above the usual pace goes to the review issue (R23)", () => {
  // 520 stars over 52 weeks: 10 a week, so +60 is far above it; 52000 over 52 weeks is 1000 a week, so +900 is not.
  assert.equal(Math.round(usualPace(520, "2025-12-01", "2026-11-30")), 10);
  assert.equal(usualPace(520, null, "2026-11-30"), null);
  assert.equal(usualPace(5, "2026-11-29", "2026-11-30"), 5, "at least one week");
  const before = { atualizadoEm: "2026-11-30", repos: { "a/spike": { estrelas: 520, criado: "2025-12-01" }, "a/steady": { estrelas: 52000, criado: "2025-12-01" }, "a/small": { estrelas: 10, criado: "2025-12-01" } } };
  const added = { "a/spike": { nomeAtual: "a/spike", estrelas: 520 + SPIKE_MIN + 10 }, "a/steady": { nomeAtual: "a/steady", estrelas: 52900 }, "a/small": { nomeAtual: "a/small", estrelas: 10 + SPIKE_MIN - 1 } };
  const { report } = mergeStats(before, added, [], ["a/spike", "a/steady", "a/small"], "2026-12-07");
  assert.deepEqual(report.offPace, [["a/spike", SPIKE_MIN + 10, 10]], "steady grows at its pace; small is under the minimum");
  assert.ok(SPIKE_MIN + 10 >= SPIKE_FACTOR * 10);
  const body = reviewBody(report);
  assert.match(body, /### Gain far above the usual pace[^\n]*Subida fora do ritmo[^\n]*\n- \[ \] a\/spike: \+60 this week, usual pace ~10 a week · \+60 na semana, ritmo de ~10 por semana/);
  assert.equal(reviewBody({ ...report, offPace: [] }), "", "without a spike there is nothing to review");
});

test("the public catalog carries the weekly gain as trending, and drops a hand-written one (catalog-format R22)", () => {
  const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
  const catalogo = read("data/catalogo.json");
  const estatisticas = read("data/estatisticas.json");
  const [first] = catalogo.itens;
  const other = catalogo.itens.find((m) => m.repo !== first.repo);
  const { weekGain: _known, ...otherStats } = estatisticas.repos[other.repo];
  estatisticas.repos = { ...estatisticas.repos, [first.repo]: { ...estatisticas.repos[first.repo], weekGain: 42 }, [other.repo]: otherStats };
  catalogo.itens = catalogo.itens.map((m) => (m.id === other.id ? { ...m, trending: 999 } : m));
  const pub = buildPublicCatalog({ catalogo, estatisticas, config: read("data/config.json"), seguranca: { conteudo: {} }, revisao: {} });
  assert.equal(pub.itens.find((m) => m.id === first.id).trending, 42);
  assert.equal(Object.hasOwn(pub.itens.find((m) => m.id === other.id), "trending"), false);
});
