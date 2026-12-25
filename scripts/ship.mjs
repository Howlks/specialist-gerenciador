#!/usr/bin/env node
// The only way to merge a pull request into v3 (docs/specs/operations/delivery-commands.md R3, docs/adr/0002-v3-guard.md).
// It refuses a pull request with a failing, pending or missing check, or one that does not follow the pull request
// policy as GitHub has it at that moment (scripts/pr-policy.mjs), merges exactly the commit that was checked,
// follows the runs the merge starts ("Validate", "Release", "Publish site") and ends with the live check.
// It approves nothing: the `lancar` and `npm` environments of "Release" wait for the owner. The one thing it asks
// GitHub to do again is a run whose job no runner ever took: that is not a failure of the change.
//
// Usage:
//   node scripts/ship.mjs <PR> [--wait <minutes>]   exits with 0 only when the change is live
//   Run it again on a merged pull request to keep following its runs.
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "./is-main.mjs";
import { BRANCH, checkVersions } from "./live.mjs";
import { judge } from "./pr-policy.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = "Usage: npm run ship -- <PR> [--wait <minutes>]";
/** The checks a pull request must have, by the start of their name ("Validate · Validar", "Install test · … / ubuntu-latest …"). */
export const NEEDED = ["Validate", "Install test", "Pull request policy"];
const PASSED = new Set(["success", "skipped", "neutral"]);
/** Not part of a delivery, by the start of the name: the watch reports on the other runs, and its own run takes the head of `v3` as its commit. */
const NOT_FOLLOWED = ["Robot watch"];
/** How many times a run whose job GitHub never started is run again: up to its attempt 4, whoever asked for the others. */
const RERUNS = 3;
/** Between two looks at the runs, and between two tries of the live check. */
const POLL_MS = 20_000;
const LIVE_TRIES = 11;
/** The longest wait for the runs, in minutes. */
const MAX_WAIT = 720;
const LIVE_MS = 30_000;

// The file list of a large pull request comes with its patches and passes Node's default of 1 MB.
const exec = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 256 * 1024 * 1024 }).trim();
/** What a failed command said, on one line. */
const reason = (e) => String(e?.stderr || e?.message || e).split("\n").map((l) => l.trim()).filter(Boolean).join(" ") || "no reason given";

