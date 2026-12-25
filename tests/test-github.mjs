// What the robots and the forms show on GitHub: English first, the old Portuguese names still read.
// docs/specs/operations/github-surfaces.md (R1 to R7). Nothing here calls GitHub: a fake client records the calls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import {
  BACK_TO_REVIEW, BACK_TO_REVIEW_PROFILE, BACK_TO_REVIEW_TIP, BOT_ISSUES, LABELS, MAX_DESCRIPTION, REPLACED, backToReview, ensureLabel, github, hasLabel, isBotIssue,
  labelNames, postWeeklyList, standingIssue, weeklyTitle,
} from "../scripts/github.mjs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8").replace(/\r\n/g, "\n");

/** A fake repository: labels by name (case ignored, as GitHub) and issues; every write is recorded. */
function fakeRepo({ labels = [], issues = [] } = {}) {
  const store = new Map(labels.map((l) => [l.toLowerCase(), { name: l }]));
  const calls = [];
  const gh = {
    label: async (n) => store.get(n.toLowerCase()) ?? null,
    updateLabel: async (n, body) => {
      calls.push(["updateLabel", n, body]);
      const l = store.get(n.toLowerCase());
      store.delete(n.toLowerCase());
      store.set(body.new_name.toLowerCase(), { ...l, name: body.new_name, ...body });
      for (const i of issues) i.labels = i.labels.map((x) => (x.toLowerCase() === n.toLowerCase() ? body.new_name : x));
    },
    createLabel: async (body) => {
      calls.push(["createLabel", body.name, body]);
      store.set(body.name.toLowerCase(), body);
    },
    openIssues: async (label) => issues.filter((i) => i.state === "open" && i.labels.some((l) => l.toLowerCase() === label.toLowerCase())),
    issue: async (n) => ({ ...issues.find((i) => i.number === n), labels: issues.find((i) => i.number === n).labels.map((name) => ({ name })) }),
    updateIssue: async (n, body) => {
      calls.push(["updateIssue", n, body]);
      Object.assign(issues.find((i) => i.number === n), body);
    },
    createIssue: async (body) => {
      const number = 100 + issues.length;
      calls.push(["createIssue", number, body]);
      issues.push({ number, state: "open", ...body });
      return { number };
    },
    comment: async (n, body) => calls.push(["comment", n, body]),
    removeLabel: async (n, name) => {
      calls.push(["removeLabel", n, name]);
      const i = issues.find((x) => x.number === n);
      i.labels = i.labels.filter((l) => l !== name);
    },
    addLabels: async (n, list) => {
      calls.push(["addLabels", n, list]);
      issues.find((x) => x.number === n).labels.push(...list);
    },
  };
  return { gh, calls, store, issues };
}

test("labels: English names, 'English · Português' descriptions within GitHub's limit (R2)", () => {
  for (const [name, spec] of Object.entries(LABELS)) {
    assert.match(name, /^[a-z][a-z0-9-]*$/, `${name}: names used by code are English, lower case`);
    assert.ok(spec.description.length <= MAX_DESCRIPTION, `${name}: description over ${MAX_DESCRIPTION}`);
    assert.match(spec.description, /^[\x20-\x7E]+ · .+$/, `${name}: English first, then the Portuguese`);
    assert.match(spec.color, /^[0-9A-F]{6}$/);
  }
  assert.deepEqual(labelNames("approved"), ["approved", "aprovado"]);
  assert.deepEqual(labelNames("curation"), ["curation", "curadoria"]);
  assert.deepEqual(labelNames("in-review"), ["in-review", "em-analise"]);
  assert.deepEqual(labelNames("urgent"), ["urgent"]);
  assert.deepEqual(labelNames("health"), ["health"]);
  assert.deepEqual(labelNames("pack"), ["pack"]);
});

