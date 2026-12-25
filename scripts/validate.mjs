#!/usr/bin/env node
// Checks that the catalog is consistent before building the site.
// Usage: node scripts/validate.mjs  (exits with an error if it finds a problem)
import { createHash } from "node:crypto";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { agentFilesProblem, CODE_PREFIX_RE, equivalentsProblems, ID_RE, mcpProblems, pluginProblems, ruleFileProblem, ruleKindProblem, skillsProblems } from "../packages/core/src/catalog.ts";
import { claimProblems } from "../packages/core/src/claim.ts";
import { connectorToolsProblems } from "../packages/core/src/connector-tools.ts";
import { connectorItemProblems } from "../packages/core/src/connector-items.ts";
import { words } from "../packages/core/src/command-runs.ts";
import { ACCESS_TYPES, TARGETS, USES } from "../packages/core/src/filters.ts";
import { MAX_PACK_VIDEOS, PREVIEW_CLIP, PREVIEW_IMAGE, videoPlatform } from "../packages/core/src/media.ts";
import { COMMIT_RE, installLines, npmPinned, shownTexts, unpinnedInstall, unpinnedPackages } from "../packages/core/src/pinning.ts";
import { referenceProblems, referenceThemeProblems, staleSources } from "../packages/core/src/reference-setup.ts";
import { coverProblems, readCovers } from "./covers.mjs";
import { evaluationProblems } from "./evaluations.mjs";

const INSTALL_TYPES = {
  cmd: (i) => Array.isArray(i.c) && i.c.length > 0 && i.c.every((c) => typeof c === "string" && c.trim()),
  // An empty line means "no command for this system" (the plan skips the item there); at least one system needs one,
  // and validateOneLines requires it to be off in "os".
  one: (i) => typeof i.win === "string" && typeof i.mac === "string" && Boolean(i.win.trim() || i.mac.trim()),
  open: (i) => [i.win, i.mac].some((u) => typeof u === "string" && u.startsWith("https://")),
  info: (i) => typeof i.msg === "string" && i.msg.trim(),
  pip: (i) => typeof i.dir === "string" && typeof i.pkgs === "string",
  repo: (i) => typeof i.url === "string" && i.url.startsWith("https://") && typeof i.dir === "string",
  skilldir: (i) => typeof i.url === "string" && i.url.startsWith("https://") && typeof i.dir === "string",
  agentfile: (i) => typeof i.url === "string" && i.url.startsWith("https://") && typeof i.dir === "string" && agentFilesProblem(i.agents) === "",
  rulefile: (i) => ruleFileProblem(i) === "",
};
// A "one" item needs a command for every system it supports: "win" for Windows, "mac" for Mac and for Linux
// (the core plan uses the Mac line on Linux). A system turned off in "os" (0) may have an empty line.
export function validateOneLines(item, where) {
  const on = (os) => item.os?.[os] !== 0 && item.os?.[os] !== false;
  const errors = [];
  if (on("win") && !String(item.i?.win ?? "").trim()) errors.push(`${where}: "i.win" vazio, mas o item vale para Windows (ponha "os": { "win": 0 } ou o comando)`);
  if ((on("mac") || on("linux")) && !String(item.i?.mac ?? "").trim()) errors.push(`${where}: "i.mac" vazio, mas o item vale para Mac ou Linux (ponha "os": { "mac": 0, "linux": 0 } ou o comando)`);
  return errors;
}