/** The pull request number and the minutes to wait for the runs. Throws on anything else. */
export function parseArgs(argv) {
  if (!argv.length) throw new Error("which pull request?");
  const pr = argv[0].replace(/^#/, "");
  if (!/^\d+$/.test(pr)) throw new Error(`not a pull request number: ${argv[0]}`);
  let wait = 45;
  if (argv.length > 1) {
    if (argv[1] !== "--wait") throw new Error(`unknown argument: ${argv[1]}`);
    wait = Number(argv[2]);
    if (!argv[2] || argv.length > 3 || !(wait > 0 && wait <= MAX_WAIT)) throw new Error(`--wait needs a number of minutes, ${MAX_WAIT} at most`);
  }
  return { pr, wait };
}

/** One entry per check: a workflow that ran again leaves its earlier attempt in the list, and only the latest counts. */
function latest(rollup) {
  const byName = new Map();
  for (const c of rollup || []) {
    const key = `${c.workflowName || ""}/${c.name || c.context || ""}`;
    const seen = byName.get(key);
    if (!seen || String(c.startedAt || "") >= String(seen.startedAt || "")) byName.set(key, c);
  }
  return [...byName.values()];
}

/** Sorts the checks of a pull request: still running, ended without success, and the needed ones with no success. */
export function judgeChecks(rollup) {
  const checks = latest(rollup).map((c) => {
    const status = c.__typename === "StatusContext";
    const result = String((status ? c.state : c.conclusion) || "").toLowerCase();
    const running = status ? ["pending", "expected"].includes(result) : c.status !== "COMPLETED";
    return { name: c.name || c.context || "unnamed check", result, running };
  });
  return {
    pending: checks.filter((c) => c.running).map((c) => c.name),
    failing: checks.filter((c) => !c.running && !PASSED.has(c.result)).map((c) => c.name),
    missing: NEEDED.filter((need) => !checks.some((c) => c.name.startsWith(need) && c.result === "success")),
  };
}

/**
 * Whether a run that ended in failure only failed because GitHub never started one of its jobs: every job that did not
 * pass was cancelled without one step, so no runner took it. A job stopped by a time limit has steps, and a job cut
 * short by another one's failure has that failure next to it. `jobs` is what `gh run view --json jobs` gives.
 */
export function neverStarted(jobs) {
  const stopped = (Array.isArray(jobs) ? jobs : []).filter((j) => !PASSED.has(j?.conclusion));
  return stopped.length > 0 && stopped.every((j) => j?.conclusion === "cancelled" && Array.isArray(j.steps) && !j.steps.length);
}

/** Why this pull request is not merged, with what to do, or "" when it can be. */
function refusal(view) {
  const n = view.number;
  if (view.state !== "OPEN") return `#${n} is ${view.state.toLowerCase()}: there is nothing to merge.`;
  if (view.isDraft) return `#${n} is a draft. Mark it ready first: gh pr ready ${n}`;
  if (view.baseRefName !== BRANCH) return `#${n} targets ${view.baseRefName}, not ${BRANCH}.`;
  if (view.mergeable === "CONFLICTING") return `#${n} has conflicts with ${BRANCH}. Merge origin/${BRANCH} into the branch and push.`;
  const { pending, failing, missing } = judgeChecks(view.statusCheckRollup);
  if (failing.length) return `#${n} has failing checks: ${failing.join(", ")}. Fix them: a red pull request is not merged.`;
  if (pending.length) return `#${n} has checks still running: ${pending.join(", ")}. Wait for them: gh pr checks ${n} --watch`;
  if (missing.length) return `#${n} has no successful "${missing.join('" and "')}" check. Push a commit or run the workflow again, then try once more.`;
  return "";
}

/**
 * The pull request policy, judged with what GitHub has now: the check on the pull request is as old as its last run,
 * and a new title, a label or another pull request that was opened again start no run. Returns the failing rules.
 */
function policyNow(pr, repo, run) {
  const one = (path) => JSON.parse(run("gh", ["api", `repos/${repo}/${path}`]));
  // With --jq ".[]", gh prints one item per line, whatever the number of pages.
  const all = (path) => run("gh", ["api", `repos/${repo}/${path}`, "--paginate", "--jq", ".[]"]).split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
  return judge({ pr: one(`pulls/${pr}`), open: all("pulls?state=open&per_page=100"), files: all(`pulls/${pr}/files?per_page=100`), commits: all(`pulls/${pr}/commits?per_page=100`) });
}

/** Waits for the runs of the merge commit. Returns "" when all ended well, or the line that says why not. */
async function follow(sha, pr, { repo, run, out, sleep, now, wait }) {
  const deadline = now() + wait * 60_000;
  const told = new Set();
  /** The attempt of each run asked to run again, by its number: until GitHub shows a newer one, the run is on its way. */
  const asked = new Map();
  /**
   * What a run that ended without success is, by reading only: "asked" when it was asked to run again and GitHub still
   * shows the attempt that failed (the new one takes a moment to show); "unstarted" when it failed only because GitHub
   * never started one of its jobs; "failed" otherwise. A run that was cancelled, or in which somebody refused an
   * approval, is somebody's decision: it is never run again. Unstarted runs come with the names of the jobs.
   */
  const sort = (r) => {
    if (asked.get(r.databaseId) === r.attempt) return { kind: "asked" };
    if (r.conclusion !== "failure") return { kind: "failed" };
    try {
      const { jobs } = JSON.parse(run("gh", ["run", "view", String(r.databaseId), "-R", repo, "--json", "jobs"]));
      if (!neverStarted(jobs)) return { kind: "failed" };
      const reviews = JSON.parse(run("gh", ["api", `repos/${repo}/actions/runs/${r.databaseId}/approvals`]));
      if (!Array.isArray(reviews) || reviews.some((x) => x?.state === "rejected")) return { kind: "failed" };
      return { kind: "unstarted", names: jobs.filter((j) => j.conclusion === "cancelled").map((j) => `"${j.name}"`).join(", ") };
    } catch (e) {
      out(`${r.workflowName}: why it failed could not be read: ${reason(e)}`);
      return { kind: "failed" };
    }
  };
  let listed = -1;
  for (;;) {
    const listedNow = JSON.parse(run("gh", ["run", "list", "-R", repo, "--commit", sha, "--limit", "30", "--json", "workflowName,status,conclusion,url,databaseId,attempt"]));
    const runs = listedNow.filter((r) => !NOT_FOLLOWED.some((name) => r.workflowName.startsWith(name)));
    const ended = runs.filter((r) => r.status === "completed" && !PASSED.has(r.conclusion)).map((r) => ({ ...r, ...sort(r) }));
    // A run that really failed ends it before anything runs again: the owner is not asked to approve a release of a
    // commit whose other run failed.
    const failed = ended.filter((r) => r.kind === "failed");
    if (failed.length) {
      for (const r of failed) out(`${r.workflowName}  ${r.conclusion}  ${r.url}`);
      return "Not live: a run of the merge commit failed. Fix it in a new pull request, or roll back (docs/PUBLISHING.md).";
    }
    // GitHub counts the attempts, so the limit holds across runs of `ship` and reruns asked by hand. Past it, nothing
    // more runs again.
    const unstarted = ended.filter((r) => r.kind === "unstarted");
    const later = (r) => `Later: gh run rerun ${r.databaseId} -R ${repo} --failed`;
    let stuck = false;
    for (const r of unstarted.filter((r) => r.attempt > RERUNS)) {
      out(`${r.workflowName}: GitHub did not start a job in ${r.attempt} attempts. ${later(r)}`);
      stuck = true;
    }
    for (const r of stuck ? [] : unstarted) {
      try {
        run("gh", ["run", "rerun", String(r.databaseId), "-R", repo, "--failed"]);
      } catch (e) {
        out(`${r.workflowName}: GitHub never started a job, and it could not be run again: ${reason(e)}. ${later(r)}`);
        stuck = true;
        continue;
      }
      asked.set(r.databaseId, r.attempt);
      out(`${r.workflowName}: GitHub never started ${r.names} (cancelled with no step). Its failed jobs run again, try ${r.attempt} of ${RERUNS}: ${r.url}`);
    }
    if (stuck) return `Not live: GitHub never started a job of the merge commit, which is not the change's fault. Run it again later (the lines above), then: npm run ship -- ${pr}`;
    const open = [...runs.filter((r) => r.status !== "completed"), ...ended];
    for (const r of open.filter((r) => r.status === "waiting" && !told.has(r.url))) {
      told.add(r.url);
      out(`${r.workflowName} waits for an approval: ${r.url}`);
    }
    // "Validate" runs on every push to the branch: until it shows, GitHub has not listed the runs of this commit yet.
    // And the list must be the same on two looks in a row: a run that shows up late is still followed.
    const settled = !open.length && runs.length === listed && runs.some((r) => r.workflowName.startsWith(NEEDED[0]));
    listed = runs.length;
    if (settled) {
      for (const r of runs) out(`${r.workflowName}  ${r.conclusion}`);
      return "";
    }
    if (now() >= deadline) {
      const names = open.map((r) => r.workflowName).join(", ") || "no run listed yet";
      return `Not live yet: still running after ${wait} minutes (${names}). Run again to keep following: npm run ship -- ${pr}`;
    }
    await sleep(POLL_MS);
  }
}

/** Merges and follows. Returns the exit code: 0 live, 1 refused or not live. */
async function ship({ pr, wait }, io) {
  const { run, out, sleep, live } = io;
  const repo = run("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]);
  const read = () => JSON.parse(run("gh", ["pr", "view", pr, "-R", repo, "--json", "number,title,state,isDraft,baseRefName,headRefOid,mergeable,mergeCommit,statusCheckRollup"]));
  let view = read();
  if (view.state === "MERGED") {
    out(`#${view.number} is already merged: following its merge commit.`);
  } else {
    const why = refusal(view);
    if (why) return out(why), 1;
    const broken = policyNow(pr, repo, run);
    if (broken.length) {
      for (const line of broken) out(`policy: ${line}`);
      return out(`#${view.number} does not follow the pull request policy as it is now. Fix it, then: npm run ship -- ${pr}`), 1;
    }
    out(`#${view.number} ${view.title}: every check passed.`);
    let failure = null;
    try {
      // -R keeps gh away from the local branches; --match-head-commit merges only what the checks saw.
      run("gh", ["pr", "merge", pr, "-R", repo, "--merge", "--delete-branch", "--match-head-commit", view.headRefOid]);
    } catch (e) {
      failure = e;
    }
    // What GitHub says decides: gh can fail after the merge went through, and the merge commit takes a moment to show.
    view = read();
    for (let i = 1; i < 5 && view.state === "MERGED" && !view.mergeCommit?.oid; i++) {
      await sleep(3_000);
      view = read();
    }
    if (view.state !== "MERGED") return out(`#${view.number} was not merged: ${failure ? reason(failure) : "GitHub still shows it open"}`), 1;
  }
  const sha = view.mergeCommit?.oid;
  if (!sha) return out(`#${view.number} has no merge commit yet. Run again: npm run ship -- ${pr}`), 1;
  out(`merged: ${sha.slice(0, 9)}`);
  const stuck = await follow(sha, pr, { ...io, repo, wait });
  if (stuck) return out(stuck), 1;
  // npm and the site's cache take a moment to show a new version.
  let state = await live();
  for (let i = 1; i < LIVE_TRIES && !state.ok; i++) {
    await sleep(LIVE_MS);
    state = await live();
  }
  for (const line of state.lines) out(line);
  return state.ok ? 0 : 1;
}

/** Prints what happens and returns the exit code: 0 live, 1 refused or not live, 2 for a wrong argument. */
export async function main(argv, { run = exec, out = console.log, sleep = (ms) => new Promise((done) => setTimeout(done, ms)), now = Date.now, live = () => checkVersions() } = {}) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    out(e.message);
    out(USAGE);
    return 2;
  }
  try {
    return await ship(args, { run, out, sleep, now, live });
  } catch (e) {
    out(`ship: ${reason(e)}`);
    return 1;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
