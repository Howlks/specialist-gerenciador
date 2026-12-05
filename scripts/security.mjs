#!/usr/bin/env node
// Daily scan of the code of every catalog item's repository, of any kind.
// Usage: node scripts/security.mjs              (only what changed since last time)
//      node scripts/security.mjs --forcar     (scans everything again)
//      node scripts/security.mjs --so a,b     (only these ids)
//      node scripts/security.mjs --falhar-em-risco   (does not write; exits with an error if any item ends up at risk)
// Downloads only the small text files (shallow clone), looks for dangerous patterns and saves to data/seguranca.json (with the clone's commit, 30 days of history and the released commit).
// The packages each item runs through npx or uvx are checked every time in the registry (npm, PyPI) and in the OSV vulnerability database:
// a package can become dangerous without the repository changing. SA_NO_NET=1 skips this part.
// The checks that do not depend on the code (source, license, maintenance...) are done in the build.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPublicCatalog, effectiveLevel } from "./public-catalog.mjs";
import { scanFile, hookFindings, binaryFindings, shouldScan, isRelevant, isBinary, isOtherSource, isPackageJson, isInstructions, citedFiles, readOrder, changedScripts, packagesInFile, itemPackages, packageFindings, withPackageFindings, bySeverity, packagesByRepo, rescanRecord, skippedRecord, overSizeLimit, filesSha256, releaseAll, shouldSkip, RULES_VERSION } from "./security-rules.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "data", "seguranca.json");
const MAX_BLOB = 300 * 1024;
const MAX_FILES = 1500;
const MAX_FINDINGS = 12;
const MAX_PACKAGES = 20;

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

async function json(url, options = {}) {
  try {
    const r = await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
    if (r.status === 404) return { status: 404 };
    if (!r.ok) return null;
    return { status: r.status, dados: await r.json() };
  } catch {
    return null;
  }
}

// Latest version, publish date and known vulnerabilities of a package. Without an answer from the registry or from OSV,
// marks semResposta: nothing new is flagged and the previous findings of the package stay.
async function queryPackage(p) {
  const info = {};
  if (p.eco === "npm") {
    const r = await json(`https://registry.npmjs.org/${p.nome.replace("/", "%2F")}`);
    if (!r) return { semResposta: true };
    if (r.status === 404) return { existe: false };
    info.existe = true;
    info.versao = p.versao || r.dados["dist-tags"]?.latest || null;
    info.criadoEm = r.dados.time?.created || null;
    info.publicadoEm = (info.versao && r.dados.time?.[info.versao]) || null;
  } else {
    const r = await json(`https://pypi.org/pypi/${p.nome}/json`);
    if (!r) return { semResposta: true };
    if (r.status === 404) return { existe: false };
    info.existe = true;
    info.versao = p.versao || r.dados.info?.version || null;
    const dates = Object.values(r.dados.releases || {}).flatMap((v) => (v || []).map((f) => f.upload_time_iso_8601)).filter(Boolean).sort();
    info.criadoEm = dates[0] || null;
    info.publicadoEm = (info.versao && r.dados.releases?.[info.versao]?.[0]?.upload_time_iso_8601) || null;
  }
  if (info.versao) {
    const v = await json("https://api.osv.dev/v1/query", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ package: { name: p.nome, ecosystem: p.eco }, version: info.versao }) });
    if (v && v.dados) info.vulns = (v.dados.vulns || []).map((x) => x.id);
    else info.semResposta = true;
  }
  return info;
}

async function head(repo) {
  const r = await run("git", ["ls-remote", `https://github.com/${repo}`, "HEAD"], { timeout: 30000 });
  return /^([0-9a-f]{40})/.exec(r.out)?.[1] || null;
}

// Shallow clone, without downloading large files, and reads only the files that matter.
// A finding that only informs shows up once per type; alert and risk, once per file.
const repeated = (list, x) => list.some((y) => y.id === x.id && (x.nivel === "info" ? y.nivel === "info" : y.arquivo === x.arquivo));

