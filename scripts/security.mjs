#!/usr/bin/env node
// Daily scan of the code of every catalog item's repository, of any kind.
// Usage: node scripts/security.mjs              (only what changed since last time)
//      node scripts/security.mjs --forcar     (scans everything again)
//      node scripts/security.mjs --so a,b     (only these ids)
//      node scripts/security.mjs --falhar-em-risco   (does not write; exits with an error if any item ends up at risk)
// Downloads only the small text files (shallow clone), looks for dangerous patterns and saves to data/security.json (with the clone's commit, 30 days of history and the released commit).
// The packages each item runs through npx or uvx are checked every time in the registry (npm, PyPI) and in the OSV vulnerability database:
// a package can become dangerous without the repository changing. SA_NO_NET=1 skips this part.
// The checks that do not depend on the code (source, license, maintenance...) are done in the build.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { estimateTokens, parseFrontmatter } from "specialist-context";
import { buildPublicCatalog, effectiveLevel } from "./public-catalog.mjs";
import { IGNORE, shouldScan, isRelevant, isBinary, isOtherSource, isPackageJson, isInstructions, citedFiles, readOrder, changedScripts, accessChanges, HOOKS_JSON, PLUGIN_JSON, itemPackages, withPackageFindings, packagesByRepo, rescanRecord, skippedRecord, overSizeLimit, agentFilesOf, ruleFilesOf, filesSha256, releaseAll, shouldSkip, RULES_VERSION } from "./security-rules.mjs";
import { scanReadFiles, checkPackages, MAX_FINDINGS } from "./security-read.mjs";
import { cloneTokens } from "../packages/core/src/node/catalog-tokens.ts";
import { linkedToRead, unreadFindings } from "./security-rules.mjs";
import { followLinks, isLfsPointer, namedPaths, parseTree, submodulesOf } from "./security-links.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "data", "security.json");
const MAX_BLOB = 300 * 1024;
const MAX_FILES = 1500;
const MANIFEST = /(^|\/)(\.mcp|\.claude-plugin\/plugin)\.json$/;
const MARKETPLACE = ".claude-plugin/marketplace.json";

function run(cmd, args, { cwd, timeout = 180000, encoding = "utf8" } = {}) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, GIT_TERMINAL_PROMPT: "0" } });
    const out = [];
    let err = "";
    const t = setTimeout(() => p.kill("SIGKILL"), timeout);
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (code) => {
      clearTimeout(t);
      const buf = Buffer.concat(out);
      resolve({ code, out: encoding ? buf.toString(encoding) : buf, err });
    });
    p.on("error", () => {
      clearTimeout(t);
      resolve({ code: -1, out: "", err: "spawn" });
    });
  });
}

async function head(repo) {
  const r = await run("git", ["ls-remote", `https://github.com/${repo}`, "HEAD"], { timeout: 30000 });
  return /^([0-9a-f]{40})/.exec(r.out)?.[1] || null;
}

