#!/usr/bin/env node
// "Done means live": is the version on the branch the one people get?
// Compares the version in package.json on origin/v3 with the npm package and with the site's app.json, the file the
// installed agent updates itself from (docs/specs/operations/method-gates.md R22). It only reads: git, the npm registry,
// the site and, for --site, `gh`.
//
// Usage:
//   node scripts/live.mjs                   one line per target; exits with 1 when one differs or does not answer
//   node scripts/live.mjs --site <commit>   passes when the last "Publish site" run for that commit ended in success
//                                           (a merge that releases no version still publishes the site)
import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** The branch the product is released from. */
export const BRANCH = "v3";
/** The workflow that publishes the site. */
export const SITE_WORKFLOW = "publicar-site.yml";
const USAGE = "Usage: node scripts/live.mjs [--site <commit>]";

const exec = (cmd, args) => execFileSync(cmd, args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
/** The last line of what a command or a request said when it failed. */
const reason = (e) => String(e?.stderr || e?.cause?.message || e?.message || e).trim().split("\n").filter(Boolean).at(-1) || "no reason given";
const label = (name) => name.padEnd(6);

/** `--site <commit>` or nothing. Throws on anything else. */
export function parseArgs(argv) {
  if (!argv.length) return { site: null };
  if (argv[0] !== "--site") throw new Error(`unknown argument: ${argv[0]}`);
  if (!argv[1] || argv.length > 2) throw new Error("--site needs a commit");
  return { site: argv[1] };
}

/** The version, the npm name and the site address as they are on the remote branch, not in this checkout. */
function readBranch(run) {
  run("git", ["fetch", "--quiet", "origin", BRANCH]);
  const show = (file) => JSON.parse(run("git", ["show", `origin/${BRANCH}:${file}`]));
  const { version } = show("package.json");
  const { name } = show("packages/cli/package.json");
  const site = String(show("data/config.json").marca?.url || "").replace(/\/+$/, "");
  if (!version || !name || !site) throw new Error("no version, package name or site address on the branch");
  return { version, name, site };
}

/** The version a JSON address carries, picked by `pick`. Throws with the reason when there is none. */
async function readVersion(url, pick, f) {
  const res = await f(url, { headers: { accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const version = pick(await res.json());
  if (!version) throw new Error("no version in the answer");
  return String(version);
}

/** The branch's version against npm and the site. `lines` is what to print; `ok` only when both carry it. */
export async function checkVersions({ run = exec, f = globalThis.fetch } = {}) {
  let branch;
  try {
    branch = readBranch(run);
  } catch (e) {
    return { ok: false, lines: [`${label("v3")}no answer (${reason(e)})`, "Not live: v3."] };
  }
  const targets = [
    ["npm", `https://registry.npmjs.org/${branch.name}/latest`, (j) => j.version],
    // `?v=` asks past the copy of the previous version that the site's cache may still hold.
    ["site", `${branch.site}/app.json?v=${branch.version}`, (j) => j.app?.versao],
  ];
  const read = await Promise.all(targets.map(([, url, pick]) => readVersion(url, pick, f).then((v) => ({ v }), (e) => ({ e }))));
  const lines = [`${label("v3")}${branch.version}`];
  const behind = [];
  read.forEach((r, i) => {
    const name = targets[i][0];
    const same = r.v === branch.version;
    if (!same) behind.push(name);
    lines.push(label(name) + (r.e ? `no answer (${reason(r.e)})` : `${r.v}  ${same ? "ok" : "differs"}`));
  });
  lines.push(behind.length ? `Not live: ${behind.join(", ")}.` : `Live: ${branch.name} ${branch.version}.`);
  return { ok: !behind.length, lines };
}

/** The last "Publish site" run for a commit: live only when it ended in success. */
export function checkSite(commit, { run = exec } = {}) {
  let sha;
  try {
    sha = run("git", ["rev-parse", "--verify", `${commit}^{commit}`]);
  } catch (e) {
    return { ok: false, lines: [`${label("site")}no answer (${reason(e)})`, `Not live: the commit ${commit} could not be read.`] };
  }
  const short = sha.slice(0, 9);
  let state;
  try {
    const [last] = JSON.parse(run("gh", ["run", "list", "--workflow", SITE_WORKFLOW, "--commit", sha, "--limit", "1", "--json", "status,conclusion,url"]));
    state = last ? `${last.status === "completed" ? last.conclusion : last.status}  ${last.url}` : 'no "Publish site" run';
  } catch (e) {
    state = `no answer (${reason(e)})`;
  }
  const ok = state.startsWith("success  ");
  return { ok, lines: [`${label("site")}${short}  ${state}`, ok ? `Live: the site was published for ${short}.` : `Not live: the site publishing for ${short} did not end in success.`] };
}

/** Prints the lines and returns the exit code: 0 live, 1 not live, 2 for a wrong argument. */
export async function main(argv, { run = exec, f = globalThis.fetch, out = console.log } = {}) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    out(e.message);
    out(USAGE);
    return 2;
  }
  const { ok, lines } = args.site ? checkSite(args.site, { run }) : await checkVersions({ run, f });
  for (const line of lines) out(line);
  return ok ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) process.exitCode = await main(process.argv.slice(2));
