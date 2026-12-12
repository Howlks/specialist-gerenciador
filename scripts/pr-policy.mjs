#!/usr/bin/env node
// The pull request policy, the `policy` job of "Validate" (docs/specs/operations/method-gates.md R15 to R18):
// at most three slices at a time, a fix comes with a test, and only people sign commits.
// It only reads: the pull request, its files, its commits and the other open pull requests. It reads them anew on
// every run, so after a new label or a new title it is enough to run the job again. `ship` judges once more, with
// what GitHub has at that moment, before it merges.
//
// Usage (the job runs it with GITHUB_TOKEN and GITHUB_REPOSITORY; without a token it reads as anyone can):
//   node scripts/pr-policy.mjs <PR>     exits with 0 when every rule passes, 1 when one fails, 2 when it cannot read
import { DEFAULT_REPO, github, hasLabel } from "./github.mjs";
import { isMain } from "./is-main.mjs";

const USAGE = "Usage: node scripts/pr-policy.mjs <PR>";
/** The label that lets one more pull request through (R15). */
export const URGENT = "urgent";
/** How many slices one person keeps open at once, each in files the others do not touch (R15). */
export const PARALLEL = 3;
/** Who the one-slice rule is for: the people who can write to the repository. */
const WRITERS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);
/** The robots that sign commits in this repository (R17). */
const ROBOTS = new Set(["dependabot[bot]", "github-actions[bot]"]);
/** A title with the type `fix`, read as the release reads a commit (scripts/version.mjs): `fix:`, `fix(scope):`, `fix!:`. */
const FIX = /^fix(\([^)]*\))?!?:/i;
/**
 * A name only a tool signs with: "Claude Code", "Claude Opus 4.5", "Cursor Agent", "aider (gpt-4o)", "Ana Lima (aider)".
 * "Claude", "Devin" and "Jules" alone are first names of people too, and are left to the address.
 */
const AI_NAME = /^(claude (code|ai|opus|sonnet|haiku|fable|mythos|\d[\w.]*)\b.*|(github )?copilot\b.*|cursor( ai| agent)?|(openai )?codex\b.*|chatgpt\b.*|gpt-?\d.*|gemini( cli| ai| \d.*)?|devin ai|aider( \(.*\))?|.+ \(aider\)|windsurf|opencode|cline|roo code|kiro|google jules|amazon q\b.*)$/i;
/** The domains the vendors of the tools sign from and link to. */
const VENDORS = String.raw`anthropic\.com|claude\.ai|claude\.com|openai\.com|chatgpt\.com|cursor\.com|aider\.chat|opencode\.ai|ampcode\.com|warp\.dev|cognition\.ai|devin\.ai|codeium\.com|windsurf\.com|cline\.bot|kiro\.dev`;
/** A tool's address: a mailbox no person has, at a vendor's domain. `jane@anthropic.com` is a person. */
const AI_MAIL = new RegExp(String.raw`^(no-?reply|agent|bot|ai|cursoragent|aider|amp|codex|claude|opencode|devin|windsurf|cascade|cline|kiro)@(?:[\w-]+\.)*(?:${VENDORS})$`, "i");
/** A link to a vendor, as in "Generated with https://ampcode.com/threads/T-1". */
const AI_LINK = new RegExp(String.raw`^https?://(?:[\w-]+\.)*(?:${VENDORS})(?:[/?#]|$)`, "i");
/** GitHub accounts of tools that are not marked as a bot. */
const AI_LOGIN = new Set(["copilot", "cursoragent"]);
/** A tool named right after "Generated with": the line is the tool's signature. Later in the line it is only a word. */
const AI_FIRST = /^(claude|anthropic|(github )?copilot|cursor|codex|openai|chatgpt|gpt|gemini|devin|aider|windsurf|codeium|opencode|cline|kiro|amp)\b/i;
/** How many items a line lists before it says "and N more". */
const LISTED = 5;
/** No name, address or line is read past this many characters, so no pattern runs long on a made-up one. */
const CUT = 1000;

/** A title or a name on one line: what comes from outside never starts a line of the log (R18). */
const clean = (s) => String(s ?? "").replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, " ").trim();
/** A name, an address or a line with single spaces, then cut: padding with spaces hides nothing. */
const tidy = (s) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, CUT);
const listed = (items, joiner = ", ") => items.slice(0, LISTED).join(joiner) + (items.length > LISTED ? ` and ${items.length - LISTED} more` : "");

/** R15: the oldest earlier open pull request of the same person, when PARALLEL are open before this one; otherwise null. */
export function earlierSlice(pr, open) {
  if (pr.user?.type === "Bot" || !WRITERS.has(pr.author_association) || hasLabel(pr.labels, URGENT)) return null;
  const me = tidy(pr.user?.login).toLowerCase();
  const mine = (open || []).filter((o) => o.number < pr.number && tidy(o.user?.login).toLowerCase() === me);
  return mine.length >= PARALLEL ? mine.sort((a, b) => a.number - b.number)[0] : null;
}

