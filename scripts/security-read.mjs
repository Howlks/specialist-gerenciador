// Shared reading of the security check: what the daily catalog scan (scripts/security.mjs) and the analysis of an item
// from outside the catalog (docs/specs/planned/analyze-outside-item.md) both do with the files read and the packages
// found. Nothing here clones, writes or runs anything: it gets the texts already read and asks the registries.
import { scanFile, hookFindings, binaryFindings, packagesInFile, agentPackages, packageFindings, bySeverity } from "./security-rules.mjs";

// The level of a list of findings, for the TypeScript modules that read through this file (core/create-skill.md R6), and
// what the folder reading of analyze-outside-item R2 and R3 picks with, the same rules as the catalog's.
export { buildSecurity, RULES_VERSION, overallLevel, CODE, IGNORE, citedFiles, isAgentText, isBinary, isOtherSource, isPackageJson, isRelevant, readOrder } from "./security-rules.mjs";

// Today's limits (catalog-security R4, R11, R12).
export const MAX_FINDINGS = 12;
export const MAX_PACKAGES = 20;
export const PACKAGE_TIMEOUT_MS = 15000;
// The analysis of an item from outside the catalog stops asking after this long (analyze-outside-item R8).
export const PACKAGES_TOTAL_MS = 120000;

// A finding that only informs shows up once per type; alert and risk, once per file.
const repeated = (list, x) => list.some((y) => y.id === x.id && (x.level === "info" ? y.level === "info" : y.file === x.file));

// Every rule matches "/" only: a Windows path (path.join, path.relative) is read as the same POSIX path.
const toPosix = (p) => String(p).replace(/\\/g, "/");

/**
 * The findings and packages of the files read (analyze-outside-item R4): `files` is `[{ caminho, texto }]` in reading
 * order, `cited` the paths an install script runs (catalog-security R22), `agentFiles` the ones a catalog item installs as
 * agents, read as instructions wherever they are (core/agents-in-catalog.md R6), and `paths` every path of the tree, for the
 * binaries (R23). Paths are relative to the repository root; a `\` is read as `/`. The findings are sorted the most
 * severe first and cut at `max`; the packages are unique by ecosystem and name, in reading order, and `agentPackages` has
 * those each agent file runs (package-provenance R5).
 */
export function scanReadFiles(files, repo = "", { cited = new Set(), agentFiles = new Set(), paths = [], max = MAX_FINDINGS } = {}) {
  files = files.map((a) => ({ ...a, caminho: toPosix(a.caminho) }));
  cited = new Set([...cited].map(toPosix));
  paths = paths.map(toPosix);
  const findings = [];
  for (const a of files) {
    for (const x of scanFile(a.caminho, a.texto, repo, { cited: cited.has(a.caminho), instruction: agentFiles.has(a.caminho) })) if (!repeated(findings, x)) findings.push(x);
  }
  findings.push(...hookFindings(files), ...binaryFindings(paths));
  const ofAgents = {};
  for (const a of files) {
    const list = agentFiles.has(a.caminho) ? agentPackages(a.texto) : [];
    if (list.length) ofAgents[a.caminho] = list;
  }
  const pacotes = [];
  for (const a of files) for (const p of [...packagesInFile(a.caminho, a.texto), ...(ofAgents[a.caminho] || [])]) if (!pacotes.some((x) => x.eco === p.eco && x.nome === p.nome)) pacotes.push(p);
  return { findings: findings.sort(bySeverity).slice(0, max), pacotes, ...(Object.keys(ofAgents).length ? { agentPackages: ofAgents } : {}) };
}

async function json(url, { fetch: fetchImpl = globalThis.fetch, timeout = PACKAGE_TIMEOUT_MS, ...options } = {}) {
  try {
    const r = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(timeout) });
    if (r.status === 404) return { status: 404 };
    if (!r.ok) return null;
    return { status: r.status, dados: await r.json() };
  } catch {
    return null;
  }
}

/** `owner/name` of a GitHub repository address (`git+https://github.com/o/n@refs/...` too), or null. */
const githubRepo = (url) => /^(?:git\+)?https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?(?:@.*)?\/?$/.exec(typeof url === "string" ? url : "")?.[1] || null;

/**
 * The repository a package version says it was built from (package-provenance R1): what the statement in the registry
 * declares, for this package and version. The signature is not checked. Null when it cannot be read.
 */
async function builtFrom(url, name, version, fetchImpl) {
  if (typeof url !== "string" || !url.startsWith("https://registry.npmjs.org/-/npm/v1/attestations/")) return null;
  const r = await json(url, { fetch: fetchImpl });
  const list = Array.isArray(r?.dados?.attestations) ? r.dados.attestations : [];
  const slsa = list.find((a) => String(a?.predicateType).startsWith("https://slsa.dev/provenance"));
  try {
    const statement = JSON.parse(Buffer.from(slsa.bundle.dsseEnvelope.payload, "base64").toString("utf8"));
    if (!statement.subject.some((s) => decodeURIComponent(s.name) === `pkg:npm/${name}@${version}`)) return null;
    const p = statement.predicate;
    return githubRepo(p.buildDefinition?.externalParameters?.workflow?.repository ?? p.invocation?.configSource?.uri);
  } catch {
    return null;
  }
}

