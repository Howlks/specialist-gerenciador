#!/usr/bin/env node
// Community showcase: reads the open issues with the labels "pack" and "approved" (or its earlier name "aprovado",
// scripts/github.mjs) and writes data/comunidade.json with only what the site needs (title, author, link, date and
// items), checked against the catalog. A pack edited (text or title) after the last approval, by someone other than the approver, stays out until
// the curation approves it again. The check is done here, on every run, and does not depend on the edit event.
// Usage: GITHUB_TOKEN=... node scripts/community.mjs   (the edit history only comes through the GraphQL API, which needs a token)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { decodeCode } from "../packages/core/src/codes.ts";
import { hasLabel, labelNames } from "./github.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_REPO = "Howlks/specialist-gerenciador";
const MAX_PAGES = 5;
const PER_PAGE = 50;
// GitHub allows up to 100 labels on an issue: reading them all keeps "pack" from being cut off the list.
const MAX_LABELS = 100;

/** "owner/repo" from the config (accepts the GitHub address); empty or invalid uses the project's repository. */
export function repository(config) {
  const s = String(config?.comunidade?.repositorio ?? "").trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const m = s.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)$/);
  return m ? m[1] : DEFAULT_REPO;
}

/**
 * The first setup code in the issue text (the form puts it in "Código do setup"). Same shape the core reads
 * (base64url or standard base64 with "+", "/" and "="), and the prefix must not continue a word or another code
 * ("SAP-x" or "ab-SA-x" is not a code).
 */
export const issueCode = (body) => (String(body || "").match(/(?<![A-Za-z0-9_-])(?:SA|PLUG|PAC)-[A-Za-z0-9_+/-]+={0,2}/i) || [""])[0];

