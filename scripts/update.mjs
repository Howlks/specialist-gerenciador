#!/usr/bin/env node
// Updates data/estatisticas.json with GitHub data: stars, contributors,
// support (FUNDING.yml), license, last push, creation, whether the repository was archived, the main language
// and the repository size (KB, what a clone downloads), plus the stars gained since the previous run (weekGain), which
// the build publishes as the catalog item's `trending`.
//
// Runs every week through GitHub Actions (.github/workflows/atualizar-catalogo.yml),
// using the GITHUB_TOKEN that the Action itself provides. Zero cost.
//
// Local use: GITHUB_TOKEN=seu_token node scripts/update.mjs [--rest] [--revisar <file>]
//   --rest              uses only the REST search API (no GraphQL); does not update contributors or support.
//   --revisar <file>    writes there the list of renamed, newly archived and not found repositories and the gains
//                       far above the usual pace, for the
//                       Action to open an issue (nothing is written when there is nothing to review).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILE = join(ROOT, "data/estatisticas.json");
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
const API = "https://api.github.com";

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

// A repository as the REST API returns it (search or /repos), in the stats format. Support does not come (R4).
const fromRest = (it) => ({
  nomeAtual: it.full_name,
  estrelas: it.stargazers_count,
  licenca: it.license?.spdx_id || null,
  push: it.pushed_at?.slice(0, 10) || null,
  criado: it.created_at?.slice(0, 10) || null,
  arquivado: !!it.archived,
  linguagem: it.language || null,
  tamanho: Number.isFinite(it.size) ? it.size : null,
});