const isTest = (f) => /\.test\.tsx?$/.test(f) || /^tests\/test-[^/]+\.mjs$/.test(f);
const isCode = (f) => /\.(ts|tsx|js|mjs|cjs)$/.test(f) && (/(^|\/)src\//.test(f) || f.startsWith("scripts/")) && !isTest(f);

/** R16: the code a fix changes with no test file beside it; empty when the rule passes. */
export function untestedFix(pr, files) {
  if (!FIX.test(String(pr.title ?? "").trim())) return [];
  // A deleted file is neither code nor a test: there is nothing left of it to test.
  const kept = (files || []).filter((f) => f.status !== "removed");
  // A test that was only moved proves nothing.
  if (kept.some((f) => isTest(f.filename) && (f.changes ?? 1) > 0)) return [];
  // A file moved out of `src` was code there.
  return kept.filter((f) => isCode(f.filename) || isCode(String(f.previous_filename ?? ""))).map((f) => f.filename);
}

/** Why a signature is not a person's, or "" when it is. */
function notAPerson(sign) {
  const [name, email, login] = [sign.name, sign.email, sign.login].map(tidy);
  const noreply = /^(?:\d+\+)?([^@]+)@users\.noreply\.github\.com$/i.exec(email)?.[1] ?? "";
  const handles = [name, login, noreply].map((h) => h.toLowerCase()).filter(Boolean);
  if (handles.some((h) => h.endsWith("[bot]") && !ROBOTS.has(h))) return "a bot";
  if (handles.some((h) => AI_LOGIN.has(h)) || AI_NAME.test(name) || AI_MAIL.test(email)) return "an AI tool";
  return "";
}

const shown = ({ name, email, login }) => clean([tidy(name), tidy(email) ? `<${tidy(email)}>` : "", !tidy(name) && !tidy(email) && login ? `@${tidy(login)}` : ""].filter(Boolean).join(" "));

/** The signatures of one `Co-authored-by` line. Usually one "Name <address>"; a comma, a note after it or a missing bracket change nothing. */
function coAuthors(rest) {
  return rest.split(/[,;]/).map((part) => {
    const email = (/[^\s<>()]+@[^\s<>()]+/.exec(part)?.[0] ?? "").replace(/[.:]+$/, "");
    const ends = [part.indexOf("<"), email ? part.indexOf(email) : -1].filter((i) => i >= 0);
    return { name: ends.length ? part.slice(0, Math.min(...ends)) : part, email };
  });
}

/** Whether a line of a commit body is a tool's "Generated with" line: the tool, or a link to its vendor, comes right after the words. */
function generatedByTool(line) {
  const m = /^[^\p{L}]*(?:(?:auto|ai)[- ])?generated (?:with|by) (.*)$/iu.exec(line);
  if (!m) return false;
  // "[Claude Code](https://claude.com/claude-code)", "**Cursor**", "https://ampcode.com/threads/T-1".
  const what = m[1].replace(/^[[(<"'`*_ ]+/, "");
  const link = /^\[[^\]]*\]\((\S+)/.exec(m[1])?.[1] ?? what;
  return AI_FIRST.test(what) || AI_LINK.test(link);
}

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
    for (const raw of String(c.commit?.message ?? "").split(/\r?\n/).slice(1)) {
      const line = tidy(raw);
      const trailer = /^co-authored-by ?:(.*)$/i.exec(line);
      if (trailer) {
        for (const who of coAuthors(trailer[1])) {
          const why = notAPerson(who);
          if (why) found.push({ sha, role: "co-author", why, who: shown(who) });
        }
      } else if (generatedByTool(line)) {
        found.push({ sha, role: "line", why: "an AI tool", who: clean(line) });
      }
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
      `At most ${PARALLEL} slices at a time (R15): #${earlier.number} "${clean(earlier.title)}" is the oldest of the ${PARALLEL} still open. Ship it or close it first (npm run ship -- ${earlier.number}), then run this again. ` +
        `For something that cannot wait, add the "${URGENT}" label to #${pr.number} and run this again.`,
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
        "Close this pull request, make these commits again under your own name and without that line on a new branch, and open a new pull request.",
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
  // Who was judged, and as what: the one-slice rule is only for who can write.
  const who = `${clean(facts.pr.user?.login) || "someone"} (${clean(facts.pr.author_association) || "no association"})`;
  if (!failures.length) out(`#${n} by ${who} follows the pull request policy: at most ${PARALLEL} slices at a time, a fix with its test, only people sign the commits.`);
  return failures.length ? 1 : 0;
}

if (isMain(import.meta.url)) process.exitCode = await main(process.argv.slice(2));