const cleanTitle = (t) =>
  String(t || "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/^\s*pack\s*:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .trim();

/**
 * Did the issue change after the approval and need a new review? Any edit of the text or the title made after
 * the last approval label ("approved", or "aprovado" before the rename) by someone other than the approver counts. Without knowing when it was approved, it also needs one.
 * An issue without edit history (old format, only in the tests) is not checked.
 */
export function needsReview(i) {
  if (!Array.isArray(i?.edicoes)) return false;
  const approval = i.aprovacao;
  if (!approval || !approval.em) return true;
  return i.edicoes.some((e) => e && e.em && Date.parse(e.em) > Date.parse(approval.em) && e.por !== approval.por);
}

/** Only what is needed from each issue, checked: short title, GitHub author and avatar, link and items that exist. */
export function buildCommunity(issues, exists) {
  const packs = [];
  for (const i of Array.isArray(issues) ? issues : []) {
    if (!i || i.pull_request || needsReview(i)) continue;
    const itens = decodeCode(issueCode(i.body)).filter(exists);
    const titulo = cleanTitle(i.title);
    const url = String(i.html_url || "");
    if (!itens.length || !titulo || !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/.test(url)) continue;
    const login = /^[A-Za-z0-9-]{1,39}$/.test(String(i.user?.login || "")) ? i.user.login : "";
    const avatar = /^https:\/\/avatars\.githubusercontent\.com\/\S+$/.test(String(i.user?.avatar_url || "")) ? i.user.avatar_url : "";
    const criadoEm = /^\d{4}-\d{2}-\d{2}/.test(String(i.created_at || "")) ? i.created_at.slice(0, 10) : "";
    packs.push({ numero: Number(i.number) || 0, titulo, autor: { login, avatar }, url, criadoEm, itens });
  }
  return { versao: 1, packs: packs.sort((a, b) => b.numero - a.numero) };
}

const QUERY = `query($owner: String!, $name: String!, $label: String!, $cursor: String) {
  repository(owner: $owner, name: $name) {
    issues(first: ${PER_PAGE}, after: $cursor, states: OPEN, labels: [$label], orderBy: { field: CREATED_AT, direction: DESC }) {
      pageInfo { hasNextPage endCursor }
      nodes {
        number title url createdAt body lastEditedAt
        author { login avatarUrl }
        editor { login }
        labels(first: ${MAX_LABELS}) { nodes { name } }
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

/** An issue from the GraphQL API in the format buildCommunity uses, with the approval and the edits. */
export function issueFromGraphQL(n) {
  const events = Array.isArray(n?.timelineItems?.nodes) ? n.timelineItems.nodes : [];
  const approved = events.filter((e) => e?.__typename === "LabeledEvent" && hasLabel([e.label?.name], "approved")).pop();
  const edicoes = [
    ...(Array.isArray(n?.userContentEdits?.nodes) ? n.userContentEdits.nodes : []).map((e) => ({ em: e?.editedAt || "", por: e?.editor?.login || "" })),
    ...(n?.lastEditedAt ? [{ em: n.lastEditedAt, por: n.editor?.login || "" }] : []),
    ...events.filter((e) => e?.__typename === "RenamedTitleEvent").map((e) => ({ em: e.createdAt || "", por: e.actor?.login || "" })),
  ];
  return {
    number: n?.number,
    title: n?.title,
    html_url: n?.url,
    created_at: n?.createdAt,
    body: n?.body,
    user: { login: n?.author?.login || "", avatar_url: n?.author?.avatarUrl || "" },
    rotulos: (Array.isArray(n?.labels?.nodes) ? n.labels.nodes : []).map((l) => l?.name),
    aprovacao: approved ? { em: approved.createdAt || "", por: approved.actor?.login || "" } : null,
    edicoes,
  };
}

/**
 * The open issues with one of `labels` ("pack" by default; the tips ask for "tip", community-tips R4) and the approval
 * label under any of its names (one query per name, each issue once), with the edit history. The GitHub GraphQL API
 * needs a token.
 */
export async function searchIssues(repo, { token = "", f = globalThis.fetch, labels = ["pack"] } = {}) {
  if (!token) throw new Error("precisa de GITHUB_TOKEN para conferir as edições depois da aprovação");
  const [owner, name] = String(repo).split("/");
  const all = new Map();
  for (const label of labelNames("approved")) {
    let cursor = null;
    for (let page = 1; page <= MAX_PAGES; page++) {
      const headers = { accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "specialist-agent-vitrine", authorization: `Bearer ${token}` };
      const r = await f("https://api.github.com/graphql", { method: "POST", headers, body: JSON.stringify({ query: QUERY, variables: { owner, name, label, cursor } }) });
      if (!r.ok) throw new Error(`o GitHub respondeu ${r.status}`);
      const json = await r.json();
      if (json?.errors?.length) throw new Error(`o GitHub recusou a consulta: ${json.errors[0]?.message || "erro"}`);
      const list = json?.data?.repository?.issues;
      if (!list) throw new Error("o GitHub não devolveu as issues");
      for (const i of list.nodes.map(issueFromGraphQL)) if (labels.some((l) => i.rotulos.includes(l)) && !all.has(i.number)) all.set(i.number, i);
      if (!list.pageInfo?.hasNextPage) break;
      cursor = list.pageInfo.endCursor;
    }
  }
  return [...all.values()].sort((a, b) => b.number - a.number);
}

async function main() {
  const config = JSON.parse(readFileSync(join(ROOT, "data/config.json"), "utf8"));
  const ids = new Set(JSON.parse(readFileSync(join(ROOT, "data/catalogo.json"), "utf8")).itens.map((m) => m.id));
  const repo = repository(config);
  let issues;
  try {
    issues = await searchIssues(repo, { token: process.env.GITHUB_TOKEN || "" });
  } catch (e) {
    console.error(`Não deu para ler as issues de ${repo}: ${e.message}. A vitrine não mudou.`);
    process.exit(1);
  }
  const showcase = buildCommunity(issues, (id) => ids.has(id));
  writeFileSync(join(ROOT, "data/comunidade.json"), JSON.stringify(showcase, null, 1) + "\n");
  console.log(`Community showcase: ${showcase.packs.length} approved pack(s) in ${repo}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
