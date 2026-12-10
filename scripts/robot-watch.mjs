#!/usr/bin/env node
// Nothing fails in silence (docs/specs/operations/method-gates.md R23): when a robot ends, a failure opens one issue for
// that workflow, or comments on the open one, and the next run that passes closes it.
// The "Robot watch" workflow runs it with the finished run in the environment. It only writes issues and their label,
// reads the jobs of a run, and uses only Node.
//
// Usage: WATCH_WORKFLOW=<name> WATCH_CONCLUSION=<conclusion> [WATCH_EVENT=<event>] [WATCH_URL=<run>] node scripts/robot-watch.mjs
// Exit: 0 done or nothing to do, 1 GitHub refused, 2 the run is missing.
import { ensureLabel, github, openWithLabel } from "./github.mjs";
import { isMain } from "./is-main.mjs";

export const ROBOT_LABEL = "robot";
const TITLE = "Robot failing · Robô falhando:";
/** A workflow name is the repository's own, or typed in "Run workflow": one line, 200 characters at most. */
const MAX_NAME = 200;
const FAILING = new Set(["failure", "timed_out", "startup_failure"]);
/** A job that did not pass. A job over its time limit ends as cancelled. */
const BROKEN_JOB = new Set([...FAILING, "cancelled"]);
const NOT_A_ROBOT = new Set(["pull_request", "pull_request_target"]);
const RUN_URL = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/actions\/runs\/(\d+)(\/attempts\/\d+)?$/;
/** The run an issue was opened for, as `openingBody` wrote it. */
const RUN_IN_BODY = /\/actions\/runs\/(\d+)/;

const oneLine = (text) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);

/** The title of the issue of a failing workflow. */
export const failingTitle = (workflow) => `${TITLE} ${oneLine(workflow)}`;

/**
 * What a finished run means: "failing", "passing" or "ignore" (skipped, or a check of a pull request).
 * A cancelled run fails only when the schedule started it: nobody was there to cancel it, so it ran out of time or
 * another run took its place. Started by hand, by a push or by another workflow, a cancel is someone's choice.
 */
export function verdict({ conclusion, event }) {
  if (NOT_A_ROBOT.has(event)) return "ignore";
  if (FAILING.has(conclusion) || (conclusion === "cancelled" && event === "schedule")) return "failing";
  return conclusion === "success" ? "passing" : "ignore";
}

/**
 * Whether the run that passed ran the jobs that failed in the run the issue was opened for. A workflow with two
 * schedules, or a run on another branch, ends in success without ever starting the job that is broken.
 */
async function ranWhatFailed(gh, issue, passing) {
  const failing = RUN_IN_BODY.exec(String(issue.body ?? ""))?.[1];
  if (!failing || !passing) return true;
  const broken = (await gh.runJobs(failing)).filter((j) => BROKEN_JOB.has(j.conclusion)).map((j) => j.name);
  if (!broken.length) return true;
  const passed = new Set((await gh.runJobs(passing)).filter((j) => j.conclusion === "success").map((j) => j.name));
  return broken.every((name) => passed.has(name));
}

function openingBody(workflow, conclusion, url) {
  const en = url ? `Run: ${url}` : "There is no link to the run: look for it under Actions.";
  const pt = url ? `Execução: ${url}` : "Sem o link da execução: procure na aba Actions.";
  return [
    `The workflow **${workflow}** ended with \`${conclusion}\`.`,
    en,
    "This issue closes by itself on the next run of this workflow that passes.",
    "---",
    `O workflow **${workflow}** terminou com \`${conclusion}\`.`,
    pt,
    "Esta issue fecha sozinha na próxima execução deste workflow que passar.",
  ].join("\n\n");
}

/** Opens, comments on or closes the issue of that workflow. Returns { action: "opened" | "commented" | "closed" | "kept" | "none", issue }. */
export async function watch(gh, { workflow, conclusion, event, url }) {
  const what = verdict({ conclusion, event });
  if (what === "ignore") return { action: "none", issue: null };
  const title = failingTitle(workflow);
  const link = RUN_URL.test(String(url ?? "")) ? url : "";
  if (what === "failing") await ensureLabel(gh, ROBOT_LABEL);
  const mine = (await openWithLabel(gh, ROBOT_LABEL)).filter((i) => i.title === title).sort((a, b) => a.number - b.number);
  if (what === "failing") {
    if (!mine.length) return { action: "opened", issue: (await gh.createIssue({ title, body: openingBody(oneLine(workflow), conclusion, link), labels: [ROBOT_LABEL] })).number };
    await gh.comment(mine[0].number, `Failed again (\`${conclusion}\`) · Falhou de novo: ${link || "no link · sem link"}`);
    return { action: "commented", issue: mine[0].number };
  }
  const passing = RUN_URL.exec(link)?.[1];
  const closed = [];
  for (const issue of mine) {
    if (!(await ranWhatFailed(gh, issue, passing))) continue;
    await gh.comment(issue.number, `Passing again · Voltou a passar: ${link || "no link · sem link"}`);
    await gh.updateIssue(issue.number, { state: "closed", state_reason: "completed" });
    closed.push(issue.number);
  }
  if (closed.length) return { action: "closed", issue: closed[0] };
  return mine.length ? { action: "kept", issue: mine[0].number } : { action: "none", issue: null };
}

const SAID = { opened: "Opened issue", commented: "Commented on issue", closed: "Closed issue", kept: "The jobs that failed did not run this time: left open issue" };

export async function main(env = process.env, io = {}) {
  const log = io.log ?? console.log;
  const run = { workflow: oneLine(env.WATCH_WORKFLOW), conclusion: oneLine(env.WATCH_CONCLUSION), event: oneLine(env.WATCH_EVENT), url: env.WATCH_URL };
  for (const [name, value] of [["WATCH_WORKFLOW", run.workflow], ["WATCH_CONCLUSION", run.conclusion]]) {
    if (!value) {
      log(`${name} is empty: the workflow passes the finished run through the environment.`);
      return 2;
    }
  }
  const gh = github({ token: env.GITHUB_TOKEN || env.GH_TOKEN || "", ...(env.GITHUB_REPOSITORY ? { repo: env.GITHUB_REPOSITORY } : {}), ...(io.fetchFn ? { fetchFn: io.fetchFn } : {}) });
  try {
    const { action, issue } = await watch(gh, run);
    log(`${run.workflow}: ${run.conclusion}. ${action === "none" ? "Nothing to do." : `${SAID[action]} #${issue}.`}`);
    return 0;
  } catch (error) {
    log(`${run.workflow}: ${run.conclusion}. ${error.message}`);
    return 1;
  }
}

if (isMain(import.meta.url)) process.exitCode = await main();
