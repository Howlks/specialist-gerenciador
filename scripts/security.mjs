#!/usr/bin/env node
// Weekly scan of the code of the catalog's skills, plugins, mods and connectors.
// Usage: node scripts/security.mjs              (only what changed since last time)
//      node scripts/security.mjs --forcar     (scans everything again)
//      node scripts/security.mjs --so a,b     (only these ids)
//      node scripts/security.mjs --falhar-em-risco   (does not write; exits with an error if any item ends up at risk)
// Downloads only the small text files (shallow clone), looks for dangerous patterns and saves to data/seguranca.json.
// The packages each item runs through npx or uvx are checked every time in the registry (npm, PyPI) and in the OSV vulnerability database:
// a package can become dangerous without the repository changing. SA_NO_NET=1 skips this part.
// The checks that do not depend on the code (source, license, maintenance...) are done in the build.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildPublicCatalog, effectiveLevel } from "./public-catalog.mjs";
import { scanFile, hookFindings, shouldScan, isRelevant, packagesInFile, itemPackages, packageFindings, RULES_VERSION } from "./security-rules.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "data", "seguranca.json");
const MAX_BLOB = 300 * 1024;
const MAX_FINDINGS = 12;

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

const WEIGHT = { risco: 0, atencao: 1, info: 2 };
const bySeverity = (a, b) => (WEIGHT[a.nivel] ?? 1) - (WEIGHT[b.nivel] ?? 1);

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