// What the install runs is fixed (security-phase-2 R4, R16): every package an install line downloads and runs right away
// (npx, bunx, pnpm dlx, uvx, uv tool install) has an exact version, also in the texts that tell the person to run one
// (run, note, msg), and a released commit is a full commit. The rule is the core's.
export function validatePinning(item, where) {
  const errors = [];
  for (const line of [...installLines(item.i), ...shownTexts(item)]) {
    for (const { runner, pkg } of unpinnedPackages(line)) {
      errors.push(`${where}: ${runner} ${pkg ? `"${pkg}"` : "sem pacote"} sem versão exata em "${line}" (use pacote@1.2.3 no npm e no uvx, pacote==1.2.3 no --from e no uv tool install, ou @<commit de 40 hex> no endereço git)`);
    }
  }
  // An install that brings the newest version of the day says so (R20): "unpinned" is curation's word that nobody can fix it here.
  const loose = unpinnedInstall(item);
  if (item.unpinned !== undefined && item.unpinned !== 1) errors.push(`${where}: "unpinned" só pode ser 1`);
  else if (loose.length && !item.unpinned) errors.push(`${where}: instala sem versão fixa em ${loose.map((l) => `"${l}"`).join(", ")}. Fixe a versão (pacote@1.2.3, pacote==1.2.3, dono/repo#<commit>, um endereço com a versão) ou, se o instalador não aceita uma, declare "unpinned": 1`);
  else if (!loose.length && item.unpinned) errors.push(`${where}: "unpinned" sem nenhum comando sem versão fixa (tire o campo)`);
  if (item.unpinnedNote !== undefined && (item.unpinnedNote !== 1 || ![item.note, item.en?.note].every((x) => typeof x === "string" && x.trim()))) errors.push(`${where}: "unpinnedNote" só pode ser 1, com "note" e "en.note" dizendo o que vem sem versão fixa e quando`);
  if (item.installNote !== undefined && (item.installNote !== 1 || ![item.note, item.en?.note].every((x) => typeof x === "string" && x.trim()))) errors.push(`${where}: "installNote" só pode ser 1, com "note" e "en.note" dizendo o que esperar da instalação`);
  if (item.security && typeof item.security === "object" && item.security.commit !== undefined && !(typeof item.security.commit === "string" && COMMIT_RE.test(item.security.commit))) {
    errors.push(`${where}: "security.commit" precisa ser um commit de 40 letras hexadecimais minúsculas`);
  }
  return errors;
}

const REQUIRED = ["id", "name", "repo", "kind", "cats", "env", "sub", "what", "lvl", "i", "run"];

// Item or pack id: the same format the setup codes accept, and never with the start of a code
// (SA-, PAC- or PLUG-, in any case), otherwise the typed or pasted id becomes a setup code.
// Both rules come from the core, which also checks a downloaded catalog.
export function validateId(id, where) {
  if (typeof id !== "string" || !ID_RE.test(id)) return [`${where}: id "${id}" precisa ter só letras minúsculas, números, ponto, hífen ou sublinhado (até 64)`];
  if (CODE_PREFIX_RE.test(id)) return [`${where}: id "${id}" não pode começar com sa-, sap-, pac- ou plug- (é o começo de um código de setup ou de perfil)`];
  return [];
}

// Advanced use: an item or pack with "advanced": 1 shows the risk warning ("risk", and "network" when it opens a port
// on the network) on the site, in the manager and in the terminal before installing. Both texts come in Portuguese and English.
const text = (x) => typeof x === "string" && x.trim().length >= 20 && x.length <= 500;
export function validateAdvanced(o, where) {
  const errors = [];
  const marked = o.advanced !== undefined;
  if (marked && o.advanced !== 1 && o.advanced !== true) errors.push(`${where}: "advanced" precisa ser 1`);
  for (const field of ["risk", "network"]) {
    const pt = o[field];
    const en = o.en?.[field];
    if (pt === undefined && en === undefined) continue;
    if (!marked) errors.push(`${where}: "${field}" só vale com "advanced": 1`);
    if (!text(pt)) errors.push(`${where}: "${field}" precisa de um texto de 20 a 500 letras`);
    if (!text(en)) errors.push(`${where}: falta "en.${field}" (o aviso em inglês)`);
  }
  if (marked && o.risk === undefined) errors.push(`${where}: uso avançado sem o aviso "risk"`);
  return errors;
}

// Preview: the same request without and with the item or pack ("before" and "after" images), an optional short muted clip,
// the alt text in both languages and the credit with the license. Only files from the site itself (apps/web/public/previas):
// third-party images get copied there, with a compatible license and credit, never through a direct link.
export const PREVIEW_LICENSES = ["proprio", "CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause"];
export const MAX_PREVIEW_IMAGE = 400 * 1024;
export const MAX_PREVIEW_CLIP = 3 * 1024 * 1024;
const PUBLIC = join(dirname(fileURLToPath(import.meta.url)), "..", "apps", "web", "public");
// The address formats of a preview file (PREVIEW_IMAGE, PREVIEW_CLIP) come from the core: the manager window checks a
// preview with the same expressions before showing it, so a file this build refuses never reaches the window either.
const alt = (x) => typeof x === "string" && x.trim().length >= 10 && x.length <= 300;

