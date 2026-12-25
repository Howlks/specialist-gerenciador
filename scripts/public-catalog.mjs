// Joins the curated catalog with the GitHub stats and builds the public file.
// Used by the site build and by the Specialist Agent CLI.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { addedDay } from "./added.mjs";
import { coverNames, coverOf } from "./covers.mjs";
import { evaluationField } from "./evaluations.mjs";
import { buildSecurity, itemProvenance, ruleContent, sealContent, shouldScan } from "./security-rules.mjs";
import { itemTok } from "../packages/core/src/node/catalog-tokens.ts";
import { listedToolsTokens } from "../packages/core/src/node/connector-tools.ts";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const readIfExists = (name, defaultValue) => (existsSync(join(DATA, name)) ? JSON.parse(readFileSync(join(DATA, name), "utf8")) : defaultValue);


// Security seal: build checks + code scan (data/security.json) + curation review.
function sealOf(item, s, { security, review, stats, limite, shared }) {
  const raw = security.repos?.[item.repo] || null;
  // Every item, of any kind, takes its repository's record: the released commit's code findings, or the newest
  // reading's while none is released, with today's package findings (catalog-security R13, R20).
  // A rule answers only for the text it installs (core/rules-in-catalog.md R6): its commit is its own, not the released one.
  const conteudo = !shouldScan(item) ? null : item.i?.t === "rulefile" ? ruleContent(item, raw) : sealContent(raw);
  const seal = buildSecurity({ item, stats: s, conteudo, revisao: review[item.id] || null, hoje: Date.parse(stats.updatedAt) || Date.now(), starThreshold: limite, packages: itemProvenance(item, raw, shared) });
  seal.checkedAt = seal.checkedAt || stats.updatedAt || null;
  seal.findings = seal.findings.map(({ trecho, linha, ...a }) => a);
  return seal;
}

// An item that the security analysis marks as risk becomes advanced use: in the manager and in the terminal it only installs
// with the advanced use warning accepted; on the site the warning shows but no button is blocked (site/security-and-seals.md R11).
// It leaves the regular packs; a pack whose items are all at risk becomes advanced use itself. The curation review overrides the bot.
const RISK_WARNING = "A análise de segurança marcou este projeto como risco. Leia os pontos encontrados na seção Segurança antes de instalar.";
const RISK_WARNING_EN = "The security analysis flagged this project as a risk. Read the findings in the Security section before installing.";
const PACK_RISK_WARNING = "A análise de segurança marcou como risco todos os projetos deste pack. Leia os pontos encontrados na seção Segurança de cada um antes de instalar.";
const PACK_RISK_WARNING_EN = "The security analysis flagged every project in this pack as a risk. Read the findings in the Security section of each one before installing.";
export const effectiveLevel = (security) => (security && ((security.reviewed && security.reviewed.level) || security.level)) || "ok";
function gateRisk(item) {
  if (effectiveLevel(item.security) !== "risk" || item.advanced) return item;
  return { ...item, advanced: 1, risk: RISK_WARNING, en: { ...(item.en || {}), risk: RISK_WARNING_EN } };
}

// `covers` is what readCovers found in apps/web/public/covers; without it, no pack gets a cover (pack-cover R3).
// `evaluations` is data/evaluations.json, already checked (core/eval-score.md R5); without it, no item has a score.
// `added` is data/added.json; an id it does not have yet takes `today` (catalog-added-date R6).
export function buildPublicCatalog({ catalog, stats, config, security = readIfExists("security.json", { repos: {} }), review = readIfExists("security-review.json", {}), covers, evaluations, added = readIfExists("added.json", {}), today = new Date().toISOString().slice(0, 10) }) {
  const limite = config.curation?.starThreshold ?? 500;
  const perRepo = new Map();
  for (const m of catalog.items) perRepo.set(m.repo, (perRepo.get(m.repo) || 0) + 1);
  // `tok` comes only from the scan of the item's repository (catalog-security R28) and `trending` only from the weekly
  // stats run (catalog-format R22); one written by hand is dropped. `toolsTok` comes only from the listed tools
  // (connector-tools R4); the list itself passes through as it is. `videoQuery` and `unpinned` are
  // curation only (catalog-format R4).
  const items = catalog.items.map(({ tok: _handWritten, trending: _handTrending, toolsTok: _handTools, videoQuery: _curationOnly, unpinned: _buildOnly, added: _handAdded, evaluation: _handEvaluation, ...item }) => {
    const evaluation = evaluationField(evaluations, item.id);
    const s = stats.repos[item.repo] || {};
    const tok = shouldScan(item) ? itemTok(item, security.repos?.[item.repo]?.tokens) : undefined;
    return gateRisk({
      ...item,
      ...(tok !== undefined ? { tok } : {}),
      ...(Array.isArray(item.tools) && item.tools.length ? { toolsTok: listedToolsTokens(item.tools) } : {}),
      ...(Number.isInteger(s.weekGain) ? { trending: s.weekGain } : {}),
      ...(evaluation ? { evaluation } : {}),
      added: addedDay(added, "items", item.id, today),
      os: { win: 1, mac: 1, linux: 1, ...(item.os || {}) },
      deps: item.deps || [],
      need: item.need || [],
      gh: {
        stars: s.stars ?? 0,
        contributors: s.contributors ?? 0,
        funding: !!s.funding,
        license: s.license ?? null,
        push: s.push ?? null,
        created: s.created ?? null,
        archived: !!s.archived,
        language: s.language ?? null,
        size: s.size ?? null,
      },
      security: sealOf(item, s, { security, review, stats, limite, shared: perRepo.get(item.repo) > 1 }),
    });
  });
  const atRisk = new Set(items.filter((m) => effectiveLevel(m.security) === "risk").map((m) => m.id));
  const noRisk = (p) => {
    if (p.advanced) return p;
    const mods = p.mods.filter((id) => !atRisk.has(id));
    if (mods.length === p.mods.length) return p;
    // Emptying the list would leave a pack with nothing to install: it keeps its items and its id, as advanced use.
    if (!mods.length) return { ...p, advanced: 1, risk: PACK_RISK_WARNING, en: { ...(p.en || {}), risk: PACK_RISK_WARNING_EN } };
    return { ...p, mods };
  };
  // The cover is chosen here, from the files and with no network: the pack's own, otherwise its theme's, otherwise
  // none. One written by hand is dropped, like `tok` and `trending`; so is a hand-written `added`.
  const names = coverNames(covers);
  const withCover = ({ cover: _handWritten, added: _handAdded, ...p }) => {
    const cover = coverOf(p, names);
    return { ...p, ...(cover ? { cover } : {}), added: addedDay(added, "packs", p.id, today) };
  };
  return {
    name: config.brand.name,
    site: config.brand.url || null,
    version: catalog.version,
    updatedAt: stats.updatedAt,
    starThreshold: config.curation?.starThreshold ?? 500,
    categories: catalog.categories,
    kinds: catalog.kinds,
    environments: catalog.environments,
    prerequisites: catalog.prerequisites,
    prerequisiteInfo: catalog.prerequisiteInfo || {},
    themes: catalog.themes || {},
    levels: catalog.levels || {},
    en: catalog.en || {},
    items,
    packs: catalog.packs.map((p) => withCover(noRisk(p))),
  };
}
