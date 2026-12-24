#!/usr/bin/env node
// Tests of the pull request policy (docs/specs/operations/method-gates.md R15 to R18), with made-up answers from the
// GitHub API in place of the network.
//   node --test tests/test-pr-policy.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmdirSync, symlinkSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "../scripts/is-main.mjs";
import { aiSignatures, earlierSlice, judge, main, untestedFix } from "../scripts/pr-policy.mjs";

const ana = { login: "ana", type: "User" };
const pull = (over = {}) => ({ number: 12, title: "feat(web): a slice", state: "open", user: ana, author_association: "MEMBER", labels: [], ...over });
const file = (filename, status = "modified", more = {}) => ({ filename, status, changes: status === "renamed" ? 0 : 3, ...more });
const ANA = { name: "Ana Lima", email: "ana@example.test" };
const commit = ({ author = ANA, committer = ANA, message = "feat(web): a thing\n\nWhy it changed.", login = "ana", committerLogin = login, sha = "a1b2c3d4e5f60718293a4b5c6d7e8f9012345678" } = {}) => ({
  sha,
  author: login ? { login } : null,
  committer: committerLogin ? { login: committerLogin } : null,
  commit: { author, committer, message },
});

// ---------- R15: at most three slices at a time

test("at most three slices at a time: the fourth pull request of the same person waits, and the oldest is named (R15)", () => {
  const later = pull({ number: 12 });
  const three = [pull({ number: 9, title: "feat(cli): the first slice" }), pull({ number: 10 }), pull({ number: 11 })];
  assert.equal(earlierSlice(later, [...three, later]).number, 9);
  // The second and the third pass: three slices run side by side.
  assert.equal(earlierSlice(later, [three[0], later]), null);
  assert.equal(earlierSlice(later, [three[0], three[1], later]), null);
  // The earlier ones are not held by the later one.
  assert.equal(earlierSlice(three[0], [...three, later]), null);
  assert.equal(earlierSlice(three[2], [...three, later]), null);
  assert.equal(earlierSlice(later, [later]), null);
  // Of several, the oldest is named.
  assert.equal(earlierSlice(later, [pull({ number: 11 }), pull({ number: 7 }), pull({ number: 8 }), later]).number, 7);
  // The login is compared as GitHub does, case ignored.
  assert.equal(earlierSlice(later, [7, 8, 9].map((number) => pull({ number, user: { login: "Ana", type: "User" } }))).number, 7);
});

test("at most three slices at a time: whoever can write counts; an outside contributor, a bot and someone else's pull request do not (R15)", () => {
  const earlier = [pull({ number: 9 }), pull({ number: 10 }), pull({ number: 11 })];
  for (const association of ["OWNER", "MEMBER", "COLLABORATOR"]) assert.equal(earlierSlice(pull({ author_association: association }), earlier).number, 9, association);
  for (const association of ["CONTRIBUTOR", "FIRST_TIME_CONTRIBUTOR", "FIRST_TIMER", "NONE"]) assert.equal(earlierSlice(pull({ author_association: association }), earlier), null, association);
  const dependabot = { login: "dependabot[bot]", type: "Bot" };
  assert.equal(earlierSlice(pull({ user: dependabot, author_association: "CONTRIBUTOR" }), [pull({ number: 3, user: dependabot })]), null);
  assert.equal(earlierSlice(pull({ user: dependabot, author_association: "MEMBER" }), [pull({ number: 3, user: dependabot })]), null, "a bot is never held");
  // Dependabot's and someone else's open pull requests are not the owner's slices.
  const others = [pull({ number: 3, user: dependabot }), pull({ number: 4, user: { login: "bia", type: "User" } }), pull({ number: 5, user: dependabot })];
  assert.equal(earlierSlice(pull(), others), null);
  assert.equal(earlierSlice(pull(), [...others, pull({ number: 9 }), pull({ number: 10 })]), null, "two of mine and three of others: still room");
});

