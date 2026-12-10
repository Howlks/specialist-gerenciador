#!/usr/bin/env node
// The pull request policy, the `policy` job of "Validate" (docs/specs/operations/method-gates.md R15 to R18):
// one slice at a time, a fix comes with a test, and only people sign commits.
// It only reads: the pull request, its files, its commits and the other open pull requests. It reads them anew on
// every run, so after a new label or a new title it is enough to run the job again.
//
// Usage (the job runs it with GITHUB_TOKEN and GITHUB_REPOSITORY; without a token it reads as anyone can):
//   node scripts/pr-policy.mjs <PR>     exits with 0 when every rule passes, 1 when one fails, 2 when it cannot read
import { fileURLToPath } from "node:url";
import { DEFAULT_REPO, github, hasLabel } from "./github.mjs";

const USAGE = "Usage: node scripts/pr-policy.mjs <PR>";
/** The label that lets a second pull request through (R15). */
export const URGENT = "urgent";
/** Who the one-slice rule is for: the people who can write to the repository. */
const WRITERS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);
/** The robots that sign commits in this repository (R17). */
const ROBOTS = new Set(["dependabot[bot]", "github-actions[bot]"]);
/** A title that makes the pull request a fix: `fix:`, `fix(scope):`, `fix!:`. */
const FIX = /^fix[(!:]/i;
/** A name only a tool signs with. A first name alone ("Claude", "Devin") is left to the address: people have it too. */
const AI_NAME = /^(claude (code|opus|sonnet|haiku|fable|mythos)\b.*|github copilot|copilot|cursor agent|openai codex|codex|chatgpt|gemini cli|devin ai|aider\b.*|opencode|roo code|google jules|amazon q\b.*)$/i;
/** The addresses the tools sign with: the vendor's own domain. */
const AI_MAIL = /@(.+\.)?(anthropic\.com|openai\.com|cursor\.com|aider\.chat|opencode\.ai|ampcode\.com|warp\.dev|cognition\.ai|devin\.ai|codeium\.com|windsurf\.com)$/i;
/** GitHub accounts of tools that are not marked as a bot. */
const AI_LOGIN = new Set(["copilot", "cursoragent"]);
/** A word that names a tool: with it, a "Generated with" line is the tool's signature. */
const AI_WORD = /\b(claude|anthropic|copilot|cursor|codex|chatgpt|openai|gpt|gemini|devin|aider|windsurf|codeium|opencode|cline|kiro)\b/i;
/** How many items a line lists before it says "and N more". */
const LISTED = 5;

/** A title or a name on one line: what comes from outside never starts a line of the log (R18). */
const clean = (s) => String(s ?? "").replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim();
const lower = (s) => String(s ?? "").trim().toLowerCase();
const listed = (items, joiner = ", ") => items.slice(0, LISTED).join(joiner) + (items.length > LISTED ? ` and ${items.length - LISTED} more` : "");

/** R15: the earlier open pull request of the same person, when this one has to wait for it; otherwise null. */
export function earlierSlice(pr, open) {
  if (pr.user?.type === "Bot" || !WRITERS.has(pr.author_association) || hasLabel(pr.labels, URGENT)) return null;
  const mine = (open || []).filter((o) => o.number < pr.number && lower(o.user?.login) === lower(pr.user?.login));
  return mine.sort((a, b) => a.number - b.number)[0] ?? null;
}

const isTest = (f) => /\.test\.tsx?$/.test(f) || /^tests\/test-[^/]+\.mjs$/.test(f);
const isCode = (f) => /\.(ts|tsx|js|mjs|cjs)$/.test(f) && (/(^|\/)src\//.test(f) || f.startsWith("scripts/")) && !isTest(f);

/** R16: the code a fix changes with no test file beside it; empty when the rule passes. */
export function untestedFix(pr, files) {
  if (!FIX.test(String(pr.title ?? "").trim())) return [];
  const all = files || [];
  // A deleted test proves nothing.
  if (all.some((f) => f.status !== "removed" && isTest(f.filename))) return [];
  return all.map((f) => f.filename).filter(isCode);
}

/** Why a signature is not a person's, or "" when it is. */
function notAPerson({ name, email, login }) {
  const noreply = /^(?:\d+\+)?(.+)@users\.noreply\.github\.com$/i.exec(String(email ?? "").trim())?.[1];
  const handles = [name, login, noreply].map(lower).filter(Boolean);
  if (handles.some((h) => h.endsWith("[bot]") && !ROBOTS.has(h))) return "a bot";
  if (handles.some((h) => AI_LOGIN.has(h)) || AI_NAME.test(String(name ?? "").trim()) || AI_MAIL.test(String(email ?? "").trim())) return "an AI tool";
  return "";
}

const shown = ({ name, email, login }) => clean([name, email ? `<${email}>` : "", !name && !email && login ? `@${login}` : ""].filter(Boolean).join(" "));

/**
 * R17: every signature of the commits that is not a person's, as { sha, role, why, who }. The role is "author",
 * "committer", "co-author" (a `Co-authored-by` trailer) or "line" (a tool's "Generated with" line). The subject is
 * not read: this product's own subjects name AI tools.
 */
export function aiSignatures(commits) {
  const found = [];
  for (const c of commits || []) {
    const sha = String(c.sha ?? "").slice(0, 9);
    for (const role of ["author", "committer"]) {
      const who = { name: c.commit?.[role]?.name, email: c.commit?.[role]?.email, login: c[role]?.login };
      const why = notAPerson(who);
      if (why) found.push({ sha, role, why, who: shown(who) });
    }
    for (const line of String(c.commit?.message ?? "").split(/\r?\n/).slice(1)) {
      const trailer = /^\s*co-authored-by:\s*([^<]*?)\s*(?:<([^>]*)>)?\s*$/i.exec(line);
      if (trailer) {
        const who = { name: trailer[1], email: trailer[2] };
        const why = notAPerson(who);
        if (why) found.push({ sha, role: "co-author", why, who: shown(who) });
        continue;
      }
      const generated = /^[^\p{L}]*generated (?:with|by)\b(.*)$/iu.exec(line);
      if (generated && (/\[[^\]]+\]\(/.test(generated[1]) || AI_WORD.test(generated[1]))) found.push({ sha, role: "line", why: "an AI tool", who: clean(line) });
    }
  }
  return found;
}

/** Every rule that fails, one line each, with what to do. Empty when the pull request follows the policy. */
export function judge({ pr, open, files, commits }) {
  const failures = [];
  const earlier = earlierSlice(pr, open);
  if (earlier) {
    failures.push(
      `One slice at a time (R15): #${earlier.number} "${clean(earlier.title)}" is still open. Ship it or close it first (npm run ship -- ${earlier.number}). ` +
        `For something that cannot wait, add the "${URGENT}" label to #${pr.number} and run this job again.`,
    );
  }
  const untested = untestedFix(pr, files).map(clean);
  if (untested.length) {
    failures.push(
      `A fix comes with a test (R16): this pull request changes ${listed(untested)} and no test file (*.test.ts, *.test.tsx or tests/test-*.mjs). ` +
        "Add the test that fails without the fix.",
    );
  }
  const signed = aiSignatures(commits).map((s) => (s.role === "line" ? `${s.sha} carries the line of ${s.why} (${s.who})` : `${s.sha} has ${s.why} as ${s.role} (${s.who})`));
  if (signed.length) {
    failures.push(
      `Only people sign commits (R17): ${listed(signed, "; ")}. ` +
        "Make these commits again under your own name and without that line, on a new branch, and open a new pull request.",
    );
  }
  return failures;
}

/** Prints the verdict and returns the exit code: 0 follows the policy, 1 a rule fails, 2 a wrong argument or no answer from GitHub. */
export async function main(argv, { env = process.env, gh, out = console.log } = {}) {
  const n = String(argv[0] ?? "").replace(/^#/, "");
  if (argv.length !== 1 || !/^\d+$/.test(n)) {
    out(argv.length ? `not a pull request number: ${clean(argv.join(" "))}` : "which pull request?");
    out(USAGE);
    return 2;
  }
  const client = gh ?? github({ token: env.GITHUB_TOKEN || env.GH_TOKEN || "", repo: env.GITHUB_REPOSITORY || DEFAULT_REPO });
  let facts;
  try {
    const pr = await client.pull(n);
    facts = { pr, open: await client.openPulls(), files: await client.pullFiles(n), commits: await client.pullCommits(n) };
  } catch (e) {
    out(`pr-policy: could not read #${n} on GitHub: ${clean(e?.message || e)}`);
    return 2;
  }
  const failures = judge(facts);
  for (const line of failures) out(`policy: ${line}`);
  if (!failures.length) out(`#${n} follows the pull request policy: one slice at a time, a fix with its test, only people sign the commits.`);
  return failures.length ? 1 : 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await main(process.argv.slice(2));
