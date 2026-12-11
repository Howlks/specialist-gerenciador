// What an agent reads stays small: docs/specs/operations/method-gates.md R10 to R13.
//   node --test tests/test-context-budget.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** R12: the six modules. */
const MODULES = ["apps/manager", "apps/web", "packages/core", "packages/cli", "packages/sync", "packages/brand"];

/** R10: the limits in characters, line ends counted as one. */
const LIMITS = { root: 4500, module: 2000, status: 5000, flows: 7000, architecture: 6000, adr: 2500, spec: 16000, index: 20000 };

/**
 * R11: the specs above the limit, with their size when the list was made. One may not grow, and it leaves the list
 * when it fits. None is ever added: cut the new one instead.
 */
const LISTED = {
  "docs/specs/core/cli-open-and-agent.md": 21923,
  "docs/specs/manager/usage.md": 22601,
  "docs/specs/operations/catalog-security.md": 36649,
  "docs/specs/planned/advisor.md": 18380,
  "docs/specs/planned/analyze-outside-item.md": 19192,
  "docs/specs/planned/create-skill.md": 19865,
  "docs/specs/planned/english-names.md": 19902,
  "docs/specs/planned/manage-cursor-and-codex.md": 16745,
  "docs/specs/planned/rules-and-instructions.md": 16731,
  "docs/specs/planned/security-phase-2.md": 16508,
  "docs/specs/site/home-page.md": 17583,
};

/** The size R10 counts: the characters (code points) of the text, with its line ends as LF. */
const size = (text) => [...text.replace(/\r\n/g, "\n")].length;

const read = (root, path) => readFileSync(join(root, path), "utf8");
/** The files under a folder of the repository, in every subfolder, as paths with "/". */
const files = (root, dir) => (existsSync(join(root, dir)) ? readdirSync(join(root, dir), { recursive: true, withFileTypes: true }) : [])
  .filter((d) => d.isFile())
  .map((d) => relative(root, join(d.parentPath, d.name)).replaceAll("\\", "/"))
  .sort();

/**
 * The items under the line `## <heading>` of the registry, up to the next `#` or `##` heading: the lines that start
 * with a list marker ("- ", "* ", "+ ", "1. ", "1) "). A heading written twice counts both. Null with no such line.
 */
function items(text, heading) {
  let inside = false;
  let found = false;
  let count = 0;
  for (const line of text.replace(/\r\n/g, "\n").split("\n")) {
    if (/^#{1,2} /.test(line)) {
      inside = line.trim() === `## ${heading}`;
      found ||= inside;
    } else if (inside && /^(?:[-*+] |\d+[.)] )/.test(line)) count++;
  }
  return found ? count : null;
}

