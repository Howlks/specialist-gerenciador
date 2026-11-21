#!/usr/bin/env node
// Atualiza data/estatisticas.json com dados do GitHub: estrelas, contribuidores,
// apoio (FUNDING.yml), licença, último push, criação, se o repositório foi arquivado, a linguagem principal
// e o tamanho do repositório (KB, o que um clone baixa).
//
// Roda toda semana pelo GitHub Actions (.github/workflows/atualizar-catalogo.yml),
// usando o GITHUB_TOKEN que a própria Action fornece. Custo zero.
//
// Uso local: GITHUB_TOKEN=seu_token node scripts/atualizar.mjs [--rest]
//   --rest  usa só a API REST de busca (sem GraphQL); não atualiza contribuidores nem apoio.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const ARQ = join(RAIZ, "data/estatisticas.json");
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
const SO_REST = process.argv.includes("--rest");
const API = "https://api.github.com";

const catalogo = JSON.parse(readFileSync(join(RAIZ, "data/catalogo.json"), "utf8"));
const antigo = JSON.parse(readFileSync(ARQ, "utf8"));
const repos = [...new Set(catalogo.itens.map((i) => i.repo))];

const cabecalhos = {
  accept: "application/vnd.github+json",
  "user-agent": "specialist-agent-catalogo",
  "x-github-api-version": "2022-11-28",
  ...(TOKEN ? { authorization: `bearer ${TOKEN}` } : {}),
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function pedir(url, opcoes = {}, tentativa = 1) {
  const resp = await fetch(url, { ...opcoes, headers: { ...cabecalhos, ...(opcoes.headers || {}) } });
  if ((resp.status === 403 || resp.status === 429 || resp.status >= 500) && tentativa < 4) {
    const aguardar = Number(resp.headers.get("retry-after")) * 1000 || 2000 * tentativa;
    await espera(aguardar);
    return pedir(url, opcoes, tentativa + 1);
  }
  return resp;
}

// GraphQL: até 25 repositórios por consulta
async function viaGraphQL(lista) {
  const dados = {};
  for (let i = 0; i < lista.length; i += 25) {
    const lote = lista.slice(i, i + 25);
    const campos = lote
      .map((r, k) => {
        const [dono, nome] = r.split("/");
        return `r${k}: repository(owner: ${JSON.stringify(dono)}, name: ${JSON.stringify(nome)}) {
          nameWithOwner stargazerCount isArchived pushedAt createdAt
          licenseInfo { spdxId } fundingLinks { platform } diskUsage primaryLanguage { name }
        }`;
      })
      .join("\n");
    const resp = await pedir(`${API}/graphql`, { method: "POST", body: JSON.stringify({ query: `query { ${campos} }` }) });
    const corpo = await resp.json();
    if (!resp.ok || !corpo.data) throw new Error(`GraphQL falhou (${resp.status}): ${JSON.stringify(corpo.errors || corpo).slice(0, 300)}`);
    lote.forEach((r, k) => {
      const x = corpo.data[`r${k}`];
      if (!x) return;
      dados[r] = {
        nomeAtual: x.nameWithOwner,
        estrelas: x.stargazerCount,
        apoio: (x.fundingLinks || []).length > 0,
        licenca: x.licenseInfo?.spdxId || null,
        push: x.pushedAt?.slice(0, 10) || null,
        criado: x.createdAt?.slice(0, 10) || null,
        arquivado: !!x.isArchived,
        linguagem: x.primaryLanguage?.name || null,
        tamanho: Number.isFinite(x.diskUsage) ? x.diskUsage : null,
      };
    });
  }
  return dados;
}

// Busca REST: 6 repositórios por consulta (plano B, também funciona sem GraphQL)
async function viaBusca(lista) {
  const dados = {};
  for (let i = 0; i < lista.length; i += 6) {
    const lote = lista.slice(i, i + 6);
    const q = lote.map((r) => `repo:${r}`).join(" ");
    const resp = await pedir(`${API}/search/repositories?per_page=50&q=${encodeURIComponent(q)}`);
    if (!resp.ok) throw new Error(`Busca falhou (${resp.status}) para ${lote.join(", ")}`);
    const corpo = await resp.json();
    for (const it of corpo.items || []) {
      const chave = lote.find((r) => r.toLowerCase() === it.full_name.toLowerCase()) || it.full_name;
      dados[chave] = {
        nomeAtual: it.full_name,
        estrelas: it.stargazers_count,
        licenca: it.license?.spdx_id || null,
        push: it.pushed_at?.slice(0, 10) || null,
        criado: it.created_at?.slice(0, 10) || null,
        arquivado: !!it.archived,
        linguagem: it.language || null,
        tamanho: Number.isFinite(it.size) ? it.size : null,
      };
    }
    await espera(2200); // a busca aceita 30 consultas por minuto
  }
  return dados;
}

// Contribuidores: a última página da lista com 1 por página dá o total aproximado
async function contarContribuidores(repo) {
  const resp = await pedir(`${API}/repos/${repo}/contributors?per_page=1&anon=1`);
  if (!resp.ok) return null; // listas enormes devolvem erro; mantemos o valor anterior
  const link = resp.headers.get("link") || "";
  const ultima = link.match(/[?&]page=(\d+)>; rel="last"/);
  if (ultima) return Number(ultima[1]);
  const lista = await resp.json();
  return Array.isArray(lista) ? lista.length : null;
}

async function emParalelo(lista, n, tarefa) {
  const saida = new Array(lista.length);
  let proximo = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (proximo < lista.length) {
        const i = proximo++;
        saida[i] = await tarefa(lista[i]).catch(() => null);
      }
    }),
  );
  return saida;
}

