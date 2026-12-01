// O que o site usa do data/config.json. Só estes campos chegam ao navegador:
// nada do responsável (nome, e-mail, CNPJ), nada das chaves dos cursos.
import { normalizarRepo } from '@/features/comunidade/enviar'

interface Link {
  nome: string
  url: string
}

/** Comentários do giscus em cada pacote: guardados nas Discussions do GitHub. Vazio não mostra nada. */
interface Giscus {
  repo: string
  repoId: string
  categoria: string
  categoriaId: string
}

export interface ConfigPublica {
  marca: { nome: string; slogan: string; sloganEn: string; url: string; prefixoCodigo: string }
  apoio: { githubSponsors: string; pix: { chave: string; nome: string; cidade: string }; outros: Link[] }
  afiliados: { aviso: string; avisoEn: string; nuvem: Link; amazonTag: string; lojaPecas: Link }
  comunidade: { repositorio: string; giscus: Giscus }
  analytics: { nome: string; token: string }
  /** O agente local: versão e o pacote da Release (vazio antes da primeira versão publicada). */
  app: { versao: string; agente: { url: string; sha256: string }; porta: number }
  conta: { googleClientIdWeb: string }
  /** Versão 3 ou mais nova do CLI no npm; vazio quando ainda não está publicada. */
  npm: { versao: string }
}

type Bruto = Record<string, unknown>
const obj = (x: unknown): Bruto => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Bruto) : {})
const txt = (x: unknown) => (typeof x === 'string' ? x.trim() : '')
const https = (x: unknown) => (/^https:\/\/\S+$/.test(txt(x)) ? txt(x) : '')
const link = (x: unknown): Link => ({ nome: txt(obj(x).nome), url: https(obj(x).url) })
/** Agent package with its sha256, only from this repository's Releases: Howlks/specialist-gerenciador or the old name HerbertJulio/specialist-agent (owner transition), never Howlks/specialist-agent (another repository). Same rule as urlDoPacote in apps/gerenciador/src/agente/pacote.ts. */
function pacoteAgente(x: unknown) {
  const url = txt(obj(x).url)
  const sha256 = txt(obj(x).sha256).toLowerCase()
  const ok = /^https:\/\/github\.com\/(?:Howlks\/specialist-gerenciador|HerbertJulio\/specialist-agent)\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/.test(url) && /^[0-9a-f]{64}$/.test(sha256)
  return ok ? { url, sha256 } : { url: '', sha256: '' }
}

export function montarConfigPublica(config: unknown, npm: unknown = {}): ConfigPublica {
  const c = obj(config)
  const marca = obj(c.marca)
  const apoio = obj(c.apoio)
  const pix = obj(apoio.pix)
  const afil = obj(c.afiliados)
  const app = obj(c.app)
  return {
    marca: { nome: txt(marca.nome) || 'Specialist Agent', slogan: txt(marca.slogan), sloganEn: txt(obj(c.en).slogan), url: txt(marca.url).replace(/\/$/, ''), prefixoCodigo: txt(marca.prefixoCodigo) || 'SA' },
    apoio: {
      githubSponsors: txt(apoio.githubSponsors),
      pix: { chave: txt(pix.chave), nome: txt(pix.nome), cidade: txt(pix.cidade) },
      outros: (Array.isArray(apoio.outros) ? apoio.outros : []).map(link).filter((o) => o.url),
    },
    afiliados: { aviso: txt(afil.aviso), avisoEn: txt(obj(c.en).avisoAfiliado), nuvem: link(afil.nuvem), amazonTag: txt(afil.amazonTag), lojaPecas: link(afil.lojaPecas) },
    comunidade: { repositorio: normalizarRepo(obj(c.comunidade).repositorio), giscus: giscus(obj(c.comunidade).giscus) },
    analytics: { nome: txt(c.analytics), token: txt(c.analyticsToken) },
    app: { versao: /^\d+\.\d+\.\d+$/.test(txt(app.versao)) ? txt(app.versao) : '', agente: pacoteAgente(app.agente), porta: Number(app.porta) || 47821 },
    conta: { googleClientIdWeb: txt(obj(c.conta).googleClientIdWeb) },
    npm: { versao: /^\d+\./.test(txt(obj(npm).versao)) ? txt(obj(npm).versao) : '' },
  }
}

/** giscus: repositório "dono/repo" e os ids do repositório e da categoria (o giscus.app mostra os ids). */
function giscus(x: unknown): Giscus {
  const g = obj(x)
  const id = (v: unknown) => (/^[\w=-]{4,}$/.test(txt(v)) ? txt(v) : '')
  return { repo: /^[\w.-]+\/[\w.-]+$/.test(txt(g.repo)) ? txt(g.repo) : '', repoId: id(g.repoId), categoria: txt(g.categoria), categoriaId: id(g.categoriaId) }
}

/** Os comentários só aparecem com os quatro campos do giscus preenchidos (depois de ligar as Discussions). */
export const giscusLigado = (c: Pick<ConfigPublica, 'comunidade'>) => {
  const g = c.comunidade.giscus
  return !!(g.repo && g.repoId && g.categoria && g.categoriaId)
}

export const temApoio = (c: ConfigPublica) => !!(c.apoio.githubSponsors || c.apoio.pix.chave || c.apoio.outros.length)
