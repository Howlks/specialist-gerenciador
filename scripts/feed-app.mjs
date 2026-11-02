// Feed lido pelo app para o computador (catalog/app.json, publicado no site em /app.json): versão e downloads do app, patrocínios ativos,
// afiliados, Pro e apoio. Só leva dados públicos, campo por campo: nunca o responsável,
// e-mail pessoal, CNPJ ou a chave Pix (o app só precisa saber se existe Pix).

const texto = (v) => (typeof v === "string" ? v : "");

// Mesma regra do site: precisa de nome e link, e sai do ar depois da data "ate".
export function patrociniosAtivos(lista, hoje) {
  return (Array.isArray(lista) ? lista : []).filter((p) => p && p.nome && p.url && (!p.ate || p.ate >= hoje));
}

export function montarFeedApp({ config, agora = new Date() }) {
  const hoje = agora.toISOString().slice(0, 10);
  const app = config.app || {};
  const downloads = app.downloads || {};
  const afiliados = config.afiliados || {};
  const pro = config.pro || {};
  const apoio = config.apoio || {};
  return {
    versao: 1,
    geradoEm: agora.toISOString(),
    app: {
      versao: texto(app.versao),
      downloads: { win: texto(downloads.win), mac: texto(downloads.mac), linux: texto(downloads.linux) },
    },
    patrocinios: patrociniosAtivos(config.patrocinios, hoje).map((p) => ({
      nome: String(p.nome),
      url: String(p.url),
      texto: texto(p.texto),
      ...(p.textoEn ? { textoEn: String(p.textoEn) } : {}),
      ate: p.ate ? String(p.ate) : null,
    })),
    afiliados: {
      aviso: texto(afiliados.aviso),
      avisoEn: texto(config.en?.avisoAfiliado),
      nuvem: { nome: texto(afiliados.nuvem?.nome), url: texto(afiliados.nuvem?.url) },
      amazonTag: texto(afiliados.amazonTag),
      lojaPecas: { nome: texto(afiliados.lojaPecas?.nome), url: texto(afiliados.lojaPecas?.url) },
    },
    pro: { nome: texto(pro.nome), proUrl: texto(pro.proUrl), proPreco: texto(pro.proPreco) },
    apoio: { githubSponsors: texto(apoio.githubSponsors), temPix: !!(apoio.pix && apoio.pix.chave) },
    anuncieEmail: texto(config.anuncieEmail),
    cursos: !!(config.cursos && config.cursos.mostrar === true),
  };
}
