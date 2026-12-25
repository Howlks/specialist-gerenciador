#!/usr/bin/env node
// Community showcase: reads the open issues with the labels "pack" or "profile" and "approved" (or its earlier name
// "aprovado", scripts/github.mjs) and writes data/community.json with only what the site needs (a pack: title, author,
// link, date and items; a profile: author, link, date, task, code and the 👍 and 👎 it got), checked against the catalog.
// An issue edited (text or title) after the last approval, by someone other than the approver, stays out until
// the curation approves it again. The check is done here, on every run, and does not depend on the edit event.
// This script runs without `npm ci`: it imports only files of the repository that have no dependency.
// Usage: GITHUB_TOKEN=... node scripts/community.mjs   (the edit history only comes through the GraphQL API, which needs a token)
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { AI_KINDS } from "../packages/core/src/ai-recipe.ts";
import { decodeCode, decodeProfile, encodeProfile } from "../packages/core/src/codes.ts";
import { hasLabel, labelNames } from "./github.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_REPO = "Howlks/specialist-gerenciador";
const MAX_PAGES = 5;
const PER_PAGE = 50;
// GitHub allows up to 100 labels on an issue: reading them all keeps "pack" from being cut off the list.
const MAX_LABELS = 100;
/** The most profiles kept (profile-showcase R5). */
export const MAX_PROFILES = 100;
/** The form's task field (.github/ISSUE_TEMPLATE/profile.yml): GitHub writes it as a "### <label>" heading in the body. */
export const TASK_HEADING = "Task · Tarefa";
const TASKS = ["web", "video", "games", "data", "writing"];

/** "owner/repo" from the config (accepts the GitHub address); empty or invalid uses the project's repository. */
export function repository(config) {
  const s = String(config?.community?.repository ?? "").trim().replace(/\.git$/, "").replace(/\/+$/, "");
  const m = s.match(/^(?:https:\/\/github\.com\/)?([\w.-]+\/[\w.-]+)$/);
  return m ? m[1] : DEFAULT_REPO;
}

/**
 * The first setup code in the issue text (the form puts it in "Código do setup"). Same shape the core reads
 * (base64url or standard base64 with "+", "/" and "="), and the prefix must not continue a word or another code
 * ("SAP-x" or "ab-SA-x" is not a code).
 */
export const issueCode = (body) => (String(body || "").match(/(?<![A-Za-z0-9_-])(?:SA|PLUG|PAC)-[A-Za-z0-9_+/-]+={0,2}/i) || [""])[0];

/** The first profile code in the issue text, glued to nothing before it (profile-showcase R7). */
export const issueProfileCode = (body) => (String(body || "").match(/(?<![A-Za-z0-9_-])SAP-[A-Za-z0-9_+/-]+={0,2}/i) || [""])[0];

/** The text under "### <heading>" in an issue body, up to the next "### " heading; empty when the heading is missing. */
export function bodySection(body, heading) {
  const lines = String(body || "").replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((l) => l.trim() === `### ${heading}`);
  if (start < 0) return "";
  const out = [];
  for (const line of lines.slice(start + 1)) {
    if (/^###\s/.test(line)) break;
    out.push(line);
  }
  return out.join("\n").trim();
}

/** The task the person chose, up to the first " · "; anything that is not one of the five is "other" (profile-showcase R8). */
export function issueTask(body) {
  const task = bodySection(body, TASK_HEADING).split("\n")[0].split(" · ")[0].trim().toLowerCase();
  return TASKS.includes(task) ? task : "other";
}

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

const isProfileIssue = (i) => (Array.isArray(i?.rotulos) ? i.rotulos : []).some((l) => String(l).toLowerCase() === "profile");
const votes = (n) => (Number.isInteger(n) && n > 0 ? n : 0);

/**
 * Only what is needed from each issue, checked: GitHub author and avatar, link, date, and either the short title and
 * the items that exist (a pack) or the task, the code and the votes (an issue with the label `profile`, even with
 * `pack`). A profile with an id outside the catalog, or a program, is left out whole: `profile import` would refuse it.
 * `canEnable` says whether an item can go into a profile; by default, any item that exists.
 */
export function buildCommunity(issues, exists, canEnable = exists) {
  const packs = [];
  const profiles = [];
  for (const i of Array.isArray(issues) ? issues : []) {
    if (!i || i.pull_request || needsReview(i)) continue;
    const url = String(i.html_url || "");
    if (!/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/\d+$/.test(url)) continue;
    const login = /^[A-Za-z0-9-]{1,39}$/.test(String(i.user?.login || "")) ? i.user.login : "";
    const avatar = /^https:\/\/avatars\.githubusercontent\.com\/\S+$/.test(String(i.user?.avatar_url || "")) ? i.user.avatar_url : "";
    const createdAt = /^\d{4}-\d{2}-\d{2}/.test(String(i.created_at || "")) ? i.created_at.slice(0, 10) : "";
    const number = Number(i.number) || 0;
    if (isProfileIssue(i)) {
      const profile = decodeProfile(issueProfileCode(i.body));
      if ("error" in profile || ![...profile.enabled, ...profile.stashed].every((id) => canEnable(id))) continue;
      const worked = { yes: votes(i.worked?.yes), no: votes(i.worked?.no) };
      profiles.push({ number, author: { login, avatar }, url, createdAt, task: issueTask(i.body), code: encodeProfile(profile), worked });
      continue;
    }
    const items = decodeCode(issueCode(i.body)).filter(exists);
    const title = cleanTitle(i.title);
    if (!items.length || !title) continue;
    packs.push({ number, title, author: { login, avatar }, url, createdAt, items });
  }
  const newest = (a, b) => b.number - a.number;
  return { version: 1, packs: packs.sort(newest), profiles: profiles.sort(newest).slice(0, MAX_PROFILES) };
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
        yes: reactions(content: THUMBS_UP) { totalCount }
        no: reactions(content: THUMBS_DOWN) { totalCount }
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
    worked: { yes: votes(n?.yes?.totalCount), no: votes(n?.no?.totalCount) },
  };
}

/**
 * The open issues with one of `labels` ("pack" and "profile" by default; the tips ask for "tip", community-tips R4) and the approval
 * label under any of its names (one query per name, each issue once), with the edit history. The GitHub GraphQL API
 * needs a token.
 */
export async function searchIssues(repo, { token = "", f = globalThis.fetch, labels = ["pack", "profile"] } = {}) {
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
  const kinds = new Map(JSON.parse(readFileSync(join(ROOT, "data/catalog.json"), "utf8")).items.map((m) => [m.id, m.kind]));
  const repo = repository(config);
  let issues;
  try {
    issues = await searchIssues(repo, { token: process.env.GITHUB_TOKEN || "" });
  } catch (e) {
    console.error(`Não deu para ler as issues de ${repo}: ${e.message}. A vitrine não mudou.`);
    process.exit(1);
  }
  const showcase = buildCommunity(issues, (id) => kinds.has(id), (id) => AI_KINDS.includes(kinds.get(id)));
  writeFileSync(join(ROOT, "data/community.json"), JSON.stringify(showcase, null, 1) + "\n");
  console.log(`Community showcase: ${showcase.packs.length} approved pack(s) and ${showcase.profiles.length} approved profile(s) in ${repo}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) await main();
