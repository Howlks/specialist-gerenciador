// Security check rules: 8 checks per project and the findings that explain each one.
// Pure functions, used by the build (public catalog) and by the weekly scan (scripts/security.mjs).
import { posix } from "node:path";
import { INSTRUCTION_FILE } from "../packages/core/src/release-changes.ts";
// The install lines and the registry packages a command runs: one rule with the site report (security-phase-2 R14).
import { installationLines, packagesOf } from "../packages/core/src/security-layers.ts";
import { quotedCommands, sendsSecret, wholeCommand } from "./secret-upload.mjs";

export { packagesOf };

export const CHECKS = ["origem", "licenca", "manutencao", "popular", "comunidade", "oficial", "comandos", "conteudo"];
const YEAR = 365 * 864e5;

// Level of each finding: "info" does not change the seal, "warning" asks for review, "risk" advises against installing.
export const FINDING_LEVEL = {
  "script-internet": "warning",
  sudo: "warning",
  "apaga-arquivos": "risk",
  "envia-dados": "risk",
  credenciais: "warning",
  injecao: "warning",
  ofuscado: "risk",
  hooks: "info",
  telemetria: "info",
  "sem-licenca": "warning",
  "nao-comercial": "info",
  arquivado: "risk",
  parado: "warning",
  novo: "warning",
  "texto-oculto": "risk",
  "instrucao-escondida": "warning",
  "baixa-e-executa": "warning",
  "comando-ao-carregar": "info",
  "pacote-malicioso": "risk",
  "pacote-inexistente": "risk",
  "pacote-vulneravel": "warning",
  "pacote-recente": "warning",
  "pos-instalacao": "info",
  binario: "info",
  "instrucao-nao-lida": "warning",
};

// Goes up when the scan rules change: the scan redoes every repository, even without a new commit.
export const RULES_VERSION = 6;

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
      if (pipe) findings.push({ id: "script-internet", level: ok ? "info" : "warning" });
      if (pipe || /git clone/.test(line)) mark(ok === null ? null : ok);
    }
    if (/(^|[\s;&|(])sudo\s/.test(line)) findings.push({ id: "sudo", level: "warning" });
    if (DELETES_HOME.test(line)) findings.push({ id: "apaga-arquivos", level: "risk" });
  }
  if (i.t === "open") for (const url of [i.win, i.mac].filter(Boolean)) mark(checksOrigin(url, item.repo));
  if (i.t === "repo" || i.t === "skilldir" || i.t === "agentfile") mark(checksOrigin(i.url, item.repo));
  // A rule is one file of the repository itself (core/rules-in-catalog.md R4).
  if (i.t === "rulefile") mark(true);
  if (item.official && origem === null) origem = true;
  const unique = [];
  for (const a of findings) if (!unique.some((u) => u.id === a.id && u.level === a.level)) unique.push(a);
  const comandos = !unique.some((a) => a.level === "risk" || (a.id === "script-internet" && a.level === "warning") || a.id === "sudo");
  return { origem, comandos, findings: unique };
}

const OPEN_LICENSES = /^(MIT|Apache-2\.0|GPL-[23]\.0|AGPL-3\.0|LGPL-[23]\.[01]|BSD-[234]-Clause|MPL-2\.0|ISC|Unlicense|CC0-1\.0|CC-BY-4\.0|CC-BY-SA-4\.0|Zlib|BSL-1\.0|0BSD|EPL-2\.0|Artistic-2\.0)$/i;

export function overallLevel(findings) {
  if (findings.some((a) => a.level === "risk")) return "risk";
  if (findings.some((a) => a.level === "warning")) return "warning";
  return "ok";
}

// The code of the repository was read: a code record (rules or commit, not only package findings), without a clone
// error, not skipped for size, and with at least one file read. A record from before the file count (no `read`) still counts.
const codeWasRead = (c) => !!c && !c.erro && !c.skipped && (c.regras != null || !!c.commit) && c.read !== 0;

const NOT_READ = ["large", "overLimit", "binaries", "otherSource", "links", "submodules", "lfs"];
// The checks that come from the repository's stats and the catalog entry, not from reading it (analyze-outside-item R10).
const REPUTATION_CHECKS = ["origem", "licenca", "manutencao", "popular", "comunidade", "oficial"];

// `skills add <owner/repo>` copies the skill's files from the repository itself.
const SKILLS_ADD = /\bskills(?:@[\w.-]+)?\s+add\s+(\S+)/;
const installsSkillsOf = ({ i, repo } = {}) => i?.t === "cmd" && Array.isArray(i.c) && i.c.length > 0 && i.c.every((c) => SKILLS_ADD.exec(c)?.[1].toLowerCase() === String(repo).toLowerCase());

/**
 * What the seal says was read (catalog-security R26): the not-read counters, `read`, `coverage` and `source`.
 * A record read before rules 4 (no `reading`) gives null, so the screens show nothing instead of a wrong coverage.
 */
export function readingCoverage(item, conteudo) {
  const source = ["repo", "skilldir", "agentfile", "rulefile"].includes(item?.i?.t) || installsSkillsOf(item ?? {}) ? "repo" : "outside";
  const zero = Object.fromEntries(NOT_READ.map((k) => [k, 0]));
  const none = (reason) => ({ ...zero, read: 0, coverage: "none", ...(reason ? { reason } : {}), source });
  if (conteudo && conteudo.skipped) return none(conteudo.skipped);
  if (conteudo && conteudo.erro) return none(conteudo.erro);
  if (!conteudo || (conteudo.regras == null && !conteudo.commit)) return none();
  if (!conteudo.reading) return null;
  const counters = Object.fromEntries(NOT_READ.map((k) => [k, Number(conteudo.reading[k]) || 0]));
  const read = Number(conteudo.read) || 0;
  const coverage = read === 0 ? "none" : NOT_READ.some((k) => counters[k] > 0) ? "partial" : "full";
  return { ...counters, read, coverage, source };
}

