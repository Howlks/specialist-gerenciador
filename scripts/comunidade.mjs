#!/usr/bin/env node
// Community showcase: reads the open issues with the labels "pack" and "aprovado" and writes data/comunidade.json
// with only what the site needs (title, author, link, date and items), checked against the catalog.
// A pack edited (text or title) after the last "aprovado", by someone other than the approver, stays out until
// the curation approves it again. The check is done here, on every run, and does not depend on the edit event.
// Usage: GITHUB_TOKEN=... node scripts/comunidade.mjs   (the edit history only comes through the GraphQL API, which needs a token)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeCode } from "../packages/core/src/codes.ts";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
export const REPO_PADRAO = "Howlks/specialist-gerenciador";
const MAX_PAGINAS = 5;
const POR_PAGINA = 50;

/** "owner/repo" from the config (accepts the GitHub address); empty or invalid uses the project's repository. */
export function repositorio(config) {
  const s = String(config?.comunidade?.repositorio ?? "").trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const m = s.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)$/);
  return m ? m[1] : REPO_PADRAO;
}

/** The first setup code in the issue text (the form puts it in "Código do setup"). */
export const codigoDaIssue = (corpo) => (String(corpo || "").match(/\b(?:SA|PLUG|PAC)-[A-Za-z0-9_-]+/i) || [""])[0];

const limparTitulo = (t) =>
  String(t || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/^\s*pack\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();

/**
 * Did the issue change after the approval and need a new review? Any edit of the text or the title made after
 * the last "aprovado" label by someone other than the approver counts. Without knowing when it was approved, it also needs one.
 * An issue without edit history (old format, only in the tests) is not checked.
 */
export function precisaRevisar(i) {
  if (!Array.isArray(i?.edicoes)) return false;
  const ap = i.aprovacao;
  if (!ap || !ap.em) return true;
  return i.edicoes.some((e) => e && e.em && Date.parse(e.em) > Date.parse(ap.em) && e.por !== ap.por);
}

/** Only what is needed from each issue, checked: short title, GitHub author and avatar, link and items that exist. */
export function montarComunidade(issues, existe) {
  const packs = [];
  for (const i of Array.isArray(issues) ? issues : []) {
    if (!i || i.pull_request || precisaRevisar(i)) continue;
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

const CONSULTA = `query($owner: String!, $name: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    issues(first: ${POR_PAGINA}, after: $cursor, states: OPEN, labels: ["aprovado"], orderBy: { field: CREATED_AT, direction: DESC }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title url createdAt body lastEditedAt
        author { login avatarUrl }
        editor { login }
        labels(first: 20) { nodes { name } }
        userContentEdits(last: 50) { nodes { editedAt editor { login } } }
        timelineItems(last: 100, itemTypes: [LABELED_EVENT, RENAMED_TITLE_EVENT]) {
          nodes {
            __typename
            ... on LabeledEvent { createdAt actor { login } label { name } }
            ... on RenamedTitleEvent { createdAt actor { login } }
          }
        }
      }
    }
  }
}`;

/** An issue from the GraphQL API in the format montarComunidade uses, with the approval and the edits. */
export function issueDoGraphQL(n) {
  const eventos = Array.isArray(n?.timelineItems?.nodes) ? n.timelineItems.nodes : [];
  const aprovado = eventos.filter((e) => e?.__typename === "LabeledEvent" && e.label?.name === "aprovado").pop();
  const edicoes = [
    ...(Array.isArray(n?.userContentEdits?.nodes) ? n.userContentEdits.nodes : []).map((e) => ({ em: e?.editedAt || "", por: e?.editor?.login || "" })),
    ...(n?.lastEditedAt ? [{ em: n.lastEditedAt, por: n.editor?.login || "" }] : []),
    ...eventos.filter((e) => e?.__typename === "RenamedTitleEvent").map((e) => ({ em: e.createdAt || "", por: e.actor?.login || "" })),
  ];
  return {
    number: n?.number,
    title: n?.title,
    html_url: n?.url,
    created_at: n?.createdAt,
    body: n?.body,
    user: { login: n?.author?.login || "", avatar_url: n?.author?.avatarUrl || "" },
    rotulos: (Array.isArray(n?.labels?.nodes) ? n.labels.nodes : []).map((l) => l?.name),
    aprovacao: aprovado ? { em: aprovado.createdAt || "", por: aprovado.actor?.login || "" } : null,
    edicoes,
  };
}

/** The open issues with "pack" and "aprovado", with the edit history. The GitHub GraphQL API needs a token. */
export async function buscarIssues(repo, { token = "", f = globalThis.fetch } = {}) {
  if (!token) throw new Error("precisa de GITHUB_TOKEN para conferir as edições depois da aprovação");
  const [owner, name] = String(repo).split("/");
  const todas = [];
  let cursor = null;
  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const headers = { accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "specialist-agent-vitrine", authorization: `Bearer ${token}` };
    const r = await f("https://api.github.com/graphql", { method: "POST", headers, body: JSON.stringify({ query: CONSULTA, variables: { owner, name, cursor } }) });
    if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
    const json = await r.json();
    if (json?.errors?.length) throw new Error(`o GitHub recusou a consulta: ${json.errors[0]?.message || "erro"}`);
    const lista = json?.data?.repository?.issues;
    if (!lista) throw new Error("o GitHub não devolveu as issues");
    todas.push(...lista.nodes.map(issueDoGraphQL).filter((i) => i.rotulos.includes("pack")));
    if (!lista.pageInfo?.hasNextPage) break;
    cursor = lista.pageInfo.endCursor;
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
