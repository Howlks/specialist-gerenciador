// Joins the curated catalog with the GitHub stats and builds the public file.
// Used by the site build and by the Specialist Agent CLI.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { montarSeg, deveVarrer } from "./seguranca-regras.mjs";

const DADOS = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const lerSeExiste = (nome, padrao) => (existsSync(join(DADOS, nome)) ? JSON.parse(readFileSync(join(DADOS, nome), "utf8")) : padrao);


// Security seal: build checks + code scan (data/seguranca.json) + curation review.
function seloDe(item, s, { seguranca, revisao, estatisticas, limite }) {
  const bruto = seguranca.conteudo?.[item.repo] || null;
  const conteudo = deveVarrer(item) ? bruto : null;
  // Programs and libraries do not have their code read, but the package the install command runs (npx, uvx) is checked.
  const dePacotes = !conteudo && bruto && Array.isArray(bruto.achados) ? bruto.achados.filter((a) => a.pacote) : [];
  const seg = montarSeg({ item, stats: s, conteudo, dePacotes, revisao: revisao[item.id] || null, hoje: Date.parse(estatisticas.atualizadoEm) || Date.now(), limiteEstrelas: limite });
  seg.verificadoEm = seg.verificadoEm || estatisticas.atualizadoEm || null;
  seg.achados = seg.achados.map(({ trecho, linha, ...a }) => a);
  return seg;
}

// An item that the security analysis marks as risk only installs with the advanced use warning accepted, on the site, in the manager
// and in the terminal, and it leaves the regular packs. The curation review overrides the bot.
const AVISO_RISCO = "A análise de segurança marcou este projeto como risco. Leia os pontos encontrados na seção Segurança antes de instalar.";
const AVISO_RISCO_EN = "The security analysis flagged this project as a risk. Read the findings in the Security section before installing.";
export const nivelEfetivo = (seg) => (seg && ((seg.revisado && seg.revisado.nivel) || seg.nivel)) || "ok";
function travarRisco(item) {
  if (nivelEfetivo(item.seg) !== "risco" || item.avancado) return item;
  return { ...item, avancado: 1, risco: AVISO_RISCO, en: { ...(item.en || {}), risco: AVISO_RISCO_EN } };
}

export function montarCatalogoPublico({ catalogo, estatisticas, config, seguranca = lerSeExiste("seguranca.json", { conteudo: {} }), revisao = lerSeExiste("seguranca-revisao.json", {}) }) {
  const limite = config.curadoria?.limiteEstrelas ?? 500;
  const itens = catalogo.itens.map((item) => {
    const s = estatisticas.repos[item.repo] || {};
    return travarRisco({
      ...item,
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
      seg: seloDe(item, s, { seguranca, revisao, estatisticas, limite }),
    });
  });
  const emRisco = new Set(itens.filter((m) => nivelEfetivo(m.seg) === "risco").map((m) => m.id));
  const semRisco = (p) => {
    if (p.avancado) return p;
    const mods = p.mods.filter((id) => !emRisco.has(id));
    return mods.length && mods.length < p.mods.length ? { ...p, mods } : p;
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
    pacotes: catalogo.pacotes.map(semRisco),
  };
}
