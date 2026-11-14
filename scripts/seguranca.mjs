#!/usr/bin/env node
// Varredura semanal do código das skills, plugins, mods e conectores do catálogo.
// Uso: node scripts/seguranca.mjs              (só o que mudou desde a última vez)
//      node scripts/seguranca.mjs --forcar     (varre tudo de novo)
//      node scripts/seguranca.mjs --so a,b     (só esses ids)
//      node scripts/seguranca.mjs --falhar-em-risco   (não grava; sai com erro se algum item ficar em risco)
// Baixa só os arquivos pequenos de texto (clone raso), procura padrões perigosos e salva em data/seguranca.json.
// Os pacotes que cada item roda por npx ou uvx são conferidos toda vez no registro (npm, PyPI) e no banco de falhas OSV:
// um pacote pode virar perigoso sem o repositório mudar. SA_NO_NET=1 pula essa parte.
// As checagens que não dependem do código (origem, licença, manutenção...) são feitas no build.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { montarCatalogoPublico, nivelEfetivo } from "./catalogo-publico.mjs";
import { varrerArquivo, achadosDeHooks, deveVarrer, interessa, pacotesDoArquivo, pacotesDoItem, achadosDePacote, VERSAO_REGRAS } from "./seguranca-regras.mjs";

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

const PESO = { risco: 0, atencao: 1, info: 2 };
const porGravidade = (a, b) => (PESO[a.nivel] ?? 1) - (PESO[b.nivel] ?? 1);

async function json(url, opcoes = {}) {
  try {
    const r = await fetch(url, { ...opcoes, signal: AbortSignal.timeout(15000) });
    if (r.status === 404) return { status: 404 };
    if (!r.ok) return null;
    return { status: r.status, dados: await r.json() };
  } catch {
    return null;
  }
}

// Última versão, data de publicação e falhas conhecidas de um pacote. Sem resposta, devolve {} e nada é marcado.
async function consultarPacote(p) {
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
    const datas = Object.values(r.dados.releases || {}).flatMap((v) => (v || []).map((f) => f.upload_time_iso_8601)).filter(Boolean).sort();
    info.criadoEm = datas[0] || null;
    info.publicadoEm = (info.versao && r.dados.releases?.[info.versao]?.[0]?.upload_time_iso_8601) || null;
  }
  if (info.versao) {
    const v = await json("https://api.osv.dev/v1/query", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ package: { name: p.nome, ecosystem: p.eco }, version: info.versao }) });
    if (v && v.dados) info.vulns = (v.dados.vulns || []).map((x) => x.id);
  }
  return info;
}

async function cabeca(repo) {
  const r = await rodar("git", ["ls-remote", `https://github.com/${repo}`, "HEAD"], { timeout: 30000 });
  return /^([0-9a-f]{40})/.exec(r.out)?.[1] || null;
}

// Clona raso, sem baixar arquivo grande, e lê só os arquivos que interessam.
// Achado que só informa aparece uma vez por tipo; alerta e risco, uma vez por arquivo.
const repetido = (lista, x) => lista.some((y) => y.id === x.id && (x.nivel === "info" ? y.nivel === "info" : y.arquivo === x.arquivo));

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
      for (const x of varrerArquivo(a.caminho, a.texto, repo)) if (!repetido(achados, x)) achados.push(x);
    }
    achados.push(...achadosDeHooks(lidos));
    const pacotes = [];
    for (const a of lidos) for (const p of pacotesDoArquivo(a.caminho, a.texto)) if (!pacotes.some((x) => x.eco === p.eco && x.nome === p.nome)) pacotes.push(p);
    return { achados: achados.sort(porGravidade).slice(0, MAX_ACHADOS), arquivos: lidos.length, pacotes };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// Pacotes de cada repositório: os dos arquivos varridos mais os dos comandos de instalação do catálogo.
