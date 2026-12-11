// Tests of the weekly health report (docs/specs/operations/health-report.md), with a made-up repository in place of
// GitHub: the four lists, the body of the issue, the one issue kept, and the exit codes of the command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LABELS, MAX_DESCRIPTION } from "../scripts/github.mjs";
import { BRANCH_DAYS, HEALTH_LABEL, HEALTH_TITLE, HEALTH_WORKFLOW, MAX_BODY, MAX_ITEMS, PULL_DAYS, changedNote, gather, isEmpty, keep, main, partialSpecs, reportBody } from "../scripts/health.mjs";
import { failingTitle } from "../scripts/robot-watch.mjs";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-14T09:41:00Z");
const ago = (days, ms = 0) => new Date(NOW - days * DAY - ms).toISOString();
const SITE = "https://github.com/Howlks/specialist-gerenciador";
const REPO = { default_branch: "v3", html_url: SITE, full_name: "Howlks/specialist-gerenciador" };

/** A checkout with specs: each entry is a path under docs/specs and its text. */
function checkout(files) {
  const root = mkdtempSync(join(tmpdir(), "health-"));
  for (const [path, text] of Object.entries(files)) {
    const file = join(root, "docs", "specs", ...path.split("/"));
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, text);
  }
  return root;
}
const spec = (title, status) => `# ${title}\n\n> Status: ${status} · Area: x\n\n## What it does\n\nText.\n`;

/** A fake repository: branches with the date of their last commit, pull requests and issues; every write is recorded. */
function fakeRepo({ branches = [], pulls = [], issues = [] } = {}) {
  const calls = [];
  const labels = new Set();
  let next = 500;
  const gh = {
    repository: async () => REPO,
    branches: async () => branches.map((b) => ({ name: b.name, commit: { sha: `sha-${b.name}` } })),
    // As GitHub answers GET branches/<name>: the last commit with its dates; null when the branch is gone.
    branch: async (name) => {
      calls.push(["branch", name]);
      const b = branches.find((x) => x.name === name);
      return b?.date ? { name, commit: { sha: `sha-${name}`, commit: { committer: { date: b.date } } } } : null;
    },
    openPulls: async () => pulls,
    label: async (name) => (labels.has(name) ? { name } : null),
    updateLabel: async (name) => {
      calls.push(["updateLabel", name]);
      return { name };
    },
    createLabel: async (body) => {
      labels.add(body.name);
      calls.push(["createLabel", body.name]);
      return body;
    },
    openIssues: async (label) => issues.filter((i) => i.state === "open" && i.labels.includes(label)),
    createIssue: async (body) => {
      const issue = { number: next++, state: "open", ...body };
      issues.push(issue);
      calls.push(["createIssue", issue.number]);
      return issue;
    },
    comment: async (n, body) => void calls.push(["comment", n, body]),
    updateIssue: async (n, body) => {
      calls.push(["updateIssue", n, Object.keys(body).sort().join(",")]);
      Object.assign(issues.find((i) => i.number === n), body);
    },
  };
  return { gh, calls, issues, labels };
}
const pull = (number, title, days, over = {}) => ({
  number,
  title,
  created_at: ago(days),
  draft: false,
  html_url: `${SITE}/pull/${number}`,
  head: { ref: `branch-${number}`, repo: { full_name: REPO.full_name } },
  base: { repo: { full_name: REPO.full_name } },
  ...over,
});
const robotIssue = (number, title) => ({ number, title, state: "open", labels: ["robot"], html_url: `${SITE}/issues/${number}` });
const empty = { robots: [], branches: [], pulls: [], specs: [] };

test("the label and the title: English first, the label fits GitHub", () => {
  assert.equal(HEALTH_LABEL, "health");
  assert.equal(HEALTH_TITLE, "Repository health · Saúde do repositório");
  assert.match(LABELS[HEALTH_LABEL].description, /^[A-Z].* · .+/);
  assert.ok(LABELS[HEALTH_LABEL].description.length <= MAX_DESCRIPTION);
  assert.deepEqual([BRANCH_DAYS, PULL_DAYS, MAX_ITEMS], [14, 7, 50]);
});