/**
 * Latest version, publish date and known vulnerabilities of a package. Without an answer from the registry or from OSV,
 * marks semResposta: nothing new is flagged and the previous findings of the package stay. `fetch` is replaceable for the tests.
 */
export async function queryPackage(p, { fetch = globalThis.fetch } = {}) {
  const info = {};
  if (p.eco === "npm") {
    // A scoped name has a single "/" (packagesOf); every one is escaped anyway.
    const r = await json(`https://registry.npmjs.org/${p.nome.replace(/\//g, "%2F")}`, { fetch });
    if (!r) return { semResposta: true };
    if (r.status === 404) return { existe: false };
    info.existe = true;
    info.versao = p.versao || r.dados["dist-tags"]?.latest || null;
    info.criadoEm = r.dados.time?.created || null;
    info.publicadoEm = (info.versao && r.dados.time?.[info.versao]) || null;
    const dist = info.versao && r.dados.versions?.[info.versao]?.dist;
    if (dist) {
      const declared = String(dist.attestations?.provenance?.predicateType || "").startsWith("https://slsa.dev/provenance");
      const from = declared ? await builtFrom(dist.attestations.url, p.nome, info.versao, fetch) : null;
      info.provenance = { package: `npm:${p.nome}@${info.versao}`, provenance: declared ? "declared" : "absent", ...(from ? { builtFrom: from } : {}) };
    }
  } else {
    const r = await json(`https://pypi.org/pypi/${p.nome}/json`, { fetch });
    if (!r) return { semResposta: true };
    if (r.status === 404) return { existe: false };
    info.existe = true;
    info.versao = p.versao || r.dados.info?.version || null;
    const dates = Object.values(r.dados.releases || {}).flatMap((v) => (v || []).map((f) => f.upload_time_iso_8601)).filter(Boolean).sort();
    info.criadoEm = dates[0] || null;
    info.publicadoEm = (info.versao && r.dados.releases?.[info.versao]?.[0]?.upload_time_iso_8601) || null;
  }
  if (info.versao) {
    const v = await json("https://api.osv.dev/v1/query", { fetch, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ package: { name: p.nome, ecosystem: p.eco }, version: info.versao }) });
    if (v && v.dados) info.vulns = (v.dados.vulns || []).map((x) => x.id);
    else info.semResposta = true;
  }
  return info;
}

/**
 * Checks a list of packages in the registry and in OSV (catalog-security R11, R12; analyze-outside-item R8): up to `max`,
 * each one asked once per `cache` (shared between repositories in the catalog run). After `totalMs` (by `now`), the
 * packages not asked yet are not asked. Returns the `findings` and the `unanswered` packages: past the limit, out of
 * time or with no answer, and the `provenance` the registry declares for the npm ones that answered. `query` and `now` are replaceable for the tests.
 */
export async function checkPackages(list, { query = queryPackage, max = MAX_PACKAGES, cache = new Map(), totalMs = Infinity, now = Date.now } = {}) {
  const deadline = now() + totalMs;
  const findings = [];
  const unanswered = list.slice(max);
  const provenance = [];
  for (const p of list.slice(0, max)) {
    const key = `${p.eco}:${p.nome}@${p.versao || ""}`;
    if (!cache.has(key)) {
      if (now() >= deadline) {
        unanswered.push(p);
        continue;
      }
      cache.set(key, await query(p));
    }
    const info = cache.get(key);
    if (info.semResposta) unanswered.push(p);
    if (info.provenance) provenance.push(info.provenance);
    findings.push(...packageFindings(p, info));
  }
  return { findings, unanswered, provenance };
}

/**
 * A GitHub repository address (submit-by-url R2, analyze-outside-item R1): `https://github.com/<owner>/<name>`, with an
 * optional `.git` and trailing `/`. Another host (`github.com.outro.example` too), `http`, a user or port, `www`, a path
 * after the repository (`/tree/main/x`), `?`, `#` and spaces are refused. Returns `{ owner, name, repo }` or null.
 */
export function githubAddress(text) {
  const m = /^https:\/\/github\.com\/([A-Za-z0-9-]{1,39})\/([\w.-]+?)(?:\.git)?\/?$/.exec(typeof text === "string" ? text : "");
  if (!m) return null;
  const [, owner, name] = m;
  if (name.length > 100 || name === "." || name === "..") return null;
  return { owner, name, repo: `${owner}/${name}` };
}