const publicPath = (src) => join(PUBLIC, ...src.split("/").filter(Boolean));

/** Size of the file in apps/web/public, or null if it does not exist. */
export function publicSize(src) {
  const f = publicPath(src);
  return existsSync(f) ? statSync(f).size : null;
}

/** SHA-256 of the file in apps/web/public, or null if it does not exist. */
export function publicHash(src) {
  const f = publicPath(src);
  return existsSync(f) ? createHash("sha256").update(readFileSync(f)).digest("hex") : null;
}

/**
 * Preview of the item or pack "id": its files live in /previas/<id>/ (without an id, the folder is not checked).
 * "tamanho" and "conteudo" read the size and the hash of a file in apps/web/public (the tests inject them).
 */
export function validatePreview(preview, where, { tamanho = publicSize, conteudo = publicHash, id } = {}) {
  const errors = [];
  if (preview === undefined) return errors;
  if (!preview || typeof preview !== "object" || Array.isArray(preview)) return [`${where}: "preview" precisa ser um objeto`];
  const known = ["before", "after", "task", "taskEn", "clip", "credit"];
  for (const k of Object.keys(preview)) if (!known.includes(k)) errors.push(`${where}: "preview.${k}" não existe`);
  const folder = `/previas/${id ?? "<id>"}/`;
  const refuse = (message) => {
    errors.push(message);
    return false;
  };
  // true when the src is a file of the site in the item's folder
  const file = (field, re, max, type) => {
    const a = preview[field];
    if (!a || typeof a !== "object") return refuse(`${where}: falta "preview.${field}"`);
    const src = String(a.src || "");
    if (!re.test(src)) return refuse(`${where}: "preview.${field}.src" precisa ser ${type} em ${folder} (sem link para fora)`);
    if (id !== undefined && src.split("/")[2] !== id) return refuse(`${where}: "preview.${field}.src" precisa ficar em ${folder} (a pasta é o id do item ou pack)`);
    if (!alt(a.alt) || !alt(a.altEn)) errors.push(`${where}: "preview.${field}" precisa de "alt" e "altEn" (10 a 300 letras)`);
    const t = tamanho(src);
    if (t === null) errors.push(`${where}: o arquivo apps/web/public${src} não existe`);
    else if (t > max) errors.push(`${where}: apps/web/public${src} passa de ${Math.round(max / 1024)} KB`);
    return true;
  };
  const before = file("before", PREVIEW_IMAGE, MAX_PREVIEW_IMAGE, "uma imagem webp, avif, png ou jpg");
  const after = file("after", PREVIEW_IMAGE, MAX_PREVIEW_IMAGE, "uma imagem webp, avif, png ou jpg");
  if (preview.before?.src && preview.before.src === preview.after?.src) errors.push(`${where}: "preview.before" e "preview.after" são a mesma imagem`);
  else if (before && after) {
    // The same picture saved under another name is still the same image: compare the bytes too.
    const a = conteudo(preview.before.src);
    if (a !== null && a === conteudo(preview.after.src)) errors.push(`${where}: "preview.before" e "preview.after" são a mesma imagem (o mesmo arquivo com outro nome)`);
  }
  if (!text(preview.task) || !text(preview.taskEn)) errors.push(`${where}: "preview.task" e "preview.taskEn" dizem o pedido feito nas duas imagens (20 a 500 letras)`);
  if (preview.clip !== undefined) {
    file("clip", PREVIEW_CLIP, MAX_PREVIEW_CLIP, "um vídeo mp4 ou webm");
    const seg = preview.clip?.segundos;
    if (!(Number.isInteger(seg) && seg > 0 && seg <= 20)) errors.push(`${where}: "preview.clip.segundos" precisa ser de 1 a 20 (clipe curto e sem som)`);
  }
  const c = preview.credit;
  if (!c || typeof c !== "object") errors.push(`${where}: falta "preview.credit" (autor e licença)`);
  else {
    if (typeof c.autor !== "string" || !c.autor.trim() || c.autor.length > 120) errors.push(`${where}: "preview.credit.autor" é obrigatório`);
    if (!PREVIEW_LICENSES.includes(c.licenca)) errors.push(`${where}: "preview.credit.licenca" precisa ser uma destas: ${PREVIEW_LICENSES.join(", ")}`);
    if (c.licenca !== "proprio" && !/^https:\/\/\S+$/.test(String(c.fonte || ""))) errors.push(`${where}: imagem de terceiros precisa de "preview.credit.fonte" (link https de onde veio)`);
  }
  return errors;
}

