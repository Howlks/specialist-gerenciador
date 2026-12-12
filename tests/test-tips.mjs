// Community tips: reading the approved issues (scripts/tips.mjs), the public file of the data build (scripts/data.mjs)
// and the "Send a tip" form. docs/specs/operations/community-tips.md R1 to R11.
//   node --test tests/test-tips.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ABOUT_HEADING, TIP_HEADING, bodySection, buildTips } from "../scripts/tips.mjs";
import { issueFromGraphQL, searchIssues } from "../scripts/community.mjs";
import { publicTips } from "../scripts/data.mjs";
import { readTips } from "../packages/core/src/community-tips.ts";

const ROOT = new URL("../", import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), "utf8").replace(/\r\n/g, "\n");
const known = (id) => ["ollama", "superpowers"].includes(id);

/** An issue body as GitHub writes it from the tip.yml form: one "### <label>" heading per field. */
const body = (about, tip) =>
  `### ${ABOUT_HEADING}\n\n${about}\n\n### ${TIP_HEADING}\n\n${tip}\n\n### Tip rules · Regras da dica\n\n- [X] I read the curation rules. · Li as regras da curadoria.\n`;
const approval = { em: "2026-12-01T10:00:00Z", por: "curadora" };
const issue = (number, extra = {}) => ({
  number,
  title: "Tip · Dica: modelo",
  html_url: `https://github.com/Howlks/specialist-gerenciador/issues/${number}`,
  created_at: "2026-12-01T09:00:00Z",
  body: body("item:ollama", `Comece pelo modelo menor, dica ${number}.`),
  user: { login: "ana-dev" },
  rotulos: ["tip", "approved"],
  aprovacao: approval,
  edicoes: [],
  ...extra,
});

test("the form's body sections: the text under each heading, up to the next one (R5, R6)", () => {
  const b = body("item:ollama\n\nmore", "Line one.\nLine two.");
  assert.equal(bodySection(b, ABOUT_HEADING), "item:ollama\n\nmore");
  assert.equal(bodySection(b, TIP_HEADING), "Line one.\nLine two.");
  assert.equal(bodySection(b.replace(/\n/g, "\r\n"), TIP_HEADING), "Line one.\nLine two.");
  assert.equal(bodySection("no headings here", TIP_HEADING), "");
  // The labels the reader looks for are the form's.
  const form = read(".github/ISSUE_TEMPLATE/tip.yml");
  assert.ok(form.includes(`label: "${ABOUT_HEADING}"`) && form.includes(`label: "${TIP_HEADING}"`));
});

test("a real form body becomes a tip: item, clean text, login, link and date (R5 to R8)", () => {
  const got = buildTips([issue(4, { body: body("ITEM:Ollama", "  Use o\tmodo   rápido\n\nquando a placa for fraca.  ") })], known);
  assert.deepEqual(got, {
    version: 1,
    tips: [{ number: 4, about: { kind: "item", id: "ollama" }, text: "Use o modo rápido quando a placa for fraca.", author: "ana-dev", url: "https://github.com/Howlks/specialist-gerenciador/issues/4", createdAt: "2026-12-01" }],
  });
  // The output passes the core check the screens apply, unchanged.
  assert.deepEqual(readTips({ version: 1, enabled: true, tips: got.tips }, { itemExists: known }).tips, got.tips);
});

test("left out: _No response_, a link, an unknown item or profile, pack or profile with tip, a pull request, no tip label (R3, R5, R6)", () => {
  const cases = [
    issue(1, { body: body("item:ollama", "_No response_") }),
    issue(2, { body: body("item:ollama", "Veja em https://exemplo.com/guia o passo a passo.") }),
    issue(3, { body: body("item:gone", "Um texto que passa no tamanho certo.") }),
    issue(4, { body: body("perfil:video", "Um texto que passa no tamanho certo.") }),
    issue(5, { rotulos: ["tip", "pack", "approved"] }),
    issue(6, { rotulos: ["tip", "Profile", "approved"] }),
    issue(7, { pull_request: {} }),
    issue(8, { rotulos: ["pack", "approved"] }),
    issue(9, { user: { login: "../x" } }),
    issue(10, { html_url: "https://evil.example/issues/10" }),
    issue(11),
  ];
  assert.deepEqual(buildTips(cases, known).tips.map((t) => t.number), [11]);
});

test("edited after the approval by someone else, or with no approval date, stays out (R3)", () => {
  const cases = [
    issue(1, { edicoes: [{ em: "2026-12-02T00:00:00Z", por: "intruso" }] }),
    issue(2, { edicoes: [{ em: "2026-12-02T00:00:00Z", por: "curadora" }] }),
    issue(3, { aprovacao: null }),
    issue(4, { edicoes: [{ em: "2026-11-30T00:00:00Z", por: "intruso" }] }),
  ];
  assert.deepEqual(buildTips(cases, known).tips.map((t) => t.number), [4, 2]);
});