test("at most three slices at a time: the urgent label lets the fourth pull request through (R15)", () => {
  const earlier = [pull({ number: 9 }), pull({ number: 10 }), pull({ number: 11 })];
  assert.equal(earlierSlice(pull({ labels: [{ name: "urgent" }] }), earlier), null);
  assert.equal(earlierSlice(pull({ labels: [{ name: "Urgent" }, { name: "manager" }] }), earlier), null);
  assert.equal(earlierSlice(pull({ labels: [{ name: "priority-high" }] }), earlier).number, 9);
});

// ---------- R16: a fix comes with a test

test("a fix comes with a test: a fix that changes code and no test file fails, naming the code (R16)", () => {
  const fix = pull({ title: "fix(cli): the backup keeps the file mode" });
  assert.deepEqual(untestedFix(fix, [file("packages/cli/src/backup.ts"), file("docs/USAGE.md")]), ["packages/cli/src/backup.ts"]);
  assert.deepEqual(untestedFix(pull({ title: "fix: the live check" }), [file("scripts/live.mjs", "modified")]), ["scripts/live.mjs"]);
  assert.deepEqual(untestedFix(pull({ title: "fix!: drop the old format" }), [file("apps/manager/src/interface/src/features/a/A.tsx")]), ["apps/manager/src/interface/src/features/a/A.tsx"]);
  assert.deepEqual(untestedFix(pull({ title: "Fix(web): the title" }), [file("apps/web/src/main.tsx", "added")]), ["apps/web/src/main.tsx"]);
  // Every kind of code file.
  const kinds = ["packages/core/src/a.ts", "apps/web/src/b.tsx", "apps/web/src/c.js", "scripts/d.mjs", "scripts/e.cjs"];
  assert.deepEqual(untestedFix(fix, kinds.map((k) => file(k))), kinds);
  // A file moved out of `src` was code there.
  assert.deepEqual(untestedFix(fix, [file("packages/core/lib/plan.ts", "renamed", { previous_filename: "packages/core/src/plan.ts" })]), ["packages/core/lib/plan.ts"]);
});

test("a fix comes with a test: any of the three kinds of test file is enough, but not a deleted one (R16)", () => {
  const fix = pull({ title: "fix(core): the plan skips a missing folder" });
  const code = file("packages/core/src/plan.ts");
  assert.deepEqual(untestedFix(fix, [code, file("packages/core/test/plan.test.ts")]), []);
  assert.deepEqual(untestedFix(fix, [code, file("apps/web/src/features/x/X.test.tsx", "added")]), []);
  assert.deepEqual(untestedFix(fix, [file("scripts/live.mjs"), file("tests/test-live.mjs")]), []);
  assert.deepEqual(untestedFix(fix, [code, file("packages/core/test/plan.test.ts", "removed")]), ["packages/core/src/plan.ts"]);
  // A test that was only moved proves nothing; moved and edited, it counts.
  assert.deepEqual(untestedFix(fix, [code, file("packages/core/test/b.test.ts", "renamed")]), ["packages/core/src/plan.ts"]);
  assert.deepEqual(untestedFix(fix, [code, file("packages/core/test/b.test.ts", "renamed", { changes: 6 })]), []);
  // A test helper is neither code under src nor a test.
  assert.deepEqual(untestedFix(fix, [code, file("packages/core/test/temp-folder.ts")]), ["packages/core/src/plan.ts"]);
  // A file under tests/ that is not a test-*.mjs, and a test-*.mjs somewhere else, are not test files.
  assert.deepEqual(untestedFix(fix, [code, file("tests/fixtures/test-data.mjs"), file("scripts/test-helper.mjs")]), ["packages/core/src/plan.ts", "scripts/test-helper.mjs"]);
});