test("the specs with the partial status, by their first status line, every folder, sorted (R5)", () => {
  const root = checkout({
    "core/b.md": spec("Bee", "partial"),
    "a.md": spec("Ay", "partial"),
    "planned/deep/c.md": spec("Sea", "partial"),
    "ready.md": spec("Done", "ready"),
    "planned/later.md": spec("Later", "planned"),
    // The template lists every status: it is not partial.
    "TEMPLATE.md": "# Name\n\n> Status: ready | partial | planned · Area: x\n",
    // Only the first status line counts: a later one is text.
    "quoted.md": `${spec("Quoted", "ready")}\n> Status: partial\n`,
    "no-status.md": "# Index\n\nNo status here.\n",
    "notes.txt": "> Status: partial\n",
  });
  try {
    assert.deepEqual(partialSpecs(root), [
      { path: "docs/specs/a.md", title: "Ay" },
      { path: "docs/specs/core/b.md", title: "Bee" },
      { path: "docs/specs/planned/deep/c.md", title: "Sea" },
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  // Windows line ends and a missing heading.
  const crlf = checkout({ "w.md": "> Status: partial · Area: x\r\n\r\nText.\r\n", "x.md": "# Ex\r\n\r\n> Status: partial\r\n" });
  try {
    assert.deepEqual(partialSpecs(crlf), [
      { path: "docs/specs/w.md", title: "docs/specs/w.md" },
      { path: "docs/specs/x.md", title: "Ex" },
    ]);
  } finally {
    rmSync(crlf, { recursive: true, force: true });
  }
  const bare = mkdtempSync(join(tmpdir(), "health-"));
  try {
    assert.throws(() => partialSpecs(bare), /docs\/specs/);
  } finally {
    rmSync(bare, { recursive: true, force: true });
  }
});

test("the four lists: robots failing, forgotten branches, waiting pull requests, unfinished specs (R2 to R5, R7)", async () => {
  const root = checkout({ "x.md": spec("Ex", "partial") });
  const { gh, calls } = fakeRepo({
    branches: [
      { name: "v3", date: ago(400) },
      { name: "gh-pages", date: ago(400) },
      { name: "has-pull", date: ago(60) },
      { name: "branch-9", date: ago(60) },
      { name: "exactly-14", date: ago(BRANCH_DAYS) },
      { name: "just-over", date: ago(BRANCH_DAYS, 1) },
      { name: "feat/old one", date: ago(30.5) },
      { name: "fix)x", date: ago(20) },
      { name: "gone", date: null },
      { name: "fresh", date: ago(1) },
    ],
    pulls: [
      pull(9, "From a fork, same branch name", 1, { head: { ref: "branch-9", repo: { full_name: "someone/fork" } } }),
      pull(10, "Has pull", 2, { head: { ref: "has-pull", repo: { full_name: REPO.full_name } } }),
      pull(11, "Exactly seven", PULL_DAYS),
      pull(12, "Waiting", 9.9),
      pull(13, "Older draft", 20, { draft: true }),
      pull(14, "Deleted fork", 30, { head: { ref: "fresh", repo: null } }),
    ],
    // The issue of the health robot's own failure is closed by the watch once this run passes.
    issues: [robotIssue(8, "Robot failing · Robô falhando: B"), robotIssue(3, "Robot failing · Robô falhando: A"), robotIssue(2, failingTitle(HEALTH_WORKFLOW)), { ...robotIssue(4, "A pull request"), pull_request: {} }, { ...robotIssue(5, "Other"), labels: ["bug"] }],
  });
  try {
    const lists = await gather(gh, { now: NOW, root });
    assert.deepEqual(lists.robots, [
      { number: 3, title: "Robot failing · Robô falhando: A", url: `${SITE}/issues/3` },
      { number: 8, title: "Robot failing · Robô falhando: B", url: `${SITE}/issues/8` },
    ]);
    // The default branch, the site and a branch with an open pull request of this repository are not read at all.
    assert.deepEqual(lists.branches, [
      { name: "branch-9", days: 60, url: `${SITE}/tree/branch-9` },
      { name: "feat/old one", days: 30, url: `${SITE}/tree/feat/old%20one` },
      // A bracket would end the Markdown link: encoded.
      { name: "fix)x", days: 20, url: `${SITE}/tree/fix%29x` },
      { name: "just-over", days: 14, url: `${SITE}/tree/just-over` },
    ]);
    assert.deepEqual(calls.filter((c) => c[0] === "branch").map((c) => c[1]).sort(), ["branch-9", "exactly-14", "feat/old one", "fix)x", "fresh", "gone", "just-over"]);
    assert.deepEqual(lists.pulls, [
      { number: 14, title: "Deleted fork", days: 30, draft: false, url: `${SITE}/pull/14` },
      { number: 13, title: "Older draft", days: 20, draft: true, url: `${SITE}/pull/13` },
      { number: 12, title: "Waiting", days: 9, draft: false, url: `${SITE}/pull/12` },
    ]);
    assert.deepEqual(lists.specs, [{ path: "docs/specs/x.md", title: "Ex", url: `${SITE}/blob/v3/docs/specs/x.md` }]);
    assert.equal(lists.date, "2026-12-14");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the body: English first, a count per section, None when empty, every title on one line in code (R1, R6)", () => {
  const lists = {
    date: "2026-12-14",
    robots: [{ number: 3, title: "Robot failing · Robô falhando: `A`\n@someone", url: `${SITE}/issues/3` }],
    branches: [],
    pulls: [
      { number: 12, title: "fix: [x](y) @owner", days: 9, draft: false, url: `${SITE}/pull/12` },
      { number: 13, title: "draft one", days: 20, draft: true, url: `${SITE}/pull/13` },
    ],
    specs: [{ path: "docs/specs/x.md", title: "Ex", url: `${SITE}/blob/v3/docs/specs/x.md` }],
  };
  const body = reportBody(lists);
  const lines = body.split("\n");
  assert.equal(lines[0], "Run of 2026-12-14 · Execução de 2026-12-14");
  assert.ok(lines.includes("## Robots failing · Robôs falhando (1)"));
  assert.ok(lines.includes("## Branches older than 14 days with no open pull request · Branches com mais de 14 dias sem pull request aberto (0)"));
  assert.ok(lines.includes("## Pull requests open for more than 7 days · Pull requests abertos há mais de 7 dias (2)"));
  assert.ok(lines.includes("## Specs with the partial status · Specs com o status partial (1)"));
  assert.ok(lines.includes(`- [issue 3](${SITE}/issues/3): \`Robot failing · Robô falhando: 'A' @someone\``));
  assert.ok(lines.includes(`- [pull 12](${SITE}/pull/12): \`fix: [x](y) @owner\` · 9 days · dias`));
  assert.ok(lines.includes(`- [pull 13](${SITE}/pull/13): \`draft one\` · 20 days · dias · draft · rascunho`));
  assert.ok(lines.includes(`- [\`docs/specs/x.md\`](${SITE}/blob/v3/docs/specs/x.md): Ex`));
  assert.ok(lines.includes("None · Nenhum."));
  // A mention or a link is never written outside a code span.
  for (const line of lines.filter((l) => l.includes("@"))) assert.match(line, /`[^`]*@[^`]*`/);
  // Titles are cut at 200 characters; a section shows 50 items and how many more.
  const many = { ...empty, date: "2026-12-14", branches: Array.from({ length: MAX_ITEMS + 3 }, (_, i) => ({ name: `b${i}`, days: 20, url: `${SITE}/tree/b${i}` })), robots: [{ number: 1, title: "x".repeat(300), url: `${SITE}/issues/1` }] };
  const big = reportBody(many).split("\n");
  assert.equal(big.filter((l) => l.startsWith("- [`b")).length, MAX_ITEMS);
  assert.ok(big.includes("- and 3 more · e mais 3"));
  assert.ok(big.includes(`- [issue 1](${SITE}/issues/1): \`${"x".repeat(200)}\``));
  assert.ok(!isEmpty(lists));
  assert.ok(isEmpty({ ...empty, date: "2026-12-14" }));
  // A title is cut by characters, never in the middle of one.
  const smile = String.fromCodePoint(0x1f600);
  const cut = reportBody({ ...empty, date: "2026-12-14", robots: [{ number: 1, title: `${"x".repeat(199)}${smile}${smile}`, url: `${SITE}/issues/1` }] });
  assert.ok(cut.includes(`: \`${"x".repeat(199)}${smile}\``));
  // Long lines stop the body under GitHub's limit, every heading still there, the rest counted.
  const long = (n) => Array.from({ length: n }, (_, i) => ({ number: i, title: "t".repeat(200), name: `b${i}`, days: 20, draft: false, path: `p${i}`, url: `${SITE}/${"u".repeat(1500)}/${i}` }));
  const huge = reportBody({ date: "2026-12-14", robots: long(50), branches: long(50), pulls: long(50), specs: long(50) });
  assert.ok(huge.length <= 65_536 && huge.length > MAX_BODY - 2000, String(huge.length));
  assert.equal(huge.split("\n").filter((l) => l.startsWith("## ")).length, 4);
  assert.ok(huge.split("\n").filter((l) => /^- and \d+ more · e mais \d+$/.test(l)).length >= 2);
});

test("the issue: opened when missing, rewritten in place, one kept, closed when the lists are empty (R8)", async () => {
  // Missing: the label is created and the issue opened.
  let repo = fakeRepo({ issues: [{ number: 2, title: HEALTH_TITLE, state: "open", labels: ["bug"] }, { number: 6, title: "A person's note", state: "open", labels: [HEALTH_LABEL] }] });
  assert.deepEqual(await keep(repo.gh, { body: "B1", empty: false }), { action: "opened", issue: 500 });
  assert.deepEqual(repo.calls, [["createLabel", HEALTH_LABEL], ["createIssue", 500]]);
  assert.deepEqual(repo.issues.find((i) => i.number === 500), { number: 500, state: "open", title: HEALTH_TITLE, body: "B1", labels: [HEALTH_LABEL] });
  // Open: the body is rewritten, nothing else is written; another issue with the label is never touched.
  assert.deepEqual(await keep(repo.gh, { body: "B2", empty: false }), { action: "updated", issue: 500 });
  assert.deepEqual(repo.calls.slice(2), [["updateIssue", 500, "body"]]);
  assert.equal(repo.issues.find((i) => i.number === 500).body, "B2");
  // Two open: the oldest is kept, the other closed with a comment that names it.
  repo = fakeRepo({ issues: [{ number: 40, title: HEALTH_TITLE, state: "open", labels: [HEALTH_LABEL] }, { number: 31, title: HEALTH_TITLE, state: "open", labels: [HEALTH_LABEL] }] });
  assert.deepEqual(await keep(repo.gh, { body: "B3", empty: false }), { action: "updated", issue: 31 });
  assert.deepEqual(repo.calls.filter((c) => c[0] !== "createLabel"), [["updateIssue", 31, "body"], ["comment", 40, "Replaced by #31, the one this robot keeps. · Substituída pela #31, a que este robô mantém."], ["updateIssue", 40, "state,state_reason"]]);
  // Empty: every open one is closed with a comment; none open, nothing is written, not even the label.
  assert.deepEqual(await keep(repo.gh, { body: "B4", empty: true }), { action: "closed", issue: 31 });
  assert.deepEqual(repo.issues.filter((i) => i.state === "open").map((i) => i.number), []);
  assert.deepEqual(repo.calls.slice(-2), [["comment", 31, "The four lists are empty. · As quatro listas estão vazias."], ["updateIssue", 31, "state,state_reason"]]);
  repo = fakeRepo();
  assert.deepEqual(await keep(repo.gh, { body: "B5", empty: true }), { action: "none", issue: null });
  assert.deepEqual(repo.calls, []);
});

test("the issue: a comment tells the people who follow it, only when the lists changed (R8)", async () => {
  const repo = fakeRepo({ issues: [{ number: 9, title: HEALTH_TITLE, state: "open", labels: [HEALTH_LABEL], body: "Run of 2026-12-07\r\n\r\n- a" }] });
  // A new date alone: rewritten, no comment, and the label is not written again.
  assert.deepEqual(await keep(repo.gh, { body: "Run of 2026-12-14\n\n- a", empty: false, note: "N" }), { action: "updated", issue: 9 });
  assert.deepEqual(repo.calls, [["updateIssue", 9, "body"]]);
  // Another list: the comment after the new body.
  await keep(repo.gh, { body: "Run of 2026-12-21\n\n- b", empty: false, note: "N" });
  assert.deepEqual(repo.calls.slice(1), [["updateIssue", 9, "body"], ["comment", 9, "N"]]);
  const note = changedNote({ robots: [1], branches: [], pulls: [1, 2], specs: [1, 2, 3] });
  assert.equal(note, "The lists changed: 1 robots failing, 0 branches, 2 pull requests, 3 specs. · As listas mudaram: 1 robôs falhando, 0 branches, 2 pull requests, 3 specs.");
});

/** A made-up GitHub API over fetch: answers by method and path (a function gives the status too), records every call. */
function fakeFetch(routes, seen) {
  return async (url, init = {}) => {
    const u = new URL(url);
    const key = `${init.method ?? "GET"} ${u.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, "") || "/"}`;
    seen.push(`${key}${u.search}`);
    const answer = routes[key];
    if (answer === undefined) return { ok: false, status: 404, json: async () => ({}) };
    const [status, body] = typeof answer === "function" ? answer(u, init) : [200, answer];
    return { ok: status < 300, status, json: async () => body };
  };
}

test("the command: --print writes nothing, a run keeps the issue, the exit codes (R9)", async () => {
  const root = checkout({ "x.md": spec("Ex", "partial") });
  const routes = {
    "GET /": REPO,
    "GET /branches": [{ name: "old", commit: { sha: "abc" } }],
    "GET /branches/old": { name: "old", commit: { sha: "abc", commit: { committer: { date: ago(20) } } } },
    "GET /pulls": [],
    "GET /issues": [],
    "POST /labels": () => [201, { name: HEALTH_LABEL }],
    "POST /issues": () => [201, { number: 77 }],
  };
  try {
    let seen = [];
    const out = [];
    assert.equal(await main(["--print"], {}, { log: (l) => out.push(l), fetchFn: fakeFetch(routes, seen), root, now: NOW }), 0);
    assert.ok(seen.every((c) => c.startsWith("GET ")), seen.join(" "));
    assert.match(out.join("\n"), /^Run of 2026-12-14/);
    assert.match(out.join("\n"), /\[`old`\]\(https:\/\/github\.com\/Howlks\/specialist-gerenciador\/tree\/old\): 20 days/);
    seen = [];
    out.length = 0;
    assert.equal(await main([], { GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "Howlks/specialist-gerenciador" }, { log: (l) => out.push(l), fetchFn: fakeFetch(routes, seen), root, now: NOW }), 0);
    assert.ok(seen.includes("POST /issues"), seen.join(" "));
    assert.equal(out.at(-1), "Opened issue #77: 0 robots failing, 1 branches, 0 pull requests, 1 specs.");
    // Open with other lists: rewritten, and the comment with the counts.
    seen = [];
    let said = "";
    const open = { number: 77, title: HEALTH_TITLE, state: "open", labels: [{ name: HEALTH_LABEL }], body: "Run of 2026-12-07\n\nold" };
    const again = {
      ...routes,
      "GET /issues": (u) => [200, u.searchParams.get("labels") === HEALTH_LABEL ? [open] : []],
      "PATCH /issues/77": () => [200, {}],
      "POST /issues/77/comments": (u, init) => ((said = JSON.parse(init.body).body), [201, {}]),
    };
    assert.equal(await main([], {}, { log: (l) => out.push(l), fetchFn: fakeFetch(again, seen), root, now: NOW }), 0);
    assert.ok(seen.includes("PATCH /issues/77") && !seen.includes("POST /issues"), seen.join(" "));
    assert.equal(said, "The lists changed: 0 robots failing, 1 branches, 0 pull requests, 1 specs. · As listas mudaram: 0 robôs falhando, 1 branches, 0 pull requests, 1 specs.");
    assert.equal(out.at(-1), "Rewrote issue #77: 0 robots failing, 1 branches, 0 pull requests, 1 specs.");
    // GitHub refuses: 1, with what it answered.
    out.length = 0;
    assert.equal(await main([], {}, { log: (l) => out.push(l), fetchFn: fakeFetch({ ...routes, "GET /pulls": () => [500, {}] }, []), root, now: NOW }), 1);
    assert.match(out.join("\n"), /GitHub answered 500 to GET pulls/);
    out.length = 0;
    assert.equal(await main([], {}, { log: (l) => out.push(l), fetchFn: fakeFetch({ ...routes, "GET /": () => [500, {}] }, []), root, now: NOW }), 1);
    assert.match(out.join("\n"), /GitHub answered 500 to GET the repository/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
  // Started outside the root of the repository: 1, and says where to run it.
  const bare = mkdtempSync(join(tmpdir(), "health-"));
  try {
    const out = [];
    assert.equal(await main(["--print"], {}, { log: (l) => out.push(l), fetchFn: fakeFetch({}, []), root: bare, now: NOW }), 1);
    assert.match(out.join("\n"), /docs\/specs/);
  } finally {
    rmSync(bare, { recursive: true, force: true });
  }
});

test("the client reads the repository, the branches page by page and one branch, 404 as null", async () => {
  const { github } = await import("../scripts/github.mjs");
  const seen = [];
  const routes = {
    "GET /": REPO,
    "GET /branches": (u) => [200, Array.from({ length: u.searchParams.get("page") === "1" ? 100 : 3 }, (_, i) => ({ name: `b${i}` }))],
  };
  const urls = [];
  const fake = fakeFetch(routes, seen);
  const gh = github({ token: "t", repo: "Howlks/specialist-gerenciador", fetchFn: (url, init) => (urls.push(url), fake(url, init)) });
  assert.equal((await gh.repository()).default_branch, "v3");
  assert.equal((await gh.branches()).length, 103);
  assert.equal(await gh.branch("gone/one"), null);
  assert.deepEqual(seen, ["GET /", "GET /branches?per_page=100&page=1", "GET /branches?per_page=100&page=2", "GET /branches/gone%2Fone"]);
  // The repository itself is read with no slash at the end.
  assert.equal(urls[0], "https://api.github.com/repos/Howlks/specialist-gerenciador");
});