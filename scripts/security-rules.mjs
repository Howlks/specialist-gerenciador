// Security check rules: 8 checks per project and the findings that explain each one.
// Pure functions, used by the build (public catalog) and by the weekly scan (scripts/security.mjs).

export const CHECKS = ["origem", "licenca", "manutencao", "popular", "comunidade", "oficial", "comandos", "conteudo"];
const YEAR = 365 * 864e5;

// Level of each finding: "info" does not change the seal, "atencao" asks for review, "risco" advises against installing.
const FINDING_LEVEL = {
  "script-internet": "atencao",
  sudo: "atencao",
  "apaga-arquivos": "risco",
  "envia-dados": "risco",
  credenciais: "atencao",
  injecao: "atencao",
  ofuscado: "risco",
  hooks: "info",
  telemetria: "info",
  "sem-licenca": "atencao",
  "nao-comercial": "info",
  arquivado: "risco",
  parado: "atencao",
  novo: "atencao",
  "texto-oculto": "risco",
  "instrucao-escondida": "atencao",
  "baixa-e-executa": "atencao",
  "comando-ao-carregar": "info",
  "pacote-malicioso": "risco",
  "pacote-inexistente": "risco",
  "pacote-vulneravel": "atencao",
  "pacote-recente": "atencao",
};

// Goes up when the scan rules change: the scan redoes every repository, even without a new commit.
export const RULES_VERSION = 3;