// Creator videos: only YouTube or Instagram, always with title, creator, channel and the check date.
// The site and the manager show their own card and only load the official player after the click.
// The accepted links come from the core (videoPlatform), the same rule the screens use.
// An item lists up to 6; a pack up to the 4 its card shows (MAX_PACK_VIDEOS, the cut packVideos makes).
export const MAX_VIDEOS = 6;
const YOUTUBE_CHANNEL = /^https:\/\/www\.youtube\.com\/(?:@[\w.%-]{2,100}|channel\/UC[\w-]{22}|(?:c|user)\/[\w.%-]{1,100})$/;
const INSTAGRAM_CHANNEL = /^https:\/\/www\.instagram\.com\/[\w.]{1,30}\/$/;

export function validateVideos(videos, where, max = MAX_VIDEOS) {
  const errors = [];
  if (videos === undefined) return errors;
  if (!Array.isArray(videos) || !videos.length || videos.length > max) return [`${where}: "videos" precisa ser uma lista de 1 a ${max} vídeos`];
  const seen = new Set();
  videos.forEach((v, i) => {
    const here = `${where}, vídeo ${i + 1}`;
    if (!v || typeof v !== "object") return errors.push(`${here}: precisa ser um objeto`);
    const known = ["url", "title", "creator", "channel", "language", "checked"];
    for (const k of Object.keys(v)) if (!known.includes(k)) errors.push(`${here}: "${k}" não existe`);
    const platform = videoPlatform(v.url);
    const yt = platform === "youtube";
    const ig = platform === "instagram";
    if (!yt && !ig) errors.push(`${here}: "url" precisa ser https://www.youtube.com/watch?v=<id> ou https://www.instagram.com/p/<id>/`);
    if (seen.has(v.url)) errors.push(`${here}: vídeo repetido`);
    seen.add(v.url);
    for (const field of ["title", "creator"]) if (typeof v[field] !== "string" || !v[field].trim() || v[field].length > 200) errors.push(`${here}: falta "${field}"`);
    if (yt && !YOUTUBE_CHANNEL.test(String(v.channel || ""))) errors.push(`${here}: "channel" precisa ser o link do canal no YouTube (https://www.youtube.com/@nome)`);
    if (ig && !INSTAGRAM_CHANNEL.test(String(v.channel || ""))) errors.push(`${here}: "channel" precisa ser o perfil no Instagram (https://www.instagram.com/nome/)`);
    if (v.language !== undefined && v.language !== "pt" && v.language !== "en") errors.push(`${here}: "language" é pt ou en`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v.checked || ""))) errors.push(`${here}: falta "checked" (a data em que o vídeo foi conferido, AAAA-MM-DD)`);
  });
  return errors;
}

// The curation's search term for the weekly video suggestions (operations/video-suggestions.md R7). Items only;
// the public catalog drops it (scripts/public-catalog.mjs).
export function validateVideoQuery(value, where) {
  if (value === undefined) return [];
  if (typeof value !== "string" || value !== value.trim() || /[\r\n]/.test(value) || value.length < 3 || value.length > 80) {
    return [`${where}: "videoQuery" é um texto de 3 a 80 caracteres, sem quebra de linha nem espaço nas pontas`];
  }
  return [];
}

