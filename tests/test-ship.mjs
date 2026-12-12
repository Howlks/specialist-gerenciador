#!/usr/bin/env node
// Tests of the merge command (docs/specs/operations/delivery-commands.md R3), with made-up answers from `gh` and from the
// live check, and a clock that only moves when the script waits.
//   node --test tests/test-ship.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { judgeChecks, main, neverStarted, parseArgs } from "../scripts/ship.mjs";

const HEAD = "a".repeat(40);
const MERGE = "b".repeat(40);
const check = (name, conclusion = "SUCCESS", status = "COMPLETED") => ({ __typename: "CheckRun", name, status, conclusion });
const GREEN = [
  check("Validate · Validar"),
  check("Install test · Testar a instalação / ubuntu-latest (system Node · Node do sistema)"),
  check("Pull request policy · Regras do pull request"),
  check("OpenSSF Scorecard · Nota do OpenSSF Scorecard", "SKIPPED"),
  { __typename: "StatusContext", context: "CodeQL", state: "SUCCESS" },
];
const pr = (over = {}) => ({ number: 7, title: "chore: a slice", state: "OPEN", isDraft: false, baseRefName: "v3", headRefOid: HEAD, mergeable: "MERGEABLE", mergeCommit: null, statusCheckRollup: GREEN, ...over });
const REPO = "Howlks/specialist-gerenciador";
/** A run of the merge commit as `gh run list` gives it: the same run keeps its number when it runs again, and its attempt goes up. */
const IDS = { Validate: 11, Publish: 12, Release: 13, Robot: 14 };
const workflow = (workflowName, status = "completed", conclusion = "success", attempt = 1) => {
  const first = workflowName.split(" ")[0];
  return { workflowName, status, conclusion, url: `https://example.test/${first}`, databaseId: IDS[first], attempt };
};
const DONE = [workflow("Validate · Validar"), workflow("Publish site · Publicar o site")];
/** A job as `gh run view --json jobs` gives it, with that many steps. */
const job = (name, conclusion = "success", steps = 3) => ({ name, status: "completed", conclusion, steps: Array.from({ length: steps }, (_, i) => ({ name: `step ${i + 1}` })) });
/** A run in which a job failed, and the one after it was skipped. */
const BROKEN = [job("Tests · Testes", "failure"), job("Release · Lançar a versão", "skipped", 0)];
/** A run for which GitHub found no macOS runner: the job was cancelled with no step, and the one after it was skipped. */
const NO_RUNNER = [job("Tests · Testes"), job("Install test · Testar a instalação / macos-latest", "cancelled", 0), job("Release · Lançar a versão", "skipped", 0)];

/**
 * A world for one run: `views` are the answers of `gh pr view`, in order (the last one repeats); `polls` the answers of
 * `gh run list`, in order (the last one repeats); `jobs` the answers of `gh run view`, in order (the last one repeats);
 * `approvals` the approval history of every run; `lives` the answers of the live check, in order (the last one repeats).
 */
// What the policy reads through `gh api`: the pull request as GitHub has it now, its files, its commits, the open ones.
const ANA = { name: "Ana Lima", email: "ana@example.test" };
const NOW = {
  pr: { number: 7, title: "chore: a slice", user: { login: "ana", type: "User" }, author_association: "MEMBER", labels: [] },
  files: [{ filename: "docs/STATUS.md", status: "modified", changes: 2 }],
  commits: [{ sha: HEAD, author: { login: "ana" }, committer: { login: "ana" }, commit: { author: ANA, committer: ANA, message: "chore: a slice" } }],
  open: [],
};

