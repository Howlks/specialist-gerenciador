// Feed lido pelo agente local (catalog/app.json, publicado no site em /app.json): a versão e o pacote do agente, patrocínios ativos,
// afiliados, Pro e apoio. Só leva dados públicos, campo por campo: nunca o responsável,
// e-mail pessoal, CNPJ ou a chave Pix (o app só precisa saber se existe Pix).

const texto = (v) => (typeof v === "string" ? v : "");

// Pacote do agente: só das Releases deste repositório, com o sha256 que o agente e os instaladores conferem.
// Na transição de dono (veja docs/PUBLICAR.md), vale o endereço novo (Howlks) e o antigo (HerbertJulio).
export function pacoteAgente(agente) {
  const url = texto(agente && agente.url);
  const sha256 = texto(agente && agente.sha256).toLowerCase();
  const ok = /^https:\/\/github\.com\/(?:Howlks|HerbertJulio)\/specialist-agent\/releases\/download\/[^/]+\/[^/]+\.tgz$/.test(url) && /^[0-9a-f]{64}$/.test(sha256);
  return ok ? { url, sha256 } : { url: "", sha256: "" };
}

// Mesma regra do site: precisa de nome e link, e sai do ar depois da data "ate".
export function patrociniosAtivos(lista, hoje) {
  return (Array.isArray(lista) ? lista : []).filter((p) => p && p.nome && p.url && (!p.ate || p.ate >= hoje));
}

export function montarFeedApp({ config, agora = new Date() }) {
  const hoje = agora.toISOString().slice(0, 10);
  const app = config.app || {};
  const afiliados = config.afiliados || {};
  const pro = config.pro || {};
  const apoio = config.apoio || {};
  return {
    versao: 1,
    geradoEm: agora.toISOString(),
    app: {
      versao: texto(app.versao),
      agente: pacoteAgente(app.agente),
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