// Filter fields, when the catalog knows more than can be deduced: extra uses and AIs, access (account, API
// key or paid program), whether it works offline and the free disk space it needs (GB, with the models).
export function validateFilters(item, where) {
  const errors = [];
  const fromSet = (field, values) => {
    const v = item[field];
    if (v === undefined) return;
    if (!Array.isArray(v) || !v.length || new Set(v).size !== v.length || !v.every((x) => values.includes(x))) errors.push(`${where}: "${field}" precisa ser uma lista sem repetição com: ${values.join(", ")}`);
  };
  fromSet("uses", USES);
  fromSet("targets", TARGETS);
  if (item.access !== undefined && !ACCESS_TYPES.includes(item.access)) errors.push(`${where}: "access" é um destes: ${ACCESS_TYPES.join(", ")}`);
  if (item.offline !== undefined && ![0, 1, true, false].includes(item.offline)) errors.push(`${where}: "offline" é 1 (funciona sem internet) ou 0 (precisa de internet)`);
  // The plan and the item page say it with the note, so the note must name the version the commands install.
  if (item.selfUpdate !== undefined) {
    const versions = installLines(item.i).filter((l) => !/\bskills@\S+\s+add\b/.test(l)).flatMap(words).filter((x) => /.@\d/.test(x) && npmPinned(x)).map((x) => x.slice(x.lastIndexOf("@") + 1));
    if (item.selfUpdate !== 1) errors.push(`${where}: "selfUpdate" só pode ser 1`);
    if (!versions.length || !versions.every((v) => [item.note, item.en?.note].every((x) => String(x || "").includes(v)))) errors.push(`${where}: com "selfUpdate", "note" e "en.note" dizem a versão que o comando instala (${versions.join(", ") || "nenhuma fixa"})`);
  }
  if (item.disk !== undefined && !(typeof item.disk === "number" && item.disk > 0 && item.disk <= 2000)) errors.push(`${where}: "disk" é o espaço livre que ele pede, em GB (de 0,1 a 2000)`);
  return errors;
}

// The author claim (author-claim R6): the shape is the core's; the messages are the build's.
const CLAIM_MESSAGES = {
  claim: '"claim" precisa ser { login, since } (e "reviewedAt" depois do merge de uma mudança do autor)',
  login: '"claim.login" precisa ser um usuário do GitHub',
  since: '"claim.since" precisa ser uma data AAAA-MM-DD',
  reviewedAt: '"claim.reviewedAt" precisa ser uma data AAAA-MM-DD, no mesmo dia de "since" ou depois',
};
export function validateClaim(item, where) {
  if (item.claim === undefined) return [];
  return claimProblems(item.claim).map((p) => `${where}: ${CLAIM_MESSAGES[p] || `"claim.${p.slice(4)}" não existe`}`);
}

const isMap = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);

/**
 * A connector's tool list (connector-tools.md R2, R3): the core's rules, plus the English description of every tool,
 * so the English screens never show the Portuguese one.
 */
function validateTools(item, where) {
  const errors = connectorToolsProblems(item, where);
  if (!errors.length && Array.isArray(item.tools)) item.tools.forEach((t, n) => t.descEn === undefined && errors.push(`${where}: "tools" ${n + 1} (${t.name}): falta "descEn"`));
  return errors;
}

/** The top-level lists and maps the checks read: without them the catalog is reported, never an exception. */
function validateShape(catalog, stats) {
  if (!isMap(catalog)) return ["o catálogo não é um objeto JSON"];
  const errors = [];
  for (const k of ["items", "packs"]) if (!Array.isArray(catalog[k])) errors.push(`falta a lista "${k}"`);
  for (const k of ["kinds", "categories", "environments", "prerequisites"]) if (!isMap(catalog[k])) errors.push(`falta o mapa "${k}"`);
  if (stats && !isMap(stats.repos)) errors.push('falta o mapa "repos" em data/stats.json');
  for (const [what, list] of [["item", catalog.items], ["pack", catalog.packs]]) {
    if (Array.isArray(list)) list.forEach((x, n) => isMap(x) || errors.push(`${what} ${n + 1}: não é um objeto`));
  }
  return errors;
}

