#!/usr/bin/env node
// Author claims (operations/author-claim.md): reads a "claim" issue, checks the proof on the item's repository and
// writes the comment; with --record, on approval, writes `claim` on the item in data/catalogo.json.
// Usage: node scripts/claims.mjs --issue <n> --comment <file> [--record]
// Needs GITHUB_TOKEN and GITHUB_REPOSITORY (the repository of the issue, owner/name).
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ID_RE } from "../packages/core/src/catalog.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG = join(ROOT, "data", "catalogo.json");
/** The file a repository's default branch carries for the file proof (R3). */
export const CLAIM_FILE = ".github/specialist-agent-claim";

/**
 * The claimed item id (R1): the first /items/<id> address or ?item=<id> in the text, or else the first line under the
 * form's item heading. Null when there is none or it is not an item id.
 */
export function claimedItemId(body) {
  const text = String(body || "");
  const link = /\/items\/([a-z0-9][a-z0-9._-]{0,63})(?![a-z0-9._-])/i.exec(text) || /[?&]item=([a-z0-9][a-z0-9._-]{0,63})(?![a-z0-9._-])/i.exec(text);
  let id = link?.[1];
  if (!id) {
    const field = /^###\s*(?:Catalog item|Item)[^\n]*\n+\s*([^\n]+)/im.exec(text);
    id = field?.[1].trim();
  }
  id = String(id || "").trim().toLowerCase();
  return ID_RE.test(id) ? id : null;
}

/** Issue proof (R2): only for a repository a user owns, and only when the issue author is that user. */
export function issueProof({ author, repo, ownerType }) {
  const owner = String(repo || "").split("/")[0];
  return ownerType === "User" && !!author && owner.toLowerCase() === String(author).toLowerCase();
}

/** File proof (R3): the claim file has the issue address, not followed by another digit. */
export function fileProof(text, issueUrl) {
  if (typeof text !== "string" || !issueUrl) return false;
  const escaped = issueUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`${escaped}(?!\\d)`, "i").test(text);
}

/**
 * The check of one claim: { ok, proof: "issue" | "file" | null, problem }. `repoInfo` is the GitHub API repository
 * (or null when it does not exist) and `claimText` the claim file's text (or null).
 */
export function checkClaim({ item, issue, repoInfo, claimText }) {
  if (!item) return { ok: false, proof: null, problem: "item" };
  if (!repoInfo) return { ok: false, proof: null, problem: "repo" };
  if (issueProof({ author: issue.author, repo: item.repo, ownerType: repoInfo.owner?.type })) return { ok: true, proof: "issue", problem: null };
  if (fileProof(claimText, issue.url)) return { ok: true, proof: "file", problem: null };
  return { ok: false, proof: null, problem: repoInfo.owner?.type === "User" ? "proof" : "proof-org" };
}

/**
 * The catalog with `claim` written on the item (R5). `status`: "recorded" (new), "same" (this login already has it,
 * nothing changes), "other" (another login has it, nothing changes) or "missing" (no such item).
 */
export function withClaim(catalogo, id, login, date) {
  const at = catalogo.itens.findIndex((m) => m.id === id);
  if (at < 0) return { catalogo, status: "missing" };
  const current = catalogo.itens[at].claim;
  if (current && typeof current === "object") {
    return { catalogo, status: String(current.login).toLowerCase() === String(login).toLowerCase() ? "same" : "other", owner: current.login };
  }
  const itens = catalogo.itens.slice();
  itens[at] = { ...itens[at], claim: { login, since: date } };
  return { catalogo: { ...catalogo, itens }, status: "recorded" };
}

const PROBLEMS = {
  item: [
    "Não achei o item do catálogo neste pedido. Edite a issue e ponha o endereço da página do item (`/items/<id>`) ou o id dele.",
    "I couldn't find the catalog item in this claim. Edit the issue and add the item page address (`/items/<id>`) or its id.",
  ],
  repo: ["O repositório deste item não foi encontrado no GitHub.", "This item's repository was not found on GitHub."],
  proof: [
    "Ainda não há prova. Ela vale se quem abriu a issue é o dono do repositório ou se a branch principal do repositório tem o arquivo `{file}` com o endereço desta issue.",
    "There is no proof yet. It counts if the person who opened this issue owns the repository, or if the repository's default branch has the file `{file}` with this issue's address.",
  ],
  "proof-org": [
    "O repositório é de uma organização, então a única prova aceita é o arquivo `{file}` na branch principal, com o endereço desta issue.",
    "The repository belongs to an organization, so the only proof accepted is the file `{file}` on the default branch, with this issue's address.",
  ],
};

