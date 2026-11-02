#!/usr/bin/env node
// Varredura semanal do código das skills, plugins, mods e conectores do catálogo.
// Uso: node scripts/seguranca.mjs              (só o que mudou desde a última vez)
//      node scripts/seguranca.mjs --forcar     (varre tudo de novo)
//      node scripts/seguranca.mjs --so a,b     (só esses ids)
// Baixa só os arquivos pequenos de texto (clone raso), procura padrões perigosos e salva em data/seguranca.json.
// As checagens que não dependem do código (origem, licença, manutenção...) são feitas no build.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { varrerArquivo, achadosDeHooks, deveVarrer, interessa } from "./seguranca-regras.mjs";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ARQ = join(RAIZ, "data", "seguranca.json");
const MAX_BLOB = 300 * 1024;
const MAX_ACHADOS = 12;

function rodar(cmd, args, { cwd, timeout = 180000, encoding = "utf8" } = {}) {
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

async function cabeca(repo) {
  const r = await rodar("git", ["ls-remote", `https://github.com/${repo}`, "HEAD"], { timeout: 30000 });
  return /^([0-9a-f]{40})/.exec(r.out)?.[1] || null;
}

// Clona raso, sem baixar arquivo grande, e lê só os arquivos que interessam.
async function varrerRepo(repo) {
  const dir = mkdtempSync(join(tmpdir(), "sa-seg-"));
  try {
    const c = await rodar("git", ["clone", "--quiet", "--depth", "1", `--filter=blob:limit=${MAX_BLOB}`, "--no-checkout", `https://github.com/${repo}`, "r"], { cwd: dir });
    if (c.code !== 0) return { erro: "clone" };
    const r = join(dir, "r");
    const ls = await rodar("git", ["ls-tree", "-r", "-l", "HEAD"], { cwd: r });
    const arquivos = [];
    for (const linha of ls.out.split("\n")) {
      const m = /^\d+ blob ([0-9a-f]+)\s+(\d+|-)\t(.+)$/.exec(linha);
      if (!m) continue;
      const tamanho = Number(m[2]);
      const caminho = m[3];
      if (!(tamanho <= MAX_BLOB) || !interessa(caminho)) continue;
      arquivos.push({ blob: m[1], caminho });
    }
    const lidos = [];
    for (const a of arquivos.slice(0, 1500)) {
      const t = await rodar("git", ["cat-file", "-p", a.blob], { cwd: r, timeout: 30000 });
      if (t.code === 0) lidos.push({ caminho: a.caminho, texto: t.out });
    }
    const achados = [];
    for (const a of lidos) {
      for (const x of varrerArquivo(a.caminho, a.texto)) if (!achados.some((y) => y.id === x.id && y.arquivo === x.arquivo)) achados.push(x);
    }
    achados.push(...achadosDeHooks(lidos));
    return { achados: achados.slice(0, MAX_ACHADOS), arquivos: lidos.length };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function principal() {
  const args = process.argv.slice(2);
  const forcar = args.includes("--forcar");
  const so = args.includes("--so") ? new Set(args[args.indexOf("--so") + 1].split(",")) : null;
  const catalogo = JSON.parse(readFileSync(join(RAIZ, "data", "catalogo.json"), "utf8"));
  const dados = existsSync(ARQ) ? JSON.parse(readFileSync(ARQ, "utf8")) : { versao: 1, conteudo: {} };
  dados.conteudo = dados.conteudo || {};
  const repos = [...new Set(catalogo.itens.filter((m) => deveVarrer(m) && (!so || so.has(m.id))).map((m) => m.repo))];
  const hoje = new Date().toISOString().slice(0, 10);
  let feitos = 0;
  let iguais = 0;
  const fila = [...repos];
  const trabalhar = async () => {
    while (fila.length) {
      const repo = fila.shift();
      const commit = await cabeca(repo);
      const antes = dados.conteudo[repo];
      if (!forcar && commit && antes && antes.commit === commit.slice(0, 12) && !antes.erro) {
        iguais++;
        continue;
      }
      const r = await varrerRepo(repo);
      dados.conteudo[repo] = r.erro ? { verificadoEm: hoje, erro: r.erro } : { verificadoEm: hoje, commit: commit ? commit.slice(0, 12) : null, achados: r.achados };
      feitos++;
      const n = r.achados ? r.achados.filter((a) => a.nivel !== "info").length : 0;
      console.log(`${r.erro ? "!" : n ? "?" : "ok"}  ${repo}${r.erro ? " (não deu para baixar)" : ` · ${r.arquivos} arquivos · ${n} achado(s)`}`);
    }
  };
  await Promise.all([trabalhar(), trabalhar(), trabalhar()]);
  dados.atualizadoEm = hoje;
  const ordenado = Object.fromEntries(Object.keys(dados.conteudo).sort().map((k) => [k, dados.conteudo[k]]));
  writeFileSync(ARQ, JSON.stringify({ versao: 1, atualizadoEm: hoje, conteudo: ordenado }, null, 1) + "\n");
  console.log(`\nVarridos: ${feitos}. Sem mudança desde a última vez: ${iguais}. Resultado em data/seguranca.json.`);
}

principal().catch((e) => {
  console.error(e);
  process.exit(1);
});