// Shallow clone, without downloading large files, and reads only the files that matter (scanReadFiles).
// The commit is the clone's own HEAD (40 hex), the one whose files were read; `git ls-remote` only decides whether to
// read again. `base` replaces https://github.com (the tests use a local file:// repository).
export async function scanRepo(repo, { base = "https://github.com", maxFiles = MAX_FILES, agentFiles = [], ruleFiles = [] } = {}) {
  const agents = new Set(agentFiles);
  const dir = mkdtempSync(join(tmpdir(), "sa-seg-"));
  try {
    const c = await run("git", ["clone", "--quiet", "--depth", "1", `--filter=blob:limit=${MAX_BLOB}`, "--no-checkout", `${base}/${repo}`, "r"], { cwd: dir });
    if (c.code !== 0) return { erro: "clone" };
    const r = join(dir, "r");
    const commit = /^([0-9a-f]{40})\s*$/.exec((await run("git", ["rev-parse", "HEAD"], { cwd: r, timeout: 30000 })).out)?.[1];
    if (!commit) return { erro: "clone" };
    // -z and core.quotePath=false: the real path, never git's C-quoted form ("caf\303\251"), even with accents.
    const ls = await run("git", ["-c", "core.quotePath=false", "ls-tree", "-r", "-l", "-z", commit], { cwd: r });
    const tree = [];
    for (const line of ls.out.split("\0")) {
      const m = /^(\d+) blob ([0-9a-f]+)\s+(\d+|-)\t(.+)$/s.exec(line);
      if (m) tree.push({ blob: m[2], size: Number(m[3]), caminho: m[4], link: m[1] === "120000" });
    }
    const readBlob = async (a) => {
      const t = await run("git", ["cat-file", "-p", a.blob], { cwd: r, timeout: 30000 });
      return t.code === 0 ? t.out : null;
    };
    // A rule is read on its own, as an instruction, at the commit the catalog installs (core/rules-in-catalog.md R6).
    const rules = {};
    const ruleTokens = {};
    for (const { file, commit: at } of ruleFiles) {
      if (at !== commit && (await run("git", ["fetch", "--quiet", "--depth", "1", `--filter=blob:limit=${MAX_BLOB}`, "origin", at], { cwd: r })).code !== 0) continue;
      const m = /^\d+ blob ([0-9a-f]+)\s+(\d+)\t/.exec((await run("git", ["ls-tree", "-l", "-z", at, "--", file], { cwd: r, timeout: 30000 })).out);
      const texto = m && Number(m[2]) <= MAX_BLOB ? await readBlob({ blob: m[1] }) : null;
      if (texto == null) continue;
      const { findings } = scanReadFiles([{ caminho: file, texto }], repo, { agentFiles: new Set([file]) });
      rules[file] = { commit: at, sha256: createHash("sha256").update(texto, "utf8").digest("hex"), findings };
      ruleTokens[file] = estimateTokens(parseFrontmatter(texto).body.trim());
    }
    // A link is read as what it leads to; one the scan cannot follow, a submodule and a Git LFS pointer are not read (scan-links).
    const submodules = submodulesOf(ls.out);
    const linked = await followLinks(tree, { submodules, read: readBlob, first: (p) => isRelevant(p) || agents.has(p) });
    // What is not read is counted (catalog-security R26): binaries, code in other languages, large files and the cut.
    const reading = { large: 0, overLimit: 0, binaries: tree.filter((a) => isBinary(a.caminho)).length, otherSource: tree.filter((a) => isOtherSource(a.caminho)).length, links: 0, submodules: submodules.length, lfs: 0 };
    const inSubmodule = new Set(submodules);
    reading.links = new Set(linked.unread.map((a) => a.link).filter((p) => !inSubmodule.has(p))).size;
    // The package.json files come first: the files their install scripts run are read wherever they are (R22).
    const texts = new Map();
    const cited = new Set();
    const plain = tree.filter((a) => !a.link);
    const paths = new Set([...plain, ...linked.files].map((a) => a.caminho));
    for (const a of [...plain, ...linked.files]) {
      if (!isPackageJson(a.caminho) || !(a.size <= MAX_BLOB)) continue;
      const texto = await readBlob(a);
      if (texto == null) continue;
      // By path, a link keeps the text git has for it (its target): what it leads to is read again below.
      if (!a.to) texts.set(a.caminho, texto);
      for (const c of citedFiles(a.caminho, texto)) if (paths.has(c)) cited.add(c);
    }
    const files = [];
    const large = [];
    for (const a of [...plain, ...linkedToRead(linked.files, { cited, agents })]) {
      if (!isRelevant(a.caminho) && !cited.has(a.caminho) && !agents.has(a.caminho)) continue;
      if (a.size <= MAX_BLOB) files.push(a);
      else reading.large = large.push(a.caminho);
    }
    // Past 1,500, package.json, configuration and the cited files first, then instructions, shell scripts and the rest (R24).
    files.sort(readOrder(new Set([...cited, ...agents])));
    reading.overLimit = Math.max(0, files.length - maxFiles);
    const readItems = [];
    const pointers = [];
    const failed = [];
    for (const a of files.slice(0, maxFiles)) {
      const texto = texts.has(a.caminho) ? texts.get(a.caminho) : await readBlob(a);
      if (texto != null && isLfsPointer(texto)) reading.lfs = pointers.push(a.caminho);
      else if (texto != null) readItems.push({ blob: a.blob, caminho: a.caminho, texto });
      else failed.push(a.caminho);
    }
    // The manifests say which folders are plugins; the marketplace may itself be behind a link.
    const places = [...submodules, ...linked.unread.map((a) => a.caminho)];
    const manifests = [];
    for (const a of places.length ? [...plain, ...linked.files] : []) {
      if ((PLUGIN_JSON.test(a.caminho) || a.caminho === MARKETPLACE) && a.size <= MAX_BLOB) manifests.push({ caminho: a.caminho, texto: (await readBlob(a)) ?? "" });
    }
    const unread = unreadFindings({ files: [...pointers, ...failed, ...large, ...files.slice(maxFiles).map((a) => a.caminho)], places, cited, agents, named: namedPaths(manifests) });
    const { findings, pacotes, agentPackages } = scanReadFiles(readItems, repo, { cited, agentFiles: agents, paths: tree.map((a) => a.caminho), unread });
    const hashes = filesSha256(readItems, (text) => createHash("sha256").update(text, "utf8").digest("hex"));
    // The always-on token estimate of the skills and plugins read; a skill or plugin under an ignored folder weighs
    // nothing, but the folders of the skill or plugin itself are not checked (R28, advisor R18).
    // A skill or part behind a link weighs what its text weighs, also when that text was read at its own path.
    const readAt = new Map(readItems.map((a) => [a.caminho, a.texto]));
    const again = linked.files.filter((a) => !readAt.has(a.caminho) && readAt.has(a.to)).map((a) => ({ caminho: a.caminho, texto: readAt.get(a.to) }));
    const tokens = cloneTokens([...readItems, ...again], { name: repo.slice(repo.lastIndexOf("/") + 1), ignore: (dir) => IGNORE.test(dir) });
    if (ruleFiles.length) tokens.rules = ruleTokens;
    // For the component detection of a suggested repository (submit-by-url R6): every path of the tree, the `.mcp.json`
    // and `plugin.json` files read, and the root marketplace, which the scan itself does not read. The daily record
    // (rescanRecord) does not keep them.
    const manifestos = readItems.filter((a) => MANIFEST.test(a.caminho)).map(({ caminho, texto }) => ({ caminho, texto }));
    const market = [...plain, ...linked.files].find((a) => a.caminho === MARKETPLACE && a.size <= MAX_BLOB);
    const marketText = market ? await readBlob(market) : null;
    if (marketText != null) manifestos.push({ caminho: MARKETPLACE, texto: marketText });
    return { commit, findings, files: readItems.length, filesSha256: hashes, reading, pacotes, ...(agentPackages ? { agentPackages } : {}), ...(ruleFiles.length ? { rules } : {}), tokens, caminhos: tree.map((a) => a.caminho), manifestos };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * What changed between two commits of a repository (catalog-security R27): the instruction files added, removed or
 * changed (up to 20) with the lines added plus removed in them, how many files the tree gained and lost, and the
 * package.json scripts that are new or changed (up to 10), and `access`: the allowed-tools entries (up to 20) and hook events
 * (up to 10) the new commit starts to ask for. Fetches only the two commits (depth 1, blobs up to 300 KB).
 * Returns null when a commit cannot be fetched.
 */
export async function summarizeChanges(repo, from, to, { base = "https://github.com" } = {}) {
  if (!/^[0-9a-f]{40}$/.test(from || "") || !/^[0-9a-f]{40}$/.test(to || "")) return null;
  const dir = mkdtempSync(join(tmpdir(), "sa-seg-diff-"));
  try {
    const c = await run("git", ["clone", "--quiet", "--depth", "1", `--filter=blob:limit=${MAX_BLOB}`, "--no-checkout", `${base}/${repo}`, "r"], { cwd: dir });
    if (c.code !== 0) return null;
    const r = join(dir, "r");
    if ((await run("git", ["fetch", "--quiet", "--depth", "1", "origin", from, to], { cwd: r })).code !== 0) return null;
    const git = (...args) => run("git", ["-c", "core.quotePath=false", ...args], { cwd: r, timeout: 30000 });
    const ns = await git("diff", "--no-renames", "--name-status", "-z", from, to);
    if (ns.code !== 0) return null;
    const parts = ns.out.split("\0");
    const changed = [];
    for (let i = 0; i + 1 < parts.length; i += 2) if (parts[i]) changed.push({ status: parts[i][0], caminho: parts[i + 1] });
    // What the links of each commit lead to (scan-links): a new text behind one is a change at the link's path.
    const blobText = async (blob) => {
      const t = await git("cat-file", "-p", blob);
      return t.code === 0 ? t.out : null;
    };
    const sideOf = async (commit) => {
      const { out } = await git("ls-tree", "-r", "-z", commit);
      const tree = parseTree(out);
      const links = tree.filter((a) => a.link).map((a) => a.caminho);
      const { files } = await followLinks(tree, { submodules: submodulesOf(out), read: (a) => blobText(a.blob), first: isRelevant });
      const blobs = new Map(tree.filter((a) => !a.link).map((a) => [a.caminho, a.blob]));
      const linked = linkedToRead(files);
      for (const a of linked) blobs.set(a.caminho, a.blob);
      return { links, linked: linked.map((a) => a.caminho), blobs };
    };
    const [old, now] = [await sideOf(from), await sideOf(to)];
    const isLink = new Set([...old.links, ...now.links]);
    const behind = [];
    for (const caminho of new Set([...old.linked, ...now.linked])) {
      const [before, after] = [old.blobs.get(caminho), now.blobs.get(caminho)];
      if (before !== after) behind.push({ status: !before ? "A" : !after ? "D" : "M", caminho, before, after, behind: true });
    }
    const instructionFiles = [...new Set([...changed, ...behind].map((f) => f.caminho).filter(isInstructions))].sort();
    let lines = 0;
    const count = (num) => {
      for (const entry of num.out.split("\0")) {
        const m = /^(\d+|-)\t(\d+|-)\t/.exec(entry);
        if (m) lines += (Number(m[1]) || 0) + (Number(m[2]) || 0);
      }
    };
    const direct = changed.filter((f) => isInstructions(f.caminho) && !isLink.has(f.caminho)).map((f) => f.caminho);
    if (direct.length) count(await git("diff", "--no-renames", "--numstat", "-z", from, to, "--", ...direct.map((p) => `:(literal)${p}`)));
    for (const f of behind.filter((x) => isInstructions(x.caminho))) {
      if (f.before && f.after) count(await git("diff", "--numstat", "-z", f.before, f.after));
      else lines += ((await blobText(f.before || f.after)) ?? "").split("\n").filter((l, i, all) => l || i < all.length - 1).length;
    }
    const versions = async (f) => {
      if (f.behind) return { before: f.before ? await blobText(f.before) : null, after: await blobText(f.after) };
      const after = await git("show", `${to}:${f.caminho}`);
      if (after.code !== 0) return null;
      const before = f.status === "M" ? await git("show", `${from}:${f.caminho}`) : null;
      return { before: before && before.code === 0 ? before.out : null, after: after.out };
    };
    const kept = [...changed.filter((x) => !isLink.has(x.caminho)), ...behind].filter((x) => x.status === "A" || x.status === "M");
    const scripts = [];
    for (const f of kept.filter((x) => isPackageJson(x.caminho))) {
      const v = await versions(f);
      if (v) scripts.push(...changedScripts(f.caminho, v.before, v.after));
    }
    // What the update starts to ask for: new allowed-tools entries and new hook events, file by file.
    const tools = new Set();
    const hooks = new Set();
    for (const f of kept.filter((x) => isInstructions(x.caminho) || HOOKS_JSON.test(x.caminho) || PLUGIN_JSON.test(x.caminho))) {
      const v = await versions(f);
      if (!v) continue;
      const a = accessChanges(f.caminho, v.before, v.after);
      for (const t of a.tools) tools.add(t);
      for (const h of a.hooks) hooks.add(h);
    }
    return {
      instructions: { files: instructionFiles.slice(0, 20), lines },
      added: changed.filter((f) => f.status === "A").length,
      removed: changed.filter((f) => f.status === "D").length,
      scripts: scripts.slice(0, 10),
      access: { tools: [...tools].slice(0, 20), hooks: [...hooks].slice(0, 10) },
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Adds the `summarizeChanges` part to each released commit that moved today and has none yet (R27), in place. Without an
 * answer, `from`, `at` and `findings` stay as they are. Returns the log lines. `summarize` is replaceable for the tests.
 */
export async function addChangeSummaries(records, { today, summarize = summarizeChanges }) {
  const log = [];
  for (const [repo, record] of Object.entries(records)) {
    const changes = record?.released?.changes;
    if (!changes || changes.at !== today || changes.instructions) continue;
    const diff = await summarize(repo, changes.from, record.released.commit);
    if (diff) record.released = { ...record.released, changes: { ...changes, ...diff } };
    const asks = diff?.access ? [...diff.access.tools, ...diff.access.hooks] : [];
    log.push(`>  ${repo} · mudanças desde ${changes.from.slice(0, 7)}: ${diff ? `${diff.instructions.files.length} instrução(ões), +${diff.added} -${diff.removed} arquivo(s)` : "sem acesso aos dois commits"}${asks.length ? `, pede agora: ${asks.join(", ")}` : ""}${changes.findings.length ? `, achados novos: ${changes.findings.join(", ")}` : ""}`);
  }
  return log;
}

// Packages of each repository: those of the scanned files plus those of the catalog's install commands.
async function checkCatalogPackages(catalog, data, only, today) {
  const byRepo = packagesByRepo(catalog.items, data.repos, only);
  const seen = new Map();
  let total = 0;
  for (const [repo, list] of byRepo) {
    // Past the limit per repository, a package is not checked on this run: like one with no answer, it keeps its previous findings.
    const { findings: fresh, unanswered, provenance } = await checkPackages(list, { cache: seen });
    const before = data.repos[repo] || { checkedAt: today, findings: [] };
    const { record, fromPackages } = withPackageFindings(before, fresh, unanswered, list, MAX_FINDINGS, provenance);
    if (!data.repos[repo] && !fromPackages.length) continue;
    // A repository that could not be downloaded ("erro") keeps the error and also carries its package findings.
    data.repos[repo] = record;
    total += fromPackages.length;
    for (const a of fromPackages) console.log(`${a.level === "risk" ? "!!" : "? "} ${repo} · ${a.id} · ${a.package}`);
  }
  console.log(`Pacotes conferidos: ${seen.size}. Achados em pacotes: ${total}.`);
}

// For the pull request: builds the seal with the result of this run, without writing, and rejects an item at risk.
// The curation review (data/security-review.json) overrides it: it is the way to accept a false alarm.
// The items the seal puts at risk with this run's data, the same way the build does (the tests call it directly).
export function itemsAtRisk(catalog, data, { stats, config, review } = {}) {
  const read = (name) => JSON.parse(readFileSync(join(ROOT, "data", name), "utf8"));
  const pub = buildPublicCatalog({ catalog, stats: stats || read("stats.json"), config: config || read("config.json"), security: data, ...(review ? { review } : {}) });
  return pub.items.filter((m) => effectiveLevel(m.security) === "risk");
}

function check(catalog, data) {
  const atRisk = itemsAtRisk(catalog, data);
  for (const m of atRisk) console.error(`RISCO  ${m.id} (${m.repo}): ${m.security.findings.filter((a) => a.level === "risk").map((a) => a.id + (a.package ? " " + a.package : a.file ? " " + a.file : "")).join(", ")}`);
  if (atRisk.length) {
    console.error(`\n${atRisk.length} item(ns) em risco. Tire do catálogo ou registre a revisão em data/security-review.json.`);
    process.exit(1);
  }
  console.log("Nenhum item em risco.");
}

/** The JSON of a file, or `fallback` when it does not exist (read once, with no check before it). */
function readJsonOr(file, fallback) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (e) {
    if (e.code === "ENOENT") return fallback;
    throw e;
  }
  return JSON.parse(text);
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--forcar");
  const only = args.includes("--so") ? new Set(args[args.indexOf("--so") + 1].split(",")) : null;
  const catalog = JSON.parse(readFileSync(join(ROOT, "data", "catalog.json"), "utf8"));
  const data = readJsonOr(FILE, { version: 1, repos: {} });
  data.repos = data.repos || {};
  const repos = [...new Set(catalog.items.filter((m) => shouldScan(m) && (!only || only.has(m.id))).map((m) => m.repo))];
  const today = new Date().toISOString().slice(0, 10);
  const readData = (name, fallback) => readJsonOr(join(ROOT, "data", name), fallback);
  const sizes = readData("stats.json", { repos: {} }).repos || {};
  const limitKb = readData("config.json", {}).curation?.sizeLimitKb;
  let doneItems = 0;
  let unchanged = 0;
  let skippedBySize = 0;
  const queue = [...repos];
  const work = async () => {
    while (queue.length) {
      const repo = queue.shift();
      const before = data.repos[repo];
      // Over the size limit: not cloned, marked as skipped and looked at again on the next run (R25).
      if (overSizeLimit(sizes[repo]?.size, limitKb)) {
        data.repos[repo] = skippedRecord(before, { today, rules: RULES_VERSION });
        skippedBySize++;
        console.log(`-  ${repo} (pulado: ${sizes[repo].size} KB, acima de ${limitKb} KB)`);
        continue;
      }
      const commit = await head(repo);
      // A record from before the full commit (12 hex) never matches, so it is read again.
      const agentFiles = agentFilesOf(catalog.items, repo);
      const ruleFiles = ruleFilesOf(catalog.items, repo);
      if (shouldSkip(before, commit, { rules: RULES_VERSION, force, agentFiles, ruleFiles })) {
        unchanged++;
        continue;
      }
      const r = await scanRepo(repo, { agentFiles, ruleFiles });
      // Unable to download, the previous result stays: a network error must not erase an alert.
      if (r.erro && before && !before.erro) {
        console.log(`!  ${repo} (não deu para baixar; fica o resultado de ${before.checkedAt || before.skippedAt})`);
        continue;
      }
      // The package findings of the previous result stay until the package check answers again, while the repository still cites the package.
      const cited = catalog.items.filter((m) => m.repo === repo).flatMap(itemPackages);
      data.repos[repo] = rescanRecord(before, r, { today, cited, rules: RULES_VERSION, max: MAX_FINDINGS });
      if (agentFiles.length) data.repos[repo].agentFiles = agentFiles;
      if (ruleFiles.length) data.repos[repo].rules = r.rules || {};
      if (r.agentPackages) data.repos[repo].agentPackages = r.agentPackages;
      doneItems++;
      const n = r.findings ? r.findings.filter((a) => a.level !== "info").length : 0;
      console.log(`${r.erro ? "!" : n ? "?" : "ok"}  ${repo}${r.erro ? " (não deu para baixar)" : ` · ${r.commit.slice(0, 7)} · ${r.files} arquivos · ${n} achado(s)`}`);
    }
  };
  await Promise.all([work(), work(), work()]);
  // Every record, read today or not, moves its released commit on its own date and drops the history past 30 days.
  const reviewFile = join(ROOT, "data", "security-review.json");
  const review = readJsonOr(reviewFile, {});
  const released = releaseAll(data.repos, catalog.items, { today, review });
  data.repos = released.repos;
  for (const line of released.log) console.log(line);
  if (!process.env.SA_NO_NET) await checkCatalogPackages(catalog, data, only, today);
  if (args.includes("--falhar-em-risco")) return check(catalog, data);
  // A released commit that just moved gets the summary of what changed against the previous one (R27).
  for (const line of await addChangeSummaries(data.repos, { today })) console.log(line);
  data.updatedAt = today;
  const sorted = Object.fromEntries(Object.keys(data.repos).sort().map((k) => [k, data.repos[k]]));
  writeFileSync(FILE, JSON.stringify({ version: 1, updatedAt: today, repos: sorted }, null, 1) + "\n");
  console.log(`\nVarridos: ${doneItems}. Sem mudança desde a última vez: ${unchanged}. Pulados pelo tamanho: ${skippedBySize}. Resultado em data/security.json.`);
}

// Runs only when called (node scripts/security.mjs); importing it, as the tests do, runs nothing. Both sides go through
// realpath: Node resolves the entry's import.meta.url that way, while argv[1] can be a symlink, junction or subst drive.
const realOrSelf = (p) => {
  try {
    return realpathSync(p);
  } catch {
    return p;
  }
};
if (process.argv[1] && realOrSelf(fileURLToPath(import.meta.url)) === realOrSelf(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