test("a fix comes with a test: only a fix, and only code under src or scripts, asks for one (R16)", () => {
  const code = [file("packages/core/src/plan.ts")];
  for (const title of ["feat(core): a new plan", "refactor(core): the plan", "chore: fix the docs", "fixture: new data", "docs: fix a typo"]) assert.deepEqual(untestedFix(pull({ title }), code), [], title);
  const fix = pull({ title: "fix(web): the button color" });
  assert.deepEqual(untestedFix(fix, [file("apps/web/src/features/x/X.module.css"), file("apps/web/src/assets/logo.png")]), [], "a style or an image has no test to fail");
  assert.deepEqual(untestedFix(fix, [file("docs/USAGE.md"), file(".github/workflows/validate.yml"), file("data/config.json"), file("package.json")]), []);
  assert.deepEqual(untestedFix(fix, [file("apps/web/vite.config.ts"), file("packages/cli/test/temp-folder.ts")]), [], "code outside src and scripts");
  assert.deepEqual(untestedFix(fix, [file("apps/web/src/data/words.json"), file("scripts/names.json"), file("apps/web/src/index.html")]), [], "data and markup under src or scripts");
  // A deleted file is neither code nor a test: a fix that only removes asks for nothing.
  assert.deepEqual(untestedFix(fix, [file("scripts/old.mjs", "removed"), file("packages/core/src/legacy.ts", "removed"), file("packages/core/test/legacy.test.ts", "removed")]), []);
  assert.deepEqual(untestedFix(fix, []), []);
  // The type is read as the release reads it: only `fix`, right before the scope, the `!` or the colon.
  for (const title of ["fix (cli): a", "fix : a", "Fix the backup file mode", "hotfix(cli): a", "bugfix: a", "fix"]) assert.deepEqual(untestedFix(pull({ title }), code), [], title);
});

// ---------- R17: only people sign commits

test("only people sign commits: a person passes, and so does a subject that names an AI tool (R17)", () => {
  assert.deepEqual(aiSignatures([commit()]), []);
  assert.deepEqual(aiSignatures([commit({ message: "feat(cli): install for Claude Code, Cursor and Codex" })]), []);
  assert.deepEqual(aiSignatures([commit({ message: "Co-authored-by: Claude <noreply@anthropic.com>" })]), [], "the subject is not read");
  // The merge button and the web editor commit as GitHub.
  assert.deepEqual(aiSignatures([commit({ committer: { name: "GitHub", email: "noreply@github.com" }, committerLogin: "web-flow" })]), []);
  // A person next to the author is fine.
  assert.deepEqual(aiSignatures([commit({ message: "feat: a thing\n\nCo-authored-by: Bia Souza <bia@example.test>" })]), []);
  assert.deepEqual(aiSignatures([]), []);
});

test("only people sign commits: a name shared with a tool is still a person (R17)", () => {
  const people = [
    { name: "Claude Dupont", email: "claude.dupont@example.test" },
    { name: "Claude Aikman", email: "claude@example.test" },
    { name: "Devin Smith", email: "devin@example.test" },
    { name: "Jules Verne", email: "jules@example.test" },
    { name: "Aider Santos", email: "aider.santos@example.test" },
    // Someone who works at a vendor signs with a mailbox of their own.
    { name: "Jane Doe", email: "jane@anthropic.com" },
    { name: "Bob Dev", email: "bob@cursor.com" },
    { name: "Zach", email: "zach@warp.dev" },
  ];
  for (const author of people) {
    assert.deepEqual(aiSignatures([commit({ author, committer: author })]), [], author.name);
    assert.deepEqual(aiSignatures([commit({ message: `fix: a thing\n\nCo-authored-by: ${author.name} <${author.email}>` })]), [], author.name);
  }
});