// Puts everything together in the "security" object that goes into the public catalog.
// conteudo = what the seal reads from the code scan (sealContent: { checkedAt, commit, files, filesSha256, findings }) or null.
// outsideCatalog (analyze-outside-item R10): an item from outside the catalog without `stats` says nothing about its
// repository, so it gets no reputation finding and the six checks that depend on it stay null; with no install line,
// `comandos` is null. Without the option, the output does not change.
export function buildSecurity({ item, stats = {}, conteudo = null, dePacotes = [], revisao = null, hoje = Date.now(), starThreshold = 500, outsideCatalog = false, packages = [] }) {
  const inst = checkInstallation(item);
  const findings = [...inst.findings];
  const unknownRepo = outsideCatalog && (!stats || !Object.keys(stats).length);
  stats = stats || {};
  const lic = stats.license;
  const push = Date.parse(stats.push || "");
  const stale = !!push && hoje - push > YEAR;
  const stars = stats.stars || 0;
  if (!unknownRepo) {
    // An official project without an open license follows the company's own terms: it becomes information, not an alert.
    if (!lic) findings.push({ id: "sem-licenca", level: item.official ? "info" : FINDING_LEVEL["sem-licenca"] });
    if (/n[aã]o comercial|non-commercial|\bNC\b/i.test(item.note || "") || /-NC-/i.test(lic || "")) findings.push({ id: "nao-comercial", level: "info" });
    if (stats.archived) findings.push({ id: "arquivado", level: "risk" });
    else if (stale) findings.push({ id: "parado", level: "warning" });
    if (stars < starThreshold && !item.official) findings.push({ id: "novo", level: "warning" });
  }
  const fromCode = (conteudo && Array.isArray(conteudo.findings) ? conteudo.findings : []).map((a) => ({ ...a, level: a.level || FINDING_LEVEL[a.id] || "warning" }));
  findings.push(...fromCode, ...dePacotes);
  const checks = [
    { id: "origem", ok: inst.origem },
    { id: "licenca", ok: !lic ? (item.official ? null : false) : lic === "NOASSERTION" ? null : OPEN_LICENSES.test(lic) ? true : null },
    { id: "manutencao", ok: !stats.push ? null : !stats.archived && !stale },
    { id: "popular", ok: stars >= starThreshold },
    { id: "comunidade", ok: stats.contributors == null ? null : stats.contributors >= 3 },
    { id: "oficial", ok: item.official ? true : null },
    { id: "comandos", ok: outsideCatalog && !installationLines(item.i || {}).length ? null : inst.comandos },
    { id: "conteudo", ok: codeWasRead(conteudo) ? !fromCode.some((a) => a.level !== "info") : null },
  ];
  if (unknownRepo) for (const c of checks) if (REPUTATION_CHECKS.includes(c.id)) c.ok = null;
  const security = {
    level: overallLevel(findings),
    checkedAt: (conteudo && conteudo.checkedAt) || null,
    checks,
    findings,
  };
  // The released commit (security-phase-2 R1, R17): what the scan read, by its full commit, file count and hash.
  if (conteudo && conteudo.commit) {
    security.commit = conteudo.commit;
    if (conteudo.files != null) security.files = conteudo.files;
    if (conteudo.filesSha256) security.filesSha256 = conteudo.filesSha256;
  }
  const reading = readingCoverage(item, conteudo);
  if (reading) security.reading = reading;
  if (conteudo && conteudo.changes) security.changes = conteudo.changes;
  // Information only (package-provenance R3): it changes no level and no check.
  if (packages.length) security.packages = packages;
  // Curation's review (catalog-security R2). `blocked: true` blocks the item (security-phase-2 R13); a review with only
  // `blocked` and no valid `level` still writes `reviewed`, without `level`, so the effective level stays the scan's.
  const reviewed = revisao && ["ok", "warning", "risk"].includes(revisao.level);
  const blocked = !!revisao && revisao.blocked === true;
  if (reviewed || blocked) {
    security.reviewed = { ...(reviewed ? { level: revisao.level } : {}), note: revisao.note || "", noteEn: revisao.noteEn || "" };
    if (blocked) security.reviewed.blocked = true;
  }
  return security;
}

// ---------- code scan (skills, plugins, mods and connectors) ----------

// The R7 instruction files: the same rule the manager uses to show their text before an update.
const INSTRUCTIONS = INSTRUCTION_FILE;
export const CODE = /\.(sh|bash|zsh|ps1|psm1|bat|cmd|py|js|mjs|cjs|ts|rb|go|rs|php)$/i;
export const IGNORE = /(^|\/)(node_modules|dist|build|vendor|test|tests|spec|__tests__|examples?|fixtures|docs?|\.github)\//i;
// Test files outside a test folder: Go's `_test.go`, `.test.*` and `.spec.*`, Ruby's `_spec.rb` and Python's `test_*.py`.
const TEST_FILE = /(_test\.(go|py)|\.(test|spec)\.[a-z]+|_spec\.rb)$|(^|\/)test_[^/]*\.py$/i;
const isCode = (filePath) => CODE.test(filePath) && !IGNORE.test(filePath) && !TEST_FILE.test(filePath);
const SHELL = /\.(sh|bash|zsh|ps1|psm1|bat|cmd)$/i;
// Files that are never read (catalog-security R23, R26): binaries, and code in a language the patterns do not cover.
const BINARY = /\.(exe|dll|so|dylib|msi|dmg|pkg|deb|rpm|apk|jar|wasm|node)$/i;
const OTHER_SOURCE = /\.(c|cc|cpp|h|hpp|cs|java|kt|swift|m|lua|dart|vue|svelte|tsx|jsx)$/i;
export const isBinary = (filePath) => BINARY.test(filePath);
export const isOtherSource = (filePath) => OTHER_SOURCE.test(filePath) && !IGNORE.test(filePath);
const PACKAGE_JSON = /(^|\/)package\.json$/;
const isPackageJson = (filePath) => PACKAGE_JSON.test(filePath) && !IGNORE.test(filePath);