/** Every rule broken in a repository folder, each as a line that says what to do. Empty when all of R10 to R13 hold. */
function problems(root, listed = LISTED) {
  const out = [];
  const over = (path, limit, what, fix = "Cut it down.") => {
    const n = size(read(root, path));
    if (n > limit) out.push(`R10 ${path}: ${n} characters, the limit for ${what} is ${limit}. ${fix}`);
  };
  if (existsSync(join(root, "AGENTS.md"))) over("AGENTS.md", LIMITS.root, "the root AGENTS.md");
  for (const m of MODULES) {
    const agents = `${m}/AGENTS.md`;
    const claude = `${m}/CLAUDE.md`;
    if (!existsSync(join(root, agents))) out.push(`R12 ${agents} is missing: write what an agent needs to work in ${m}, in ${LIMITS.module} characters at most.`);
    else over(agents, LIMITS.module, "a module's AGENTS.md");
    if (!existsSync(join(root, claude)) || read(root, claude).trim() !== "@AGENTS.md") out.push(`R12 ${claude} must have only the line @AGENTS.md.`);
  }
  if (!existsSync(join(root, "docs/STATUS.md"))) out.push("R13 docs/STATUS.md is missing: bring it back from v3 (git checkout origin/v3 -- docs/STATUS.md).");
  else {
    over("docs/STATUS.md", LIMITS.status, "docs/STATUS.md");
    const status = read(root, "docs/STATUS.md");
    for (const heading of ["Queue", "Parked", "Delivered"]) {
      const n = items(status, heading);
      if (n === null) out.push(`R13 docs/STATUS.md has no line "## ${heading}": the registry keeps that heading, written exactly so.`);
      else if (heading !== "Parked" && n > 10) out.push(`R13 docs/STATUS.md has ${n} items under "${heading}", the limit is 10. ${heading === "Queue" ? "Park the ones at the bottom." : "Drop the oldest."}`);
    }
  }
  if (existsSync(join(root, "docs/FLOWS.md"))) over("docs/FLOWS.md", LIMITS.flows, "docs/FLOWS.md");
  if (existsSync(join(root, "docs/ARCHITECTURE.md"))) over("docs/ARCHITECTURE.md", LIMITS.architecture, "docs/ARCHITECTURE.md");
  for (const path of files(root, "docs/adr")) over(path, LIMITS.adr, "a file in docs/adr/");
  if (existsSync(join(root, "docs/specs/README.md"))) {
    over("docs/specs/README.md", LIMITS.index, "the spec index", "Shorten the text above the index or the first sentence of the planned specs, then run node scripts/spec-index.mjs --fix.");
  }
  const specs = files(root, "docs/specs").filter((p) => p.endsWith(".md") && p !== "docs/specs/README.md");
  for (const path of specs) {
    const n = size(read(root, path));
    const was = listed[path];
    if (was === undefined) {
      if (n > LIMITS.spec) out.push(`R10 ${path}: ${n} characters, the limit for a spec is ${LIMITS.spec}. Cut it down or split it; the list of R11 takes no new spec.`);
    } else if (n <= LIMITS.spec) out.push(`R11 ${path} fits now (${n} characters): take it out of the list in tests/test-context-budget.mjs.`);
    else if (n > was) out.push(`R11 ${path}: ${n} characters, it was ${was} and a listed spec may not grow. Cut what you added, or more.`);
  }
  for (const path of Object.keys(listed)) {
    if (!specs.includes(path)) out.push(`R11 ${path} is in the list but not in docs/specs/: take it out of the list in tests/test-context-budget.mjs.`);
  }
  return out;
}

test("this repository keeps to R10 to R13", () => {
  assert.deepEqual(problems(ROOT), []);
});

test("the list of R11 only shrinks from the eleven specs above the limit when it was made, none at or under it", () => {
  assert.ok(Object.keys(LISTED).length <= 11, "the list of R11 takes no new spec: cut the new one under the limit instead");
  assert.ok(Object.values(LISTED).every((n) => n > LIMITS.spec));
});