test("only people sign commits: an AI tool as co-author fails, however the trailer is written (R17)", () => {
  const trailers = [
    "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>",
    "Co-authored-by: Claude <noreply@anthropic.com>",
    "co-authored-by: Cursor <cursoragent@cursor.com>",
    "Co-authored-by: Copilot <175728472+Copilot@users.noreply.github.com>",
    "Co-authored-by: aider (gpt-4o) <aider@aider.chat>",
    "Co-authored-by: opencode <noreply@opencode.ai>",
    "  Co-authored-by: Codex <codex@openai.com>  ",
    "Co-authored-by: Claude Code",
    // A tool that signs with a name alone, or with an address of its own.
    "Co-authored-by: Claude AI",
    "Co-authored-by: Claude 3.7 Sonnet",
    "Co-authored-by: Claude  Code",
    "Co-authored-by: Cursor",
    "Co-authored-by: Cursor AI",
    "Co-authored-by: GPT-5",
    "Co-authored-by: Gemini 2.5 Pro",
    "Co-authored-by: Windsurf",
    "Co-authored-by: Cline <cline@cline.bot>",
    "Co-authored-by: Kiro <noreply@kiro.dev>",
    // Aider adds itself to the name of the person.
    "Co-authored-by: Ana Lima (aider) <ana@example.test>",
    // A trailer written loosely is still a trailer.
    "Co-authored-by: Claude <noreply@anthropic.com>.",
    "Co-authored-by: Claude <noreply@anthropic.com> (AI)",
    "Co-authored-by : Claude <noreply@anthropic.com>",
    "Co-authored-by: Claude noreply@anthropic.com",
    "Co-authored-by: Ana Lima <ana@example.test>, Claude <noreply@anthropic.com>",
    "Co-authored-by:" + " ".repeat(3000) + "Claude <noreply@anthropic.com>",
  ];
  for (const trailer of trailers) {
    const found = aiSignatures([commit({ message: `feat: a thing\n\nBody.\r\n\r\n${trailer}` })]);
    assert.equal(found.length, 1, trailer);
    assert.equal(found[0].role, "co-author", trailer);
    assert.equal(found[0].sha, "a1b2c3d4e");
  }
  // Two tools on one line are two signatures.
  assert.equal(aiSignatures([commit({ message: "feat: a\n\nCo-authored-by: Claude <noreply@anthropic.com>; Cursor <cursoragent@cursor.com>" })]).length, 2);
  // Aider as author keeps the person's address and marks the name.
  assert.deepEqual(aiSignatures([commit({ author: { name: "Ana Lima (aider)", email: "ana@example.test" } })]).map((s) => s.role), ["author"]);
});

test("only people sign commits: a made-up line of any length is judged at once (R17)", () => {
  const started = performance.now();
  for (const line of ["Co-authored-by:" + " ".repeat(200_000) + "<", "Co-authored-by: " + "a@".repeat(100_000), "Generated with " + "[".repeat(200_000), "x".repeat(400_000)]) {
    assert.deepEqual(aiSignatures([commit({ message: `feat: a thing\n\n${line}` })]), []);
  }
  assert.ok(performance.now() - started < 5000, "a pattern ran long");
});

test("only people sign commits: an AI tool or a bot as author or committer fails; the two robots of the repository pass (R17)", () => {
  const cursor = { name: "Cursor Agent", email: "cursoragent@cursor.com" };
  assert.deepEqual(aiSignatures([commit({ author: cursor, login: "cursoragent", committerLogin: "ana" })]).map((s) => s.role), ["author"]);
  assert.deepEqual(aiSignatures([commit({ login: "ana", committerLogin: "cursoragent" })]).map((s) => s.role), ["committer"]);
  const copilot = { name: "copilot-swe-agent[bot]", email: "198982749+Copilot@users.noreply.github.com" };
  assert.deepEqual(aiSignatures([commit({ author: copilot, committer: copilot, login: "Copilot" })]).map((s) => s.role), ["author", "committer"]);
  // The API login gives a bot away even when the name in the commit does not.
  assert.deepEqual(aiSignatures([commit({ author: { name: "Devin", email: "devin@example.test" }, login: "devin-ai-integration[bot]", committerLogin: "ana" })]).map((s) => s.role), ["author"]);
  assert.deepEqual(aiSignatures([commit({ author: { name: "claude[bot]", email: "209825114+claude[bot]@users.noreply.github.com" }, login: null })]).map((s) => s.role), ["author"]);
  const dependabot = { name: "dependabot[bot]", email: "49699333+dependabot[bot]@users.noreply.github.com" };
  const github = { name: "GitHub", email: "noreply@github.com" };
  assert.deepEqual(aiSignatures([commit({ author: dependabot, committer: github, login: "dependabot[bot]", committerLogin: "web-flow", message: "chore(deps): bump x\n\nSigned-off-by: dependabot[bot] <support@github.com>" })]), []);
  const actions = { name: "github-actions[bot]", email: "41898282+github-actions[bot]@users.noreply.github.com" };
  assert.deepEqual(aiSignatures([commit({ author: actions, committer: actions, login: "github-actions[bot]" })]), []);
});