// REST search: 6 repositories per query (plan B, also works without GraphQL). The search only finds a repository by its
// current name: a catalog name with no result is asked to /repos/<name>, which follows a rename, and its data stays
// under the catalog name with the new name in nomeAtual, so it goes into "Renomeados", not "Não encontrados".
export async function viaSearch(list, { req = request, wait = 2200 } = {}) {
  const data = {};
  for (let i = 0; i < list.length; i += 6) {
    const batch = list.slice(i, i + 6);
    const q = batch.map((r) => `repo:${r}`).join(" ");
    const resp = await req(`${API}/search/repositories?per_page=50&q=${encodeURIComponent(q)}`);
    if (!resp.ok) throw new Error(`Busca falhou (${resp.status}) para ${batch.join(", ")}`);
    const body = await resp.json();
    for (const it of body.items || []) {
      const key = batch.find((r) => r.toLowerCase() === it.full_name.toLowerCase());
      if (key) data[key] = fromRest(it);
    }
    for (const repo of batch.filter((r) => !data[r])) {
      const one = await req(`${API}/repos/${repo}`);
      if (one.ok) data[repo] = fromRest(await one.json());
    }
    if (wait) await sleep(wait); // search accepts 30 queries per minute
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

/** A weekly gain at least this big, and SPIKE_FACTOR times the usual weekly pace, goes to curation (R23). */
export const SPIKE_MIN = 50;
export const SPIKE_FACTOR = 5;
const WEEK_MS = 7 * 864e5;

/**
 * The repository's usual weekly pace: the stars it had at the previous run divided by the weeks from its creation to
 * that run (at least 1 week). Null when the creation or the previous run date is unknown.
 */
export function usualPace(stars, created, previousRun) {
  const from = Date.parse(created ?? "");
  const to = Date.parse(previousRun ?? "");
  if (!Number.isFinite(from) || !Number.isFinite(to) || !Number.isInteger(stars)) return null;
  return stars / Math.max(1, (to - from) / WEEK_MS);
}

/**
 * Joins the fetched data with the previous stats. A field that came keeps what GitHub said, null included (license
 * removed, no language); a field that did not come (support in the REST search) keeps the old value. A repository not
 * found keeps its old data without the weekly gain; one never seen before gets no entry, so the validation stops it.
 * `weekGain` is the star difference from the previous run (R21); a second run on the same day adds to the first one's
 * gain, so a manual rerun does not wipe the week. Returns { final, report }.
 */
export function mergeStats(previousStats, added, contribs, repos, today) {
  const final = { atualizadoEm: today, repos: {} };
  const report = { subiram: [], arquivados: [], sumiram: [], renomeados: [], offPace: [] };
  const sameDay = previousStats.atualizadoEm === today;
  repos.forEach((repo, i) => {
    const previousRepo = previousStats.repos?.[repo] || {};
    const n = added[repo];
    if (!n) {
      report.sumiram.push(repo);
      if (previousStats.repos?.[repo]) {
        const { weekGain: _stale, ...kept } = previousRepo;
        final.repos[repo] = kept;
      }
      return;
    }
    if (n.nomeAtual && n.nomeAtual.toLowerCase() !== repo.toLowerCase()) report.renomeados.push(`${repo} -> ${n.nomeAtual}`);
    if (n.arquivado && !previousRepo.arquivado) report.arquivados.push(repo);
    // Only a known gain: a repository seen for the first time has no previous count to compare with.
    let weekGain;
    if (Number.isInteger(n.estrelas) && Number.isInteger(previousRepo.estrelas)) {
      const gain = n.estrelas - previousRepo.estrelas;
      weekGain = sameDay && Number.isInteger(previousRepo.weekGain) ? previousRepo.weekGain + gain : gain;
    }
    if (weekGain > 0) report.subiram.push([repo, weekGain]);
    const field = (key) => (n[key] !== undefined ? n[key] : previousRepo[key] ?? null);
    if (weekGain >= SPIKE_MIN) {
      const pace = usualPace(previousRepo.estrelas, field("criado"), previousStats.atualizadoEm);
      if (pace !== null && weekGain >= SPIKE_FACTOR * pace) report.offPace.push([repo, weekGain, Math.round(pace)]);
    }
    final.repos[repo] = {
      estrelas: n.estrelas ?? previousRepo.estrelas ?? 0,
      contribuidores: contribs[i] ?? previousRepo.contribuidores ?? 0,
      apoio: n.apoio ?? previousRepo.apoio ?? false,
      licenca: field("licenca"),
      push: field("push"),
      criado: field("criado"),
      linguagem: field("linguagem"),
      tamanho: field("tamanho"),
      ...(n.arquivado ? { arquivado: true } : {}),
      ...(weekGain !== undefined ? { weekGain } : {}),
    };
  });
  report.subiram.sort((a, b) => b[1] - a[1]);
  report.offPace.sort((a, b) => b[1] - a[1]);
  return { final, report };
}

/** The issue text with what curation must review in the catalog, or "" when there is nothing. */
export function reviewBody(report) {
  const parts = [];
  const list = (title, items) => items.length && parts.push(`### ${title}\n${items.map((x) => `- [ ] ${x}`).join("\n")}\n`);
  // English first, then the Portuguese translation (github-surfaces R1).
  list("Renamed: update the repo field · Renomeados: atualizar o campo repo", report.renomeados);
  list("Archived this week · Arquivados nesta semana", report.arquivados);
  list("Not found: the old data stays · Não encontrados: mantive os dados antigos", report.sumiram);
  list(
    "Gain far above the usual pace: check before featuring it as trending · Subida fora do ritmo: conferir antes de destacar em alta",
    (report.offPace || []).map(([repo, gain, pace]) => `${repo}: +${gain} this week, usual pace ~${pace} a week · +${gain} na semana, ritmo de ~${pace} por semana`),
  );
  if (!parts.length) return "";
  return `Catalog repositories that need a review (\`data/catalogo.json\`). · Repositórios do catálogo que precisam de revisão.\n\n${parts.join("\n")}`;
}

async function main(args) {
  const catalog = JSON.parse(readFileSync(join(ROOT, "data/catalogo.json"), "utf8"));
  const previousStats = JSON.parse(readFileSync(FILE, "utf8"));
  const repos = [...new Set(catalog.itens.map((i) => i.repo))];
  const restOnly = args.includes("--rest");
  const reviewFile = args.includes("--revisar") ? args[args.indexOf("--revisar") + 1] : null;
  const today = new Date().toISOString().slice(0, 10);
  let added;
  try {
    added = restOnly ? await viaSearch(repos) : await viaGraphQL(repos);
  } catch (error) {
    console.warn(`${error.message}\nTentando pela busca REST...`);
    added = await viaSearch(repos);
  }
  const contribs = restOnly ? [] : await inParallel(repos, 5, countContributors);
  const { final, report } = mergeStats(previousStats, added, contribs, repos, today);

  writeFileSync(FILE, JSON.stringify(final, null, 1) + "\n");
  console.log(`Estatísticas de ${repos.length} repositórios atualizadas em ${today}.`);
  if (report.subiram.length)
    console.log("Mais estrelas na semana: " + report.subiram.slice(0, 8).map(([r, g]) => `${r} (+${g})`).join(", "));
  if (report.arquivados.length) console.log("Arquivados (revisar no catálogo): " + report.arquivados.join(", "));
  if (report.renomeados.length) console.log("Renomeados (atualizar o campo repo): " + report.renomeados.join(", "));
  if (report.sumiram.length) console.log("Não encontrados (mantive os dados antigos): " + report.sumiram.join(", "));
  if (report.offPace.length) console.log("Fora do ritmo (conferir): " + report.offPace.map(([r, g, p]) => `${r} (+${g}, ritmo ~${p}/semana)`).join(", "));
  const review = reviewBody(report);
  if (reviewFile && review) writeFileSync(reviewFile, review);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main(process.argv.slice(2));
