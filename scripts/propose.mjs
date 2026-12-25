#!/usr/bin/env node
// Community submission by repository URL (docs/specs/operations/submit-by-url.md): reads the repository a "Suggest a
// project" issue points to, without running anything, lists the skills, agents, commands, connectors and plugins it
// brings, runs the security scan over what was read and writes a draft card. Only curation decides what goes into
// the catalog: nothing here writes to data/, changes a label or opens a pull request.
// Usage: npm run propose -- https://github.com/<owner>/<repo>    prints the comment, creates and edits nothing
//        node scripts/propose.mjs --issue <n>                   the Action: comments on the issue
import { readFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { IGNORE, buildSecurity, bySeverity } from "./security-rules.mjs";
import { checkPackages, githubAddress, queryPackage, MAX_FINDINGS, PACKAGES_TOTAL_MS } from "./security-read.mjs";
import { scanRepo } from "./security.mjs";
import { validateId } from "./validate.mjs";
import { github, hasLabel, upsertComment as upsert } from "./github.mjs";
import { isMain } from "./is-main.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const API = "https://api.github.com";

/** The first line of the robot's one comment on an issue (R13). */
export const MARKER = "<!-- proposta-de-ficha -->";
/** The form field the address comes in, and its heading before the form became English first (R1). */
export const HEADINGS = ["Repository · Repositório", "Repositório"];
const NAME_RE = /^[A-Za-z0-9][\w.:-]{0,63}$/;
const PATH_RE = /^[\w ./@()+~-]+$/;
const PLUGIN_NAME_RE = /^[a-z0-9][a-z0-9._-]*$/;
const MAX_NAMES = 50;
/** An issue longer than this is not read (R16): the form asks for an address and a few lines, and GitHub takes 65,536 characters. */
export const MAX_BODY = 20000;
const NOT_CHECKED = "not checked · não conferido";

/**
 * The text under the `### Repository · Repositório` heading (or the older `### Repositório`) of an issue body, up to the
 * next `###`, trimmed (R1). An issue without either heading gives null: it gets no comment.
 */
export function repositoryField(body) {
  const lines = String(body ?? "").replace(/\r\n?/g, "\n").split("\n");
  const start = lines.findIndex((l) => /^###\s/.test(l) && HEADINGS.includes(l.replace(/^###\s+/, "").trim()));
  if (start < 0) return null;
  const end = lines.findIndex((l, i) => i > start && /^###(\s|$)/.test(l));
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n").trim();
}

/** A repository already in the catalog (its item `id`) or already rejected, case ignored (R3); null otherwise. */
export function alreadyKnown(repo, { catalog, ignored }) {
  const key = repo.toLowerCase();
  const item = (catalog?.items || []).find((m) => String(m.repo || "").toLowerCase() === key);
  if (item) return { id: item.id };
  if ((ignored || []).some((r) => String(r).toLowerCase() === key)) return { ignorado: true };
  return null;
}

/**
 * The GitHub facts (R5): stars, license, last push, archived, from one GraphQL query, and the contributor count from the
 * last page of the list. Without a token, or when the query fails, null ("não conferido"); a failed count is null alone.
 */
export async function repoFacts(repo, { token = "", fetch: fetchImpl = globalThis.fetch } = {}) {
  if (!token) return null;
  const headers = { accept: "application/vnd.github+json", "content-type": "application/json", "user-agent": "specialist-agent-propose", authorization: `Bearer ${token}` };
  const [owner, name] = repo.split("/");
  try {
    const query = `query($owner: String!, $name: String!) { repository(owner: $owner, name: $name) { nameWithOwner stargazerCount isArchived pushedAt licenseInfo { spdxId } } }`;
    const r = await fetchImpl(`${API}/graphql`, { method: "POST", headers, body: JSON.stringify({ query, variables: { owner, name } }), signal: AbortSignal.timeout(15000) });
    const x = r?.ok ? (await r.json())?.data?.repository : null;
    if (!x) return null;
    const facts = { nomeAtual: x.nameWithOwner, stars: x.stargazerCount, license: x.licenseInfo?.spdxId || null, push: x.pushedAt?.slice(0, 10) || null, archived: !!x.isArchived, contributors: null };
    try {
      const c = await fetchImpl(`${API}/repos/${repo}/contributors?per_page=1&anon=1`, { headers, signal: AbortSignal.timeout(15000) });
      if (c?.ok) {
        const last = /[?&]page=(\d+)>; rel="last"/.exec(c.headers?.get?.("link") || "");
        const list = last ? null : await c.json();
        facts.contributors = last ? Number(last[1]) : Array.isArray(list) ? list.length : null;
      }
    } catch {
      // The count stays null: "não conferido".
    }
    return facts;
  } catch {
    return null;
  }
}

const json = (text) => {
  try {
    const v = JSON.parse(String(text ?? "").replace(/^﻿/, ""));
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
};
// Each valid name once; a name off the pattern is kept every time, so the count stays right (it shows as "fora do padrão").
const unique = (list) => list.filter((n, i) => !NAME_RE.test(n) || list.indexOf(n) === i);
const ignored = (p) => IGNORE.test(p);

// A marketplace entry from a folder of the repository itself: a relative path that does not leave it.
function localSource(source) {
  if (typeof source !== "string" || !source.trim() || /^[a-z][a-z0-9+.-]*:/i.test(source) || source.startsWith("/") || source.includes("\\")) return null;
  const folder = posix.normalize(source).replace(/\/+$/, "");
  return folder === ".." || folder.startsWith("../") ? null : folder;
}

/**
 * The components the repository brings, by path (R6): skills (each `SKILL.md`, by folder; at the root, the repository
 * name), agents (`agents/<name>.md`), commands (`commands/<name>.md`), connectors (each `mcpServers` key of a `.mcp.json`
 * or a `plugin.json`), plugins (each `plugin.json` and each local entry of the root marketplace, by `name`) and the
 * marketplace entries from outside the repository, which are not read. Paths under the IGNORE folders do not count.
 */
export function detectComponents(caminhos, manifestos, repoName) {
  const paths = (caminhos || []).filter((p) => !ignored(p));
  const texts = (manifestos || []).filter((m) => !ignored(m.caminho));
  const skills = paths.filter((p) => p === "SKILL.md" || p.endsWith("/SKILL.md")).map((p) => (p === "SKILL.md" ? repoName : posix.basename(posix.dirname(p))));
  const named = (dir) => paths.map((p) => new RegExp(`(^|/)${dir}/([^/]+)\\.md$`).exec(p)?.[2]).filter(Boolean);
  const connectors = [];
  const plugins = [];
  const outside = [];
  for (const m of texts) {
    const data = json(m.texto);
    if (!data || Array.isArray(data)) continue;
    if (m.caminho === ".claude-plugin/marketplace.json") {
      for (const p of Array.isArray(data.plugins) ? data.plugins : []) {
        if (!p || typeof p !== "object") continue;
        (localSource(p.source) !== null ? plugins : outside).push(String(p.name ?? ""));
      }
      continue;
    }
    const isPlugin = /(^|\/)\.claude-plugin\/plugin\.json$/.test(m.caminho);
    if (isPlugin) plugins.push(String(data.name ?? ""));
    const servers = data.mcpServers;
    if (servers && typeof servers === "object" && !Array.isArray(servers)) connectors.push(...Object.keys(servers));
  }
  return { plugins: unique(plugins), skills: unique(skills), agents: unique(named("agents")), commands: unique(named("commands")), connectors: unique(connectors), outside: unique(outside) };
}

/** A name as the comment shows it (R7): outside the pattern, `(nome fora do padrão)`. */
export const shownName = (name) => (NAME_RE.test(String(name)) ? String(name) : "(nome fora do padrão)");
/** A path as the comment shows it (R12): with a character outside the pattern, `(caminho fora do padrão)`. */
export const shownPath = (path) => (PATH_RE.test(String(path)) ? String(path) : "(caminho fora do padrão)");

/** A list of names for the comment: up to 50, then "e mais N" (R7). */
export function nameList(names) {
  const shown = names.slice(0, MAX_NAMES).map((n) => `\`${shownName(n)}\``).join(", ");
  return names.length > MAX_NAMES ? `${shown} and ${names.length - MAX_NAMES} more · e mais ${names.length - MAX_NAMES}` : shown;
}

/**
 * The draft card (R11): only what the repository proves. `repo` is GitHub's name; `id` the repository name in lowercase,
 * empty when the format refuses it or an item or pack already has it; `kind` plugin, skill or mcp; `env` ["ccpc"] with
 * a kind; `i` only for a root marketplace of one local plugin whose two names follow the pattern.
 */
export function draftCard({ repo, componentes, manifestos = [], ids = new Set() }) {
  const name = repo.slice(repo.indexOf("/") + 1);
  let id = name.toLowerCase().replace(/[^a-z0-9._-]/g, "-").slice(0, 64);
  if (validateId(id, "id").length || ids.has(id)) id = "";
  const kind = componentes.plugins.length ? "plugin" : componentes.skills.length ? "skill" : componentes.connectors.length ? "mcp" : "";
  const card = { repo, id, kind, env: kind ? ["ccpc"] : [] };
  const market = json(manifestos.find((m) => m.caminho === ".claude-plugin/marketplace.json")?.texto);
  const entries = Array.isArray(market?.plugins) ? market.plugins : [];
  const only = entries.length === 1 && entries[0] && typeof entries[0] === "object" ? entries[0] : null;
  if (only && localSource(only.source) !== null && PLUGIN_NAME_RE.test(String(market.name ?? "")) && PLUGIN_NAME_RE.test(String(only.name ?? ""))) {
    card.i = { t: "cmd", c: [`claude plugin marketplace add ${repo}`, `claude plugin install ${only.name}@${market.name}`] };
  }
  return card;
}

/** What each check and each finding of the scan says, English first: the ids are for the code (R10). */
export const CHECK_NAMES = {
  origem: "Known source · Origem conhecida",
  licenca: "Open license · Licença aberta",
  manutencao: "Maintained · Em manutenção",
  popular: "Used by many · Usado por muita gente",
  comunidade: "Several contributors · Vários contribuidores",
  oficial: "Official · Oficial",
  comandos: "Install commands · Comandos de instalação",
  conteudo: "Content read · Conteúdo lido",
};
export const FINDING_NAMES = {
  "script-internet": "Runs a script from the internet · Roda um script da internet",
  sudo: "Asks for administrator rights · Pede permissão de administrador",
  "apaga-arquivos": "Deletes whole folders · Apaga pastas inteiras",
  "envia-dados": "Sends data out · Envia dados para fora",
  credenciais: "Reads keys or passwords · Lê chaves ou senhas",
  injecao: "Gives the AI orders · Dá ordens à IA",
  ofuscado: "Hidden code · Código escondido",
  hooks: "Runs by itself in the AI · Roda sozinho na IA",
  telemetria: "Usage statistics · Estatísticas de uso",
  "sem-licenca": "No open license · Sem licença aberta",
  "nao-comercial": "Not for commercial use · Não serve para uso comercial",
  arquivado: "Archived project · Projeto arquivado",
  parado: "No recent updates · Sem atualização recente",
  novo: "New or little known · Novo ou pouco conhecido",
  "texto-oculto": "Invisible text · Texto invisível",
  "instrucao-escondida": "Hidden instruction · Instrução escondida",
  "instrucao-nao-lida": "Instructions not read · Instruções não lidas",
  "baixa-e-executa": "Downloads and runs a file · Baixa e executa um arquivo",
  "comando-ao-carregar": "Runs a command when loaded · Roda um comando ao carregar",
  "pacote-malicioso": "Malicious package · Pacote malicioso",
  "pacote-inexistente": "Package that does not exist · Pacote que não existe",
  "pacote-vulneravel": "Package with a known flaw · Pacote com falha conhecida",
  "pacote-recente": "Very recent package · Pacote muito recente",
  "pos-instalacao": "Runs a script after installing · Roda um script depois de instalar",
  binario: "Compiled file, not read · Arquivo compilado, não lido",
};
const CHECK = (ok) => (ok === true ? "ok" : ok === false ? "no · não" : NOT_CHECKED);
const ACCEPTED = "The address must be `https://github.com/<owner>/<repo>` (`.git` and a trailing `/` are accepted; no other host, `http`, `www`, user, port, path after the repository, `?` or `#`). · O endereço precisa ser `https://github.com/<dono>/<repo>` (aceita `.git` e `/` no fim; sem outro host, `http`, `www`, usuário, porta, caminho depois do repositório, `?` ou `#`).";

function header(today, commit) {
  return [MARKER, "### Project reading · Leitura do projeto", "", "Draft: curation decides. · Rascunho: quem decide é a curadoria.", "", `Date · Data: ${today}${commit ? ` · commit \`${commit.slice(0, 7)}\`` : ""}`, ""];
}

function factLines(facts) {
  const v = (x) => (facts && x != null ? String(x) : NOT_CHECKED);
  return [
    "**GitHub facts · Fatos do GitHub**",
    `- Stars · Estrelas: ${v(facts?.stars)}`,
    `- License · Licença: ${facts ? (facts.license && NAME_RE.test(facts.license) ? facts.license : "none · nenhuma") : NOT_CHECKED}`,
    `- Last push · Último push: ${v(facts?.push)}`,
    `- Archived · Arquivado: ${facts ? (facts.archived ? "yes · sim" : "no · não") : NOT_CHECKED}`,
    `- Contributors · Contribuidores: ${v(facts?.contributors)}`,
    "",
  ];
}

const shownPackage = (p) => (/^(npm|pypi):[\w.@/+~-]+$/.test(String(p)) ? String(p) : "(pacote fora do padrão)");

/**
 * The comment (R2 to R13), from what `propose` found. Fixed text, English first and Portuguese after; nothing written by
 * the repository goes in: names and paths are checked against a pattern and the excerpts are never shown.
 */
export function commentBody(r) {
  const today = r.today;
  if (r.refused) return [...header(today), ACCEPTED, ""].join("\n");
  if (r.tooLong) return [...header(today), `This issue is too long to read (over ${MAX_BODY} characters). Edit it and keep the address and a few lines. · Esta issue é longa demais para ler (mais de ${MAX_BODY} caracteres). Edite e deixe o endereço e poucas linhas.`, ""].join("\n");
  if (r.known) {
    const what = r.known.id ? `Already in the catalog as \`${shownName(r.known.id)}\`. · Já está no catálogo como \`${shownName(r.known.id)}\`.` : "Already evaluated and out of the catalog. · Já avaliado e fora do catálogo.";
    return [...header(today), what, ""].join("\n");
  }
  if (r.cloneFailed) return [...header(today), "Could not read the repository: it does not exist, it is private or it took more than 180 s. · Não deu para ler o repositório: não existe, é privado ou levou mais de 180 s.", ""].join("\n");
  const out = [...header(today, r.commit), ...factLines(r.facts)];
  const c = r.componentes;
  out.push("**Components · Componentes**");
  const groups = [["Plugins", c.plugins], ["Skills", c.skills], ["Agents · Agentes", c.agents], ["Commands · Comandos", c.commands], ["Connectors · Conectores", c.connectors], ["Outside this repository, not read · Fora deste repositório, não lido", c.outside]];
  const any = groups.slice(0, 5).some(([, l]) => l.length);
  if (!any) {
    out.push("No component detected; curation chooses the type. · Nenhum componente detectado; a curadoria escolhe o tipo.", "");
    return out.join("\n");
  }
  for (const [label, list] of groups) if (list.length) out.push(`- ${label} (${list.length}): ${nameList(list)}`);
  if (r.reading?.overLimit > 0) out.push(`- Read ${r.files} of ${r.files + r.reading.overLimit} files of interest. · Lidos ${r.files} de ${r.files + r.reading.overLimit} arquivos de interesse.`);
  out.push("");
  const security = r.security;
  const short = r.commit.slice(0, 7);
  out.push(`**Security · Segurança**: \`${security.level}\``, `Read by patterns at commit ${short}; not a verdict. · Lido por padrões no commit ${short}; não é veredito.`, "");
  for (const k of security.checks) out.push(`- ${CHECK_NAMES[k.id] ?? `\`${shownName(k.id)}\``}: ${CHECK(k.ok)}`);
  const findings = security.findings.slice().sort(bySeverity).slice(0, MAX_FINDINGS);
  if (findings.length) {
    out.push("", "Findings · Achados:");
    for (const a of findings) {
      const where = a.package ? shownPackage(a.package) : a.file ? `${shownPath(a.file)}${a.linha ? `:${a.linha}` : ""}` : "";
      out.push(`- ${FINDING_NAMES[a.id] ? `${FINDING_NAMES[a.id]}: ` : ""}\`${shownName(a.id)}\` (${a.level})${where ? ` · \`${where}\`` : ""}`);
    }
  }
  if (security.level === "risk") out.push("", "At risk: the item only goes in as advanced use, with the risk warning. · Em risco: o item só entra como uso avançado, com o aviso de risco.");
  out.push("", "**Draft card · Ficha em rascunho**", "", "```json", JSON.stringify(r.card, null, 2), "```", "", "Curation fills in · A curadoria preenche: `name`, `cats`, `sub`, `what`, `lvl`, `run`.", "");
  return out.join("\n");
}

const readData = (name, fallback) => {
  try {
    return JSON.parse(readFileSync(join(ROOT, "data", name), "utf8"));
  } catch {
    return fallback;
  }
};

/**
 * Reads the address and returns `{ refused, known, cloneFailed, ... }` for the comment (R2 to R11). `scan`, `fetch`,
 * `query`, `base` and `data` are replaceable for the tests; nothing is written outside the temporary folder of the scan.
 */
export async function propose(address, { token = "", fetch = globalThis.fetch, query, base, data, scan = scanRepo, today = new Date().toISOString().slice(0, 10), noNet = !!process.env.SA_NO_NET } = {}) {
  const a = githubAddress(String(address ?? "").trim());
  if (!a) return { today, refused: true };
  const catalog = data?.catalog ?? readData("catalog.json", { items: [], packs: [] });
  const ignored = data?.ignored ?? readData("ignored.json", []);
  const known = alreadyKnown(a.repo, { catalog, ignored });
  if (known) return { today, known };
  const r = await scan(a.repo, { ...(base ? { base } : {}) });
  if (r.erro) return { today, cloneFailed: true };
  const facts = await repoFacts(a.repo, { token, fetch });
  const repo = facts && /^[A-Za-z0-9-]{1,39}\/[\w.-]{1,100}$/.test(String(facts.nomeAtual)) ? facts.nomeAtual : a.repo;
  // GitHub follows the old address of a renamed or transferred repository: the catalog knows it by the current one (R3).
  const renamed = alreadyKnown(repo, { catalog, ignored });
  if (renamed) return { today, known: renamed };
  const componentes = detectComponents(r.caminhos, r.manifestos, a.name);
  const read = { today, commit: r.commit, facts, componentes, files: r.files, reading: r.reading };
  // R8: with no component the findings of the reading are left out and no package is asked.
  if (!["plugins", "skills", "agents", "commands", "connectors"].some((k) => componentes[k].length)) return read;
  const ids = new Set([...(catalog.items || []), ...(catalog.packs || [])].map((m) => m.id));
  const card = draftCard({ repo, componentes, manifestos: r.manifestos, ids });
  const dePacotes = noNet ? [] : (await checkPackages(r.pacotes || [], { query: query || ((p) => queryPackage(p, { fetch })), totalMs: PACKAGES_TOTAL_MS })).findings;
  const config = data?.config ?? readData("config.json", {});
  const conteudo = { checkedAt: today, commit: r.commit, files: r.files, read: r.files, reading: r.reading, findings: r.findings };
  const security = buildSecurity({ item: card, stats: facts || {}, conteudo, dePacotes, hoje: Date.parse(today), starThreshold: config.curation?.starThreshold ?? 500, outsideCatalog: true });
  return { ...read, card, security };
}

/** Edits the robot's comment with the marker, or creates it when there is none (R13). Returns "edited" or "created". */
export const upsertComment = (gh, issue, body) => upsert(gh, issue, body, MARKER);

/**
 * The Action (R15, R16): the issue is read by its number and needs the curation label. No heading: no comment. The body never
 * goes through the environment, where Linux takes 128 KB at most: a long one stopped the run before it could answer.
 */
export async function runIssue({ issue, env = process.env, gh = github({ token: env.GITHUB_TOKEN || "", repo: env.GITHUB_REPOSITORY || undefined }), run = propose, log = console.log } = {}) {
  const raw = await gh.issue(issue);
  if (raw.pull_request || !hasLabel(raw.labels, "curation")) {
    log(`Issue #${issue} has no curation label: nothing to read.`);
    return null;
  }
  const body = String(raw.body ?? "");
  const address = repositoryField(body);
  if (address === null) {
    log(`Issue #${issue} has no "Repository" field: no comment.`);
    return null;
  }
  const read = body.length > MAX_BODY ? { today: new Date().toISOString().slice(0, 10), tooLong: true } : await run(address, { token: env.GITHUB_TOKEN || "" });
  const text = commentBody(read);
  const done = await upsertComment(gh, issue, text);
  log(`Comment ${done} on issue #${issue}.`);
  return done;
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--issue") {
    const issue = Number(args[1]);
    if (!Number.isInteger(issue) || issue < 1) throw new Error("use --issue <n>");
    await runIssue({ issue });
    return;
  }
  if (args.length !== 1) {
    console.error("Usage: npm run propose -- https://github.com/<owner>/<repo>");
    process.exit(1);
  }
  const r = await propose(args[0], { token: process.env.GITHUB_TOKEN || "" });
  console.log(commentBody(r));
  if (r.refused) process.exit(1);
}

if (isMain(import.meta.url)) {
  main().catch((e) => {
    console.error(e.message || e);
    process.exit(1);
  });
}