/** A made-up repository that keeps every rule; `change` adds or overwrites files (null deletes one). */
function repo(change = {}) {
  const root = mkdtempSync(join(tmpdir(), "context-budget-"));
  const files = {
    "AGENTS.md": "# Root\n",
    "docs/STATUS.md": "# Status\n\n## Now\n\n## Queue\n\n1. One\n2. Two\n\n## Parked\n\n- A\n\n## Delivered\n\n- B\n",
    "docs/FLOWS.md": "# Flows\n",
    "docs/ARCHITECTURE.md": "# Architecture\n",
    "docs/adr/0001-x.md": "# X\n",
    "docs/specs/README.md": "x".repeat(LIMITS.spec + 1),
    "docs/specs/core/a.md": "# A\n",
    "docs/specs/core/big.md": "x".repeat(LIMITS.spec + 10),
    ...Object.fromEntries(MODULES.flatMap((m) => [[`${m}/AGENTS.md`, `# ${m}\n`], [`${m}/CLAUDE.md`, "@AGENTS.md\n"]])),
    ...change,
  };
  for (const [path, text] of Object.entries(files)) {
    if (text === null) continue;
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}
const LIST = { "docs/specs/core/big.md": LIMITS.spec + 10 };
const check = (change, listed = LIST) => {
  const root = repo(change);
  try {
    return problems(root, listed);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

test("a made-up repository that keeps every rule has no problem; the index of the specs is not a spec", () => {
  assert.deepEqual(check({}), []);
});

test("R10: each limit, counted with line ends as one character", () => {
  assert.equal(size("a\r\nb"), 3);
  assert.equal(size("\u{1F600}"), 1);
  assert.deepEqual(check({ "packages/sync/AGENTS.md": "\u{1F600}".repeat(2000) }), []);
  assert.deepEqual(check({ "AGENTS.md": "x".repeat(4500) }), []);
  assert.deepEqual(check({ "AGENTS.md": "x\r\n".repeat(2250) }), []);
  assert.deepEqual(check({ "AGENTS.md": "x".repeat(4501) }), ["R10 AGENTS.md: 4501 characters, the limit for the root AGENTS.md is 4500. Cut it down."]);
  assert.deepEqual(check({ "packages/sync/AGENTS.md": "x".repeat(2001) }), ["R10 packages/sync/AGENTS.md: 2001 characters, the limit for a module's AGENTS.md is 2000. Cut it down."]);
  const long = `${"x".repeat(4968)}\n## Queue\n## Parked\n## Delivered\n`;
  assert.equal(size(long), 5001);
  assert.deepEqual(check({ "docs/STATUS.md": long }), ["R10 docs/STATUS.md: 5001 characters, the limit for docs/STATUS.md is 5000. Cut it down."]);
  assert.deepEqual(check({ "docs/FLOWS.md": "x".repeat(7001) }), ["R10 docs/FLOWS.md: 7001 characters, the limit for docs/FLOWS.md is 7000. Cut it down."]);
  assert.deepEqual(check({ "docs/ARCHITECTURE.md": "x".repeat(6000) }), []);
  assert.deepEqual(check({ "docs/ARCHITECTURE.md": "x".repeat(6001) }), ["R10 docs/ARCHITECTURE.md: 6001 characters, the limit for docs/ARCHITECTURE.md is 6000. Cut it down."]);
  assert.deepEqual(check({ "docs/specs/README.md": "x".repeat(20000) }), []);
  assert.deepEqual(check({ "docs/specs/README.md": "x".repeat(20001) }), ["R10 docs/specs/README.md: 20001 characters, the limit for the spec index is 20000. Shorten the text above the index or the first sentence of the planned specs, then run node scripts/spec-index.mjs --fix."]);
  assert.deepEqual(check({ "docs/adr/sub/0002-y.md": "x".repeat(2501) }), ["R10 docs/adr/sub/0002-y.md: 2501 characters, the limit for a file in docs/adr/ is 2500. Cut it down."]);
  assert.deepEqual(check({ "docs/specs/site/deep/b.md": "x".repeat(16001) }), ["R10 docs/specs/site/deep/b.md: 16001 characters, the limit for a spec is 16000. Cut it down or split it; the list of R11 takes no new spec."]);
  assert.deepEqual(check({ "docs/adr/notes.txt": "x".repeat(2501) }), ["R10 docs/adr/notes.txt: 2501 characters, the limit for a file in docs/adr/ is 2500. Cut it down."]);
  // A spec is a .md file; another file, or a folder whose name ends in .md, is not read as one.
  assert.deepEqual(check({ "docs/specs/site/b.md": "x".repeat(16000), "docs/specs/site/c.txt": "x".repeat(16001), "docs/specs/site/d.md/e.txt": "x" }), []);
});

test("R11: a listed spec may not grow, leaves the list when it fits, and the list names no spec that is gone", () => {
  assert.deepEqual(check({ "docs/specs/core/big.md": "x".repeat(LIMITS.spec + 5) }), []);
  assert.deepEqual(check({ "docs/specs/core/big.md": "x".repeat(LIMITS.spec + 11) }), ["R11 docs/specs/core/big.md: 16011 characters, it was 16010 and a listed spec may not grow. Cut what you added, or more."]);
  assert.deepEqual(check({ "docs/specs/core/big.md": "x".repeat(LIMITS.spec) }), ["R11 docs/specs/core/big.md fits now (16000 characters): take it out of the list in tests/test-context-budget.mjs."]);
  assert.deepEqual(check({ "docs/specs/core/big.md": null }, {}), []);
  assert.deepEqual(check({ "docs/specs/core/big.md": null }), ["R11 docs/specs/core/big.md is in the list but not in docs/specs/: take it out of the list in tests/test-context-budget.mjs."]);
});

test("R12: each of the six modules has its AGENTS.md and a CLAUDE.md with only @AGENTS.md", () => {
  for (const m of ["apps/manager", "apps/web", "packages/core", "packages/cli", "packages/sync", "packages/brand"]) {
    assert.deepEqual(check({ [`${m}/AGENTS.md`]: null }), [`R12 ${m}/AGENTS.md is missing: write what an agent needs to work in ${m}, in 2000 characters at most.`]);
  }
  for (const text of [null, "", "@AGENTS.md\nmore\n", "# Claude\n@AGENTS.md\n"]) {
    assert.deepEqual(check({ "packages/brand/CLAUDE.md": text }), ["R12 packages/brand/CLAUDE.md must have only the line @AGENTS.md."], String(text));
  }
  assert.deepEqual(check({ "packages/brand/CLAUDE.md": "@AGENTS.md" }), []);
  assert.deepEqual(check({ "packages/brand/CLAUDE.md": "@AGENTS.md\r\n" }), []);
});

test("R13: the registry has its three headings and at most ten items in the queue and ten delivered", () => {
  const status = (queue, parked, delivered) => `# Status\n\n## Queue\n\n${queue}\n## Parked\n\n${parked}\n## Delivered\n\n${delivered}`;
  const numbered = (n) => Array.from({ length: n }, (_, i) => `${i + 1}. item\n`).join("");
  const dashed = (n) => "- item\n".repeat(n);
  assert.deepEqual(check({ "docs/STATUS.md": status(numbered(10), dashed(15), dashed(10)) }), []);
  assert.deepEqual(check({ "docs/STATUS.md": status(numbered(11), "", dashed(10)) }), ['R13 docs/STATUS.md has 11 items under "Queue", the limit is 10. Park the ones at the bottom.']);
  assert.deepEqual(check({ "docs/STATUS.md": status("", "", dashed(11)) }), ['R13 docs/STATUS.md has 11 items under "Delivered", the limit is 10. Drop the oldest.']);
  const queue11 = 'R13 docs/STATUS.md has 11 items under "Queue", the limit is 10. Park the ones at the bottom.';
  // Every list marker counts, and a heading written twice counts both times.
  for (const marker of ["* ", "+ ", "1) ", "12. "]) {
    assert.deepEqual(check({ "docs/STATUS.md": status(`${marker}item\n`.repeat(11), "", "") }), [queue11], marker);
  }
  assert.deepEqual(check({ "docs/STATUS.md": `${status(numbered(6), "", "")}\n## Queue\n\n${numbered(5)}` }), [queue11]);
  // A line that continues an item, an item inside an item, or text that is not an item, does not count. The next `#`
  // or `##` heading ends the section, and a deeper one does not.
  assert.deepEqual(check({ "docs/STATUS.md": status(`${numbered(10)}  more of item 10\n  - a detail\nText.\n`, "", `${dashed(10)}\n# Other\n\n${dashed(5)}\n## Later\n\n${dashed(5)}`) }), []);
  assert.deepEqual(check({ "docs/STATUS.md": status(`${numbered(6)}\n### Later\n\n${numbered(5)}`, "", "") }), [queue11]);
  const missing = (heading) => `R13 docs/STATUS.md has no line "## ${heading}": the registry keeps that heading, written exactly so.`;
  assert.deepEqual(check({ "docs/STATUS.md": "# Status\n\n## Queue\n\n## Delivered\n" }), [missing("Parked")]);
  assert.deepEqual(check({ "docs/STATUS.md": "# Status\n\n### Queue\n\n## Parked\n\n## Delivered\n" }), [missing("Queue")]);
  assert.deepEqual(check({ "docs/STATUS.md": "# Status\n\n## Queue (top first)\n\n## Parked\n\n## Delivered\n" }), [missing("Queue")]);
  assert.deepEqual(check({ "docs/STATUS.md": null }), ["R13 docs/STATUS.md is missing: bring it back from v3 (git checkout origin/v3 -- docs/STATUS.md)."]);
});

test("the messages name the rule and the file: every problem starts with R10 to R13 and a path of the repository", () => {
  const root = repo({ "apps/web/AGENTS.md": null, "docs/specs/core/big.md": null });
  try {
    for (const line of problems(root, LIST)) {
      assert.match(line, /^R1[0-3] [\w./-]+/);
      assert.ok(!line.includes(root) && !line.includes(relative(ROOT, root)), line);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
