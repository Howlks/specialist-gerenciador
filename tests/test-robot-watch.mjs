// Tests of the robot watch (docs/specs/operations/method-gates.md R23), with a made-up repository in place of GitHub:
// what a finished run means, the issue it opens, comments on or closes, and the exit codes of the command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LABELS } from "../scripts/github.mjs";
import { ROBOT_LABEL, failingTitle, main, verdict, watch } from "../scripts/robot-watch.mjs";

const RUN = "https://github.com/Howlks/specialist-gerenciador/actions/runs/123";
const ROBOT = "Update catalog · Atualizar catálogo";

/** A fake repository: the labels by name and the issues; every write is recorded. */
function fakeRepo(issues = []) {
  const calls = [];
  const labels = new Set();
  let next = 100;
  const gh = {
    label: async (name) => (labels.has(name) ? { name } : null),
    updateLabel: async (name) => ({ name }),
    createLabel: async (body) => {
      labels.add(body.name);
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
      calls.push(["updateIssue", n, body]);
      Object.assign(issues.find((i) => i.number === n), body);
    },
  };
  return { gh, calls, issues };
}
const open = (number, title, over = {}) => ({ number, title, state: "open", labels: [ROBOT_LABEL], ...over });

test("what a finished run means: failing, passing, or nothing to do", () => {
  for (const conclusion of ["failure", "timed_out", "startup_failure"]) assert.equal(verdict({ conclusion, event: "schedule" }), "failing", conclusion);
  assert.equal(verdict({ conclusion: "success", event: "push" }), "passing");
  for (const conclusion of ["cancelled", "skipped", "neutral", "action_required", "stale", "", undefined]) assert.equal(verdict({ conclusion, event: "schedule" }), "ignore", String(conclusion));
  // A check of a pull request is not a robot: its author already sees it.
  for (const event of ["pull_request", "pull_request_target"]) {
    assert.equal(verdict({ conclusion: "failure", event }), "ignore");
    assert.equal(verdict({ conclusion: "success", event }), "ignore");
  }
  for (const event of ["schedule", "push", "workflow_run", "workflow_dispatch"]) assert.equal(verdict({ conclusion: "failure", event }), "failing", event);
});

test("the label of the robot issues exists, English first", () => {
  assert.equal(ROBOT_LABEL, "robot");
  assert.match(LABELS[ROBOT_LABEL].description, /^[A-Z].* · .+/);
  assert.equal(failingTitle(ROBOT), `Robot failing · Robô falhando: ${ROBOT}`);
});

test("a failure with no open issue opens one for that workflow, with the link to the run", async () => {
  const { gh, calls, issues } = fakeRepo([open(7, failingTitle("Release · Lançar versão"))]);
  const out = await watch(gh, { workflow: ROBOT, conclusion: "failure", event: "schedule", url: RUN });
  assert.deepEqual(out, { action: "opened", issue: 100 });
  assert.deepEqual(calls, [["createIssue", 100]]);
  const made = issues.find((i) => i.number === 100);
  assert.equal(made.title, failingTitle(ROBOT));
  assert.deepEqual(made.labels, [ROBOT_LABEL]);
  // English first, the Portuguese after the rule; the run and the conclusion in both.
  const [en, pt] = made.body.split("\n\n---\n\n");
  for (const half of [en, pt]) {
    assert.ok(half.includes(RUN), half);
    assert.ok(half.includes("`failure`"), half);
    assert.ok(half.includes(ROBOT), half);
  }
  assert.match(en, /closes by itself/);
  assert.match(pt, /fecha sozinha/);
});

test("a failure with the issue open comments on it and opens no other", async () => {
  const { gh, calls } = fakeRepo([open(7, failingTitle(ROBOT)), open(9, failingTitle(ROBOT))]);
  const out = await watch(gh, { workflow: ROBOT, conclusion: "timed_out", event: "schedule", url: RUN });
  assert.deepEqual(out, { action: "commented", issue: 7 });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 2), ["comment", 7]);
  assert.ok(calls[0][2].includes(RUN) && calls[0][2].includes("`timed_out`"));
  assert.match(calls[0][2], /^Failed again .* · Falhou de novo/);
});

