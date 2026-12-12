// Joins the curated catalog with the GitHub stats and builds the public file.
// Used by the site build and by the Specialist Agent CLI.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { addedDay } from "./added.mjs";
import { coverNames, coverOf } from "./covers.mjs";
import { buildSecurity, sealContent, shouldScan } from "./security-rules.mjs";
import { itemTok } from "../packages/core/src/node/catalog-tokens.ts";
import { listedToolsTokens } from "../packages/core/src/node/connector-tools.ts";

const DATA = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const readIfExists = (name, defaultValue) => (existsSync(join(DATA, name)) ? JSON.parse(readFileSync(join(DATA, name), "utf8")) : defaultValue);


// Security seal: build checks + code scan (data/seguranca.json) + curation review.
function sealOf(item, s, { seguranca, revisao, estatisticas, limite }) {
  const raw = seguranca.conteudo?.[item.repo] || null;
  // Every item, of any kind, takes its repository's record: the released commit's code findings, or the newest
  // reading's while none is released, with today's package findings (catalog-security R13, R20).
  const conteudo = shouldScan(item) ? sealContent(raw) : null;
  const seg = buildSecurity({ item, stats: s, conteudo, revisao: revisao[item.id] || null, hoje: Date.parse(estatisticas.atualizadoEm) || Date.now(), limiteEstrelas: limite });
  seg.verificadoEm = seg.verificadoEm || estatisticas.atualizadoEm || null;
  seg.achados = seg.achados.map(({ trecho, linha, ...a }) => a);
  return seg;
}

// An item that the security analysis marks as risk becomes advanced use: in the manager and in the terminal it only installs
// with the advanced use warning accepted; on the site the warning shows but no button is blocked (site/security-and-seals.md R11).
// It leaves the regular packs; a pack whose items are all at risk becomes advanced use itself. The curation review overrides the bot.
const RISK_WARNING = "A análise de segurança marcou este projeto como risco. Leia os pontos encontrados na seção Segurança antes de instalar.";
const RISK_WARNING_EN = "The security analysis flagged this project as a risk. Read the findings in the Security section before installing.";
const PACK_RISK_WARNING = "A análise de segurança marcou como risco todos os projetos deste pack. Leia os pontos encontrados na seção Segurança de cada um antes de instalar.";
const PACK_RISK_WARNING_EN = "The security analysis flagged every project in this pack as a risk. Read the findings in the Security section of each one before installing.";
export const effectiveLevel = (seg) => (seg && ((seg.revisado && seg.revisado.nivel) || seg.nivel)) || "ok";
function gateRisk(item) {
  if (effectiveLevel(item.seg) !== "risco" || item.avancado) return item;
  return { ...item, avancado: 1, risco: RISK_WARNING, en: { ...(item.en || {}), risco: RISK_WARNING_EN } };
}

// `covers` is what readCovers found in apps/web/public/covers; without it, no pack gets a cover (pack-cover R3).
// `added` is data/added.json; an id it does not have yet takes `today` (catalog-added-date R6).
export function buildPublicCatalog({ catalogo, estatisticas, config, seguranca = readIfExists("seguranca.json", { conteudo: {} }), revisao = readIfExists("seguranca-revisao.json", {}), covers, added = readIfExists("added.json", {}), today = new Date().toISOString().slice(0, 10) }) {
  const limite = config.curadoria?.limiteEstrelas ?? 500;
  // `tok` comes only from the scan of the item's repository (catalog-security R28) and `trending` only from the weekly
  // stats run (catalog-format R22); one written by hand is dropped. `toolsTok` comes only from the listed tools
  // (connector-tools R4); the list itself passes through as it is. `videoQuery` is curation only (catalog-format R4).
  const itens = catalogo.itens.map(({ tok: _handWritten, trending: _handTrending, toolsTok: _handTools, videoQuery: _curationOnly, added: _handAdded, ...item }) => {
    const s = estatisticas.repos[item.repo] || {};
    const tok = shouldScan(item) ? itemTok(item, seguranca.conteudo?.[item.repo]?.tokens) : undefined;
    return gateRisk({
      ...item,
      ...(tok !== undefined ? { tok } : {}),
      ...(Array.isArray(item.tools) && item.tools.length ? { toolsTok: listedToolsTokens(item.tools) } : {}),
      ...(Number.isInteger(s.weekGain) ? { trending: s.weekGain } : {}),
      added: addedDay(added, "items", item.id, today),
      os: { win: 1, mac: 1, linux: 1, ...(item.os || {}) },
      deps: item.deps || [],
      need: item.need || [],
      gh: {
        estrelas: s.estrelas ?? 0,
        contribuidores: s.contribuidores ?? 0,
        apoio: !!s.apoio,
        licenca: s.licenca ?? null,
        push: s.push ?? null,
        criado: s.criado ?? null,
        arquivado: !!s.arquivado,
        linguagem: s.linguagem ?? null,
        tamanho: s.tamanho ?? null,
      },
      seg: sealOf(item, s, { seguranca, revisao, estatisticas, limite }),
    });
  });
  const atRisk = new Set(itens.filter((m) => effectiveLevel(m.seg) === "risco").map((m) => m.id));
  const noRisk = (p) => {
    if (p.avancado) return p;
    const mods = p.mods.filter((id) => !atRisk.has(id));
    if (mods.length === p.mods.length) return p;
    // Emptying the list would leave a pack with nothing to install: it keeps its items and its id, as advanced use.
    if (!mods.length) return { ...p, avancado: 1, risco: PACK_RISK_WARNING, en: { ...(p.en || {}), risco: PACK_RISK_WARNING_EN } };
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
    nome: config.marca.nome,
    site: config.marca.url || null,
    versao: catalogo.versao,
    atualizadoEm: estatisticas.atualizadoEm,
    limiteEstrelas: config.curadoria?.limiteEstrelas ?? 500,
    categorias: catalogo.categorias,
    tipos: catalogo.tipos,
    ambientes: catalogo.ambientes,
    prerequisitos: catalogo.prerequisitos,
    prerequisitosInfo: catalogo.prerequisitosInfo || {},
    temas: catalogo.temas || {},
    en: catalogo.en || {},
    itens,
    pacotes: catalogo.pacotes.map((p) => withCover(noRisk(p))),
  };
}
