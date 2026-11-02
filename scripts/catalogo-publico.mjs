// Junta o catálogo curado com as estatísticas do GitHub e gera o arquivo público.
// Usado pelo build do site e pelo CLI do Specialist Agent.
import { readFileSync } from "node:fs";

export function lerJSON(caminho) {
  return JSON.parse(readFileSync(caminho, "utf8"));
}

export function montarCatalogoPublico({ catalogo, estatisticas, config }) {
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
    temas: catalogo.temas || {},
    en: catalogo.en || {},
    itens,
    pacotes: catalogo.pacotes,
  };
}