test("ensureLabel: old only is renamed, both keep the old, neither creates, new only updates (R2)", async () => {
  // Old exists and new is missing: renamed in place, so its issues keep it.
  const a = fakeRepo({ labels: ["aprovado"], issues: [{ number: 1, state: "open", labels: ["pack", "aprovado"] }] });
  assert.equal(await ensureLabel(a.gh, "approved"), "renamed");
  assert.deepEqual(a.calls, [["updateLabel", "aprovado", { new_name: "approved", color: "2DA44E", description: LABELS.approved.description }]]);
  assert.deepEqual(a.issues[0].labels, ["pack", "approved"]);
  assert.ok(!a.store.has("aprovado"));
  // Both exist: the new one is updated and the old one is left alone.
  const b = fakeRepo({ labels: ["curadoria", "curation"] });
  assert.equal(await ensureLabel(b.gh, "curation"), "updated");
  assert.deepEqual(b.calls.map((c) => c.slice(0, 2)), [["updateLabel", "curation"]]);
  assert.ok(b.store.has("curadoria"));
  // Neither: created.
  const c = fakeRepo();
  assert.equal(await ensureLabel(c.gh, "in-review"), "created");
  assert.deepEqual(c.calls, [["createLabel", "in-review", { name: "in-review", color: "FBCA04", description: LABELS["in-review"].description }]]);
  // A label with no earlier name.
  assert.equal(await ensureLabel(fakeRepo({ labels: ["pack"] }).gh, "pack"), "updated");
  await assert.rejects(ensureLabel(c.gh, "aprovado"), /unknown label/);
});

test("ensureLabel: a run that loses the race to another one updates the label instead of failing (R2)", async () => {
  const fail = (status) => Object.assign(new Error(`GitHub answered ${status}`), { status });
  // Both runs saw only "aprovado"; the other one renamed it first: the PATCH on the old name gets 404.
  const renamed = fakeRepo({ labels: ["aprovado"] });
  let firstRead = true;
  renamed.gh.label = async (n) => {
    if (n === "approved" && firstRead) {
      firstRead = false;
      return null;
    }
    return renamed.store.get(n.toLowerCase()) ?? null;
  };
  const patch = renamed.gh.updateLabel;
  renamed.gh.updateLabel = async (n, body) => {
    if (n === "aprovado") {
      await patch("aprovado", { new_name: "approved" });
      throw fail(404);
    }
    return patch(n, body);
  };
  assert.equal(await ensureLabel(renamed.gh, "approved"), "updated");
  assert.deepEqual(renamed.calls.at(-1), ["updateLabel", "approved", { new_name: "approved", color: "2DA44E", description: LABELS.approved.description }]);
  // Neither existed for both runs; the other one created it first: the POST gets 422 (already_exists).
  const created = fakeRepo();
  created.gh.createLabel = async (body) => {
    created.store.set(body.name.toLowerCase(), { name: body.name });
    throw fail(422);
  };
  assert.equal(await ensureLabel(created.gh, "in-review"), "updated");
  assert.deepEqual(created.calls.map((c) => c.slice(0, 2)), [["updateLabel", "in-review"]]);
  // Any other error, or the label still missing after the 422, is not hidden.
  const refused = fakeRepo();
  refused.gh.createLabel = async () => {
    throw fail(422);
  };
  await assert.rejects(ensureLabel(refused.gh, "in-review"), /422/);
  const forbidden = fakeRepo({ labels: ["curadoria"] });
  forbidden.gh.updateLabel = async () => {
    throw fail(403);
  };
  await assert.rejects(ensureLabel(forbidden.gh, "curation"), /403/);
});

test("hasLabel reads the new and the old name, case ignored (R3)", () => {
  assert.ok(hasLabel(["claim", "aprovado"], "approved"));
  assert.ok(hasLabel([{ name: "Approved" }], "approved"));
  assert.ok(hasLabel([{ name: "curadoria" }], "curation"));
  assert.ok(!hasLabel(["in-review", "pack"], "approved"));
  assert.ok(!hasLabel(null, "approved"));
});

