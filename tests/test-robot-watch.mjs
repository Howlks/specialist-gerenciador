// Tests of the robot watch (docs/specs/operations/method-gates.md R23), with a made-up repository in place of GitHub:
// what a finished run means, the issue it opens, comments on or closes, and the exit codes of the command.
import { test } from "node:test";
import assert from "node:assert/strict";
import { LABELS } from "../scripts/github.mjs";
import { ROBOT_LABEL, failingTitle, main, verdict, watch } from "../scripts/robot-watch.mjs";

const RUN = "https://github.com/Howlks/specialist-gerenciador/actions/runs/123";
const ROBOT = "Update catalog · Atualizar catálogo";

/** A fake repository: the labels by name and the issues; every write is recorded. */
function fakeRepo(issues = [], jobs = {}) {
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
    runJobs: async (id) => {
      calls.push(["runJobs", String(id)]);
      return jobs[id] ?? [];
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
  for (const conclusion of ["skipped", "neutral", "action_required", "stale", "", undefined]) assert.equal(verdict({ conclusion, event: "schedule" }), "ignore", String(conclusion));
  // A cancelled run of the schedule ran out of time or lost its place: nobody was there to cancel it. Elsewhere a cancel is a choice.
  assert.equal(verdict({ conclusion: "cancelled", event: "schedule" }), "failing");
  for (const event of ["push", "workflow_run", "workflow_dispatch", "", undefined]) assert.equal(verdict({ conclusion: "cancelled", event }), "ignore", String(event));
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
  // English first, the Portuguese after the rule; the workflow, the conclusion and the run in both.
  const [en, pt] = made.body.split("\n\n---\n\n");
  assert.equal(en, `The workflow **${ROBOT}** ended with \`failure\`.\n\nRun: ${RUN}\n\nThis issue closes by itself on the next run of this workflow that passes.`);
  assert.equal(pt, `O workflow **${ROBOT}** terminou com \`failure\`.\n\nExecução: ${RUN}\n\nEsta issue fecha sozinha na próxima execução deste workflow que passar.`);
});

test("a failure with the issue open comments on it and opens no other", async () => {
  const { gh, calls } = fakeRepo([open(7, failingTitle(ROBOT)), open(9, failingTitle(ROBOT))]);
  const out = await watch(gh, { workflow: ROBOT, conclusion: "timed_out", event: "schedule", url: RUN });
  assert.deepEqual(out, { action: "commented", issue: 7 });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].slice(0, 2), ["comment", 7]);
  assert.equal(calls[0][2], `Failed again (\`timed_out\`) · Falhou de novo: ${RUN}`);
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
  assert.equal(calls[0][2], `Passing again · Voltou a passar: ${RUN}`);
  assert.deepEqual(calls[1][2], { state: "closed", state_reason: "completed" });
  assert.deepEqual(issues.filter((i) => i.state === "open").map((i) => i.number), [8, 11, 12]);
});

test("a success closes the issue only when the jobs that failed ran and passed", async () => {
  const body = `The workflow **${ROBOT}** ended with \`failure\`.\n\nRun: https://github.com/Howlks/specialist-gerenciador/actions/runs/50\n\n---\n\n...`;
  const job = (name, conclusion) => ({ name, conclusion });
  const failed = [job("suggest", "failure"), job("cleanup", "success")];
  const world = (passing) => fakeRepo([open(7, failingTitle(ROBOT), { body })], { 50: failed, 123: passing });
  const success = { workflow: ROBOT, conclusion: "success", event: "schedule", url: RUN };
  // The daily tick ran only the other job: the issue stays open, and nothing is written.
  const skipped = world([job("cleanup", "success"), job("suggest", "skipped")]);
  assert.deepEqual(await watch(skipped.gh, success), { action: "kept", issue: 7 });
  assert.deepEqual(skipped.calls, [["runJobs", "50"], ["runJobs", "123"]]);
  assert.equal(skipped.issues[0].state, "open");
  // The job that failed is not in the run at all (another branch, a renamed job): the same.
  const absent = world([job("cleanup", "success")]);
  assert.deepEqual(await watch(absent.gh, success), { action: "kept", issue: 7 });
  // It ran and passed: closed.
  const ran = world([job("cleanup", "success"), job("suggest", "success")]);
  assert.deepEqual(await watch(ran.gh, success), { action: "closed", issue: 7 });
  assert.equal(ran.issues[0].state, "closed");
  // A job over its time limit ends as cancelled: it counts as one that failed.
  const timedOut = fakeRepo([open(7, failingTitle(ROBOT), { body })], { 50: [job("scan", "cancelled")], 123: [job("scan", "skipped")] });
  assert.deepEqual(await watch(timedOut.gh, success), { action: "kept", issue: 7 });
  // No job failed in the run of the issue (it could not start), or the run that passed has no link: any success closes.
  const noJob = fakeRepo([open(7, failingTitle(ROBOT), { body })], { 50: [], 123: [] });
  assert.deepEqual(await watch(noJob.gh, success), { action: "closed", issue: 7 });
  assert.deepEqual(noJob.calls.filter((c) => c[0] === "runJobs"), [["runJobs", "50"]]);
  const noLink = world([job("suggest", "skipped")]);
  assert.deepEqual(await watch(noLink.gh, { ...success, url: "" }), { action: "closed", issue: 7 });
  assert.deepEqual(noLink.calls.filter((c) => c[0] === "runJobs"), []);
});

test("a success with nothing open, and a run that means nothing, write nothing", async () => {
  for (const run of [{ conclusion: "success", event: "schedule" }, { conclusion: "cancelled", event: "push" }, { conclusion: "failure", event: "pull_request" }]) {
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
  assert.equal(await main({ ...env, WATCH_CONCLUSION: "cancelled", WATCH_EVENT: "push" }, io(answers([]))), 0);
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