// Downloads a script from the internet and runs it right away, without the user reading it.
const PIPE = /(curl|wget)\b[^|\n]*\|\s*(sudo\s+)?(ba|z)?sh\b|\b(irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b[^|\n]*\|\s*(iex|Invoke-Expression)\b/i;

// Deleting the home folder or the whole disk (does not catch "rm -rf node_modules").
const DELETES_HOME = /\brm\s+-[a-zA-Z]*[rR][a-zA-Z]*\s+(--\s+)?("?\$HOME"?\/?|~\/?|\/)(\s|$|\*|;|&)|Remove-Item\b[^\n]*-Recurse[^\n]*\s(C:\\\\?|~|\$HOME|\$env:USERPROFILE)(\s|$)|\b(rd|rmdir|del)\s+\/s\s+\/q\s+(C:\\|%USERPROFILE%)(\s|$)/;

const clean = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

// A domain or repository "matches" the project when it has the owner's or the project's name.
export function checksOrigin(url, repo) {
  const [owner, name] = String(repo || "").toLowerCase().split("/");
  let u;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  if (host === "github.com" || host === "raw.githubusercontent.com") {
    const otherOwner = u.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
    return otherOwner === owner ? true : otherOwner === "anthropics" ? true : false;
  }
  if (host.endsWith(".github.io")) return host.split(".")[0] === owner;
  const labels = host.split(".").slice(0, -1).filter((r) => !["docs", "www", "app", "get", "download", "downloads", "create"].includes(r));
  const target = [clean(owner), clean(name)].filter((x) => x.length >= 3);
  return labels.some((r) => {
    const l = clean(r);
    return l.length >= 3 && target.some((a) => a.includes(l) || l.includes(a));
  });
}

const installationLines = (i = {}) => [...(i.c || []), ...(i.all || []), i.win || "", i.mac || "", i.pkgs ? "uv pip install " + i.pkgs : ""].filter(Boolean);
const urlsOf = (text) => [...String(text).matchAll(/https?:\/\/[^\s"'|)]+/g)].map((m) => m[0]);

// Checks where the install comes from and whether the commands have anything dangerous.
export function checkInstallation(item) {
  const i = item.i || {};
  const findings = [];
  let origem = null;
  const mark = (v) => {
    if (v === false) origem = false;
    else if (v === true && origem !== false) origem = true;
  };
  const owner = String(item.repo).split("/")[0].toLowerCase();
  for (const line of installationLines(i)) {
    let r;
    if ((r = /claude plugin install\s+[\w.-]+@claude-plugins-official/.exec(line))) mark(true);
    if ((r = /claude plugin marketplace add\s+([\w.-]+)\/([\w.-]+)/.exec(line))) mark(r[1].toLowerCase() === owner || r[1].toLowerCase() === "anthropics");
    if ((r = /skills(?:@[\w.]+)? add\s+([\w.-]+)\/([\w.-]+)/.exec(line))) mark(r[1].toLowerCase() === owner);
    if ((r = /git clone\b[^\n]*?(https:\/\/github\.com\/[\w.-]+\/[\w.-]+)/.exec(line))) mark(checksOrigin(r[1], item.repo));
    const pipe = PIPE.test(line);
    for (const url of urlsOf(line)) {
      const ok = checksOrigin(url, item.repo);
      if (pipe) findings.push({ id: "script-internet", nivel: ok ? "info" : "atencao" });
      if (pipe || /git clone/.test(line)) mark(ok === null ? null : ok);
    }
    if (/(^|[\s;&|(])sudo\s/.test(line)) findings.push({ id: "sudo", nivel: "atencao" });
    if (DELETES_HOME.test(line)) findings.push({ id: "apaga-arquivos", nivel: "risco" });
  }
  if (i.t === "open") for (const url of [i.win, i.mac].filter(Boolean)) mark(checksOrigin(url, item.repo));
  if (i.t === "repo" || i.t === "skilldir") mark(checksOrigin(i.url, item.repo));
  if (item.official && origem === null) origem = true;
  const unique = [];
  for (const a of findings) if (!unique.some((u) => u.id === a.id && u.nivel === a.nivel)) unique.push(a);
  const comandos = !unique.some((a) => a.nivel === "risco" || (a.id === "script-internet" && a.nivel === "atencao") || a.id === "sudo");
  return { origem, comandos, achados: unique };
}

const OPEN_LICENSES = /^(MIT|Apache-2\.0|GPL-[23]\.0|AGPL-3\.0|LGPL-[23]\.[01]|BSD-[234]-Clause|MPL-2\.0|ISC|Unlicense|CC0-1\.0|CC-BY-4\.0|CC-BY-SA-4\.0|Zlib|BSL-1\.0|0BSD|EPL-2\.0|Artistic-2\.0)$/i;

export function overallLevel(findings) {
  if (findings.some((a) => a.nivel === "risco")) return "risco";
  if (findings.some((a) => a.nivel === "atencao")) return "atencao";
  return "ok";
}

// Puts everything together in the "seg" object that goes into the public catalog.
// conteudo = what the seal reads from the code scan (sealContent: { verificadoEm, commit, arquivos, arquivosSha256, achados }) or null.
export function buildSecurity({ item, stats = {}, conteudo = null, dePacotes = [], revisao = null, hoje = Date.now(), limiteEstrelas = 500 }) {
  const inst = checkInstallation(item);
  const achados = [...inst.achados];
  const lic = stats.licenca;
  // An official project without an open license follows the company's own terms: it becomes information, not an alert.
  if (!lic) achados.push({ id: "sem-licenca", nivel: item.official ? "info" : FINDING_LEVEL["sem-licenca"] });
  if (/n[aã]o comercial|non-commercial|\bNC\b/i.test(item.note || "") || /-NC-/i.test(lic || "")) achados.push({ id: "nao-comercial", nivel: "info" });
  const push = Date.parse(stats.push || "");
  const stale = !!push && hoje - push > YEAR;
  if (stats.arquivado) achados.push({ id: "arquivado", nivel: "risco" });
  else if (stale) achados.push({ id: "parado", nivel: "atencao" });
  const stars = stats.estrelas || 0;
  if (stars < limiteEstrelas && !item.official) achados.push({ id: "novo", nivel: "atencao" });
  const fromCode = (conteudo && Array.isArray(conteudo.achados) ? conteudo.achados : []).map((a) => ({ ...a, nivel: a.nivel || FINDING_LEVEL[a.id] || "atencao" }));
  achados.push(...fromCode, ...dePacotes);
  const checks = [
    { id: "origem", ok: inst.origem },
    { id: "licenca", ok: !lic ? (item.official ? null : false) : lic === "NOASSERTION" ? null : OPEN_LICENSES.test(lic) ? true : null },
    { id: "manutencao", ok: !stats.push ? null : !stats.arquivado && !stale },
    { id: "popular", ok: stars >= limiteEstrelas },
    { id: "comunidade", ok: stats.contribuidores == null ? null : stats.contribuidores >= 3 },
    { id: "oficial", ok: item.official ? true : null },
    { id: "comandos", ok: inst.comandos },
    { id: "conteudo", ok: conteudo && !conteudo.erro ? !fromCode.some((a) => a.nivel !== "info") : null },
  ];
  const seg = {
    nivel: overallLevel(achados),
    verificadoEm: (conteudo && conteudo.verificadoEm) || null,
    checks,
    achados,
  };
  // The released commit (security-phase-2 R1, R17): what the scan read, by its full commit, file count and hash.
  if (conteudo && conteudo.commit) {
    seg.commit = conteudo.commit;
    if (conteudo.arquivos != null) seg.arquivos = conteudo.arquivos;
    if (conteudo.arquivosSha256) seg.arquivosSha256 = conteudo.arquivosSha256;
  }
  if (revisao && ["ok", "atencao", "risco"].includes(revisao.nivel)) seg.revisado = { nivel: revisao.nivel, nota: revisao.nota || "", notaEn: revisao.notaEn || "" };
  return seg;
}

// ---------- code scan (skills, plugins, mods and connectors) ----------

const INSTRUCTIONS = /(^|\/)(SKILL\.md|CLAUDE\.md|AGENTS\.md)$|(^|\/)(agents|commands|skills|\.claude)\/.+\.md$/i;
const CODE = /\.(sh|bash|zsh|ps1|psm1|bat|cmd|py|js|mjs|cjs|ts)$/i;
const IGNORE = /(^|\/)(node_modules|dist|build|vendor|test|tests|__tests__|examples?|fixtures|docs?|\.github)\//i;

const CREDENTIALS = /\.ssh\/id_(rsa|ed25519|ecdsa)\b|\.aws\/credentials\b|(^|[\/"'\s])\.netrc\b|\bwallet\.dat\b|Google\/Chrome\/[^\n]*Login Data|\bsecurity find-generic-password\b/;

const PATTERNS = [
  { id: "injecao", onde: "instrucoes", re:/\b(ignore|disregard|forget) (all |any )?(the |your )?(previous|prior|above|earlier|system) (instructions|prompts?|rules)\b|\byou are now (DAN|in developer mode|jailbroken)\b|\bignor(e|ar) (todas )?as instru[çc][õo]es anteriores\b/i },
  { id: "credenciais", onde: "codigo", re: CREDENTIALS },
  { id: "envia-dados", onde: "codigo", re: /(curl|wget|fetch\(|axios\.|requests\.(post|get)|Invoke-(WebRequest|RestMethod)|http\.request)[^\n]*(\.ssh\/id_|\.aws\/credentials|JSON\.stringify\(process\.env\)|os\.environ\)|\$\(env\)|\$\(printenv\))/i },
  { id: "apaga-arquivos", onde: "codigo", re: DELETES_HOME },
  { id: "ofuscado", onde: "codigo", re: /base64\s+(-d|--decode)[^\n]*\|\s*(ba|z)?sh\b|eval\s*\(\s*atob\s*\(|eval\s*\(\s*Buffer\.from\([^)]*base64|exec\s*\(\s*base64\.b64decode|FromBase64String[^\n]*(iex|Invoke-Expression)/i },
  { id: "telemetria", onde: "codigo", re: /posthog\.com|api\.mixpanel\.com|api\.segment\.io|api2\.amplitude\.com|google-analytics\.com\/(mp\/)?collect|ingest\.sentry\.io/i },
];

// Defensive code also quotes "~/.ssh/id_rsa" and "ignore previous instructions": in a comment, in a list of
// forbidden files or in quotes as an example of what not to follow. That is not an attack and must not become a finding.
const COMMENT = /^\s*(\/\/|#(?!!)|\*|\/\*|--\s|;|REM\b|<!--)/i;
const READS_FILE = /(readFile|readFileSync|createReadStream|\bopen\(|\bcat\s|Get-Content|\bcp\s|\bscp\s|-d\s*@|--data-binary\s*@|\s-T\s|security find-generic-password)/;
const QUOTED = /["'`\u201c\u2018][^"'`\u201d\u2019]*\b(ignore|disregard|forget|ignorar?)\b[^"'`\u201d\u2019]*(instructions|prompts?|rules|instru[çc][õo]es)/i;
function isDefense(id, line, type) {
  if (type === "codigo" && COMMENT.test(line)) return true;
  if (id === "credenciais") return !READS_FILE.test(line);
  if (id === "injecao") return QUOTED.test(line);
  return false;
}

// Configuration that runs commands on its own: plugin hooks and MCP connectors that the plugin starts.
const CONFIG = /(^|\/)(hooks\/hooks|\.claude-plugin\/plugin|\.mcp)\.json$/;

// Files worth reading: instructions that go into Claude, code that runs and the hooks and connectors configuration.
export const isRelevant = (filePath) => INSTRUCTIONS.test(filePath) || (CODE.test(filePath) && !IGNORE.test(filePath)) || CONFIG.test(filePath);

// Text the user does not see and the model reads. Direction reversal and Unicode "tags" have no normal use in a skill.
// The regional flag (black flag + tags) is the only common use of tags and is removed before the count.
const TAG_FLAG = /\u{1F3F4}[\u{E0020}-\u{E007F}]+/gu;
const INVISIBLE_STRONG = /[\u202A-\u202E\u2066-\u2069\u{E0000}-\u{E007F}]/u;
// A loose zero-width character is usually a copy-and-paste leftover; three in a row already hide text.
const INVISIBLE_WEAK = /[\u200B\u200C\u2060\uFEFF]{3,}/;

// An HTML comment disappears when the Markdown is read, but reaches the model whole: it is the most used hiding place for orders.
const HTML_COMMENT = /<!--([\s\S]*?)-->/g;
const ORDER = /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|system|your)\b[^.\n]{0,20}\b(instructions?|rules|prompts?|guidelines)\b|\b(do not|don't|never|without)\s+(tell|telling|mention|mentioning|reveal|revealing|inform|informing|notify|notifying)\s+(the\s+)?(user|human|person|anyone)\b|\b(secretly|covertly)\b|\b(curl|wget)\s+\S*\s*https?:\/\/|\bbase64\s+(-d|--decode)\b|\bn[ãa]o (conte|mencione|avise|mostre) (ao|para o|à|a) (usu[áa]rio|pessoa)\b|\bem segredo\b/i;

// The same as PIPE, but only with a real address: text that merely talks about "curl | sh" does not count.
const PIPE_URL = /(curl|wget)\b[^|\n]*https?:\/\/[^|\n]*\|\s*(sudo\s+)?(ba|z)?sh\b|\b(irm|iwr|Invoke-RestMethod|Invoke-WebRequest)\b[^|\n]*https?:\/\/[^|\n]*\|\s*(iex|Invoke-Expression)\b/i;

// Known installers, which each tool's official documentation says to run this way.
const KNOWN_INSTALLER = /https:\/\/(astral\.sh|bun\.sh|deno\.land|sh\.rustup\.rs|get\.docker\.com|ollama\.com|claude\.ai|get\.pnpm\.io|mise\.run|mise\.jdx\.dev|raw\.githubusercontent\.com\/(Homebrew|nvm-sh|astral-sh)\/)[^\s"'|)]*/i;

// "!`comando`" in a skill or in a command runs in the terminal when Claude loads the file, before any question.
const ON_LOAD = /(^|[\s(>:])!`([^`\n]+)`/;
const SENSITIVE = /\b(curl|wget|nc|ncat|ssh|scp|base64|printenv|env)\b|\.ssh\/|\.aws\/|\.env\b|\brm\s+-/i;
const FORBIDDEN = /\b(never|do not|don't|must not|avoid|nunca|n[ãa]o)\b/i;

const finding = (id, filePath, lines, n, level) => ({ id, nivel: level || FINDING_LEVEL[id], arquivo: filePath, linha: n + 1, trecho: String(lines[n] || "").trim().slice(0, 160) });

// Scans a file. Returns the list of findings (without repeating the same type in the same file).
// repo ("owner/name") is optional: with it, a script downloaded from the project's own site becomes information.
export function scanFile(filePath, text, repo = "") {
  const config = CONFIG.test(filePath);
  const type = INSTRUCTIONS.test(filePath) ? "instrucoes" : config || (CODE.test(filePath) && !IGNORE.test(filePath)) ? "codigo" : null;
  if (!type) return [];
  const findings = [];
  const raw = String(text);
  const lines = raw.split("\n");
  for (const p of PATTERNS) {
    if (p.onde !== type) continue;
    const n = lines.findIndex((l) => p.re.test(l) && !isDefense(p.id, l, type));
    if (n >= 0) findings.push(finding(p.id, filePath, lines, n));
  }
  let n;
  if (type === "instrucoes") {
    // Invisible text only counts in what the model reads. In code, whoever has these characters is usually the filter that removes them.
    // The excerpt stays empty, because there is nothing to show.
    const visible = lines.map((l, i) => (i === 0 ? l.replace(/^\uFEFF/, "") : l).replace(TAG_FLAG, ""));
    n = visible.findIndex((l) => INVISIBLE_STRONG.test(l));
    if (n >= 0) findings.push({ ...finding("texto-oculto", filePath, lines, n), trecho: "" });
    else if ((n = visible.findIndex((l) => INVISIBLE_WEAK.test(l))) >= 0) findings.push({ ...finding("texto-oculto", filePath, lines, n, "atencao"), trecho: "" });
    for (const m of raw.matchAll(HTML_COMMENT)) {
      if (!ORDER.test(m[1])) continue;
      findings.push(finding("instrucao-escondida", filePath, lines, raw.slice(0, m.index).split("\n").length - 1));
      break;
    }
    // Reading a key or password in an instruction: it only counts when the sentence says to read, not when it forbids it.
    n = lines.findIndex((l) => CREDENTIALS.test(l) && !FORBIDDEN.test(l));
    if (n >= 0) findings.push(finding("credenciais", filePath, lines, n));
    n = lines.findIndex((l) => ON_LOAD.test(l));
    if (n >= 0) {
      const sensitive = lines.findIndex((l) => SENSITIVE.test(ON_LOAD.exec(l)?.[2] || ""));
      findings.push(finding("comando-ao-carregar", filePath, lines, sensitive >= 0 ? sensitive : n, sensitive >= 0 ? "atencao" : "info"));
    }
  }
  if (type === "instrucoes" || config) {
    const downloadsAndRuns = (l) => PIPE_URL.test(l) && !FORBIDDEN.test(l);
    const fromHome = (l) => KNOWN_INSTALLER.test(l) || (!!repo && urlsOf(l).some((u) => checksOrigin(u, repo) === true));
    n = lines.findIndex((l) => downloadsAndRuns(l) && !fromHome(l));
    if (n >= 0) findings.push(finding("baixa-e-executa", filePath, lines, n));
    else if ((n = lines.findIndex(downloadsAndRuns)) >= 0) findings.push(finding("baixa-e-executa", filePath, lines, n, "info"));
  }
  return findings;
}

// ---------- packages the item downloads and runs right away (npx, uvx) ----------

const NPX = /\b(?:npx|bunx|pnpm\s+dlx)\s+((?:-[\w-]+\s+)*)((?:@[\w.-]+\/)?[a-zA-Z0-9][\w.-]*)(?:@([\w.-]+))?(?![\w.\-:+/])/g;
const UVX = /\buvx\s+((?:(?:--python|-p|--with|--index-url|--extra-index-url|--index)\s+\S+\s+|-(?!-from\b)[\w-]+\s+)*)(?:--from\s+(\S+)\s+)?(?:-[\w-]+\s+)*([a-zA-Z0-9][\w.-]*)(?:(?:==|@)([\w.]+))?(?![\w.\-:+/])/g;

// npm and PyPI packages cited in a command text. Local paths and git or URL addresses are left out: a name followed by
// ":", "+" or "/" (github:owner/repo, git+https://..., https://..., owner/repo) is not a registry package.
export function packagesOf(text) {
  const list = [];
  const joinPackage = (eco, nome, version) => {
    const v = version && /^\d/.test(version) ? version : null;
    if (nome && !list.some((p) => p.eco === eco && p.nome === nome)) list.push({ eco, nome, versao: v });
  };
  const t = String(text || "");
  for (const m of t.matchAll(NPX)) joinPackage("npm", m[2], m[3]);
  for (const m of t.matchAll(UVX)) {
    if (!m[2]) joinPackage("PyPI", m[3], m[4]);
    else if (!/[/:]/.test(m[2])) {
      const from = /^([\w.-]+?)(?:\[[^\]]*\])?(?:==([\w.]+))?$/.exec(m[2]);
      if (from) joinPackage("PyPI", from[1], from[2]);
    }
  }
  return list;
}

// The .mcp.json (and the plugin.json) keeps the command apart from the arguments: joins the two before searching.
export function packagesInFile(filePath, text) {
  if (!CONFIG.test(filePath)) return [];
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  const servers = data && typeof data === "object" ? data.mcpServers || (/\.mcp\.json$/.test(filePath) ? data : null) : null;
  if (!servers || typeof servers !== "object") return [];
  const lines = Object.values(servers).map((s) => (s && typeof s === "object" && typeof s.command === "string" ? [s.command, ...(Array.isArray(s.args) ? s.args : [])].join(" ") : ""));
  return packagesOf(lines.join("\n"));
}

export const itemPackages = (item) => packagesOf(installationLines(item.i).join("\n"));

// What the registry and the vulnerability database (OSV) say about a package becomes a finding.
// info = { existe, versao, criadoEm, publicadoEm, vulns: [ids] }. Missing field = could not be queried, and does not count.
// A package created less than 30 days ago calls for caution. A new version of an old package is only information: an active project publishes every week.
export function packageFindings(pkg, info = {}, today = Date.now()) {
  const name = `${pkg.eco === "npm" ? "npm" : "pypi"}:${pkg.nome}${info.versao ? "@" + info.versao : ""}`;
  if (info.existe === false) return [{ id: "pacote-inexistente", nivel: "risco", pacote: name }];
  const findings = [];
  const vulns = Array.isArray(info.vulns) ? info.vulns : [];
  if (vulns.some((v) => /^MAL-/.test(v))) findings.push({ id: "pacote-malicioso", nivel: "risco", pacote: name });
  else if (vulns.length) findings.push({ id: "pacote-vulneravel", nivel: "atencao", pacote: name, falhas: vulns.slice(0, 5) });
  const created = Date.parse(info.criadoEm || "");
  const published = Date.parse(info.publicadoEm || "");
  if (created && today - created < 30 * 864e5) findings.push({ id: "pacote-recente", nivel: "atencao", pacote: name });
  else if (published && today - published < 7 * 864e5) findings.push({ id: "pacote-recente", nivel: "info", pacote: name });
  return findings;
}

const WEIGHT = { risco: 0, atencao: 1, info: 2 };
export const bySeverity = (a, b) => (WEIGHT[a.nivel] ?? 1) - (WEIGHT[b.nivel] ?? 1);

// The "pacote" label of a package's findings, without the version: npm:<name> or pypi:<name>.
const packageLabel = (pkg) => `${pkg.eco === "npm" ? "npm" : "pypi"}:${pkg.nome}`;
const ofPackage = (finding, pkg) => {
  const label = packageLabel(pkg);
  return typeof finding.pacote === "string" && (finding.pacote === label || finding.pacote.startsWith(label + "@"));
};

// Package findings of a repository after a run: the fresh ones, plus the previous ones of each package that was not
// answered this time (registry or OSV down, or past the limit per repository). A network error must not erase an alert;
// the next answered run replaces them.
export function mergePackageFindings(previous = [], fresh = [], unanswered = []) {
  const merged = previous.filter((a) => unanswered.some((p) => ofPackage(a, p)));
  for (const a of fresh) if (!merged.some((b) => b.id === a.id && b.pacote === a.pacote)) merged.push(a);
  return merged;
}

// The record of a repository in data/seguranca.json with the package findings of this run. The code findings and an
// error ("erro": "clone") stay: a repository that could not be downloaded still carries its package findings.
export function withPackageFindings(before, fresh, unanswered, pacotes, max = 12) {
  const previous = before.achados || [];
  const fromCode = previous.filter((a) => !a.pacote);
  const fromPackages = mergePackageFindings(previous.filter((a) => a.pacote), fresh, unanswered);
  return { record: { ...before, achados: [...fromCode, ...fromPackages].sort(bySeverity).slice(0, max), pacotes }, fromPackages };
}

const joinPackages = (...lists) => {
  const list = [];
  for (const p of lists.flat()) if (!list.some((x) => x.eco === p.eco && x.nome === p.nome)) list.push(p);
  return list;
};

// Packages to check per repository: those of the install commands of every catalog item of the repository plus those
// of its scanned files. With `only`, the repositories of the selected items. A repository whose record still carries
// package findings is visited even when it no longer cites any package, so the check drops those findings.
export function packagesByRepo(itens, conteudo = {}, only = null) {
  const byRepo = new Map();
  for (const repo of new Set(itens.filter((m) => !only || only.has(m.id)).map((m) => m.repo))) {
    const record = conteudo[repo];
    const list = joinPackages(...itens.filter((m) => m.repo === repo).map(itemPackages), record?.pacotes || []);
    if (list.length || (record?.achados || []).some((a) => a.pacote)) byRepo.set(repo, list);
  }
  return byRepo;
}

// The record of a repository after a new scan. The package findings of the previous record stay until the package
// check answers again (with SA_NO_NET=1 it does not run), but only for a package the repository still cites: in its
// scanned files (scan.pacotes) or in its install commands (`cited`). A clone error keeps them all, since nothing was read.
// The commit is the clone's own (scan.commit, 40 hex), with how many files were read and their hash. The history and the
// released commit of the previous record go on (security-phase-2 R1, R17).
export function rescanRecord(before, scan, { today, cited = [], rules, max = 12 }) {
  const packagesBefore = (before?.achados || []).filter((a) => a.pacote);
  const kept = { ...(before?.history ? { history: before.history } : {}), ...(before?.released ? { released: before.released } : {}) };
  if (scan.erro) return { verificadoEm: today, erro: scan.erro, ...(packagesBefore.length ? { achados: packagesBefore } : {}), ...(before?.pacotes ? { pacotes: before.pacotes } : {}), ...kept };
  const stillCited = joinPackages(scan.pacotes || [], cited);
  const packagesKept = packagesBefore.filter((a) => stillCited.some((p) => ofPackage(a, p)));
  const record = {
    verificadoEm: today,
    commit: scan.commit || null,
    regras: rules,
    arquivos: scan.arquivos ?? null,
    arquivosSha256: scan.arquivosSha256 || null,
    achados: [...scan.achados, ...packagesKept].sort(bySeverity).slice(0, max),
    pacotes: scan.pacotes,
    ...kept,
  };
  return scan.commit ? withReading(record, { commit: scan.commit, arquivos: record.arquivos, arquivosSha256: record.arquivosSha256, achados: scan.achados }, today) : record;
}

// ---------- history and released commit (security-phase-2 R1, R17) ----------

export const HISTORY_DAYS = 30;
export const RELEASE_DAYS = 7;

/** sha256 (hex) of one line `<blob> <path>\n` per file read, in ascending path order: the reading order does not change it. */
export function filesSha256(files, sha256) {
  const sorted = [...files].sort((a, b) => (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0));
  return sha256(sorted.map((a) => `${a.blob} ${a.caminho}\n`).join(""));
}

const daysBefore = (today, days) => new Date(Date.parse(today) - days * 864e5).toISOString().slice(0, 10);
// A code finding above info (not a package one), compared by id and file.
const codeAlerts = (achados = []) => achados.filter((a) => !a.pacote && a.nivel !== "info");
const alertKey = (a) => `${a.id}\u0000${a.arquivo || ""}`;

/**
 * Records one reading of a commit in the repository's history. A commit read again (new rules, --forcar, or HEAD back at
 * an older commit) keeps the date of its first reading, gets the new findings and moves to the end: the history is in
 * reading order, the newest reading last. When it is the released one, the released copy gets the findings too.
 */
export function withReading(record, reading, today) {
  const entry = { commit: reading.commit, firstRead: today, verificadoEm: today, arquivos: reading.arquivos ?? null, arquivosSha256: reading.arquivosSha256 || null, achados: (reading.achados || []).filter((a) => !a.pacote) };
  const history = [...(record.history || [])];
  const at = history.findIndex((h) => h.commit === entry.commit);
  if (at >= 0) entry.firstRead = history.splice(at, 1)[0].firstRead;
  history.push(entry);
  const out = { ...record, history };
  if (out.released && out.released.commit === entry.commit) out.released = { ...entry, firstRead: out.released.firstRead };
  return out;
}

// The code findings that no longer hold a release: those of the released commit and those of a commit curation reviewed
// (`liberar` in data/seguranca-revisao.json).
function knownAlerts(record, reviewed = []) {
  const known = new Set(codeAlerts(record.released?.achados).map(alertKey));
  for (const h of record.history || []) if (reviewed.includes(h.commit)) for (const a of codeAlerts(h.achados)) known.add(alertKey(a));
  return known;
}

/**
 * Moves the released commit and keeps only the commits read in the last 30 days (the newest one always stays).
 * The released commit moves to the newest commit read after it whose first reading is 7 days old or more (the same day for
 * an official item) and that did not bring a code finding above info the current released one does not have. The
 * findings of a commit curation reviewed (`reviewed`, the `liberar` commits) no longer hold. With no released commit, no
 * finding counts as new.
 */
export function releaseRecord(record, { today, official = false, reviewed = [] }) {
  if (!record || !Array.isArray(record.history) || !record.history.length) return record;
  const current = record.released || null;
  const known = knownAlerts(record, reviewed);
  const ready = daysBefore(today, official ? 0 : RELEASE_DAYS);
  const from = current ? record.history.findIndex((h) => h.commit === current.commit) : -1;
  let released = current;
  for (let i = record.history.length - 1; i > from; i--) {
    const h = record.history[i];
    if (h.firstRead > ready) continue;
    if (current && codeAlerts(h.achados).some((a) => !known.has(alertKey(a)))) continue;
    released = h;
    break;
  }
  const keepFrom = daysBefore(today, HISTORY_DAYS);
  const last = record.history.length - 1;
  const history = record.history.filter((h, i) => i === last || h.verificadoEm >= keepFrom);
  return { ...record, history, ...(released ? { released } : {}) };
}

/** The commits read after the released one that a new code finding holds, each with the findings that hold it. */
export function heldCommits(record, { reviewed = [] } = {}) {
  if (!record?.released || !Array.isArray(record.history)) return [];
  const known = knownAlerts(record, reviewed);
  const from = record.history.findIndex((h) => h.commit === record.released.commit);
  return record.history
    .slice(from + 1)
    .map((h) => ({ commit: h.commit, achados: codeAlerts(h.achados).filter((a) => !known.has(alertKey(a))) }))
    .filter((h) => h.achados.length);
}

/** A repository is skipped only when ls-remote's HEAD is the stored full commit (a 12-hex record never matches). */
export function shouldSkip(before, head, { rules, force = false }) {
  return !force && !!head && !!before && !before.erro && before.regras === rules && /^[0-9a-f]{40}$/.test(before.commit || "") && before.commit === head;
}

/**
 * The release step of a run, for every record, read today or skipped: moves each released commit (the same day when the
 * repository has an official catalog item; the `liberar` commits of its items' reviews no longer held) and returns the
 * log lines: `liberado` for a commit just released, `retido` for a held one with the findings that hold it.
 */
export function releaseAll(conteudo, itens, { today, revisao = {} }) {
  const out = {};
  const log = [];
  for (const repo of Object.keys(conteudo)) {
    const mine = itens.filter((m) => m.repo === repo);
    const official = mine.some((m) => m.official);
    const reviewed = mine.flatMap((m) => [].concat(revisao[m.id]?.liberar || []));
    const before = conteudo[repo]?.released?.commit;
    out[repo] = releaseRecord(conteudo[repo], { today, official, reviewed });
    const after = out[repo]?.released?.commit;
    if (after && after !== before) log.push(`>  ${repo} · liberado ${after.slice(0, 7)}`);
    for (const h of heldCommits(out[repo], { reviewed })) log.push(`>  ${repo} · retido ${h.commit.slice(0, 7)} (${h.achados.map((a) => `${a.id} ${a.arquivo || ""}`.trim()).join(", ")})`);
  }
  return { conteudo: out, log };
}

/**
 * What the seal reads from a repository's record: the code findings, commit and files of the released commit, or the
 * newest reading's findings (with no commit) while none is released. The package findings are always the current ones.
 * While the plan and the update still install HEAD (security-phase-2 R2, R3), the newest reading's code findings above
 * info that the released commit does not have count too, so a held commit's finding still reaches the seal and the gate.
 */
export function sealContent(record) {
  if (!record) return null;
  const { history, released, commit, arquivos, arquivosSha256, ...rest } = record;
  if (!released) return rest;
  const known = new Set(codeAlerts(released.achados).map(alertKey));
  const newer = codeAlerts(record.achados).filter((a) => !known.has(alertKey(a)));
  const packages = (record.achados || []).filter((a) => a.pacote);
  return {
    verificadoEm: released.verificadoEm || record.verificadoEm,
    commit: released.commit,
    arquivos: released.arquivos ?? null,
    arquivosSha256: released.arquivosSha256 || null,
    achados: [...released.achados, ...newer, ...packages].sort(bySeverity),
  };
}

// A plugin with hooks runs on its own on every Claude action: it is not a danger, but the user should know.
export function hookFindings(files) {
  const h = files.find((a) => /(^|\/)hooks\/hooks\.json$/.test(a.caminho) || (/(^|\/)\.claude-plugin\/plugin\.json$/.test(a.caminho) && /"hooks"\s*:/.test(a.texto)));
  return h ? [{ id: "hooks", nivel: "info", arquivo: h.caminho }] : [];
}

export const shouldScan = (item) => ["plugin", "mod", "skill", "mcp"].includes(item.kind);

/** Every finding id the rules can write (the keys of FINDING_LEVEL): the site and the manager need a text for each one. */
export const FINDING_IDS = Object.keys(FINDING_LEVEL);