// `covers` is what readCovers found in apps/web/public/covers (pack-cover R2); without it, no cover file is checked.
// `today` is the build's clock (reference-setups R4): a reference setup checked after it is refused. Without it, today.
export function validateCatalog({ catalog, stats, tamanho = publicSize, conteudo = publicHash, covers, today = new Date() }) {
  const shape = validateShape(catalog, stats);
  if (shape.length) return shape;
  const errors = [];
  const ids = new Set();
  const levels = catalog.en?.levels && typeof catalog.en.levels === "object" ? catalog.en.levels : null;
  // Each computer tool needs the explanation that shows in the app's "?" (in Portuguese and English)
  for (const n of Object.keys(catalog.prerequisites || {})) {
    if (!String(catalog.prerequisiteInfo?.[n] || "").trim()) errors.push(`pré-requisito ${n}: falta a explicação em prerequisiteInfo`);
    if (catalog.en?.prerequisites && !String(catalog.en?.prerequisiteInfo?.[n] || "").trim()) errors.push(`pré-requisito ${n}: falta a explicação em inglês em en.prerequisiteInfo`);
  }
  // Each level id has its Portuguese name in `levels`, which the Portuguese screens show (catalog-format R13).
  for (const k of Object.keys(levels || {})) if (!String(catalog.levels?.[k] || "").trim()) errors.push(`nível ${k}: falta o nome em português em levels`);
  for (const item of catalog.items) {
    const where = `item ${item.id || "(sem id)"}`;
    for (const field of REQUIRED) if (item[field] === undefined || item[field] === "") errors.push(`${where}: falta "${field}"`);
    // The level is one of the English names the catalog knows, so the English site never shows it untranslated.
    if (levels && item.lvl !== undefined && item.lvl !== "" && !Object.hasOwn(levels, item.lvl)) errors.push(`${where}: nível "${item.lvl}" não está em en.levels (${Object.keys(levels).join(", ")})`);
    if (item.id !== undefined) errors.push(...validateId(item.id, where));
    if (ids.has(item.id)) errors.push(`${where}: id repetido`);
    ids.add(item.id);
    if (!/^[\w.-]+\/[\w.-]+$/.test(item.repo || "")) errors.push(`${where}: repo inválido "${item.repo}"`);
    if (!catalog.kinds[item.kind]) errors.push(`${where}: tipo desconhecido "${item.kind}"`);
    for (const c of item.cats || []) if (!catalog.categories[c]) errors.push(`${where}: categoria desconhecida "${c}"`);
    for (const e of item.env || []) if (!catalog.environments[e]) errors.push(`${where}: ambiente desconhecido "${e}"`);
    for (const n of item.need || []) if (!catalog.prerequisites[n]) errors.push(`${where}: pré-requisito desconhecido "${n}"`);
    // "Mais detalhes" of My setup: powers (2 to 4 short sentences, in Portuguese and English) and a YouTube video
    const sentences = (l) => Array.isArray(l) && l.length >= 2 && l.length <= 4 && l.every((x) => typeof x === "string" && x.trim() && x.length <= 120);
    if (item.powers !== undefined && !sentences(item.powers)) errors.push(`${where}: "powers" precisa ter de 2 a 4 frases curtas`);
    if (item.en?.powers !== undefined && !sentences(item.en.powers)) errors.push(`${where}: "en.powers" precisa ter de 2 a 4 frases curtas`);
    if (item.evaluation !== undefined) errors.push(`${where}: "evaluation" não se escreve à mão: a nota vem de data/evaluations.json`);
    if (item.video !== undefined) errors.push(`${where}: "video" virou "videos" (lista com url, title, creator, channel e checked)`);
    errors.push(...validateVideos(item.videos, where), ...validateVideoQuery(item.videoQuery, where), ...validatePreview(item.preview, where, { tamanho, conteudo, id: item.id }));
    const check = INSTALL_TYPES[item.i?.t];
    if (!check) errors.push(`${where}: instalação de tipo desconhecido "${item.i?.t}"`);
    else if (!check(item.i)) errors.push(`${where}: instalação "${item.i.t}" incompleta`);
    else if (item.i.t === "one") errors.push(...validateOneLines(item, where));
    if (item.i && ruleKindProblem(item)) errors.push(`${where}: ${ruleKindProblem(item)}`);
    // The scan reads each file at one commit, so two items never share a rule file.
    if (item.i?.t === "rulefile" && catalog.items.some((m) => m !== item && m.repo === item.repo && m.i?.t === "rulefile" && m.i.file === item.i.file)) errors.push(`${where}: outra regra já usa ${item.i.file}`);
    errors.push(...validatePinning(item, where));
    // An entry without a star count (a repository never found) would publish the item with 0 stars.
    if (stats && !Number.isInteger(stats.repos[item.repo]?.stars)) errors.push(`${where}: sem estatísticas para ${item.repo} (repositório não encontrado?)`);
    errors.push(...validateAdvanced(item, where), ...validateFilters(item, where), ...validateTools(item, where), ...validateClaim(item, where));
  }
  // The item's Claude Code plugin, for the generated marketplace (site/install-with-ai.md R7): the core rule.
  errors.push(...pluginProblems(catalog.items, (m) => `item ${m.id || "(sem id)"}`));
  // The MCP server of the Cursor and VS Code links (site/install-with-ai.md R12): the core rule.
  errors.push(...mcpProblems(catalog.items, (m) => `item ${m.id || "(sem id)"}`));
  // Every connector is recognised by what it runs, whatever its name (core/catalog-format.md R23): the core rule.
  errors.push(...connectorItemProblems(catalog.items));
  // The items that do the same thing (manager/system-tips.md R18): the core rule.
  errors.push(...equivalentsProblems(catalog.items, (m) => `item ${m.id || "(sem id)"}`));
  // The skill folders of the .zip files (site/install-with-ai.md R14): the core rule.
  errors.push(...skillsProblems(catalog.items, (m) => `item ${m.id || "(sem id)"}`));
  for (const item of catalog.items) {
    for (const d of item.deps || []) if (!ids.has(d)) errors.push(`item ${item.id}: depende de "${d}", que não existe`);
    if (item.req?.from && !ids.has(item.req.from)) errors.push(`item ${item.id}: req.from "${item.req.from}" não existe`);
  }
  const packages = new Set();
  for (const p of catalog.packs) {
    errors.push(...validateId(p.id, `pack ${p.id}`));
    if (packages.has(p.id)) errors.push(`pack ${p.id}: id repetido`);
    packages.add(p.id);
    if (!p.name || !p.goal || !Array.isArray(p.mods) || !p.mods.length) errors.push(`pack ${p.id}: incompleto`);
    for (const id of p.mods || []) if (!ids.has(id)) errors.push(`pack ${p.id}: item "${id}" não existe`);
    if (catalog.themes && !catalog.themes[p.theme]) errors.push(`pack ${p.id}: tema desconhecido "${p.theme}"`);
    if (p.network !== undefined) errors.push(`pack ${p.id}: "network" vale só para itens`);
    if (p.evaluation !== undefined) errors.push(`pack ${p.id}: "evaluation" vale só para skills, e vem de data/evaluations.json`);
    if (p.videoQuery !== undefined) errors.push(`pack ${p.id}: "videoQuery" vale só para itens`);
    // The build writes it from the files (pack-cover R3); a hand-written one could point outside the site.
    if (p.cover !== undefined) errors.push(`pack ${p.id}: "cover" is not written in the catalog; it comes from the file in apps/web/public/covers`);
    errors.push(...validateVideos(p.videos, `pack ${p.id}`, MAX_PACK_VIDEOS), ...validatePreview(p.preview, `pack ${p.id}`, { tamanho, conteudo, id: p.id }));
    errors.push(...validateAdvanced(p, `pack ${p.id}`));
    // Reference setup (reference-setups R1 to R3): the source, curation's summary and what the catalog lacks.
    errors.push(...referenceProblems(p, `pack ${p.id}`, today));
  }
  errors.push(...referenceThemeProblems(catalog.themes, catalog.en?.themes));
  if (covers) errors.push(...coverProblems(covers, catalog));
  return errors;
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const read = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
  const errors = validateCatalog({ catalog: read("data/catalog.json"), stats: read("data/stats.json"), covers: readCovers() });
  if (existsSync(join(ROOT, "data/evaluations.json"))) errors.push(...evaluationProblems(read("data/evaluations.json"), read("data/catalog.json").items));
  if (errors.length) {
    console.error(`Catálogo com ${errors.length} problema(s):\n- ` + errors.join("\n- "));
    process.exit(1);
  }
  const c = read("data/catalog.json");
  console.log(`Catálogo ok: ${c.items.length} projetos e ${c.packs.length} packs.`);
  // A stale source does not stop the build (reference-setups R4): curation reads it again.
  const stale = staleSources(c.packs, new Date());
  if (stale.length) console.log(`Reference setups to check again (over 180 days): ${stale.map((s) => `${s.id} (${s.checked})`).join(", ")}`);
}
