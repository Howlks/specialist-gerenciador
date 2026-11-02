#!/usr/bin/env node
// Vitrine da comunidade: lê as issues abertas com os rótulos "pack" e "aprovado" e grava data/comunidade.json
// só com o que o site precisa (título, autor, link, data e itens), conferido contra o catálogo.
// Uso: node scripts/comunidade.mjs   (GITHUB_TOKEN opcional, para ter mais limite de pedidos)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeCode } from "../packages/core/src/codes.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO_PADRAO = "HerbertJulio/specialist-agent";
const MAX_PAGINAS = 5;

/** "dono/repo" do config (aceita o endereço do GitHub); vazio ou inválido usa o repositório do projeto. */
export function repositorio(config) {
  const s = String(config?.comunidade?.repositorio ?? "").trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const m = s.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)$/);
  return m ? m[1] : REPO_PADRAO;
}

/** O primeiro código de setup no texto da issue (o formulário põe em "Código do setup"). */
export const codigoDaIssue = (corpo) => (String(corpo || "").match(/\b(?:SA|PLUG|PAC)-[A-Za-z0-9_-]+/i) || [""])[0];

const limparTitulo = (t) =>
  String(t || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/^\s*pack\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();

/** Só o necessário de cada issue, conferido: título curto, autor e avatar do GitHub, link e itens que existem. */
export function montarComunidade(issues, existe) {
  const packs = [];
  for (const i of Array.isArray(issues) ? issues : []) {
    if (!i || i.pull_request) continue;
    const itens = decodeCode(codigoDaIssue(i.body)).filter(existe);
    const titulo = limparTitulo(i.title);
    const url = String(i.html_url || "");
    if (!itens.length || !titulo || !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/.test(url)) continue;
    const login = /^[A-Za-z0-9-]{1,39}$/.test(String(i.user?.login || "")) ? i.user.login : "";
    const avatar = /^https:\/\/avatars\.githubusercontent\.com\/\S+$/.test(String(i.user?.avatar_url || "")) ? i.user.avatar_url : "";
    const criadoEm = /^\d{4}-\d{2}-\d{2}/.test(String(i.created_at || "")) ? i.created_at.slice(0, 10) : "";
    packs.push({ numero: Number(i.number) || 0, titulo, autor: { login, avatar }, url, criadoEm, itens });
  }
  return { versao: 1, packs: packs.sort((a, b) => b.numero - a.numero) };
}

export async function buscarIssues(repo, { token = "", f = globalThis.fetch } = {}) {
  const todas = [];
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const q = new URLSearchParams({ labels: "pack,aprovado", state: "open", per_page: "100", page: String(pagina) });
    const headers = { accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "specialist-agent-vitrine", ...(token ? { authorization: `Bearer ${token}` } : {}) };
    const r = await f(`https://api.github.com/repos/${repo}/issues?${q}`, { headers });
    if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
    const lista = await r.json();
    todas.push(...lista);
    if (lista.length < 100) break;
  }
  return todas;
}

async function principal() {
  const config = JSON.parse(readFileSync(join(RAIZ, "data/config.json"), "utf8"));
  const ids = new Set(JSON.parse(readFileSync(join(RAIZ, "data/catalogo.json"), "utf8")).itens.map((m) => m.id));
  const repo = repositorio(config);
  let issues;
  try {
    issues = await buscarIssues(repo, { token: process.env.GITHUB_TOKEN || "" });
  } catch (e) {
    console.error(`Não deu para ler as issues de ${repo}: ${e.message}. A vitrine não mudou.`);
    process.exit(1);
  }
  const vitrine = montarComunidade(issues, (id) => ids.has(id));
  writeFileSync(join(RAIZ, "data/comunidade.json"), JSON.stringify(vitrine, null, 1) + "\n");
  console.log(`Vitrine da comunidade: ${vitrine.packs.length} pack(s) aprovado(s) em ${repo}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await principal();