test("robot issue titles: English first, found under the new or the old title (R4)", () => {
  for (const spec of Object.values(BOT_ISSUES)) assert.match(spec.title, /^[\x20-\x7E]+ · .+$/);
  assert.equal(weeklyTitle("review", Date.parse("2026-12-07T09:17:00Z")), "Catalog review · Revisar no catálogo (2026-12-07)");
  assert.equal(weeklyTitle("candidates", Date.parse("2026-12-10T10:41:00Z")), "Weekly candidates · Candidatos da semana (2026-12-10)");
  // The notice of a newsletter draft: weekly, under `curation`, with no earlier title (weekly-newsletter R13).
  assert.deepEqual(BOT_ISSUES.newsletter, { title: "Newsletter draft · Rascunho da newsletter", old: [], label: "curation", dated: true });
  assert.equal(weeklyTitle("newsletter", Date.parse("2026-12-11T12:40:00Z")), "Newsletter draft · Rascunho da newsletter (2026-12-11)");
  assert.ok(isBotIssue("newsletter", "Newsletter draft · Rascunho da newsletter (2026-12-11)"));
  assert.ok(!isBotIssue("newsletter", "Weekly candidates · Candidatos da semana (2026-12-10)"));
  assert.ok(!isBotIssue("candidates", "Newsletter draft · Rascunho da newsletter (2026-12-11)"));
  assert.ok(isBotIssue("review", "Revisar no catálogo (30/11/2026)"));
  assert.ok(isBotIssue("review", "Catalog review · Revisar no catálogo (2026-12-07)"));
  assert.ok(isBotIssue("candidates", "Candidatos da semana (03/12/2026)"));
  assert.ok(isBotIssue("candidates", "Weekly candidates · Candidatos da semana (2026-12-10)"));
  assert.ok(isBotIssue("videos", "Sugestões de vídeos"));
  assert.ok(isBotIssue("videos", "Video suggestions · Sugestões de vídeos"));
  // A person's suggestion with the same label is never taken for a robot list.
  assert.ok(!isBotIssue("candidates", "Project · Projeto: Candidatos da semana"));
  assert.ok(!isBotIssue("review", "Projeto: algo"));
  assert.ok(!isBotIssue("videos", "Sugestões de vídeos antigas"));
  assert.ok(!isBotIssue("other", "Sugestões de vídeos"));
});