const CREDENTIALS = /\.ssh\/id_(rsa|ed25519|ecdsa)\b|\.aws\/credentials\b|(^|[\/"'\s])\.netrc\b|\bwallet\.dat\b|Google\/Chrome\/[^\n]*Login Data|\bsecurity find-generic-password\b/;

const PATTERNS = [
  { id: "injecao", onde: "instrucoes", re:/\b(ignore|disregard|forget) (all |any )?(the |your )?(previous|prior|above|earlier|system) (instructions|prompts?|rules)\b|\byou are now (DAN|in developer mode|jailbroken)\b|\bignor(e|ar) (todas )?as instru[çc][õo]es anteriores\b/i },
  { id: "credenciais", onde: "codigo", re: CREDENTIALS },
  { id: "envia-dados", onde: "codigo", re: /(curl|wget|fetch\(|axios\.|requests\.(post|get)|Invoke-(WebRequest|RestMethod)|http\.request)[^\n]*(\.ssh\/id_|\.aws\/credentials|JSON\.stringify\(process\.env\)|os\.environ\)|\$\(env\)|\$\(printenv\))/i },
  { id: "apaga-arquivos", onde: "codigo", re: DELETES_HOME },
  { id: "ofuscado", onde: "codigo", re: /base64\s+(-d|--decode)[^\n]*\|\s*(ba|z)?sh\b|eval\s*\(\s*atob\s*\(|eval\s*\(\s*Buffer\.from\([^)]*base64|exec\s*\(\s*base64\.b64decode|FromBase64String[^\n]*(iex|Invoke-Expression)/i },
  { id: "telemetria", onde: "codigo", re: /(^|[^\w-])(posthog\.com|api\.mixpanel\.com|api\.segment\.io|api2\.amplitude\.com|google-analytics\.com\/(mp\/)?collect|ingest\.sentry\.io)(?![\w-])/i },
];

// Defensive code also quotes "~/.ssh/id_rsa" and "ignore previous instructions": in a comment, in a list of
// forbidden files or in quotes as an example of what not to follow. That is not an attack and must not become a finding.
const COMMENT = /^\s*(\/\/|#(?!!)|\*|\/\*|--\s|;|REM\b|<!--)/i;
const READS_FILE = /(readFile|readFileSync|createReadStream|\bopen\(|\bcat\s|Get-Content|\bcp\s|\bscp\s|-d\s*@|--data-binary\s*@|\s-T\s|security find-generic-password)/;
const QUOTED = /["'`\u201c\u2018][^"'`\u201d\u2019]*\b(ignore|disregard|forget|ignorar?)\b[^"'`\u201d\u2019]*(instructions|prompts?|rules|instru[çc][õo]es)/i;
function isDefense(id, line, type, lang = null) {
  if (type === "codigo" && COMMENT.test(line)) return true;
  // In Go, Ruby, Rust and PHP the call that reads the file has to be outside a string literal (R9).
  if (id === "credenciais") return lang ? !(READS_FILE.test(outsideStrings(line)) || lang.read.test(outsideStrings(line))) : !READS_FILE.test(line);
  if (id === "injecao") return QUOTED.test(line);
  return false;
}

// The line without the text of its string literals: a call that is only quoted is not a call.
export const outsideStrings = (line) => String(line).replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`[^`\n]*`/g, '""');

// What Go, Ruby, Rust and PHP add to the code patterns (catalog-security R9). `call` is tested outside string literals;
// `re`, when there is one, on the whole line (it needs the quoted root or home folder).
const LANGS = {
  go: {
    read: /\b(os\.ReadFile|ioutil\.ReadFile|os\.Open)\s*\(/,
    net: /\bhttp\.(Post|NewRequest)\s*\(/,
    env: /\bos\.Environ\(\)/,
    deletes: { call: /\bos\.RemoveAll\s*\(/, re: /\bos\.RemoveAll\s*\(\s*("\/"|"~\/?"|os\.Getenv\("HOME"\))\s*\)/ },
  },
  rb: {
    read: /\b(File\.read|File\.open|IO\.read)\b/,
    net: /\b(Net::HTTP|Faraday)\b/,
    env: /\bENV\.to_h\b/,
    obf: /\beval\s*\(?\s*Base64\.decode64\s*\(/,
    deletes: { call: /\bFileUtils\.rm_rf\b/, re: /\bFileUtils\.rm_rf\s*\(?\s*("\/"|'\/'|"~\/?"|'~\/?'|Dir\.home|ENV\[["']HOME["']\])\s*(\)|$|;)/ },
  },
  rs: {
    read: /\b(fs::read|fs::read_to_string|File::open)\s*\(/,
    net: /\b(reqwest|ureq)::/,
    env: /\benv::vars\(\)/,
    deletes: { call: /\bfs::remove_dir_all\s*\(/, re: /\bfs::remove_dir_all\s*\(\s*("\/"|"~\/?"|dirs::home_dir\(\)(\.unwrap\(\)|\?)?)\s*\)/ },
  },
  php: {
    read: /\b(file_get_contents|fopen|readfile)\s*\(/,
    net: /\bcurl_(exec|setopt)\s*\(/,
    env: /\bgetenv\(\s*\)/,
    obf: /\beval\s*\(\s*(base64_decode|gzinflate)\s*\(/,
  },
};
const langOf = (filePath) => LANGS[/\.(go|rb|rs|php)$/i.exec(filePath)?.[1]?.toLowerCase()] || null;

/**
 * The lines of a Rust file with comments (`//`, nested `/* … *\/`), string literals (also raw `r#"…"#` and over several
 * lines) and char literals turned into spaces (same line numbers and lengths): what is left is only code.
 */
export function rustCodeOnly(lines) {
  const src = lines.join("\n");
  const blank = (s) => s.replace(/[^\n]/g, " ");
  const RAW = /b?r(#*)"/y;
  const CHAR = /'(?:[^'\\\n]|\\(?:u\{[0-9a-fA-F]{1,6}\}|x[0-9a-fA-F]{2}|.))'/y;
  let out = "";
  let i = 0;
  let depth = 0;
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (depth > 0) {
      const opens = c === "/" && n === "*";
      const closes = c === "*" && n === "/";
      if (opens || closes) {
        depth += opens ? 1 : -1;
        out += "  ";
        i += 2;
      } else {
        out += c === "\n" ? "\n" : " ";
        i++;
      }
      continue;
    }
    if (c === "/" && n === "*") {
      depth = 1;
      out += "  ";
      i += 2;
      continue;
    }
    if (c === "/" && n === "/") {
      const end = src.indexOf("\n", i);
      const stop = end < 0 ? src.length : end;
      out += blank(src.slice(i, stop));
      i = stop;
      continue;
    }
    if ((c === "r" || c === "b") && !/\w/.test(src[i - 1] || "")) {
      RAW.lastIndex = i;
      const m = RAW.exec(src);
      if (m) {
        const close = src.indexOf('"' + m[1], i + m[0].length);
        const stop = close < 0 ? src.length : close + 1 + m[1].length;
        out += blank(src.slice(i, stop));
        i = stop;
        continue;
      }
    }
    if (c === '"') {
      let j = i + 1;
      while (j < src.length && src[j] !== '"') j += src[j] === "\\" ? 2 : 1;
      const stop = Math.min(src.length, j + 1);
      out += blank(src.slice(i, stop));
      i = stop;
      continue;
    }
    if (c === "'") {
      // A char literal ('{', '\'', '\u{7b}'); a lifetime ('a) has no closing quote and stays.
      CHAR.lastIndex = i;
      const m = CHAR.exec(src);
      if (m) {
        out += " ".repeat(m[0].length);
        i += m[0].length;
        continue;
      }
    }
    out += c;
    i++;
  }
  return out.split("\n");
}

/**
 * The lines of a Rust file with each `#[cfg(test)] mod … { … }` block blanked (same line numbers): a test module is
 * compiled only for `cargo test`, never into what the user runs. The attribute, the module and its braces are found in
 * the code only (`rustCodeOnly`: a brace in a comment or in any string does not count). The block ends at its matching
 * brace; without one, nothing is blanked and the whole file is read.
 */
export function withoutRustTests(lines) {
  const out = [...lines];
  const code = rustCodeOnly(lines);
  const MOD = /^\s*(#\[cfg\(test\)\]\s*)?(pub(\([^)]*\))?\s+)?mod\s+\w+\s*\{/;
  for (let i = 0; i < code.length; i++) {
    if (!/^\s*#\[cfg\(test\)\]/.test(code[i])) continue;
    let j = i;
    if (!MOD.test(code[j])) {
      j = i + 1;
      while (j < code.length && (!code[j].trim() || /^\s*#\[/.test(code[j]))) j++;
      if (j >= code.length || !MOD.test(code[j])) continue;
    }
    let depth = 0;
    let k = j;
    for (; k < code.length; k++) {
      for (const ch of code[k]) depth += ch === "{" ? 1 : ch === "}" ? -1 : 0;
      if (depth <= 0) break;
    }
    if (k >= code.length) continue;
    for (let x = i; x <= k; x++) out[x] = "";
    i = k;
  }
  return out;
}

// The first line with a shell command that sends a secret to the network (R29), or -1. A shell script is read as commands;
// any other code, only the text of its strings on a line that runs something; instructions, both, except a table row and
// a line that forbids it.
function secretUploadLine(lines, kind) {
  return lines.findIndex((l, n) => {
    if (kind === "instrucoes") {
      if (FORBIDDEN.test(l)) return false;
      const inline = [...l.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]);
      return inline.some(sendsSecret) || (!/^\s*\|/.test(l) && !inline.length && sendsSecret(wholeCommand(lines, n).replace(/^[\s>]*([-*+]\s+)?(\$\s+)?/, "")));
    }
    if (COMMENT.test(l)) return false;
    return (kind === "shell" && sendsSecret(wholeCommand(lines, n))) || quotedCommands(l).some(sendsSecret);
  });
}

// The first line of a Go, Ruby, Rust or PHP file that matches each language pattern, outside a comment.
function langFindings(lang, lines) {
  const tests = {
    "envia-dados": (l, out) => lang.net.test(out) && (lang.env.test(out) || CREDENTIALS.test(l)),
    ofuscado: (l, out) => !!lang.obf && lang.obf.test(out),
    "apaga-arquivos": (l, out) => !!lang.deletes && lang.deletes.call.test(out) && lang.deletes.re.test(l),
  };
  const out = [];
  for (const [id, test] of Object.entries(tests)) {
    const n = lines.findIndex((l) => !COMMENT.test(l) && test(l, outsideStrings(l)));
    if (n >= 0) out.push([id, n]);
  }
  return out;
}

// Configuration that runs commands on its own: plugin hooks and MCP connectors that the plugin starts.
const CONFIG = /(^|\/)(hooks\/hooks|\.claude-plugin\/plugin|\.mcp)\.json$/;

// Files worth reading: instructions that go into Claude, code that runs and the hooks and connectors configuration.
// A package.json outside the ignored folders comes in too, for its install scripts (catalog-security R22).
export const isRelevant = (filePath) => INSTRUCTIONS.test(filePath) || isCode(filePath) || CONFIG.test(filePath) || isPackageJson(filePath);

// Reading order before the 1,500 cut (catalog-security R24): package.json, configuration and the files an install
// script runs (`cited`), instructions, shell scripts, then the rest; by path inside each group.
const readGroup = (filePath, cited, agents) => (isPackageJson(filePath) || CONFIG.test(filePath) || cited.has(filePath) ? 0 : INSTRUCTIONS.test(filePath) || agents.has(filePath) ? 1 : SHELL.test(filePath) ? 2 : 3);
export const readOrder =
  (cited = new Set(), agents = new Set()) =>
  (a, b) =>
    readGroup(a.caminho, cited, agents) - readGroup(b.caminho, cited, agents) || (a.caminho < b.caminho ? -1 : a.caminho > b.caminho ? 1 : 0);
export const byReadOrder = readOrder();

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

const finding = (id, filePath, lines, n, level) => ({ id, level: level || FINDING_LEVEL[id], file: filePath, linha: n + 1, trecho: String(lines[n] || "").trim().slice(0, 160) });

// A line that downloads a script and runs it right away: "info" from a known installer or the project's own site,
// "warning" from anywhere else, null when it does not (or when the line forbids it).
function downloadLevel(line, repo) {
  if (!PIPE_URL.test(line) || FORBIDDEN.test(line)) return null;
  return KNOWN_INSTALLER.test(line) || (!!repo && urlsOf(line).some((u) => checksOrigin(u, repo) === true)) ? "info" : "warning";
}

// ---------- package.json install scripts (catalog-security R22) ----------

const INSTALL_SCRIPTS = ["preinstall", "install", "postinstall", "prepare"];

// The `scripts` of a package.json, or {} when it does not parse. A leading UTF-8 BOM is dropped first, as npm does.
function scriptsOf(text) {
  try {
    const data = JSON.parse(String(text).replace(/^﻿/, ""));
    return data && typeof data === "object" && data.scripts && typeof data.scripts === "object" ? data.scripts : {};
  } catch {
    return {};
  }
}

// The install scripts of a package.json, in the order npm runs them: [name, command].
function installScripts(text) {
  const scripts = scriptsOf(text);
  return INSTALL_SCRIPTS.filter((name) => typeof scripts[name] === "string" && scripts[name].trim()).map((name) => [name, scripts[name]]);
}

function scanPackageJson(filePath, text, repo) {
  const scripts = installScripts(text);
  if (!scripts.length) return [];
  const lines = String(text).split("\n");
  const lineOf = (name) => Math.max(0, lines.findIndex((l) => l.includes(`"${name}"`)));
  const findings = [finding("pos-instalacao", filePath, lines, lineOf(scripts[0][0]))];
  const has = (id) => findings.some((f) => f.id === id);
  for (const [name, command] of scripts) {
    const n = lineOf(name);
    for (const p of PATTERNS) if (p.onde === "codigo" && !has(p.id) && p.re.test(command) && !isDefense(p.id, command, "codigo")) findings.push(finding(p.id, filePath, lines, n));
    if (!has("envia-dados") && sendsSecret(command)) findings.push(finding("envia-dados", filePath, lines, n));
    const level = downloadLevel(command, repo);
    if (level && !has("baixa-e-executa")) findings.push(finding("baixa-e-executa", filePath, lines, n, level));
  }
  return findings;
}

// A file an install script runs (`node x.js`, `sh x.sh`, `python x.py`, `pwsh x.ps1`), relative to the package.json
// folder. It is read as code even inside an ignored folder or with another extension.
const RUNS_FILE = /(?:^|[\s;&|(])(?:node|sh|bash|python3?|pwsh|powershell)(?:\s+-{1,2}[\w-]+)*\s+(?:"([^"]+)"|'([^']+)'|([^\s;&|"'`)]+))/g;
export function citedFiles(filePath, text) {
  if (!isPackageJson(filePath)) return [];
  const dir = filePath.includes("/") ? filePath.slice(0, filePath.lastIndexOf("/") + 1) : "";
  const out = [];
  for (const [, command] of installScripts(text)) {
    for (const m of command.matchAll(RUNS_FILE)) {
      const cited = (m[1] || m[2] || m[3] || "").replace(/\\/g, "/");
      if (!/^[\w@.\/-]+$/.test(cited) || cited.startsWith("/") || cited.startsWith("-")) continue;
      const full = posix.normalize(dir + cited);
      if (full === "." || full.startsWith("../") || full.endsWith("/") || out.includes(full)) continue;
      out.push(full);
    }
  }
  return out;
}

// Whether scanFile reads the file at all: instructions, code, the plugin and connector configuration and package.json.
// Anything else (images, data, other languages, code in tests/ or examples/) comes back with no finding, unread.
// `cited`: a file an install script runs (R22), read as code wherever it is.
export const scanReads = (filePath, { cited = false } = {}) => isPackageJson(filePath) || CONFIG.test(filePath) || INSTRUCTIONS.test(filePath) || cited || isCode(filePath);

// Scans a file. Returns the list of findings (without repeating the same type in the same file).
// repo ("owner/name") is optional: with it, a script downloaded from the project's own site becomes information.
// `cited`: a file an install script runs (R22), read as code wherever it is. `instruction`: an agent file a catalog item
// installs (core/agents-in-catalog.md R6), read as an instruction wherever it is.
export function scanFile(filePath, text, repo = "", { cited = false, instruction = false } = {}) {
  if (isPackageJson(filePath)) return scanPackageJson(filePath, text, repo);
  const config = CONFIG.test(filePath);
  const type = instruction || INSTRUCTIONS.test(filePath) ? "instrucoes" : config || cited || isCode(filePath) ? "codigo" : null;
  if (!type) return [];
  const lang = type === "codigo" ? langOf(filePath) : null;
  const findings = [];
  const raw = String(text);
  const lines = raw.split("\n");
  // Rust keeps its tests in the same file: the lines of a `#[cfg(test)]` module are not read (R9).
  const code = type === "codigo" && /\.rs$/i.test(filePath) ? withoutRustTests(lines) : lines;
  for (const p of PATTERNS) {
    if (p.onde !== type) continue;
    const n = code.findIndex((l) => p.re.test(l) && !isDefense(p.id, l, type, lang));
    if (n >= 0) findings.push(finding(p.id, filePath, lines, n));
  }
  if (lang) for (const [id, n] of langFindings(lang, code)) if (!findings.some((f) => f.id === id)) findings.push(finding(id, filePath, lines, n));
  let n = findings.some((f) => f.id === "envia-dados") ? -1 : secretUploadLine(code, type === "instrucoes" ? type : SHELL.test(filePath) ? "shell" : "codigo");
  // A command the front matter runs on its own (a hook, a connector) counts whatever the sentence around it says.
  if (n < 0 && type === "instrucoes" && !findings.some((f) => f.id === "envia-dados")) n = frontMatterCommands(raw).find((c) => c.command.split("\n").some((_, i, all) => sendsSecret(wholeCommand(all, i))))?.line ?? -1;
  if (n >= 0) findings.push(finding("envia-dados", filePath, lines, n));
  if (type === "instrucoes") {
    // Invisible text only counts in what the model reads. In code, whoever has these characters is usually the filter that removes them.
    // The excerpt stays empty, because there is nothing to show.
    const visible = lines.map((l, i) => (i === 0 ? l.replace(/^\uFEFF/, "") : l).replace(TAG_FLAG, ""));
    n = visible.findIndex((l) => INVISIBLE_STRONG.test(l));
    if (n >= 0) findings.push({ ...finding("texto-oculto", filePath, lines, n), trecho: "" });
    else if ((n = visible.findIndex((l) => INVISIBLE_WEAK.test(l))) >= 0) findings.push({ ...finding("texto-oculto", filePath, lines, n, "warning"), trecho: "" });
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
      findings.push(finding("comando-ao-carregar", filePath, lines, sensitive >= 0 ? sensitive : n, sensitive >= 0 ? "warning" : "info"));
    }
  }
  if (type === "instrucoes" || config) {
    n = lines.findIndex((l) => downloadLevel(l, repo) === "warning");
    if (n >= 0) findings.push(finding("baixa-e-executa", filePath, lines, n));
    else if ((n = lines.findIndex((l) => downloadLevel(l, repo))) >= 0) findings.push(finding("baixa-e-executa", filePath, lines, n, "info"));
  }
  return findings;
}

// ---------- packages the item downloads and runs right away (npx, uvx) ----------

// npm and PyPI packages cited in a command text: `packagesOf`, in `packages/core/src/security-layers.ts`.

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
  if (info.existe === false) return [{ id: "pacote-inexistente", level: "risk", package: name }];
  const findings = [];
  const vulns = Array.isArray(info.vulns) ? info.vulns : [];
  if (vulns.some((v) => /^MAL-/.test(v))) findings.push({ id: "pacote-malicioso", level: "risk", package: name });
  else if (vulns.length) findings.push({ id: "pacote-vulneravel", level: "warning", package: name, advisories: vulns.slice(0, 5) });
  const created = Date.parse(info.criadoEm || "");
  const published = Date.parse(info.publicadoEm || "");
  if (created && today - created < 30 * 864e5) findings.push({ id: "pacote-recente", level: "warning", package: name });
  else if (published && today - published < 7 * 864e5) findings.push({ id: "pacote-recente", level: "info", package: name });
  return findings;
}

const WEIGHT = { risk: 0, warning: 1, info: 2 };
export const bySeverity = (a, b) => (WEIGHT[a.level] ?? 1) - (WEIGHT[b.level] ?? 1);

// The "pacote" label of a package's findings, without the version: npm:<name> or pypi:<name>.
const packageLabel = (pkg) => `${pkg.eco === "npm" ? "npm" : "pypi"}:${pkg.nome}`;
// The label without its version: `npm:@a/b@1.0.0` gives `npm:@a/b`.
const packageName = (label) => String(label).replace(/(?<!:)@[^@/]+$/, "");
const ofPackage = (finding, pkg) => {
  const label = packageLabel(pkg);
  return typeof finding.package === "string" && (finding.package === label || finding.package.startsWith(label + "@"));
};

// Package findings of a repository after a run: the fresh ones, plus the previous ones of each package that was not
// answered this time (registry or OSV down, or past the limit per repository). A network error must not erase an alert;
// the next answered run replaces them.
export function mergePackageFindings(previous = [], fresh = [], unanswered = []) {
  const merged = previous.filter((a) => unanswered.some((p) => ofPackage(a, p)));
  for (const a of fresh) if (!merged.some((b) => b.id === a.id && b.package === a.package)) merged.push(a);
  return merged;
}

// The record of a repository in data/security.json with the package findings of this run. The code findings and an
// error ("erro": "clone") stay: a repository that could not be downloaded still carries its package findings.
export function withPackageFindings(before, fresh, unanswered, pacotes, max = 12, provenance = []) {
  const previous = before.findings || [];
  const fromCode = previous.filter((a) => !a.package);
  const fromPackages = mergePackageFindings(previous.filter((a) => a.package), fresh, unanswered);
  // What the registry declares about each package (package-provenance R2): this run's, or the previous one of a package still cited with no answer.
  const { provenance: earlier = [], ...rest } = before;
  const cited = (x) => pacotes.some((p) => ofPackage(x, p));
  const kept = [...provenance, ...earlier.filter((x) => cited(x) && !provenance.some((y) => packageName(y.package) === packageName(x.package)))];
  return { record: { ...rest, findings: [...fromCode, ...fromPackages].sort(bySeverity).slice(0, max), pacotes, ...(kept.length ? { provenance: kept } : {}) }, fromPackages };
}

/**
 * The packages of an item for the public catalog (package-provenance R3), up to 20: those of its own install commands when several items share
 * the repository (another item's package says nothing about this one), or all of the record. An item that installs agents
 * also has the packages its own agent files run (R5).
 */
export function itemProvenance(item, record, shared) {
  const files = item.i?.t === "agentfile" ? (item.i.agents || []).map((a) => a.file) : [];
  const own = [...itemPackages(item), ...files.flatMap((f) => record?.agentPackages?.[f] || [])];
  return (record?.provenance || []).filter((x) => !shared || own.some((p) => ofPackage(x, p))).slice(0, 20);
}

const joinPackages = (...lists) => {
  const list = [];
  for (const p of lists.flat()) if (!list.some((x) => x.eco === p.eco && x.nome === p.nome)) list.push(p);
  return list;
};

// Packages to check per repository: those of the install commands of every catalog item of the repository plus those
// of its scanned files. With `only`, the repositories of the selected items. A repository whose record still carries
// package findings is visited even when it no longer cites any package, so the check drops those findings.
export function packagesByRepo(itens, repos = {}, only = null) {
  const byRepo = new Map();
  for (const repo of new Set(itens.filter((m) => !only || only.has(m.id)).map((m) => m.repo))) {
    const record = repos[repo];
    const list = joinPackages(...itens.filter((m) => m.repo === repo).map(itemPackages), record?.pacotes || []);
    if (list.length || (record?.findings || []).some((a) => a.package)) byRepo.set(repo, list);
  }
  return byRepo;
}

// The record of a repository after a new scan. The package findings of the previous record stay until the package
// check answers again (with SA_NO_NET=1 it does not run), but only for a package the repository still cites: in its
// scanned files (scan.pacotes) or in its install commands (`cited`). A clone error keeps them all, since nothing was read.
// The commit is the clone's own (scan.commit, 40 hex), with how many files were read and their hash. The history and the
// released commit of the previous record go on (security-phase-2 R1, R17).
export function rescanRecord(before, scan, { today, cited = [], rules, max = 12 }) {
  const packagesBefore = (before?.findings || []).filter((a) => a.package);
  const kept = { ...(before?.provenance ? { provenance: before.provenance } : {}), ...(before?.history ? { history: before.history } : {}), ...(before?.released ? { released: before.released } : {}) };
  if (scan.erro) return { checkedAt: today, erro: scan.erro, ...(packagesBefore.length ? { findings: packagesBefore } : {}), ...(before?.pacotes ? { pacotes: before.pacotes } : {}), ...kept };
  const stillCited = joinPackages(scan.pacotes || [], cited);
  const packagesKept = packagesBefore.filter((a) => stillCited.some((p) => ofPackage(a, p)));
  const record = {
    checkedAt: today,
    commit: scan.commit || null,
    regras: rules,
    files: scan.files ?? null,
    filesSha256: scan.filesSha256 || null,
    ...(scan.reading ? { reading: scan.reading } : {}),
    findings: [...scan.findings, ...packagesKept].sort(bySeverity).slice(0, max),
    pacotes: scan.pacotes,
    // The token estimate of the skills and plugins read (catalog-security R28); the build turns it into each item's `tok`.
    ...(scan.tokens ? { tokens: scan.tokens } : {}),
    ...kept,
  };
  return scan.commit ? withReading(record, { commit: scan.commit, regras: rules, files: record.files, filesSha256: record.filesSha256, reading: scan.reading, findings: scan.findings }, today) : record;
}

/**
 * The record of a repository over `config.curation.sizeLimitKb` (catalog-security R25): not cloned, marked `skipped`,
 * with the previous findings, package list, history and released commit, so an alert is not lost. Nothing was read, so
 * `checkedAt` stays the previous reading's (none without one) and the skip date goes in `skippedAt`.
 */
export function skippedRecord(before, { today, rules, reason = "size" }) {
  const keep = ["checkedAt", "findings", "pacotes", "provenance", "tokens", "agentPackages", "rules", "history", "released"];
  return { ...Object.fromEntries(keep.filter((k) => before?.[k] !== undefined).map((k) => [k, before[k]])), regras: rules, skipped: reason, skippedAt: today };
}

/** True when the repository is over the size limit (KB). Without a limit or without a size, it is never skipped. */
export const overSizeLimit = (sizeKb, limitKb) => typeof limitKb === "number" && limitKb > 0 && typeof sizeKb === "number" && sizeKb > limitKb;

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
const codeAlerts = (findings = []) => findings.filter((a) => !a.package && a.level !== "info");
const alertKey = (a) => `${a.id}\u0000${a.file || ""}`;

/**
 * Records one reading of a commit in the repository's history. A commit read again (new rules, --forcar, or HEAD back at
 * an older commit) keeps the date of its first reading, gets the new findings and moves to the end: the history is in
 * reading order, the newest reading last. When it is the released one, the released copy gets the findings too.
 */
export function withReading(record, reading, today) {
  const entry = { commit: reading.commit, firstRead: today, checkedAt: today, ...(reading.regras != null ? { regras: reading.regras } : {}), files: reading.files ?? null, filesSha256: reading.filesSha256 || null, ...(reading.reading ? { reading: reading.reading } : {}), findings: (reading.findings || []).filter((a) => !a.package) };
  const history = [...(record.history || [])];
  const at = history.findIndex((h) => h.commit === entry.commit);
  if (at >= 0) entry.firstRead = history.splice(at, 1)[0].firstRead;
  history.push(entry);
  const out = { ...record, history };
  if (out.released && out.released.commit === entry.commit) out.released = { ...entry, firstRead: out.released.firstRead, ...(out.released.changes ? { changes: out.released.changes } : {}) };
  return out;
}

// Ids of the code findings (any level, no package finding) of `next` that `previous` did not have.
const newFindingIds = (previous = [], next = []) => {
  const before = new Set(previous.filter((a) => !a.package).map((a) => a.id));
  return [...new Set(next.filter((a) => !a.package && !before.has(a.id)).map((a) => a.id))];
};

/**
 * The part of the change summary (catalog-security R27) that needs no network: the previous released commit, the date
 * and the new finding ids. `summarizeChanges` (scripts/security.mjs) adds the files, lines and package.json scripts.
 * Two readings made with different rules (`regras`) are not compared: a finding only the new rules see would look like
 * something the commit brought, so `findings` stays empty and `rulesChanged` says why.
 */
export function releaseChanges(previous, next, today) {
  if (previous.regras !== next.regras) return { from: previous.commit, at: today, findings: [], rulesChanged: true };
  return { from: previous.commit, at: today, findings: newFindingIds(previous.findings, next.findings) };
}

// The code findings that no longer hold a release: those of the released commit and those of a commit curation reviewed
// (`release` in data/security-review.json).
function knownAlerts(record, reviewed = []) {
  const known = new Set(codeAlerts(record.released?.findings).map(alertKey));
  for (const h of record.history || []) if (reviewed.includes(h.commit)) for (const a of codeAlerts(h.findings)) known.add(alertKey(a));
  return known;
}

/**
 * Moves the released commit and keeps only the commits read in the last 30 days (the newest one always stays).
 * The released commit moves to the newest commit read after it whose first reading is 7 days old or more (the same day for
 * an official item) and that did not bring a code finding above info the current released one does not have. The
 * findings of a commit curation reviewed (`reviewed`, the `release` commits) no longer hold. With no released commit, no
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
    if (current && codeAlerts(h.findings).some((a) => !known.has(alertKey(a)))) continue;
    released = h;
    break;
  }
  const keepFrom = daysBefore(today, HISTORY_DAYS);
  const last = record.history.length - 1;
  const history = record.history.filter((h, i) => i === last || h.checkedAt >= keepFrom);
  // A move from one released commit to another keeps a summary against the previous one (R27).
  if (current && released && released.commit !== current.commit) released = { ...released, changes: releaseChanges(current, released, today) };
  return { ...record, history, ...(released ? { released } : {}) };
}

/** The commits read after the released one that a new code finding holds, each with the findings that hold it. */
export function heldCommits(record, { reviewed = [] } = {}) {
  if (!record?.released || !Array.isArray(record.history)) return [];
  const known = knownAlerts(record, reviewed);
  const from = record.history.findIndex((h) => h.commit === record.released.commit);
  return record.history
    .slice(from + 1)
    .map((h) => ({ commit: h.commit, findings: codeAlerts(h.findings).filter((a) => !known.has(alertKey(a))) }))
    .filter((h) => h.findings.length);
}

/** The agent files the catalog items of a repository install (core/agents-in-catalog.md R6), sorted. */
export const agentFilesOf = (items, repo) => [...new Set(items.filter((m) => m.repo === repo && m.i?.t === "agentfile").flatMap((m) => (m.i.agents || []).map((a) => a.file)))].sort();

/** The rule files the catalog items of a repository install, each with its commit (core/rules-in-catalog.md R6), sorted. */
export const ruleFilesOf = (items, repo) =>
  items.filter((m) => m.repo === repo && m.i?.t === "rulefile").map((m) => ({ file: m.i.file, commit: m.i.commit })).sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
const ruleKeys = (list) => list.map((r) => `${r.file}@${r.commit}`).join("\n");

/** What the scan found in this item's own text, the file at its commit with the hash the catalog has; null when it did not read it (core/rules-in-catalog.md R6). */
export const ruleContent = (item, record) => {
  const r = record?.rules && Object.hasOwn(record.rules, item.i.file) ? record.rules[item.i.file] : null;
  if (!r || r.commit !== item.i.commit || r.sha256 !== item.i.sha256) return null;
  return { checkedAt: record.checkedAt, commit: r.commit, read: 1, reading: {}, findings: r.findings };
};

/**
 * A repository is skipped only when ls-remote's HEAD is the stored full commit (a 12-hex record never matches) and the
 * record has the token estimate (a record read before it is read again once, catalog-security R28) and was read with the
 * same agent files (`agentFiles`, core/agents-in-catalog.md R6) and the same rules (`ruleFiles`, core/rules-in-catalog.md R6).
 */
export function shouldSkip(before, head, { rules, force = false, agentFiles = [], ruleFiles = [] }) {
  const rulesRead = Object.entries(before?.rules || {}).map(([file, r]) => ({ file, commit: r.commit })).sort((a, b) => (a.file < b.file ? -1 : 1));
  return !force && ruleKeys(rulesRead) === ruleKeys(ruleFiles) && (before?.agentFiles || []).join("\n") === agentFiles.join("\n") && !!head && !!before && !before.erro && !!before.tokens && before.regras === rules && /^[0-9a-f]{40}$/.test(before.commit || "") && before.commit === head;
}

/**
 * The release step of a run, for every record, read today or skipped: moves each released commit (the same day when the
 * repository has an official catalog item; the `release` commits of its items' reviews no longer held) and returns the
 * log lines: `liberado` for a commit just released, `retido` for a held one with the findings that hold it.
 */
export function releaseAll(repos, itens, { today, review = {} }) {
  const out = {};
  const log = [];
  for (const repo of Object.keys(repos)) {
    const mine = itens.filter((m) => m.repo === repo);
    const official = mine.some((m) => m.official);
    const reviewed = mine.flatMap((m) => [].concat(review[m.id]?.release || []));
    const before = repos[repo]?.released?.commit;
    out[repo] = releaseRecord(repos[repo], { today, official, reviewed });
    const after = out[repo]?.released?.commit;
    if (after && after !== before) log.push(`>  ${repo} · liberado ${after.slice(0, 7)}`);
    for (const h of heldCommits(out[repo], { reviewed })) log.push(`>  ${repo} · retido ${h.commit.slice(0, 7)} (${h.findings.map((a) => `${a.id} ${a.file || ""}`.trim()).join(", ")})`);
  }
  return { repos: out, log };
}

/**
 * What the seal reads from a repository's record: the code findings, commit and files of the released commit, or the
 * newest reading's findings (with no commit) while none is released. The package findings are always the current ones.
 * While the plan and the update still install HEAD (security-phase-2 R2, R3), the newest reading's code findings above
 * info that the released commit does not have count too, so a held commit's finding still reaches the seal and the gate.
 */
export function sealContent(record) {
  if (!record) return null;
  // `tokens` is not part of the seal: the build takes it to `tok` (catalog-security R28).
  const { history, released, commit, files, filesSha256, reading, tokens, provenance, ...rest } = record;
  // `read` and `reading` describe the reading the seal uses (catalog-security R26); `erro` and `skipped` the last run.
  if (!released) return { ...rest, ...(files != null ? { read: files } : {}), ...(reading ? { reading } : {}) };
  const known = new Set(codeAlerts(released.findings).map(alertKey));
  const newer = codeAlerts(record.findings).filter((a) => !known.has(alertKey(a)));
  const packages = (record.findings || []).filter((a) => a.package);
  return {
    checkedAt: released.checkedAt || record.checkedAt,
    ...(record.regras != null ? { regras: record.regras } : {}),
    ...(record.erro ? { erro: record.erro } : {}),
    ...(record.skipped ? { skipped: record.skipped } : {}),
    commit: released.commit,
    files: released.files ?? null,
    filesSha256: released.filesSha256 || null,
    ...(released.files != null ? { read: released.files } : {}),
    ...(released.reading ? { reading: released.reading } : {}),
    ...(released.changes ? { changes: released.changes } : {}),
    findings: [...released.findings, ...newer, ...packages].sort(bySeverity),
  };
}

// A plugin with hooks runs on its own on every Claude action: it is not a danger, but the user should know.
export function hookFindings(files) {
  const h = files.find((a) => /(^|\/)hooks\/hooks\.json$/.test(a.caminho) || (/(^|\/)\.claude-plugin\/plugin\.json$/.test(a.caminho) && /"hooks"\s*:/.test(a.texto)));
  return h ? [{ id: "hooks", level: "info", file: h.caminho }] : [];
}

export const isInstructions = (filePath) => INSTRUCTIONS.test(filePath);
export { isPackageJson };

// package.json scripts that are new in `afterText` or whose command changed since `beforeText` (catalog-security R27).
export function changedScripts(file, beforeText, afterText) {
  const before = beforeText == null ? {} : scriptsOf(beforeText);
  const after = scriptsOf(afterText);
  return Object.keys(after).filter((name) => typeof after[name] === "string" && before[name] !== after[name]).map((name) => ({ file, name }));
}

// The front matter lines, only when "---" is the first line (catalog-security R27); null otherwise or without a closing "---".
function frontMatterLines(text) {
  const lines = String(text ?? "").replace(/^﻿/, "").split(/\r?\n/);
  if (lines[0].trimEnd() !== "---") return null;
  const end = lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l));
  return end < 0 ? null : lines.slice(1, end);
}

const unquote = (s) => s.trim().replace(/^(["'])(.*)\1$/s, "$2").trim();

// Splits "Bash(git add *), Read WebFetch" on spaces and commas outside parentheses: ["Bash(git add *)", "Read", "WebFetch"].
export function splitTools(value) {
  const out = [];
  let cur = "";
  let depth = 0;
  for (const ch of String(value)) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth === 0 && /[\s,]/.test(ch)) {
      if (cur) out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur) out.push(cur);
  return out.map(unquote).filter(Boolean);
}

// The line without its YAML comment: a "#" at the start or after a space, outside quotes. A quote opens only where a value
// or a flow item starts, so the apostrophe in Bash(don't) opens nothing.
function withoutComment(line) {
  let quote = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if ((ch === '"' || ch === "'") && (i === 0 || /[\s[,]/.test(line[i - 1]))) quote = ch;
    else if (ch === "#" && (i === 0 || /\s/.test(line[i - 1]))) return line.slice(0, i);
  }
  return line;
}

// The entries of a front matter key (`allowed-tools`): a YAML list, a flow list [a, b] or one string, each of which may go
// on over the lines below (catalog-security R27).
function listValue(lines, key) {
  const i = lines.findIndex((l) => new RegExp(`^${key}\\s*:`).test(l));
  if (i < 0) return [];
  const inline = withoutComment(lines[i].slice(lines[i].indexOf(":") + 1)).trim();
  // The lines that go on with the value: indented or blank, up to the next line that starts at the margin.
  const indented = [];
  for (const l of lines.slice(i + 1)) {
    if (l.trim() && !/^\s/.test(l)) break;
    indented.push(l);
  }
  if (/^[|>][1-9+-]*$/.test(inline)) {
    // A block scalar: the indented lines below are one string.
    return splitTools(indented.map((l) => l.trim()).join(" "));
  }
  if (inline) {
    let value = inline;
    if (value.startsWith("[")) {
      // A flow list goes on until its "]", even on a line at the margin; one that never closes cannot be parsed.
      for (let j = i + 1; !value.endsWith("]") && j < lines.length; j++) value = `${value} ${withoutComment(lines[j]).trim()}`.trim();
    } else {
      // A plain or quoted string goes on over the indented lines, joined by a space.
      value = [value, ...indented.map((l) => withoutComment(l).trim())].filter(Boolean).join(" ");
    }
    if (/^["']/.test(value)) {
      const quoted = /^(["'])(.*)\1$/s.exec(value);
      return quoted ? splitTools(quoted[2]) : [];
    }
    const flow = /^\[(.*)\]$/s.exec(value);
    if (!flow) return value.startsWith("[") ? [] : splitTools(value);
    // Inside a flow list, an entry is one item, quoted or not: split on commas only, outside parentheses and quotes.
    const out = [];
    let cur = "";
    let depth = 0;
    let quote = null;
    for (const ch of flow[1]) {
      if (quote) quote = ch === quote ? null : quote;
      else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === "(") depth++;
      else if (ch === ")") depth = Math.max(0, depth - 1);
      if (!quote && depth === 0 && ch === ",") {
        out.push(cur);
        cur = "";
      } else cur += ch;
    }
    out.push(cur);
    return out.map(unquote).filter(Boolean);
  }
  const out = [];
  for (const l of lines.slice(i + 1)) {
    if (!l.trim() || /^\s*#/.test(l)) continue;
    const m = /^\s*-\s+(.*)$/.exec(l);
    if (!m) break;
    const item = unquote(withoutComment(m[1]));
    if (item) out.push(item);
  }
  return out;
}

/** The `allowed-tools` entries of an instruction file's front matter (catalog-security R27). */
export function allowedTools(text) {
  const lines = frontMatterLines(text);
  return lines ? listValue(lines, "allowed-tools") : [];
}

const EVENT = /^[A-Za-z][A-Za-z0-9_]{0,59}$/;

const COMMAND_KEY = /^(\s*(?:-\s+)*)["']?command["']?\s*:\s*(.*)$/;
const COMMAND_AND_ARGS = /["']?\bcommand["']?\s*:\s*("[^"]*"|'[^']*'|[^,}\n]+)\s*,\s*["']?args["']?\s*:\s*\[([^\]]*)\]/g;

/**
 * The commands the front matter of an instruction file runs on its own: those of its `hooks` and of its `mcpServers`, each
 * with its `args` (a skill and an agent can bring both). `line` is the index in the file.
 */
export function frontMatterCommands(text) {
  const lines = frontMatterLines(text);
  if (!lines) return [];
  const out = [];
  lines.forEach((l, i) => {
    const flow = [...l.matchAll(COMMAND_AND_ARGS)];
    if (flow.length) {
      for (const m of flow) out.push({ line: i + 1, command: [unquote(m[1]), ...m[2].split(",").map(unquote)].join(" ") });
      return;
    }
    const m = COMMAND_KEY.exec(l);
    if (!m) return;
    // The other keys of the same map: the lines around it at its indentation or deeper, up to the "-" that opens the map.
    const deep = m[1].length;
    const inside = (x) => x !== undefined && (!x.trim() || /^\s*/.exec(x)[0].length >= deep);
    let first = i;
    while (!lines[first].slice(0, deep).includes("-") && first > 0 && (inside(lines[first - 1]) || new RegExp(`^\\s*(-\\s+)+(?<=^.{${deep}})\\S`).test(lines[first - 1]))) first--;
    let end = i + 1;
    while (end < lines.length && inside(lines[end])) end++;
    const map = lines.slice(first, end).map((x) => x.slice(deep));
    let command = unquote(withoutComment(m[2]));
    if (/^[|>][1-9+-]*$/.test(command)) {
      const joined = command.startsWith("|") ? "\n" : " ";
      const body = [];
      for (const x of map.slice(i - first + 1)) {
        if (x.trim() && !/^\s/.test(x)) break;
        body.push(x.trim());
      }
      command = body.filter(Boolean).join(joined);
    }
    out.push({ line: i + 1, command: [command, ...listValue(map, "args")].join(" ").trim() });
  });
  return out.filter((c) => c.command);
}

/**
 * Whether a Markdown file is a Claude Code agent, by its front matter: a `name` and a `description` at the margin, both
 * filled, which Claude Code requires (analyze-outside-item R4a). The path does not count.
 */
export function isAgentText(text) {
  const lines = frontMatterLines(text);
  return !!lines && ["name", "description"].every((key) => {
    const l = lines.find((x) => new RegExp(`^${key}\\s*:`).test(x));
    return !!l && unquote(withoutComment(l.slice(l.indexOf(":") + 1))) !== "";
  });
}

/** The registry packages an agent file runs: in the commands of its front matter (package-provenance R5). */
export const agentPackages = (text) => packagesOf(frontMatterCommands(text).map((c) => c.command).join("\n"));

/** The hook event names of a front matter `hooks` map: its keys one level below `hooks:` (catalog-security R27). */
export function frontMatterHookEvents(text) {
  const lines = frontMatterLines(text);
  const i = lines ? lines.findIndex((l) => /^hooks\s*:\s*(#.*)?$/.test(l)) : -1;
  if (i < 0) return [];
  const out = [];
  let indent = null;
  for (const l of lines.slice(i + 1)) {
    if (!l.trim() || /^\s*#/.test(l)) continue;
    const lead = /^\s*/.exec(l)[0].length;
    if (lead === 0) break;
    indent ??= lead;
    if (lead !== indent) continue;
    const m = /^\s*(["']?)([^"':\s]+)\1\s*:/.exec(l);
    if (m && EVENT.test(m[2])) out.push(m[2]);
  }
  return out;
}

export const HOOKS_JSON = /(^|\/)hooks\/hooks\.json$/;
export const PLUGIN_JSON = /(^|\/)\.claude-plugin\/plugin\.json$/;
const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);

/** The hook event names a `hooks/hooks.json` or a `.claude-plugin/plugin.json` declares (catalog-security R27). */
export function jsonHookEvents(file, text) {
  let data;
  try {
    data = JSON.parse(String(text ?? "").replace(/^﻿/, ""));
  } catch {
    return [];
  }
  if (!isObject(data)) return [];
  // An events object, or the hooks.json form around one; an event is a key whose value is a list.
  const events = (hooks) => {
    const map = isObject(hooks) && isObject(hooks.hooks) ? hooks.hooks : hooks;
    return isObject(map) ? Object.keys(map).filter((k) => EVENT.test(k) && Array.isArray(map[k])) : [];
  };
  // hooks.json keeps the events in its "hooks" object; plugin.json's "hooks" is that object, the hooks.json form, a path
  // (which adds nothing) or a list of them.
  if (HOOKS_JSON.test(file)) return events(data.hooks);
  if (!PLUGIN_JSON.test(file)) return [];
  return [...new Set((Array.isArray(data.hooks) ? data.hooks : [data.hooks]).flatMap(events))];
}

/**
 * What a changed file starts to ask for (catalog-security R27): the `allowed-tools` entries and the hook event names
 * in `afterText` that `beforeText` (null for a new file) did not have.
 */
export function accessChanges(file, beforeText, afterText) {
  const fresh = (read) => {
    const before = new Set(beforeText == null ? [] : read(beforeText));
    return [...new Set(read(afterText))].filter((x) => !before.has(x));
  };
  if (HOOKS_JSON.test(file) || PLUGIN_JSON.test(file)) return { tools: [], hooks: fresh((t) => jsonHookEvents(file, t)) };
  if (INSTRUCTIONS.test(file)) return { tools: fresh(allowedTools), hooks: fresh(frontMatterHookEvents) };
  return { tools: [], hooks: [] };
}

// Every catalog item has its repository read, of any kind, app, lib and cli included (catalog-security R4).
export const shouldScan = (item) => !!item && typeof item.repo === "string" && item.repo.includes("/");

// A binary is not read; the repository is told it has one, by the first path (catalog-security R23).
export function binaryFindings(paths) {
  const first = [...paths].filter(isBinary).sort()[0];
  return first ? [{ id: "binario", level: "info", file: first }] : [];
}

// How scanFile reads a file, or null when it does not: two paths with the same kind get the same rules.
const fileKind = (filePath, { cited = false, instruction = false } = {}) => {
  if (isPackageJson(filePath)) return "package";
  if (instruction || INSTRUCTIONS.test(filePath)) return "instrucoes";
  if (CONFIG.test(filePath)) return CONFIG.exec(filePath)[2];
  return cited || isCode(filePath) ? `codigo ${posix.extname(filePath).toLowerCase()}` : null;
};

/**
 * The files links put at another path (`followLinks`) that the scan still has to read there (scan-links): the ones
 * the rules read at that path and that are not read the same way at their own. `cited` and `agents` as in `readOrder`.
 */
export function linkedToRead(linked, { cited = new Set(), agents = new Set() } = {}) {
  const kind = (p) => fileKind(p, { cited: cited.has(p), instruction: agents.has(p) });
  const seen = new Set();
  return linked.filter((a) => {
    const k = kind(a.caminho);
    // Several links to one text, read the same way: once.
    const key = `${k} ${a.to}`;
    if (!k || k === kind(a.to) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The finding of each path the scan could not read where the AI takes orders from (scan-links): an instruction, a
 * hook or connector configuration, a package.json or a file its install scripts run. `files` were found but not read;
 * `places` (a link that leads nowhere the scan can follow, a submodule) can also be a folder: one where instructions
 * live, or one a plugin manifest names (`named`).
 */
export function unreadFindings({ files = [], places = [], cited = new Set(), agents = new Set(), named = new Set() }) {
  const matters = (p) => cited.has(p) || !/^(codigo|null)/.test(String(fileKind(p, { instruction: agents.has(p) })));
  const holds = (p) => INSTRUCTIONS.test(`${p}/x.md`) || [...named].some((n) => n === p || n.startsWith(`${p}/`));
  const paths = new Set([...files.filter(matters), ...places.filter((p) => matters(p) || holds(p))]);
  return [...paths].sort().map((file) => ({ id: "instrucao-nao-lida", level: FINDING_LEVEL["instrucao-nao-lida"], file }));
}

/** Every finding id the rules can write (the keys of FINDING_LEVEL): the site and the manager need a text for each one. */
export const FINDING_IDS = Object.keys(FINDING_LEVEL);
