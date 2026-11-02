// Junta o catálogo curado com as estatísticas do GitHub e gera o arquivo público.
// Usado pelo build do site e pelo CLI do Specialist Agent.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { montarSeg, deveVarrer } from "./seguranca-regras.mjs";

const DADOS = join(dirname(fileURLToPath(import.meta.url)), "..", "data");
const lerSeExiste = (nome, padrao) => (existsSync(join(DADOS, nome)) ? JSON.parse(readFileSync(join(DADOS, nome), "utf8")) : padrao);

export function lerJSON(caminho) {
  return JSON.parse(readFileSync(caminho, "utf8"));
}

// Selo de segurança: checagens do build + varredura do código (data/seguranca.json) + revisão da curadoria.
function seloDe(item, s, { seguranca, revisao, estatisticas, limite }) {
  const conteudo = deveVarrer(item) ? seguranca.conteudo?.[item.repo] || null : null;
  const seg = montarSeg({ item, stats: s, conteudo, revisao: revisao[item.id] || null, hoje: Date.parse(estatisticas.atualizadoEm) || Date.now(), limiteEstrelas: limite });
  seg.verificadoEm = seg.verificadoEm || estatisticas.atualizadoEm || null;
  seg.achados = seg.achados.map(({ trecho, linha, ...a }) => a);
  return seg;
}

export function montarCatalogoPublico({ catalogo, estatisticas, config, seguranca = lerSeExiste("seguranca.json", { conteudo: {} }), revisao = lerSeExiste("seguranca-revisao.json", {}) }) {
  const limite = config.curadoria?.limiteEstrelas ?? 500;
  const itens = catalogo.itens.map((item) => {
    const s = estatisticas.repos[item.repo] || {};
    return {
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
      },
      seg: seloDe(item, s, { seguranca, revisao, estatisticas, limite }),
    };
  });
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
    pacotes: catalogo.pacotes,
  };
}