test("only people sign commits: a tool's 'Generated with' line fails; the same words about a script do not (R17)", () => {
  const signed = (line) => aiSignatures([commit({ message: `feat: a thing\n\n${line}` })]);
  const tools = [
    "🤖 Generated with [Claude Code](https://claude.com/claude-code)",
    "Generated with Claude Code",
    "generated with [opencode](https://opencode.ai)",
    "🤖 Generated by Copilot",
    "Generated  with\tClaude Code",
    "Auto-generated with Claude Code",
    "AI-generated with [Claude Code](https://claude.com/claude-code)",
    // A link to the vendor is enough, bare or under a name the list does not know.
    "Generated with https://ampcode.com/threads/T-1",
    "Generated with [a new agent](https://cursor.com/agents)",
  ];
  for (const line of tools) assert.deepEqual(signed(line).map((s) => s.role), ["line"], line);
  // This product is a catalog of AI tools: a line about a script names them without being signed by one.
  const scripts = [
    "Generated with scripts/data.mjs after the catalog changed.",
    "Generated by scripts/data.mjs after the Cursor entry changed.",
    "Generated with scripts/data.mjs: the Codex item gets its new version.",
    "Generated by the cursor of the paged reads.",
    "Generated with scripts/data.mjs (see [catalog data](docs/specs/core/catalog-data.md)).",
    "Generated with scripts/data.mjs (see [the docs](https://cursor.com/docs)).",
    "The catalog is generated with Claude Code installed.",
    "Regenerated with the new template.",
  ];
  for (const line of scripts) assert.deepEqual(signed(line), [], line);
});

// ---------- the verdict and the command