test("the weekly list closes the earlier ones, old title and old label too, and opens one with the new title (R4)", async () => {
  const r = fakeRepo({
    labels: ["curadoria"],
    issues: [
      { number: 1, state: "open", title: "Candidatos da semana (26/11/2026)", labels: ["curadoria"] },
      { number: 2, state: "open", title: "Weekly candidates · Candidatos da semana (2026-12-03)", labels: ["curation"] },
      { number: 3, state: "open", title: "Projeto: um projeto", labels: ["curadoria"] },
      { number: 4, state: "open", title: "Revisar no catálogo (30/11/2026)", labels: ["curadoria"] },
      { number: 5, state: "closed", title: "Candidatos da semana (19/11/2026)", labels: ["curadoria"] },
    ],
  });
  const out = await postWeeklyList(r.gh, "candidates", "body", Date.parse("2026-12-10T10:41:00Z"));
  assert.deepEqual(out.closed.sort(), [1, 2]);
  assert.equal(r.calls[0][0], "updateLabel", "curadoria renamed to curation first");
  assert.deepEqual(r.calls.filter((c) => c[0] === "comment").map((c) => c[2]), [REPLACED, REPLACED]);
  assert.match(REPLACED, /^Replaced by this week's list\. · /);
  const created = r.calls.find((c) => c[0] === "createIssue")[2];
  assert.deepEqual(created, { title: "Weekly candidates · Candidatos da semana (2026-12-10)", body: "body", labels: ["curation"] });
  assert.equal(r.issues.find((i) => i.number === 3).state, "open");
  assert.equal(r.issues.find((i) => i.number === 4).state, "open", "another kind of list stays open");
  await assert.rejects(postWeeklyList(r.gh, "videos", "x"), /not a weekly list/);
});

test("the standing issue: found by the old title and retitled, never opened twice; missing, opened (R4)", async () => {
  const r = fakeRepo({ labels: ["videos"], issues: [{ number: 7, state: "open", title: "Sugestões de vídeos", labels: ["videos"] }] });
  assert.equal(await standingIssue(r.gh, "videos", "body"), 7);
  assert.deepEqual(r.calls.find((c) => c[0] === "updateIssue"), ["updateIssue", 7, { title: "Video suggestions · Sugestões de vídeos" }]);
  assert.equal(await standingIssue(r.gh, "videos", "body"), 7, "the second run finds the new title");
  assert.equal(r.calls.filter((c) => c[0] === "createIssue").length, 0);
  const empty = fakeRepo({ labels: ["videos"] });
  assert.equal(await standingIssue(empty.gh, "videos", "the body"), 100);
  assert.deepEqual(empty.calls.find((c) => c[0] === "createIssue")[2], { title: "Video suggestions · Sugestões de vídeos", body: "the body", labels: ["videos"] });
});

test("back to review: the approval label leaves under either name, in-review comes in, English first (R3; community-showcase R13)", async () => {
  const r = fakeRepo({ labels: ["aprovado"], issues: [{ number: 9, state: "open", title: "Pack: x", labels: ["pack", "aprovado"] }] });
  await backToReview(r.gh, 9);
  assert.deepEqual(r.issues[0].labels, ["pack", "in-review"]);
  const both = fakeRepo({ labels: ["approved", "aprovado"], issues: [{ number: 9, state: "open", title: "Pack: x", labels: ["pack", "approved", "aprovado"] }] });
  await backToReview(both.gh, 9);
  assert.deepEqual(both.issues[0].labels, ["pack", "in-review"]);
  assert.ok(BACK_TO_REVIEW.indexOf("This pack was edited") < BACK_TO_REVIEW.indexOf("O pack foi editado"));
  // A tip gets its own comment, English first (community-tips R9).
  const tip = fakeRepo({ labels: ["approved"], issues: [{ number: 12, state: "open", title: "Tip · Dica: x", labels: ["tip", "approved"] }] });
  await backToReview(tip.gh, 12, "tip");
  assert.deepEqual(tip.issues[0].labels, ["tip", "in-review"]);
  assert.deepEqual(tip.calls.find((c) => c[0] === "comment"), ["comment", 12, BACK_TO_REVIEW_TIP]);
  assert.ok(BACK_TO_REVIEW_TIP.indexOf("This tip was edited") < BACK_TO_REVIEW_TIP.indexOf("A dica foi editada"));
  // And so does a profile (profile-showcase R4).
  const profile = fakeRepo({ labels: ["approved"], issues: [{ number: 13, state: "open", title: "Profile · Perfil: x", labels: ["profile", "approved"] }] });
  await backToReview(profile.gh, 13, "profile");
  assert.deepEqual(profile.issues[0].labels, ["profile", "in-review"]);
  assert.deepEqual(profile.calls.find((c) => c[0] === "comment"), ["comment", 13, BACK_TO_REVIEW_PROFILE]);
});

test("the REST client: label lookups by name, 404 as missing, an unknown label as no issue", async () => {
  const asked = [];
  const fetchFn = async (url, init) => {
    asked.push([url, init.method, init.body]);
    if (url.endsWith("/labels/aprovado") || url.includes("labels=em-analise")) return new Response("{}", { status: 404 });
    return Response.json(url.includes("/issues?") ? [{ number: 1 }] : { name: "x" });
  };
  const gh = github({ token: "tk", repo: "o/r", fetchFn });
  assert.equal(await gh.label("aprovado"), null);
  assert.deepEqual(await gh.label("in review"), { name: "x" });
  assert.equal(asked[1][0], "https://api.github.com/repos/o/r/labels/in%20review");
  assert.deepEqual(await gh.openIssues("em-analise"), []);
  assert.deepEqual(await gh.openIssues("curation"), [{ number: 1 }]);
  const failing = github({ fetchFn: async () => new Response("", { status: 403 }) });
  await assert.rejects(failing.createLabel({ name: "x" }), (e) => e.status === 403 && /403/.test(e.message));
});

test("the REST client: a list is read page by page until a short page, 30 pages at most (method-gates R15 to R17)", async () => {
  const asked = [];
  const items = (n) => Array.from({ length: n }, (_, i) => ({ i }));
  const fetchFn = async (url) => {
    asked.push(url.replace("https://api.github.com/repos/o/r/", ""));
    if (url.includes("/pulls/7/files")) return Response.json(items(url.endsWith("page=3") ? 3 : 100));
    if (url.includes("/pulls/7/commits")) return Response.json(items(2));
    if (url.includes("pulls?state=open")) return Response.json([]);
    return Response.json({ number: 7 });
  };
  const gh = github({ repo: "o/r", fetchFn });
  assert.equal((await gh.pullFiles(7)).length, 203);
  assert.equal((await gh.pullCommits(7)).length, 2);
  assert.deepEqual(await gh.openPulls(), []);
  assert.deepEqual(await gh.pull(7), { number: 7 });
  assert.deepEqual(asked, [
    "pulls/7/files?per_page=100&page=1", "pulls/7/files?per_page=100&page=2", "pulls/7/files?per_page=100&page=3",
    "pulls/7/commits?per_page=100&page=1", "pulls?state=open&per_page=100&page=1", "pulls/7",
  ]);
  let calls = 0;
  const endless = github({ repo: "o/r", fetchFn: async () => (calls++, Response.json(items(100))) });
  assert.equal((await endless.pullFiles(7)).length, 3000);
  assert.equal(calls, 30);
  // A pull request that is not there is an error, never an empty answer.
  await assert.rejects(github({ fetchFn: async () => new Response("", { status: 404 }) }).pull(7), (e) => e.status === 404);
});
// ---------- the forms (R5, R6)

const yamlList = (text, key) => (text.match(new RegExp(`^${key}: \\[([^\\]]*)\\]`, "m"))?.[1] ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const ids = (text) => [...text.matchAll(/^\s+id: (\S+)$/gm)].map((m) => m[1]);
const quoted = (s) => s.trim().replace(/^"(.*)"$/, "$1");

test("issue forms: English first, the field ids kept, labels that exist (R5)", () => {
  const dir = new URL(".github/ISSUE_TEMPLATE/", ROOT);
  const forms = readdirSync(dir).filter((f) => f.endsWith(".yml") && f !== "config.yml").sort();
  assert.deepEqual(forms, ["bug.yml", "claim.yml", "creator-course.yml", "creator-video.yml", "link-removal.yml", "pack.yml", "profile.yml", "report.yml", "social-link.yml", "suggest-product.yml", "suggest-project.yml", "supporter.yml", "tip.yml"]);
  // The site's prefill links and the parsers read these ids.
  const expected = {
    "bug.yml": ["onde", "oque", "passos", "versao", "sistema", "registro", "cuidado"],
    "claim.yml": ["item", "prova", "regras"],
    "creator-course.yml": ["canal", "curso", "titulo", "idioma", "afiliado", "regras"],
    "creator-video.yml": ["video", "item", "language", "owner", "rules"],
    "pack.yml": ["codigo", "itens", "objetivo", "regras"],
    "profile.yml": ["code", "task", "purpose", "rules"],
    "report.yml": ["pagina", "problema", "detalhes", "cuidado"],
    "link-removal.yml": ["link", "why"],
    "social-link.yml": ["about", "link", "title", "author", "rules"],
    "suggest-product.yml": ["product", "page", "need", "why", "drawback", "relation", "rules"],
    "suggest-project.yml": ["repositorio", "motivo", "uso", "regras"],
    "supporter.yml": ["name", "link", "via", "consent"],
    "tip.yml": ["about", "tip", "rules"],
  };
  for (const f of forms) {
    const text = read(`.github/ISSUE_TEMPLATE/${f}`);
    assert.deepEqual(ids(text), expected[f], `${f}: field ids`);
    assert.match(text.match(/^name: (.+)$/m)[1], /^[\x20-\x7E]+ · .+$/, `${f}: name`);
    for (const m of text.matchAll(/^\s+label: (.+)$/gm)) assert.match(quoted(m[1]), /^[\x20-\x7E]+( · .+)?$/, `${f}: label ${m[1]}`);
    for (const l of yamlList(text, "labels")) assert.ok(l in LABELS || l === "bug", `${f}: label ${l} is not managed`);
  }
  assert.equal(quoted(read(".github/ISSUE_TEMPLATE/pack.yml").match(/^title: (.+)$/m)[1]), "Pack: ", "the title prefix the showcase strips");
  assert.deepEqual(yamlList(read(".github/ISSUE_TEMPLATE/suggest-project.yml"), "labels"), ["curation"]);
  assert.deepEqual(yamlList(read(".github/ISSUE_TEMPLATE/bug.yml"), "labels"), ["bug"]);
  assert.deepEqual(yamlList(read(".github/ISSUE_TEMPLATE/tip.yml"), "labels"), ["tip"]);
  // The contact links do not depend on a category slug, which may change when the owner renames it.
  const config = read(".github/ISSUE_TEMPLATE/config.yml");
  assert.doesNotMatch(config, /discussions\/categories\//);
  for (const m of config.matchAll(/^\s+- name: (.+)$/gm)) assert.match(m[1], /^[\x20-\x7E]+ · .+$/);
});

test("every link to an issue form names a form that exists (R5)", () => {
  const files = ["README.md", "CONTRIBUTING.md", "docs/COMMUNITY.md", "docs/CURATION.md", "docs/AFFILIATES.md", "apps/web/src/features/community/submit.ts", "apps/web/src/features/share/ReportProblem.tsx"];
  let found = 0;
  for (const f of files) {
    for (const m of read(f).matchAll(/template[=:]\s*'?([\w-]+\.yml)/g)) {
      found++;
      assert.ok(existsSync(new URL(`.github/ISSUE_TEMPLATE/${m[1]}`, ROOT)), `${f} links to ${m[1]}`);
    }
  }
  assert.ok(found >= 4, `only ${found} links found`);
});

test("discussion forms: one per category slug, none left for an old slug, English first (R6)", () => {
  const slugs = ["ideas", "q-a", "show-and-tell"];
  assert.deepEqual(readdirSync(new URL(".github/DISCUSSION_TEMPLATE/", ROOT)).sort(), slugs.map((s) => `${s}.yml`));
  for (const slug of slugs) {
    const now = read(`.github/DISCUSSION_TEMPLATE/${slug}.yml`);
    assert.match(quoted(now.match(/^title: (.+)$/m)[1]), /^[\x20-\x7E]+ · .+$/);
    for (const m of now.matchAll(/^\s+label: (.+)$/gm)) assert.match(quoted(m[1]), /^[\x20-\x7E]+ · .+$/);
  }
});

test("the pull request template: English first, the Portuguese after (R7)", () => {
  const text = read(".github/pull_request_template.md");
  for (const m of text.matchAll(/^## (.+)$/gm)) assert.match(m[1], /^[\x20-\x7E]+ · .+$/);
  for (const m of text.matchAll(/^- \[ \] (.+)$/gm)) assert.match(m[1], / · /);
});