// Latest version, publish date and known vulnerabilities of a package. Without an answer, returns {} and nothing is flagged.
async function queryPackage(p) {
  const info = {};
  if (p.eco === "npm") {
    const r = await json(`https://registry.npmjs.org/${p.nome.replace("/", "%2F")}`);
    if (!r) return info;
    if (r.status === 404) return { existe: false };
    info.existe = true;
    info.versao = p.versao || r.dados["dist-tags"]?.latest || null;
    info.criadoEm = r.dados.time?.created || null;
    info.publicadoEm = (info.versao && r.dados.time?.[info.versao]) || null;
  } else {
    const r = await json(`https://pypi.org/pypi/${p.nome}/json`);
    if (!r) return info;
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

async function scanRepo(repo) {
  const dir = mkdtempSync(join(tmpdir(), "sa-seg-"));
  try {
    const c = await run("git", ["clone", "--quiet", "--depth", "1", `--filter=blob:limit=${MAX_BLOB}`, "--no-checkout", `https://github.com/${repo}`, "r"], { cwd: dir });
    if (c.code !== 0) return { erro: "clone" };
    const r = join(dir, "r");
    const ls = await run("git", ["ls-tree", "-r", "-l", "HEAD"], { cwd: r });
    const files = [];
    for (const line of ls.out.split("\n")) {
      const m = /^\d+ blob ([0-9a-f]+)\s+(\d+|-)\t(.+)$/.exec(line);
      if (!m) continue;
      const size = Number(m[2]);
      const caminho = m[3];
      if (!(size <= MAX_BLOB) || !isRelevant(caminho)) continue;
      files.push({ blob: m[1], caminho });
    }
    const readItems = [];
    for (const a of files.slice(0, 1500)) {
      const t = await run("git", ["cat-file", "-p", a.blob], { cwd: r, timeout: 30000 });
      if (t.code === 0) readItems.push({ caminho: a.caminho, texto: t.out });
    }
    const findings = [];
    for (const a of readItems) {
      for (const x of scanFile(a.caminho, a.texto, repo)) if (!repeated(findings, x)) findings.push(x);
    }
    findings.push(...hookFindings(readItems));
    const pacotes = [];
    for (const a of readItems) for (const p of packagesInFile(a.caminho, a.texto)) if (!pacotes.some((x) => x.eco === p.eco && x.nome === p.nome)) pacotes.push(p);
    return { achados: findings.sort(bySeverity).slice(0, MAX_FINDINGS), arquivos: readItems.length, pacotes };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Packages of each repository: those of the scanned files plus those of the catalog's install commands.
async function checkPackages(catalog, data, only, today) {
  const byRepo = new Map();
  for (const m of catalog.itens) {
    if (only && !only.has(m.id)) continue;
    const list = byRepo.get(m.repo) || [];
    for (const p of [...itemPackages(m), ...(data.conteudo[m.repo]?.pacotes || [])]) if (!list.some((x) => x.eco === p.eco && x.nome === p.nome)) list.push(p);
    if (list.length) byRepo.set(m.repo, list);
  }
  const seen = new Map();
  let total = 0;
  for (const [repo, list] of byRepo) {
    const findings = [];
    for (const p of list.slice(0, 20)) {
      const key = `${p.eco}:${p.nome}@${p.versao || ""}`;
      if (!seen.has(key)) seen.set(key, await queryPackage(p));
      findings.push(...packageFindings(p, seen.get(key)));
    }
    if (!data.conteudo[repo] && !findings.length) continue;
    const before = data.conteudo[repo] || { verificadoEm: today, achados: [] };
    if (before.erro) continue;
    const fromCode = (before.achados || []).filter((a) => !a.pacote);
    data.conteudo[repo] = { ...before, achados: [...fromCode, ...findings].sort(bySeverity).slice(0, MAX_FINDINGS), pacotes: list };
    total += findings.length;
    for (const a of findings) console.log(`${a.nivel === "risco" ? "!!" : "? "} ${repo} · ${a.id} · ${a.pacote}`);
  }
  console.log(`Pacotes conferidos: ${seen.size}. Achados em pacotes: ${total}.`);
}

// For the pull request: builds the seal with the result of this run, without writing, and rejects an item at risk.
// The curation review (data/seguranca-revisao.json) overrides it: it is the way to accept a false alarm.
function check(catalogo, data) {
  const read = (name) => JSON.parse(readFileSync(join(ROOT, "data", name), "utf8"));
  const pub = buildPublicCatalog({ catalogo, estatisticas: read("estatisticas.json"), config: read("config.json"), seguranca: data });
  const atRisk = pub.itens.filter((m) => effectiveLevel(m.seg) === "risco");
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
  let doneItems = 0;
  let unchanged = 0;
  const queue = [...repos];
  const work = async () => {
    while (queue.length) {
      const repo = queue.shift();
      const commit = await head(repo);
      const before = data.conteudo[repo];
      if (!force && commit && before && before.commit === commit.slice(0, 12) && !before.erro && before.regras === RULES_VERSION) {
        unchanged++;
        continue;
      }
      const r = await scanRepo(repo);
      // Unable to download, the previous result stays: a network error must not erase an alert.
      if (r.erro && before && !before.erro) {
        console.log(`!  ${repo} (não deu para baixar; fica o resultado de ${before.verificadoEm})`);
        continue;
      }
      data.conteudo[repo] = r.erro ? { verificadoEm: today, erro: r.erro } : { verificadoEm: today, commit: commit ? commit.slice(0, 12) : null, regras: RULES_VERSION, achados: r.achados, pacotes: r.pacotes };
      doneItems++;
      const n = r.achados ? r.achados.filter((a) => a.nivel !== "info").length : 0;
      console.log(`${r.erro ? "!" : n ? "?" : "ok"}  ${repo}${r.erro ? " (não deu para baixar)" : ` · ${r.arquivos} arquivos · ${n} achado(s)`}`);
    }
  };
  await Promise.all([work(), work(), work()]);
  if (!process.env.SA_NO_NET) await checkPackages(catalog, data, only, today);
  if (args.includes("--falhar-em-risco")) return check(catalog, data);
  data.atualizadoEm = today;
  const sorted = Object.fromEntries(Object.keys(data.conteudo).sort().map((k) => [k, data.conteudo[k]]));
  writeFileSync(FILE, JSON.stringify({ versao: 1, atualizadoEm: today, conteudo: sorted }, null, 1) + "\n");
  console.log(`\nVarridos: ${doneItems}. Sem mudança desde a última vez: ${unchanged}. Resultado em data/seguranca.json.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
