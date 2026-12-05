// Feed read by the local agent (catalog/app.json, published on the site at /app.json): the agent version and package,
// affiliates and support. It carries only public data, field by field: never the person in charge,
// e-mail, CNPJ or the Pix key (the app only needs to know whether Pix exists). No ads and no paid sponsorship.

const text = (v) => (typeof v === "string" ? v : "");

// Agent package: only from the Releases of this repository, with the sha256 that the agent and the installers check.
// Accepted: Howlks/specialist-gerenciador and, during the owner transition (see docs/PUBLISHING.md), the old name
// HerbertJulio/specialist-agent, which redirects here. Never Howlks/specialist-agent: it is another repository.
// Same rule as isPackageUrl in apps/manager/src/agent/agent-package.ts.
function agentPackage(agent) {
  const url = text(agent && agent.url);
  const sha256 = text(agent && agent.sha256).toLowerCase();
  const ok = /^https:\/\/github\.com\/(?:Howlks\/specialist-gerenciador|HerbertJulio\/specialist-agent)\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/.test(url) && /^[0-9a-f]{64}$/.test(sha256);
  return ok ? { url, sha256 } : { url: "", sha256: "" };
}

export function buildAppFeed({ config, agora = new Date() }) {
  const app = config.app || {};
  const affiliates = config.afiliados || {};
  const support = config.apoio || {};
  return {
    versao: 1,
    geradoEm: agora.toISOString(),
    app: {
      versao: text(app.versao),
      agente: agentPackage(app.agente),
      // The window's video thumbnails (i.ytimg.com): an outside request, so only on when the owner turns it on.
      ...(app.videoThumbnails === true ? { videoThumbnails: true } : {}),
    },
    afiliados: {
      aviso: text(affiliates.aviso),
      avisoEn: text(config.en?.avisoAfiliado),
      nuvem: { nome: text(affiliates.nuvem?.nome), url: text(affiliates.nuvem?.url) },
      amazonTag: text(affiliates.amazonTag),
      lojaPecas: { nome: text(affiliates.lojaPecas?.nome), url: text(affiliates.lojaPecas?.url) },
    },
    apoio: { githubSponsors: text(support.githubSponsors), temPix: !!(support.pix && support.pix.chave) },
    cursos: !!(config.cursos && config.cursos.mostrar === true),
  };
}

/**
 * The product repository counts the window shows (manager/community.md R11), from catalog/repo.json: added to the feed
 * after the data build reads them. A repo that is not owner/name leaves github out; a count that is not a whole number
 * of 0 or more goes as null (unknown).
 */
export function githubOf(repo) {
  const name = text(repo && repo.repo);
  if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9._-]{1,100}$/.test(name)) return {};
  const count = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  return { github: { repo: name, stars: count(repo.stars), forks: count(repo.forks) } };
}