function world({ views = [pr(), pr({ state: "MERGED", mergeCommit: { oid: MERGE } })], polls = [DONE], jobs = [BROKEN], approvals = [], lives = [{ ok: true, lines: ["Live: specialist-agent 3.10.1."] }], fail, now = {} } = {}) {
  const api = { ...NOW, ...now };
  const calls = [];
  const lines = [];
  let clock = 0;
  let lived = 0;
  const next = (list, key) => list[Math.min(calls.filter((c) => c.startsWith(key)).length - 1, list.length - 1)];
  const run = (cmd, args) => {
    const line = [cmd, ...args].join(" ");
    calls.push(line);
    if (fail && line.includes(fail)) throw Object.assign(new Error("failed"), { stderr: `gh: ${fail} refused\n` });
    if (line.startsWith("gh repo view")) return "Howlks/specialist-gerenciador";
    if (line.startsWith("gh pr view")) return JSON.stringify(next(views, "gh pr view"));
    if (line.startsWith("gh run list")) return JSON.stringify(next(polls, "gh run list"));
    if (line.startsWith("gh run view")) return JSON.stringify({ jobs: next(jobs, "gh run view") });
    if (line.startsWith("gh api") && args[1].endsWith("/approvals")) return JSON.stringify(approvals);
    if (line.startsWith("gh api")) {
      if (/\/pulls\/7$/.test(args[1])) return JSON.stringify(api.pr);
      // A list comes one item per line, as `--jq ".[]"` prints it.
      const items = args[1].includes("/files") ? api.files : args[1].includes("/commits") ? api.commits : api.open;
      return items.map((item) => JSON.stringify(item)).join("\r\n");
    }
    return "";
  };
  const io = {
    run,
    out: (l) => lines.push(l),
    sleep: async (ms) => void (clock += ms),
    now: () => clock,
    live: async () => lives[Math.min(lived++, lives.length - 1)],
  };
  return { io, calls, lines, lived: () => lived };
}

test("the arguments: the pull request number and how long to wait", () => {
  assert.deepEqual(parseArgs(["267"]), { pr: "267", wait: 45 });
  assert.deepEqual(parseArgs(["#267", "--wait", "10"]), { pr: "267", wait: 10 });
  assert.throws(() => parseArgs([]), /which pull request/);
  assert.throws(() => parseArgs(["abc"]), /not a pull request number: abc/);
  assert.throws(() => parseArgs(["267", "--wait", "soon"]), /--wait needs a number of minutes/);
  assert.throws(() => parseArgs(["267", "--wait", "1e308"]), /--wait needs a number of minutes, 720 at most/);
  assert.throws(() => parseArgs(["267", "--force"]), /unknown argument: --force/);
});

test("the checks: pending, failing and the three that must be there", () => {
  assert.deepEqual(judgeChecks(GREEN), { pending: [], failing: [], missing: [] });
  const judged = judgeChecks([
    check("Validate · Validar", "FAILURE"),
    check("CodeQL analysis · Análise do CodeQL", null, "IN_PROGRESS"),
    { __typename: "StatusContext", context: "license", state: "PENDING" },
    { __typename: "StatusContext", context: "old bot", state: "ERROR" },
  ]);
  assert.deepEqual(judged.pending, ["CodeQL analysis · Análise do CodeQL", "license"]);
  assert.deepEqual(judged.failing, ["Validate · Validar", "old bot"]);
  assert.deepEqual(judged.missing, ["Validate", "Install test", "Pull request policy"]);
  assert.deepEqual(judgeChecks([]).missing, ["Validate", "Install test", "Pull request policy"]);
  // A skipped "Validate" is not a "Validate" that passed.
  assert.deepEqual(judgeChecks([check("Validate · Validar", "SKIPPED"), GREEN[1], GREEN[2]]), { pending: [], failing: [], missing: ["Validate"] });
  // The policy job that did not run, as on a pull request whose workflow skips it, is not a policy that passed.
  assert.deepEqual(judgeChecks([GREEN[0], GREEN[1], check("Pull request policy · Regras do pull request", "SKIPPED")]), { pending: [], failing: [], missing: ["Pull request policy"] });
  // A workflow that ran again: the earlier attempt stays in the list, and only the latest one counts.
  const again = [{ ...check("Validate · Validar", "FAILURE"), startedAt: "2026-12-10T01:00:00Z" }, { ...check("Validate · Validar"), startedAt: "2026-12-10T02:00:00Z" }, GREEN[1], GREEN[2]];
  assert.deepEqual(judgeChecks(again), { pending: [], failing: [], missing: [] });
  assert.deepEqual(judgeChecks(again.toReversed()), { pending: [], failing: [], missing: [] });
});