// The commit is the clone's own HEAD (40 hex), the one whose files were read; `git ls-remote` only decides whether to
// read again. `base` replaces https://github.com (the tests use a local file:// repository).
export async function scanRepo(repo, { base = "https://github.com", maxFiles = MAX_FILES } = {}) {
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
      const m = /^\d+ blob ([0-9a-f]+)\s+(\d+|-)\t(.+)$/s.exec(line);
      if (m) tree.push({ blob: m[1], size: Number(m[2]), caminho: m[3] });
    }
    const readBlob = async (a) => {
      const t = await run("git", ["cat-file", "-p", a.blob], { cwd: r, timeout: 30000 });
      return t.code === 0 ? t.out : null;
    };
    // What is not read is counted (catalog-security R26): binaries, code in other languages, large files and the cut.
    const leitura = { grandes: 0, limite: 0, binarios: tree.filter((a) => isBinary(a.caminho)).length, fonte: tree.filter((a) => isOtherSource(a.caminho)).length };
    // The package.json files come first: the files their install scripts run are read wherever they are (R22).
    const texts = new Map();
    const cited = new Set();
    const paths = new Set(tree.map((a) => a.caminho));
    for (const a of tree) {
      if (!isPackageJson(a.caminho) || !(a.size <= MAX_BLOB)) continue;
      const texto = await readBlob(a);
      if (texto == null) continue;
      texts.set(a.caminho, texto);
      for (const c of citedFiles(a.caminho, texto)) if (paths.has(c)) cited.add(c);
    }
    const files = [];
    for (const a of tree) {
      if (!isRelevant(a.caminho) && !cited.has(a.caminho)) continue;
      if (!(a.size <= MAX_BLOB)) leitura.grandes++;
      else files.push(a);
    }
    // Past 1,500, package.json, configuration and the cited files first, then instructions, shell scripts and the rest (R24).
    files.sort(readOrder(cited));
    leitura.limite = Math.max(0, files.length - maxFiles);
    const readItems = [];
    for (const a of files.slice(0, maxFiles)) {
      const texto = texts.has(a.caminho) ? texts.get(a.caminho) : await readBlob(a);
      if (texto != null) readItems.push({ blob: a.blob, caminho: a.caminho, texto });
    }
    const findings = [];
    for (const a of readItems) {
      for (const x of scanFile(a.caminho, a.texto, repo, { cited: cited.has(a.caminho) })) if (!repeated(findings, x)) findings.push(x);
    }
    findings.push(...hookFindings(readItems), ...binaryFindings(tree.map((a) => a.caminho)));
    const pacotes = [];
    for (const a of readItems) for (const p of packagesInFile(a.caminho, a.texto)) if (!pacotes.some((x) => x.eco === p.eco && x.nome === p.nome)) pacotes.push(p);
    const arquivosSha256 = filesSha256(readItems, (text) => createHash("sha256").update(text, "utf8").digest("hex"));
    return { commit, achados: findings.sort(bySeverity).slice(0, MAX_FINDINGS), arquivos: readItems.length, arquivosSha256, leitura, pacotes };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * What changed between two commits of a repository (catalog-security R27): the instruction files added, removed or
 * changed (up to 20) with the lines added plus removed in them, how many files the tree gained and lost, and the
 * package.json scripts that are new or changed (up to 10). Fetches only the two commits (depth 1, blobs up to 300 KB).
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
    const instructionFiles = changed.filter((f) => isInstructions(f.caminho)).map((f) => f.caminho);
    let lines = 0;
    if (instructionFiles.length) {
      const num = await git("diff", "--no-renames", "--numstat", "-z", from, to, "--", ...instructionFiles.map((p) => `:(literal)${p}`));
      for (const entry of num.out.split("\0")) {
        const m = /^(\d+|-)\t(\d+|-)\t/.exec(entry);
        if (m) lines += (Number(m[1]) || 0) + (Number(m[2]) || 0);
      }
    }
    const scripts = [];
    for (const f of changed.filter((x) => (x.status === "A" || x.status === "M") && isPackageJson(x.caminho))) {
      const after = await git("show", `${to}:${f.caminho}`);
      if (after.code !== 0) continue;
      const before = f.status === "M" ? await git("show", `${from}:${f.caminho}`) : null;
      scripts.push(...changedScripts(f.caminho, before && before.code === 0 ? before.out : null, after.out));
    }
    return {
      instructions: { files: instructionFiles.slice(0, 20), lines },
      added: changed.filter((f) => f.status === "A").length,
      removed: changed.filter((f) => f.status === "D").length,
      scripts: scripts.slice(0, 10),
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Adds the `summarizeChanges` part to each released commit that moved today and has none yet (R27), in place. Without an
 * answer, `from`, `at` and `findings` stay as they are. Returns the log lines. `summarize` is replaceable for the tests.
 */
export async function addChangeSummaries(conteudo, { today, summarize = summarizeChanges }) {
  const log = [];
  for (const [repo, record] of Object.entries(conteudo)) {
    const changes = record?.released?.changes;
    if (!changes || changes.at !== today || changes.instructions) continue;
    const diff = await summarize(repo, changes.from, record.released.commit);
    if (diff) record.released = { ...record.released, changes: { ...changes, ...diff } };
    log.push(`>  ${repo} · mudanças desde ${changes.from.slice(0, 7)}: ${diff ? `${diff.instructions.files.length} instrução(ões), +${diff.added} -${diff.removed} arquivo(s)` : "sem acesso aos dois commits"}${changes.findings.length ? `, achados novos: ${changes.findings.join(", ")}` : ""}`);
  }
  return log;
}

// Packages of each repository: those of the scanned files plus those of the catalog's install commands.
async function checkPackages(catalog, data, only, today) {
  const byRepo = packagesByRepo(catalog.itens, data.conteudo, only);
  const seen = new Map();
  let total = 0;
  for (const [repo, list] of byRepo) {
    const fresh = [];
    // Past the limit per repository, a package is not checked on this run: like one with no answer, it keeps its previous findings.
    const unanswered = list.slice(MAX_PACKAGES);
    for (const p of list.slice(0, MAX_PACKAGES)) {
      const key = `${p.eco}:${p.nome}@${p.versao || ""}`;
      if (!seen.has(key)) seen.set(key, await queryPackage(p));
      if (seen.get(key).semResposta) unanswered.push(p);
      fresh.push(...packageFindings(p, seen.get(key)));
    }
    const before = data.conteudo[repo] || { verificadoEm: today, achados: [] };
    const { record, fromPackages } = withPackageFindings(before, fresh, unanswered, list, MAX_FINDINGS);
    if (!data.conteudo[repo] && !fromPackages.length) continue;
    // A repository that could not be downloaded ("erro") keeps the error and also carries its package findings.
    data.conteudo[repo] = record;
    total += fromPackages.length;
    for (const a of fromPackages) console.log(`${a.nivel === "risco" ? "!!" : "? "} ${repo} · ${a.id} · ${a.pacote}`);
  }
  console.log(`Pacotes conferidos: ${seen.size}. Achados em pacotes: ${total}.`);
}

// For the pull request: builds the seal with the result of this run, without writing, and rejects an item at risk.
// The curation review (data/seguranca-revisao.json) overrides it: it is the way to accept a false alarm.
// The items the seal puts at risk with this run's data, the same way the build does (the tests call it directly).
export function itemsAtRisk(catalogo, data, { estatisticas, config, revisao } = {}) {
  const read = (name) => JSON.parse(readFileSync(join(ROOT, "data", name), "utf8"));
  const pub = buildPublicCatalog({ catalogo, estatisticas: estatisticas || read("estatisticas.json"), config: config || read("config.json"), seguranca: data, ...(revisao ? { revisao } : {}) });
  return pub.itens.filter((m) => effectiveLevel(m.seg) === "risco");
}

function check(catalogo, data) {
  const atRisk = itemsAtRisk(catalogo, data);
  for (const m of atRisk) console.error(`RISCO  ${m.id} (${m.repo}): ${m.seg.achados.filter((a) => a.nivel === "risco").map((a) => a.id + (a.pacote ? " " + a.pacote : a.arquivo ? " " + a.arquivo : "")).join(", ")}`);
  if (atRisk.length) {
    console.error(`\n${atRisk.length} item(ns) em risco. Tire do catálogo ou registre a revisão em data/seguranca-revisao.json.`);
    process.exit(1);
  }
  console.log("Nenhum item em risco.");
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes("--forcar");
  const only = args.includes("--so") ? new Set(args[args.indexOf("--so") + 1].split(",")) : null;
  const catalog = JSON.parse(readFileSync(join(ROOT, "data", "catalogo.json"), "utf8"));
  const data = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : { versao: 1, conteudo: {} };
  data.conteudo = data.conteudo || {};
  const repos = [...new Set(catalog.itens.filter((m) => shouldScan(m) && (!only || only.has(m.id))).map((m) => m.repo))];
  const today = new Date().toISOString().slice(0, 10);
  const readData = (name, fallback) => (existsSync(join(ROOT, "data", name)) ? JSON.parse(readFileSync(join(ROOT, "data", name), "utf8")) : fallback);
  const sizes = readData("estatisticas.json", { repos: {} }).repos || {};
  const limitKb = readData("config.json", {}).curadoria?.limiteTamanhoKb;
  let doneItems = 0;
  let unchanged = 0;
  let skippedBySize = 0;
  const queue = [...repos];
  const work = async () => {
    while (queue.length) {
      const repo = queue.shift();
      const before = data.conteudo[repo];
      // Over the size limit: not cloned, marked as skipped and looked at again on the next run (R25).
      if (overSizeLimit(sizes[repo]?.tamanho, limitKb)) {
        data.conteudo[repo] = skippedRecord(before, { today, rules: RULES_VERSION });
        skippedBySize++;
        console.log(`-  ${repo} (pulado: ${sizes[repo].tamanho} KB, acima de ${limitKb} KB)`);
        continue;
      }
      const commit = await head(repo);
      // A record from before the full commit (12 hex) never matches, so it is read again.
      if (shouldSkip(before, commit, { rules: RULES_VERSION, force })) {
        unchanged++;
        continue;
      }
      const r = await scanRepo(repo);
      // Unable to download, the previous result stays: a network error must not erase an alert.
      if (r.erro && before && !before.erro) {
        console.log(`!  ${repo} (não deu para baixar; fica o resultado de ${before.verificadoEm || before.puladoEm})`);
        continue;
      }
      // The package findings of the previous result stay until the package check answers again, while the repository still cites the package.
      const cited = catalog.itens.filter((m) => m.repo === repo).flatMap(itemPackages);
      data.conteudo[repo] = rescanRecord(before, r, { today, cited, rules: RULES_VERSION, max: MAX_FINDINGS });
      doneItems++;
      const n = r.achados ? r.achados.filter((a) => a.nivel !== "info").length : 0;
      console.log(`${r.erro ? "!" : n ? "?" : "ok"}  ${repo}${r.erro ? " (não deu para baixar)" : ` · ${r.commit.slice(0, 7)} · ${r.arquivos} arquivos · ${n} achado(s)`}`);
    }
  };
  await Promise.all([work(), work(), work()]);
  // Every record, read today or not, moves its released commit on its own date and drops the history past 30 days.
  const revisaoFile = join(ROOT, "data", "seguranca-revisao.json");
  const revisao = existsSync(revisaoFile) ? JSON.parse(readFileSync(revisaoFile, "utf8")) : {};
  const released = releaseAll(data.conteudo, catalog.itens, { today, revisao });
  data.conteudo = released.conteudo;
  for (const line of released.log) console.log(line);
  if (!process.env.SA_NO_NET) await checkPackages(catalog, data, only, today);
  if (args.includes("--falhar-em-risco")) return check(catalog, data);
  // A released commit that just moved gets the summary of what changed against the previous one (R27).
  for (const line of await addChangeSummaries(data.conteudo, { today })) console.log(line);
  data.atualizadoEm = today;
  const sorted = Object.fromEntries(Object.keys(data.conteudo).sort().map((k) => [k, data.conteudo[k]]));
  writeFileSync(FILE, JSON.stringify({ versao: 1, atualizadoEm: today, conteudo: sorted }, null, 1) + "\n");
  console.log(`\nVarridos: ${doneItems}. Sem mudança desde a última vez: ${unchanged}. Pulados pelo tamanho: ${skippedBySize}. Resultado em data/seguranca.json.`);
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