test("newest first and at most 5 per item (R8)", () => {
  const cases = [1, 2, 3, 4, 5, 6, 7].map((n) => issue(n)).concat(issue(8, { body: body("item:superpowers", "Ative só no projeto que precisa dele.") }));
  assert.deepEqual(buildTips(cases, known).tips.map((t) => t.number), [8, 7, 6, 5, 4, 3]);
});

test("searchIssues with labels ['tip']: only tip issues come, API errors throw before anything is written (R4, R8)", async () => {
  const node = (n, labels) => ({ number: n, title: "Tip · Dica: x", url: `https://github.com/o/r/issues/${n}`, createdAt: "2026-12-01T00:00:00Z", body: "", author: { login: "ana" }, labels: { nodes: labels.map((name) => ({ name })) }, userContentEdits: { nodes: [] }, timelineItems: { nodes: [] } });
  const f = async () => Response.json({ data: { repository: { issues: { pageInfo: { hasNextPage: false }, nodes: [node(3, ["tip", "approved"]), node(2, ["pack", "approved"])] } } } });
  assert.deepEqual((await searchIssues("o/r", { token: "tk", f, labels: ["tip"] })).map((i) => i.number), [3]);
  // The showcase's default stays "pack".
  assert.deepEqual((await searchIssues("o/r", { token: "tk", f })).map((i) => i.number), [2]);
  await assert.rejects(searchIssues("o/r", { f, labels: ["tip"] }), /GITHUB_TOKEN/);
  await assert.rejects(searchIssues("o/r", { token: "tk", f: async () => new Response("", { status: 502 }), labels: ["tip"] }), /502/);
  // An approval event is read from the timeline, as for the showcase.
  const withEvent = { ...node(5, ["tip", "approved"]), timelineItems: { nodes: [{ __typename: "LabeledEvent", createdAt: "2026-12-01T10:00:00Z", actor: { login: "curadora" }, label: { name: "aprovado" } }] } };
  assert.deepEqual(issueFromGraphQL(withEvent).aprovacao, approval);
});

test("the public file: enabled from comunidade.tips, the repository, removed items cut, a broken file stops (R11)", () => {
  const now = new Date("2026-12-12T00:00:00Z");
  const tips = { version: 1, tips: [buildTips([issue(2)], known).tips[0], { ...buildTips([issue(3)], known).tips[0], about: { kind: "item", id: "gone" } }] };
  const on = publicTips(tips, { comunidade: { tips: true, repositorio: "" } }, new Set(["ollama"]), now);
  assert.deepEqual(Object.keys(on), ["version", "generatedAt", "enabled", "repository", "tips"]);
  assert.equal(on.generatedAt, "2026-12-12T00:00:00.000Z");
  assert.equal(on.enabled, true);
  assert.equal(on.repository, "Howlks/specialist-gerenciador");
  assert.deepEqual(on.tips.map((t) => t.number), [2]);
  assert.deepEqual(publicTips(tips, { comunidade: { tips: false } }, new Set(["ollama"]), now).tips, []);
  assert.equal(publicTips(tips, { comunidade: { tips: "true" } }, new Set(["ollama"]), now).enabled, false);
  assert.deepEqual(publicTips(null, { comunidade: { tips: true } }, new Set(), now).tips, []);
  for (const broken of [{ version: 2, tips: [] }, { version: 1 }, [], "x"]) assert.throws(() => publicTips(broken, {}, new Set(), now), /data\/tips\.json/);
});

test("the form: label tip, title prefix, English-first texts and the field ids the site and the reader use (R1)", () => {
  const form = read(".github/ISSUE_TEMPLATE/tip.yml");
  assert.match(form, /^name: Send a tip · Enviar uma dica$/m);
  assert.match(form, /^title: "Tip · Dica: "$/m);
  assert.match(form, /^labels: \[tip\]$/m);
  assert.deepEqual([...form.matchAll(/^\s+id: (\S+)$/gm)].map((m) => m[1]), ["about", "tip", "rules"]);
  assert.equal((form.match(/required: true/g) || []).length, 5);
  assert.doesNotMatch(form, /\bseguro\b|\bsegura\b|\bsafe\b|\bsecure\b/i);
});

test("data/tips.json is committed and valid; data/config.json turns the tips on (R8, R11)", () => {
  const data = JSON.parse(read("data/tips.json"));
  assert.equal(data.version, 1);
  assert.ok(Array.isArray(data.tips));
  assert.equal(JSON.parse(read("data/config.json")).comunidade.tips, true);
});