test("a green pull request: merges what was checked, follows the merge commit and ends live", async () => {
  const w = world({ polls: [[], [workflow("Validate · Validar", "in_progress", null)], DONE] });
  assert.equal(await main(["7"], w.io), 0);
  assert.equal(w.calls[0], "gh repo view --json nameWithOwner --jq .nameWithOwner");
  assert.ok(w.calls.includes(`gh pr merge 7 -R Howlks/specialist-gerenciador --merge --delete-branch --match-head-commit ${HEAD}`));
  // Three looks until the runs end, and one more that finds the same list.
  assert.equal(w.calls.filter((c) => c.startsWith("gh run list")).length, 4);
  // It approves nothing, and it only ever calls these.
  assert.ok(w.calls.every((c) => /^gh (repo view|pr view|pr merge|run list|api) /.test(c)), w.calls.join("\n"));
  // The four reads of the policy, each a plain GET, all before the merge.
  const reads = w.calls.filter((c) => c.startsWith("gh api "));
  assert.deepEqual(reads, [
    "gh api repos/Howlks/specialist-gerenciador/pulls/7",
    "gh api repos/Howlks/specialist-gerenciador/pulls?state=open&per_page=100 --paginate --jq .[]",
    "gh api repos/Howlks/specialist-gerenciador/pulls/7/files?per_page=100 --paginate --jq .[]",
    "gh api repos/Howlks/specialist-gerenciador/pulls/7/commits?per_page=100 --paginate --jq .[]",
  ]);
  assert.ok(w.calls.indexOf(reads.at(-1)) < w.calls.findIndex((c) => c.startsWith("gh pr merge")));
  assert.match(w.calls.at(-1), new RegExp(`^gh run list -R Howlks/specialist-gerenciador --commit ${MERGE} `));
  assert.match(w.lines.join("\n"), /merged: bbbbbbbbb/);
  assert.match(w.lines.join("\n"), /Publish site · Publicar o site {2}success/);
  assert.equal(w.lines.at(-1), "Live: specialist-agent 3.10.1.");
});