test("the next success comments and closes every open issue of that workflow, and only of that one", async () => {
  const { gh, calls, issues } = fakeRepo([
    open(7, failingTitle(ROBOT)),
    open(8, failingTitle("Release · Lançar versão")),
    open(9, failingTitle(ROBOT)),
    open(10, failingTitle(ROBOT), { state: "closed" }),
    open(11, failingTitle(ROBOT), { labels: ["videos"] }),
    open(12, `${failingTitle(ROBOT)} (old)`),
  ]);
  const out = await watch(gh, { workflow: ROBOT, conclusion: "success", event: "schedule", url: RUN });
  assert.deepEqual(out, { action: "closed", issue: 7 });
  assert.deepEqual(calls.map((c) => c.slice(0, 2)), [["comment", 7], ["updateIssue", 7], ["comment", 9], ["updateIssue", 9]]);
  assert.match(calls[0][2], /^Passing again · Voltou a passar: /);
  assert.ok(calls[0][2].includes(RUN));
  assert.deepEqual(calls[1][2], { state: "closed", state_reason: "completed" });
  assert.deepEqual(issues.filter((i) => i.state === "open").map((i) => i.number), [8, 11, 12]);
});

test("a success with nothing open, and a run that means nothing, write nothing", async () => {
  for (const run of [{ conclusion: "success", event: "schedule" }, { conclusion: "cancelled", event: "schedule" }, { conclusion: "failure", event: "pull_request" }]) {
    const { gh, calls } = fakeRepo([open(8, failingTitle("Release · Lançar versão"))]);
    // A run that means nothing does not even read the issues.
    if (run.conclusion !== "success") gh.openIssues = async () => assert.fail("read the issues for a run that means nothing");
    assert.deepEqual(await watch(gh, { workflow: ROBOT, url: RUN, ...run }), { action: "none", issue: null });
    assert.deepEqual(calls, []);
  }
});

test("the workflow name stays on one line, and a link that is not a run of GitHub is left out", async () => {
  const { gh, issues } = fakeRepo();
  await watch(gh, { workflow: `  Bad\r\nname ${"x".repeat(400)}`, conclusion: "failure", event: "schedule", url: "javascript:alert(1)" });
  const made = issues[0];
  assert.ok(!/[\r\n]/.test(made.title));
  assert.ok(made.title.length <= "Robot failing · Robô falhando: ".length + 200);
  assert.ok(made.title.startsWith("Robot failing · Robô falhando: Bad name x"));
  assert.ok(!made.body.includes("javascript:"));
  assert.match(made.body, /no link to the run/);
});

test("the command: the run comes through the environment; exit 0 when done, 1 when GitHub refuses, 2 when the run is missing", async () => {
  const lines = [];
  const io = (fetchFn) => ({ log: (l) => lines.push(l), fetchFn });
  const requests = [];
  const answers = (list) => async (url, init) => {
    requests.push(`${init.method} ${url.replace("https://api.github.com/repos/", "")}`);
    const next = list.shift();
    return { ok: next.status < 400, status: next.status, json: async () => next.body };
  };
  const env = { GITHUB_TOKEN: "t", GITHUB_REPOSITORY: "o/r", WATCH_WORKFLOW: ROBOT, WATCH_CONCLUSION: "failure", WATCH_EVENT: "schedule", WATCH_URL: RUN };
  // The label exists, no issue is open: one issue is created.
  const code = await main(env, io(answers([{ status: 200, body: { name: "robot" } }, { status: 200, body: {} }, { status: 200, body: [] }, { status: 201, body: { number: 5 } }])));
  assert.equal(code, 0);
  assert.deepEqual(requests, ["GET o/r/labels/robot", "PATCH o/r/labels/robot", "GET o/r/issues?state=open&per_page=100&labels=robot", "POST o/r/issues"]);
  assert.match(lines.at(-1), /^Update catalog · Atualizar catálogo: failure\. Opened issue #5\.$/);
  // Nothing to do says so, and asks GitHub nothing.
  requests.length = 0;
  assert.equal(await main({ ...env, WATCH_CONCLUSION: "cancelled" }, io(answers([]))), 0);
  assert.deepEqual(requests, []);
  assert.match(lines.at(-1), /cancelled\. Nothing to do\.$/);
  // GitHub refuses: exit 1, with what it answered.
  assert.equal(await main(env, io(answers([{ status: 403, body: {} }]))), 1);
  assert.match(lines.at(-1), /GitHub answered 403/);
  // No workflow name or no conclusion: exit 2, and nothing is asked.
  requests.length = 0;
  for (const missing of ["WATCH_WORKFLOW", "WATCH_CONCLUSION"]) {
    assert.equal(await main({ ...env, [missing]: " " }, io(answers([]))), 2);
    assert.match(lines.at(-1), new RegExp(`${missing} is empty`));
  }
  assert.deepEqual(requests, []);
});