test("the verdict: one line per failing rule, each saying what to do (R15 to R17)", () => {
  const facts = {
    pr: pull({ title: "fix(cli): the backup" }),
    open: [pull({ number: 9, title: "feat(web): the first slice" }), pull({ number: 10 }), pull({ number: 11 })],
    files: [file("packages/cli/src/backup.ts")],
    commits: [commit({ message: "fix(cli): the backup\n\nCo-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>" })],
  };
  const lines = judge(facts);
  assert.equal(lines.length, 3);
  assert.match(lines[0], /^At most 3 slices at a time \(R15\): #9 "feat\(web\): the first slice" is the oldest of the 3 still open\..*npm run ship -- 9\), then run this again\..*"urgent" label to #12/);
  assert.match(lines[1], /^A fix comes with a test \(R16\): .*packages\/cli\/src\/backup\.ts.*tests\/test-\*\.mjs/);
  // The way out names the order: close this one first, or the new pull request would wait for it (R15).
  assert.match(lines[2], /^Only people sign commits \(R17\): a1b2c3d4e has an AI tool as co-author \(Claude Fable 5\.2 <noreply@anthropic\.com>\)\. Close this pull request, .* on a new branch, and open a new pull request\.$/);
  assert.deepEqual(judge({ pr: pull(), open: [pull()], files: [file("packages/cli/src/backup.ts")], commits: [commit()] }), []);
});

test("the verdict: a long list is cut after five, with the count of the rest (R16, R17)", () => {
  const files = Array.from({ length: 8 }, (_, i) => file(`packages/core/src/f${i}.ts`));
  const [line] = judge({ pr: pull({ title: "fix: many" }), open: [], files, commits: [] });
  assert.match(line, /f4\.ts and 3 more/);
  assert.ok(!line.includes("f5.ts"));
});

/** A made-up GitHub: what each read answers, and the reads that were made. */
function world({ pr = pull(), open = [pr], files = [], commits = [commit()], fail } = {}) {
  const asked = [];
  const lines = [];
  const answer = (name, value) => async (...args) => {
    asked.push([name, ...args]);
    if (fail === name) throw new Error("GitHub answered 403 to GET pulls/12");
    return value;
  };
  const gh = { pull: answer("pull", pr), openPulls: answer("openPulls", open), pullFiles: answer("pullFiles", files), pullCommits: answer("pullCommits", commits) };
  return { gh, asked, lines, out: (l) => lines.push(l) };
}

test("the command: a pull request that follows the rules exits with 0, after one read of each kind", async () => {
  const w = world();
  assert.equal(await main(["12"], w), 0);
  assert.deepEqual(w.asked.map((a) => a[0]).sort(), ["openPulls", "pull", "pullCommits", "pullFiles"]);
  assert.deepEqual(w.asked.find((a) => a[0] === "pullFiles"), ["pullFiles", "12"]);
  assert.equal(w.lines.length, 1);
  assert.match(w.lines[0], /^#12 by ana \(MEMBER\) follows the pull request policy/);
  assert.equal(await main(["#12"], world()), 0, "the number may come with #");
});

test("the command: a failing rule exits with 1 and prints each line under a fixed start", async () => {
  const w = world({ pr: pull({ title: "fix: a thing" }), open: [pull({ number: 9 }), pull({ number: 10 }), pull({ number: 11 })], files: [file("scripts/live.mjs")] });
  assert.equal(await main(["12"], w), 1);
  assert.equal(w.lines.length, 2);
  for (const line of w.lines) assert.match(line, /^policy: /);
});

test("the command: what comes from outside stays on one line, so it never starts a line of the log (R18)", async () => {
  const w = world({
    pr: pull({ title: "fix: a thing" }),
    open: [pull({ number: 9, title: "feat: a\n::error::made up\r\n::add-mask::x" }), pull({ number: 10 }), pull({ number: 11 })],
    files: [file("scripts/a\n::error::b.mjs")],
    commits: [commit({ author: { name: "Cursor\nAgent", email: "cursoragent@cursor.com" } })],
  });
  assert.equal(await main(["12"], w), 1);
  assert.equal(w.lines.length, 3);
  for (const line of w.lines) {
    assert.ok(!/[\r\n]/.test(line));
    assert.match(line, /^policy: /);
  }
  assert.match(w.lines[0], /"feat: a ::error::made up ::add-mask::x"/);
  assert.match(w.lines[1], /changes scripts\/a ::error::b\.mjs and no test file/);
});

test("the command: no number, a wrong one or a read that fails exits with 2 and judges nothing", async () => {
  for (const argv of [[], ["abc"], ["12", "13"], ["12; rm -rf ."]]) {
    const w = world();
    assert.equal(await main(argv, w), 2, JSON.stringify(argv));
    assert.equal(w.asked.length, 0);
    assert.match(w.lines.at(-1), /^Usage: node scripts\/pr-policy\.mjs <PR>$/);
  }
  for (const fail of ["pull", "openPulls", "pullFiles", "pullCommits"]) {
    const w = world({ fail, pr: pull({ title: "fix: a thing" }), files: [file("scripts/live.mjs")] });
    assert.equal(await main(["12"], w), 2, fail);
    assert.deepEqual(w.lines, ["pr-policy: could not read #12 on GitHub: GitHub answered 403 to GET pulls/12"]);
  }
});

test("the command, started for real: it answers through a link to the folder too, and never ends in silence (R18)", () => {
  const script = fileURLToPath(new URL("../scripts/pr-policy.mjs", import.meta.url));
  const started = (path) => spawnSync(process.execPath, [path], { encoding: "utf8" });
  const direct = started(script);
  assert.equal(direct.status, 2);
  assert.match(direct.stdout, /which pull request\?\r?\nUsage: node scripts\/pr-policy\.mjs <PR>/);
  // Node gives the module its real path and keeps the typed one in argv: the two differ through a link.
  const folder = mkdtempSync(join(tmpdir(), "sa-policy-"));
  const link = join(folder, "linked");
  symlinkSync(dirname(script), link, "junction");
  try {
    const linked = started(join(link, "pr-policy.mjs"));
    assert.equal(linked.status, 2);
    assert.match(linked.stdout, /^which pull request\?/);
    assert.ok(isMain(new URL("../scripts/pr-policy.mjs", import.meta.url).href, join(link, "pr-policy.mjs")));
  } finally {
    // Only the link is removed, never by a recursive delete: that could walk into the real folder.
    (process.platform === "win32" ? rmdirSync : unlinkSync)(link);
    rmdirSync(folder);
  }
  assert.ok(!isMain(new URL("../scripts/pr-policy.mjs", import.meta.url).href, fileURLToPath(import.meta.url)), "another file was started");
  assert.ok(!isMain(import.meta.url, ""), "nothing was started");
  assert.ok(!isMain(import.meta.url, join(tmpdir(), "sa-no-such-file.mjs")), "a file that is not there");
});