async function conferirPacotes(catalogo, dados, so, hoje) {
  const porRepo = new Map();
  for (const m of catalogo.itens) {
    if (so && !so.has(m.id)) continue;
    const lista = porRepo.get(m.repo) || [];
    for (const p of [...pacotesDoItem(m), ...(dados.conteudo[m.repo]?.pacotes || [])]) if (!lista.some((x) => x.eco === p.eco && x.nome === p.nome)) lista.push(p);
    if (lista.length) porRepo.set(m.repo, lista);
  }
  const visto = new Map();
  let total = 0;
  for (const [repo, lista] of porRepo) {
    const achados = [];
    for (const p of lista.slice(0, 20)) {
      const chave = `${p.eco}:${p.nome}@${p.versao || ""}`;
      if (!visto.has(chave)) visto.set(chave, await consultarPacote(p));
      achados.push(...achadosDePacote(p, visto.get(chave)));
    }
    if (!dados.conteudo[repo] && !achados.length) continue;
    const antes = dados.conteudo[repo] || { verificadoEm: hoje, achados: [] };
    if (antes.erro) continue;
    const doCodigo = (antes.achados || []).filter((a) => !a.pacote);
    dados.conteudo[repo] = { ...antes, achados: [...doCodigo, ...achados].sort(porGravidade).slice(0, MAX_ACHADOS), pacotes: lista };
    total += achados.length;
    for (const a of achados) console.log(`${a.nivel === "risco" ? "!!" : "? "} ${repo} · ${a.id} · ${a.pacote}`);
  }
  console.log(`Pacotes conferidos: ${visto.size}. Achados em pacotes: ${total}.`);
}

// Para o pull request: monta o selo com o resultado desta rodada, sem gravar, e recusa item em risco.
// A revisão da curadoria (data/seguranca-revisao.json) vale por cima: é o jeito de aceitar um falso alarme.
function conferir(catalogo, dados) {
  const ler = (nome) => JSON.parse(readFileSync(join(RAIZ, "data", nome), "utf8"));
  const pub = montarCatalogoPublico({ catalogo, estatisticas: ler("estatisticas.json"), config: ler("config.json"), seguranca: dados });
  const emRisco = pub.itens.filter((m) => nivelEfetivo(m.seg) === "risco");
  for (const m of emRisco) console.error(`RISCO  ${m.id} (${m.repo}): ${m.seg.achados.filter((a) => a.nivel === "risco").map((a) => a.id + (a.pacote ? " " + a.pacote : a.arquivo ? " " + a.arquivo : "")).join(", ")}`);
  if (emRisco.length) {
    console.error(`\n${emRisco.length} item(ns) em risco. Tire do catálogo ou registre a revisão em data/seguranca-revisao.json.`);
    process.exit(1);
  }
  console.log("Nenhum item em risco.");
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
      if (!forcar && commit && antes && antes.commit === commit.slice(0, 12) && !antes.erro && antes.regras === VERSAO_REGRAS) {
        iguais++;
        continue;
      }
      const r = await varrerRepo(repo);
      // Sem conseguir baixar, o resultado anterior fica: um erro de rede não pode apagar um alerta.
      if (r.erro && antes && !antes.erro) {
        console.log(`!  ${repo} (não deu para baixar; fica o resultado de ${antes.verificadoEm})`);
        continue;
      }
      dados.conteudo[repo] = r.erro ? { verificadoEm: hoje, erro: r.erro } : { verificadoEm: hoje, commit: commit ? commit.slice(0, 12) : null, regras: VERSAO_REGRAS, achados: r.achados, pacotes: r.pacotes };
      feitos++;
      const n = r.achados ? r.achados.filter((a) => a.nivel !== "info").length : 0;
      console.log(`${r.erro ? "!" : n ? "?" : "ok"}  ${repo}${r.erro ? " (não deu para baixar)" : ` · ${r.arquivos} arquivos · ${n} achado(s)`}`);
    }
  };
  await Promise.all([trabalhar(), trabalhar(), trabalhar()]);
  if (!process.env.SA_NO_NET) await conferirPacotes(catalogo, dados, so, hoje);
  if (args.includes("--falhar-em-risco")) return conferir(catalogo, dados);
  dados.atualizadoEm = hoje;
  const ordenado = Object.fromEntries(Object.keys(dados.conteudo).sort().map((k) => [k, dados.conteudo[k]]));
  writeFileSync(ARQ, JSON.stringify({ versao: 1, atualizadoEm: hoje, conteudo: ordenado }, null, 1) + "\n");
  console.log(`\nVarridos: ${feitos}. Sem mudança desde a última vez: ${iguais}. Resultado em data/seguranca.json.`);
}

principal().catch((e) => {
  console.error(e);
  process.exit(1);
});