test("refused before the merge: draft, other base, conflicts, pending, failing, missing, closed", async () => {
  const cases = [
    [pr({ isDraft: true }), /#7 is a draft\. Mark it ready first: gh pr ready 7/],
    [pr({ baseRefName: "main" }), /#7 targets main, not v3/],
    [pr({ mergeable: "CONFLICTING" }), /#7 has conflicts with v3/],
    [pr({ statusCheckRollup: [...GREEN, check("Code security", null, "QUEUED")] }), /#7 has checks still running: Code security\. Wait for them: gh pr checks 7 --watch/],
    [pr({ statusCheckRollup: [...GREEN, check("Extra", "FAILURE")] }), /#7 has failing checks: Extra\./],
    [pr({ statusCheckRollup: [check("Validate · Validar")] }), /#7 has no successful "Install test" and "Pull request policy" check/],
    [pr({ statusCheckRollup: GREEN.filter((c) => !String(c.name).startsWith("Pull request policy")) }), /#7 has no successful "Pull request policy" check/],
    [pr({ state: "CLOSED" }), /#7 is closed/],
  ];
  for (const [view, message] of cases) {
    const w = world({ views: [view] });
    assert.equal(await main(["7"], w.io), 1, String(message));
    assert.ok(!w.calls.some((c) => c.startsWith("gh pr merge")), String(message));
    assert.match(w.lines.at(-1), message);
    assert.equal(w.lived(), 0);
  }
});

test("refused before the merge: the policy as GitHub has it now, whatever the check said earlier", async () => {
  const fix = { ...NOW.pr, title: "fix(cli): the backup" };
  const code = [{ filename: "packages/cli/src/backup.ts", status: "modified", changes: 4 }];
  const signed = [{ ...NOW.commits[0], commit: { ...NOW.commits[0].commit, message: "chore: a slice\n\nCo-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>" } }];
  const cases = [
    // The title became a fix after the green run.
    [{ pr: fix, files: code }, /^policy: A fix comes with a test \(R16\)/],
    // Three earlier pull requests of the same person are open again.
    [{ open: [3, 4, 5].map((number) => ({ ...NOW.pr, number, title: "feat: an earlier slice" })) }, /^policy: At most 3 slices at a time \(R15\): #3 /],
    [{ commits: signed }, /^policy: Only people sign commits \(R17\)/],
  ];
  for (const [now, message] of cases) {
    const w = world({ now });
    assert.equal(await main(["7"], w.io), 1, String(message));
    assert.ok(!w.calls.some((c) => c.startsWith("gh pr merge")), String(message));
    assert.match(w.lines[0], message);
    assert.equal(w.lines.at(-1), "#7 does not follow the pull request policy as it is now. Fix it, then: npm run ship -- 7");
    assert.equal(w.lived(), 0);
  }
  // A read that fails is not a pass: nothing is merged.
  const unread = world({ fail: "gh api" });
  assert.equal(await main(["7"], unread.io), 1);
  assert.ok(!unread.calls.some((c) => c.startsWith("gh pr merge")));
  assert.match(unread.lines.at(-1), /^ship: gh: gh api refused$/);
  // A merged pull request is only followed: the policy is not asked again.
  const merged = world({ views: [pr({ state: "MERGED", mergeCommit: { oid: MERGE } })], now: { pr: fix, files: code } });
  assert.equal(await main(["7"], merged.io), 0);
  assert.ok(!merged.calls.some((c) => c.startsWith("gh api")));
});

test("a run that GitHub lists late is still followed", async () => {
  const w = world({ polls: [[workflow("Validate · Validar")], [workflow("Validate · Validar"), workflow("Publish site · Publicar o site", "in_progress", null)], DONE] });
  assert.equal(await main(["7"], w.io), 0);
  assert.equal(w.calls.filter((c) => c.startsWith("gh run list")).length, 3);
  assert.match(w.lines.join("\n"), /Publish site · Publicar o site {2}success/);
});

test("already merged: no second merge, it follows the merge commit", async () => {
  const w = world({ views: [pr({ state: "MERGED", mergeCommit: { oid: MERGE } })] });
  assert.equal(await main(["7"], w.io), 0);
  assert.ok(!w.calls.some((c) => c.startsWith("gh pr merge")));
  assert.match(w.lines[0], /#7 is already merged/);
});

test("a run fails after the merge: says which one and does not call it live", async () => {
  const w = world({ polls: [[workflow("Validate · Validar", "completed", "failure"), workflow("Publish site · Publicar o site", "in_progress", null)]] });
  assert.equal(await main(["7"], w.io), 1);
  assert.match(w.lines.join("\n"), /Validate · Validar {2}failure {2}https:\/\/example\.test\/Validate/);
  assert.match(w.lines.at(-1), /^Not live: a run of the merge commit failed/);
  assert.equal(w.lived(), 0);
  // Its jobs were read, one of them failed, and nothing was run again.
  assert.deepEqual(w.calls.filter((c) => /^gh run (view|rerun) /.test(c)), [`gh run view 11 -R ${REPO} --json jobs`]);
});

const VALIDATED = workflow("Validate · Validar");
const release = (status, conclusion, attempt = 1) => workflow("Release · Lançar versão", status, conclusion, attempt);

test("a job GitHub never started: cancelled with no step, and no other job failed", () => {
  assert.equal(neverStarted(NO_RUNNER), true);
  // A job that failed, also next to one cancelled before it started (a matrix that stops at the first failure).
  assert.equal(neverStarted(BROKEN), false);
  assert.equal(neverStarted([...NO_RUNNER, job("Tests · Testes", "failure")]), false);
  // A job cancelled after it started: a time limit, or a person. And a job that failed before its first step.
  assert.equal(neverStarted([job("Install test", "cancelled", 2)]), false);
  assert.equal(neverStarted([job("Install test", "failure", 0)]), false);
  assert.equal(neverStarted([job("Install test", "timed_out", 0)]), false);
  // Every job passed or was skipped, no job at all, and answers of another shape: nothing says "never started".
  assert.equal(neverStarted([job("Tests · Testes"), job("Release", "skipped", 0)]), false);
  assert.equal(neverStarted([]), false);
  assert.equal(neverStarted(null), false);
  assert.equal(neverStarted({ jobs: NO_RUNNER }), false);
  assert.equal(neverStarted([{ name: "Install test", conclusion: "cancelled" }]), false);
  assert.equal(neverStarted([null]), false);
});

test("a run that failed because GitHub never started a job is run again, and followed to live", async () => {
  const failed = [VALIDATED, release("completed", "failure")];
  // The second look still shows the attempt that failed: GitHub takes a moment to show the new one. An approval given
  // in the run is no reason to leave it.
  const approvals = [{ state: "approved", environments: [{ name: "lancar" }] }];
  const w = world({ polls: [failed, failed, [VALIDATED, release("in_progress", null, 2)], [VALIDATED, release("completed", "success", 2)]], jobs: [NO_RUNNER], approvals });
  assert.equal(await main(["7"], w.io), 0);
  // Its jobs and its approvals are read once, before it runs again.
  assert.deepEqual(w.calls.filter((c) => /^gh run (?:view|rerun) /.test(c) || c.endsWith("/approvals")), [
    `gh run view 13 -R ${REPO} --json jobs`,
    `gh api repos/${REPO}/actions/runs/13/approvals`,
    `gh run rerun 13 -R ${REPO} --failed`,
  ]);
  // The list asks for the number of each run and for its attempt: that is how a run asked again is told from a new failure.
  assert.ok(w.calls.filter((c) => c.startsWith("gh run list")).every((c) => c.endsWith(" --json workflowName,status,conclusion,url,databaseId,attempt")));
  assert.deepEqual(w.lines.filter((l) => l.includes("never started")), [
    'Release · Lançar versão: GitHub never started "Install test · Testar a instalação / macos-latest" (cancelled with no step). Its failed jobs run again, try 1 of 3: https://example.test/Release',
  ]);
  assert.ok(!w.lines.join("\n").includes("Not live"));
  assert.match(w.lines.join("\n"), /Release · Lançar versão {2}success/);
  assert.equal(w.lines.at(-1), "Live: specialist-agent 3.10.1.");
});

const STUCK = "Not live: GitHub never started a job of the merge commit, which is not the change's fault. Run it again later (the lines above), then: npm run ship -- 7";

test("GitHub never starts the job: three more tries up to attempt 4, counted by GitHub, then ship stops", async () => {
  const w = world({ polls: [1, 2, 3, 4].map((attempt) => [VALIDATED, release("completed", "failure", attempt)]), jobs: [NO_RUNNER] });
  assert.equal(await main(["7"], w.io), 1);
  assert.equal(w.calls.filter((c) => c === `gh run rerun 13 -R ${REPO} --failed`).length, 3);
  assert.deepEqual(w.lines.filter((l) => l.includes("never started")).map((l) => /try (\d) of 3/.exec(l)?.[1]), ["1", "2", "3", undefined]);
  // Not the change's fault: no "fix it in a new pull request", and how to go on.
  assert.equal(w.lines.at(-2), `Release · Lançar versão: GitHub did not start a job in 4 attempts. Later: gh run rerun 13 -R ${REPO} --failed`);
  assert.equal(w.lines.at(-1), STUCK);
  assert.equal(w.lived(), 0);
  // Another `ship` later, or a run asked again by hand before it: the attempt GitHub shows decides.
  const late = world({ polls: [[VALIDATED, release("completed", "failure", 3)], [VALIDATED, release("completed", "failure", 4)]], jobs: [NO_RUNNER] });
  assert.equal(await main(["7"], late.io), 1);
  assert.equal(late.calls.filter((c) => c.startsWith("gh run rerun")).length, 1);
  assert.match(late.lines.find((l) => l.includes("try")), /try 3 of 3/);
  const past = world({ polls: [[VALIDATED, release("completed", "failure", 6)]], jobs: [NO_RUNNER] });
  assert.equal(await main(["7"], past.io), 1);
  assert.ok(!past.calls.some((c) => c.startsWith("gh run rerun")));
  assert.equal(past.lines.at(-2), `Release · Lançar versão: GitHub did not start a job in 6 attempts. Later: gh run rerun 13 -R ${REPO} --failed`);
  assert.equal(past.lines.at(-1), STUCK);
  // Two runs GitHub never started, one past the limit: ship stops, and the other is not run again either.
  const site = (attempt) => workflow("Publish site · Publicar o site", "completed", "failure", attempt);
  const two = world({ polls: [[VALIDATED, site(1), release("completed", "failure", 4)]], jobs: [NO_RUNNER] });
  assert.equal(await main(["7"], two.io), 1);
  assert.ok(!two.calls.some((c) => c.startsWith("gh run rerun")));
  assert.deepEqual(two.lines.slice(-2), [`Release · Lançar versão: GitHub did not start a job in 4 attempts. Later: gh run rerun 13 -R ${REPO} --failed`, STUCK]);
  // Under the limit, both run again.
  const both = world({ polls: [[VALIDATED, site(1), release("completed", "failure", 2)], [VALIDATED, workflow("Publish site · Publicar o site"), release("completed", "success", 3)]], jobs: [NO_RUNNER] });
  assert.equal(await main(["7"], both.io), 0);
  assert.deepEqual(both.calls.filter((c) => c.startsWith("gh run rerun")), [`gh run rerun 12 -R ${REPO} --failed`, `gh run rerun 13 -R ${REPO} --failed`]);
});

test("a run asked to run again that GitHub never shows as running: asked once, and the wait runs out", async () => {
  const w = world({ polls: [[VALIDATED, release("completed", "failure")]], jobs: [NO_RUNNER] });
  assert.equal(await main(["7", "--wait", "2"], w.io), 1);
  assert.equal(w.calls.filter((c) => c.startsWith("gh run rerun")).length, 1);
  assert.equal(w.calls.filter((c) => c.startsWith("gh run view")).length, 1);
  assert.match(w.lines.at(-1), /^Not live yet: still running after 2 minutes \(Release · Lançar versão\)\. Run again to keep following: npm run ship -- 7$/);
});

test("a run of the merge commit that was skipped is not a failed run", async () => {
  const w = world({ polls: [[...DONE, workflow("Release · Lançar versão", "completed", "skipped"), workflow("Code security · Segurança do código", "completed", "neutral")]] });
  assert.equal(await main(["7"], w.io), 0);
  assert.ok(!w.calls.some((c) => /^gh run (view|rerun) /.test(c)));
  assert.match(w.lines.join("\n"), /Release · Lançar versão {2}skipped/);
});

test("a run that failed for another reason, or that a person stopped, is not run again", async () => {
  const failed = [[VALIDATED, release("completed", "failure")]];
  const FAILED = /^Not live: a run of the merge commit failed/;
  // A run a person cancelled, or that ended another way than failure: its jobs are not even read.
  for (const conclusion of ["cancelled", "timed_out", "startup_failure", "action_required"]) {
    const other = world({ polls: [[VALIDATED, release("completed", conclusion)]], jobs: [NO_RUNNER] });
    assert.equal(await main(["7"], other.io), 1, conclusion);
    assert.ok(!other.calls.some((c) => /^gh run (view|rerun) /.test(c)), conclusion);
    assert.match(other.lines.at(-1), FAILED);
  }
  // An approval somebody refused in the run, or an approval history that is not a list: not run again.
  for (const approvals of [[{ state: "approved" }, { state: "rejected" }], { message: "Not Found" }]) {
    const refused = world({ polls: failed, jobs: [NO_RUNNER], approvals });
    assert.equal(await main(["7"], refused.io), 1);
    assert.ok(!refused.calls.some((c) => c.startsWith("gh run rerun")));
    assert.match(refused.lines.at(-1), FAILED);
  }
  // The jobs, or the approvals, cannot be read: the run counts as failed, as before, and the reason is printed.
  for (const fail of ["gh run view", "/approvals"]) {
    const unread = world({ polls: failed, jobs: [NO_RUNNER], fail });
    assert.equal(await main(["7"], unread.io), 1);
    assert.ok(!unread.calls.some((c) => c.startsWith("gh run rerun")));
    assert.equal(unread.lines.at(-3), `Release · Lançar versão: why it failed could not be read: gh: ${fail} refused`);
    assert.match(unread.lines.at(-1), FAILED);
  }
  // GitHub refuses to run it again: the reason is printed, and how to go on.
  const refused = world({ polls: failed, jobs: [NO_RUNNER], fail: "gh run rerun" });
  assert.equal(await main(["7"], refused.io), 1);
  assert.equal(refused.lines.at(-2), `Release · Lançar versão: GitHub never started a job, and it could not be run again: gh: gh run rerun refused. Later: gh run rerun 13 -R ${REPO} --failed`);
  assert.equal(refused.lines.at(-1), STUCK);
});

test("a run that really failed next to one GitHub never started: nothing runs again", async () => {
  const w = world({ polls: [[workflow("Validate · Validar", "completed", "failure"), release("completed", "failure")]], jobs: [BROKEN, NO_RUNNER] });
  assert.equal(await main(["7"], w.io), 1);
  assert.ok(!w.calls.some((c) => c.startsWith("gh run rerun")));
  assert.ok(!w.lines.some((l) => l.includes("never started")));
  assert.match(w.lines.join("\n"), /Validate · Validar {2}failure/);
  assert.match(w.lines.at(-1), /^Not live: a run of the merge commit failed/);
});

test("the robot watch is not part of the delivery: its runs neither hold nor fail the merge", async () => {
  const watch = (status, conclusion) => workflow("Robot watch · Vigia dos robôs", status, conclusion);
  const w = world({ polls: [[...DONE, watch("completed", "failure"), watch("completed", "cancelled"), watch("in_progress", null)]] });
  assert.equal(await main(["7"], w.io), 0);
  assert.ok(!w.lines.join("\n").includes("Robot watch"));
  assert.match(w.lines.at(-1), /^Live: /);
});

test("a run waits for an approval: says so once, then gives up after the wait and says how to go on", async () => {
  const w = world({ polls: [[workflow("Validate · Validar"), workflow("Release · Lançar versão", "waiting", null)]] });
  assert.equal(await main(["7", "--wait", "2"], w.io), 1);
  assert.equal(w.lines.filter((l) => /waits for an approval/.test(l)).length, 1);
  assert.match(w.lines.at(-1), /^Not live yet: still running after 2 minutes \(Release · Lançar versão\)\. Run again to keep following: npm run ship -- 7$/);
  assert.equal(w.lived(), 0);
});

test("the site or npm take a moment: the live check is tried again, and its last answer decides", async () => {
  const behind = { ok: false, lines: ["site  3.10.0  differs", "Not live: site."] };
  const slow = world({ lives: [behind, behind, { ok: true, lines: ["Live: specialist-agent 3.10.1."] }] });
  assert.equal(await main(["7"], slow.io), 0);
  assert.equal(slow.lived(), 3);
  assert.ok(!slow.lines.includes("Not live: site."));

  const never = world({ lives: [behind] });
  assert.equal(await main(["7"], never.io), 1);
  assert.equal(never.lines.at(-1), "Not live: site.");
  // Eleven tries, 30 seconds apart: five minutes.
  assert.equal(never.lived(), 11);
});

test("gh refuses the merge: the reason is printed and nothing is followed", async () => {
  const w = world({ views: [pr()], fail: "gh pr merge" });
  assert.equal(await main(["7"], w.io), 1);
  assert.match(w.lines.at(-1), /^#7 was not merged: gh: gh pr merge refused$/);
  assert.ok(!w.calls.some((c) => c.startsWith("gh run list")));
});

test("gh fails after the merge went through: what GitHub says decides, and the runs are followed", async () => {
  const w = world({ fail: "gh pr merge" });
  assert.equal(await main(["7"], w.io), 0);
  assert.match(w.lines.join("\n"), /merged: bbbbbbbbb/);
});

test("the merge commit takes a moment to show: the pull request is read again", async () => {
  const w = world({ views: [pr(), pr({ state: "MERGED" }), pr({ state: "MERGED", mergeCommit: { oid: MERGE } })] });
  assert.equal(await main(["7"], w.io), 0);
  assert.equal(w.calls.filter((c) => c.startsWith("gh pr view")).length, 3);
});

test("a wrong argument: exit 2 and the usage", async () => {
  const w = world();
  assert.equal(await main([], w.io), 2);
  assert.match(w.lines.at(-1), /^Usage: /);
  assert.equal(w.calls.length, 0);
});