/** The comment, in English and then Portuguese (R4, R5). `recorded` is the status of withClaim on approval, if any. */
export function claimComment(result, { item, issue, recorded } = {}) {
  const fill = (s) => s.replaceAll("{file}", CLAIM_FILE).replaceAll("{url}", issue?.url || "");
  const pt = [];
  const en = [];
  if (result.ok) {
    const name = item.name;
    if (result.proof === "issue") {
      pt.push(`A prova passou: @${issue.author} é o dono de \`${item.repo}\`.`);
      en.push(`The proof passed: @${issue.author} owns \`${item.repo}\`.`);
    } else {
      pt.push(`A prova passou: \`${item.repo}\` tem o arquivo \`${CLAIM_FILE}\` com o endereço desta issue.`);
      en.push(`The proof passed: \`${item.repo}\` has the file \`${CLAIM_FILE}\` with this issue's address.`);
    }
    if (recorded === "recorded") {
      pt.push(`A curadoria aprovou: **${name}** agora é mantido por @${issue.author}. Proponha a descrição, os links e os vídeos por pull request; a marca "O autor revisou" aparece quando a curadoria fizer o merge de uma mudança sua.`);
      en.push(`Curation approved it: **${name}** is now maintained by @${issue.author}. Propose the description, links and videos by pull request; the "Reviewed by the author" mark shows once curation merges one of your changes.`);
    } else if (recorded === "same") {
      pt.push(`**${name}** já está registrado para @${issue.author}. Nada mudou.`);
      en.push(`**${name}** is already recorded for @${issue.author}. Nothing changed.`);
    } else if (recorded === "other") {
      pt.push(`**${name}** já tem outro autor registrado. Nada foi gravado; a curadoria vai olhar este pedido.`);
      en.push(`**${name}** already has another author recorded. Nothing was saved; curation will look at this claim.`);
    } else {
      pt.push("Agora a curadoria revisa o pedido antes de aprovar.");
      en.push("Curation now reviews the claim before approving it.");
    }
  } else {
    const [p, e] = PROBLEMS[result.problem] || PROBLEMS.proof;
    pt.push(fill(p));
    en.push(fill(e));
    if (result.problem === "proof" || result.problem === "proof-org") {
      pt.push("Depois de criar o arquivo, edite esta issue para conferir de novo.");
      en.push("After you add the file, edit this issue to check again.");
    }
    if (recorded) {
      pt.push("Nada foi gravado no catálogo.");
      en.push("Nothing was saved in the catalog.");
    }
  }
  return `${en.join("\n\n")}\n\n---\n\n${pt.join("\n\n")}\n`;
}

// ---------- network (GitHub API) ----------

async function api(path, token, { allow404 = false } = {}) {
  const r = await fetch(`https://api.github.com${path}`, {
    headers: { accept: "application/vnd.github+json", "user-agent": "specialist-agent-claims", ...(token ? { authorization: `Bearer ${token}` } : {}) },
  });
  if (allow404 && r.status === 404) return null;
  if (!r.ok) throw new Error(`GitHub ${r.status} on ${path}`);
  return r.json();
}

/** The claim file on the default branch, as text, or null. */
async function claimFileText(repo, branch, token) {
  const f = await api(`/repos/${repo}/contents/${CLAIM_FILE}?ref=${encodeURIComponent(branch)}`, token, { allow404: true });
  if (!f || f.type !== "file" || typeof f.content !== "string") return null;
  return Buffer.from(f.content, "base64").toString("utf8").slice(0, 10_000);
}

function args(argv) {
  const out = { record: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--issue") out.issue = Number(argv[++i]);
    else if (argv[i] === "--comment") out.comment = argv[++i];
    else if (argv[i] === "--record") out.record = true;
  }
  return out;
}

async function main() {
  const opts = args(process.argv.slice(2));
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
  const home = process.env.GITHUB_REPOSITORY || "Howlks/specialist-gerenciador";
  if (!Number.isInteger(opts.issue) || opts.issue < 1 || !opts.comment) throw new Error("use --issue <n> --comment <file>");
  const raw = await api(`/repos/${home}/issues/${opts.issue}`, token);
  const labels = (raw.labels || []).map((l) => (typeof l === "string" ? l : l.name));
  if (raw.pull_request || !labels.includes("claim")) {
    console.log("Not an author claim.");
    writeFileSync(opts.comment, "");
    return;
  }
  const issue = { author: raw.user?.login || "", url: raw.html_url || `https://github.com/${home}/issues/${opts.issue}` };
  const catalogo = JSON.parse(readFileSync(CATALOG, "utf8"));
  const id = claimedItemId(raw.body);
  const item = id ? catalogo.itens.find((m) => m.id === id) : null;
  let repoInfo = null;
  let claimText = null;
  if (item) {
    repoInfo = await api(`/repos/${item.repo}`, token, { allow404: true });
    if (repoInfo) claimText = await claimFileText(item.repo, repoInfo.default_branch || "main", token);
  }
  const result = checkClaim({ item, issue, repoInfo, claimText });
  let recorded;
  if (opts.record && labels.includes("aprovado")) {
    recorded = "none";
    if (result.ok) {
      const out = withClaim(catalogo, item.id, issue.author, new Date().toISOString().slice(0, 10));
      recorded = out.status;
      if (out.status === "recorded") writeFileSync(CATALOG, JSON.stringify(out.catalogo, null, 1) + "\n");
    }
  }
  writeFileSync(opts.comment, claimComment(result, { item, issue, recorded: recorded === "none" ? "failed" : recorded }));
  console.log(`Claim #${opts.issue}: ${result.ok ? `proof ${result.proof}` : `no proof (${result.problem})`}${recorded ? `, record ${recorded}` : ""}.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(`Author claim stopped: ${e.message}`);
    process.exit(1);
  });
}
