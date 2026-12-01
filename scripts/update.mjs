#!/usr/bin/env node
// Updates data/estatisticas.json with GitHub data: stars, contributors,
// support (FUNDING.yml), license, last push, creation, whether the repository was archived, the main language
// and the repository size (KB, what a clone downloads).
//
// Runs every week through GitHub Actions (.github/workflows/atualizar-catalogo.yml),
// using the GITHUB_TOKEN that the Action itself provides. Zero cost.
//
// Local use: GITHUB_TOKEN=seu_token node scripts/update.mjs [--rest]
//   --rest  uses only the REST search API (no GraphQL); does not update contributors or support.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "data/estatisticas.json");
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
const REST_ONLY = process.argv.includes("--rest");
const API = "https://api.github.com";

const catalog = JSON.parse(readFileSync(join(ROOT, "data/catalogo.json"), "utf8"));
const previousStats = JSON.parse(readFileSync(FILE, "utf8"));
const repos = [...new Set(catalog.itens.map((i) => i.repo))];

const headers = {
  accept: "application/vnd.github+json",
  "user-agent": "specialist-agent-catalogo",
  "x-github-api-version": "2022-11-28",
  ...(TOKEN ? { authorization: `bearer ${TOKEN}` } : {}),
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function request(url, options = {}, attempt = 1) {
  const resp = await fetch(url, { ...options, headers: { ...headers, ...(options.headers || {}) } });
  if ((resp.status === 403 || resp.status === 429 || resp.status >= 500) && attempt < 4) {
    const delayMs = Number(resp.headers.get("retry-after")) * 1000 || 2000 * attempt;
    await sleep(delayMs);
    return request(url, options, attempt + 1);
  }
  return resp;
}

// GraphQL: up to 25 repositories per query
async function viaGraphQL(list) {
  const data = {};
  for (let i = 0; i < list.length; i += 25) {
    const batch = list.slice(i, i + 25);
    const fields = batch
      .map((r, k) => {
        const [owner, name] = r.split("/");
        return `r${k}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) {
          nameWithOwner stargazerCount isArchived pushedAt createdAt
          licenseInfo { spdxId } fundingLinks { platform } diskUsage primaryLanguage { name }
        }`;
      })
      .join("\n");
    const resp = await request(`${API}/graphql`, { method: "POST", body: JSON.stringify({ query: `query { ${fields} }` }) });
    const body = await resp.json();
    if (!resp.ok || !body.data) throw new Error(`GraphQL falhou (${resp.status}): ${JSON.stringify(body.errors || body).slice(0, 300)}`);
    batch.forEach((r, k) => {
      const x = body.data[`r${k}`];
      if (!x) return;
      data[r] = {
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
  return data;
}

// REST search: 6 repositories per query (plan B, also works without GraphQL)
async function viaSearch(list) {
  const data = {};
  for (let i = 0; i < list.length; i += 6) {
    const batch = list.slice(i, i + 6);
    const q = batch.map((r) => `repo:${r}`).join(" ");
    const resp = await request(`${API}/search/repositories?per_page=50&q=${encodeURIComponent(q)}`);
    if (!resp.ok) throw new Error(`Busca falhou (${resp.status}) para ${batch.join(", ")}`);
    const body = await resp.json();
    for (const it of body.items || []) {
      const key = batch.find((r) => r.toLowerCase() === it.full_name.toLowerCase()) || it.full_name;
      data[key] = {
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
    await sleep(2200); // search accepts 30 queries per minute
  }
  return data;
}

// Contributors: the last page of the list with 1 per page gives the approximate total
async function countContributors(repo) {
  const resp = await request(`${API}/repos/${repo}/contributors?per_page=1&anon=1`);
  if (!resp.ok) return null; // huge lists return an error; we keep the previous value
  const link = resp.headers.get("link") || "";
  const last = link.match(/[?&]page=(\d+)>; rel="last"/);
  if (last) return Number(last[1]);
  const list = await resp.json();
  return Array.isArray(list) ? list.length : null;
}

async function inParallel(list, n, task) {
  const output = new Array(list.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < list.length) {
        const i = next++;
        output[i] = await task(list[i]).catch(() => null);
      }
    }),
  );
  return output;
}

const today = new Date().toISOString().slice(0, 10);
let added;
try {
  added = REST_ONLY ? await viaSearch(repos) : await viaGraphQL(repos);
} catch (error) {
  console.warn(`${error.message}\nTentando pela busca REST...`);
  added = await viaSearch(repos);
}
const contribs = REST_ONLY ? [] : await inParallel(repos, 5, countContributors);

const final = { atualizadoEm: today, repos: {} };
const report = { subiram: [], arquivados: [], sumiram: [], renomeados: [] };
repos.forEach((repo, i) => {
  const previousRepo = previousStats.repos[repo] || {};
  const n = added[repo];
  if (!n) {
    report.sumiram.push(repo);
    final.repos[repo] = previousRepo;
    return;
  }
  if (n.nomeAtual && n.nomeAtual.toLowerCase() !== repo.toLowerCase()) report.renomeados.push(`${repo} -> ${n.nomeAtual}`);
  if (n.arquivado && !previousRepo.arquivado) report.arquivados.push(repo);
  const gain = (n.estrelas ?? 0) - (previousRepo.estrelas ?? 0);
  if (gain > 0) report.subiram.push([repo, gain]);
  final.repos[repo] = {
    estrelas: n.estrelas ?? previousRepo.estrelas ?? 0,
    contribuidores: contribs[i] ?? previousRepo.contribuidores ?? 0,
    apoio: n.apoio ?? previousRepo.apoio ?? false,
    licenca: n.licenca ?? previousRepo.licenca ?? null,
    push: n.push ?? previousRepo.push ?? null,
    criado: n.criado ?? previousRepo.criado ?? null,
    linguagem: n.linguagem ?? previousRepo.linguagem ?? null,
    tamanho: n.tamanho ?? previousRepo.tamanho ?? null,
    ...(n.arquivado ? { arquivado: true } : {}),
  };
});

writeFileSync(FILE, JSON.stringify(final, null, 1) + "\n");
report.subiram.sort((a, b) => b[1] - a[1]);
console.log(`Estatísticas de ${repos.length} repositórios atualizadas em ${today}.`);
if (report.subiram.length)
  console.log("Mais estrelas na semana: " + report.subiram.slice(0, 8).map(([r, g]) => `${r} (+${g})`).join(", "));
if (report.arquivados.length) console.log("Arquivados (revisar no catálogo): " + report.arquivados.join(", "));
if (report.renomeados.length) console.log("Renomeados (atualizar o campo repo): " + report.renomeados.join(", "));
if (report.sumiram.length) console.log("Não encontrados (mantive os dados antigos): " + report.sumiram.join(", "));