const hoje = new Date().toISOString().slice(0, 10);
let novos;
try {
  novos = SO_REST ? await viaBusca(repos) : await viaGraphQL(repos);
} catch (erro) {
  console.warn(`${erro.message}\nTentando pela busca REST...`);
  novos = await viaBusca(repos);
}
const contribs = SO_REST ? [] : await emParalelo(repos, 5, contarContribuidores);

const final = { atualizadoEm: hoje, repos: {} };
const relatorio = { subiram: [], arquivados: [], sumiram: [], renomeados: [] };
repos.forEach((repo, i) => {
  const velho = antigo.repos[repo] || {};
  const n = novos[repo];
  if (!n) {
    relatorio.sumiram.push(repo);
    final.repos[repo] = velho;
    return;
  }
  if (n.nomeAtual && n.nomeAtual.toLowerCase() !== repo.toLowerCase()) relatorio.renomeados.push(`${repo} -> ${n.nomeAtual}`);
  if (n.arquivado && !velho.arquivado) relatorio.arquivados.push(repo);
  const ganho = (n.estrelas ?? 0) - (velho.estrelas ?? 0);
  if (ganho > 0) relatorio.subiram.push([repo, ganho]);
  final.repos[repo] = {
    estrelas: n.estrelas ?? velho.estrelas ?? 0,
    contribuidores: contribs[i] ?? velho.contribuidores ?? 0,
    apoio: n.apoio ?? velho.apoio ?? false,
    licenca: n.licenca ?? velho.licenca ?? null,
    push: n.push ?? velho.push ?? null,
    criado: n.criado ?? velho.criado ?? null,
    linguagem: n.linguagem ?? velho.linguagem ?? null,
    tamanho: n.tamanho ?? velho.tamanho ?? null,
    ...(n.arquivado ? { arquivado: true } : {}),
  };
});

writeFileSync(ARQ, JSON.stringify(final, null, 1) + "\n");
relatorio.subiram.sort((a, b) => b[1] - a[1]);
console.log(`Estatísticas de ${repos.length} repositórios atualizadas em ${hoje}.`);
if (relatorio.subiram.length)
  console.log("Mais estrelas na semana: " + relatorio.subiram.slice(0, 8).map(([r, g]) => `${r} (+${g})`).join(", "));
if (relatorio.arquivados.length) console.log("Arquivados (revisar no catálogo): " + relatorio.arquivados.join(", "));
if (relatorio.renomeados.length) console.log("Renomeados (atualizar o campo repo): " + relatorio.renomeados.join(", "));
if (relatorio.sumiram.length) console.log("Não encontrados (mantive os dados antigos): " + relatorio.sumiram.join(", "));
