// O que o site usa do data/config.json. Só estes campos chegam ao navegador:
// nada do responsável (nome, e-mail, CNPJ), nada das chaves dos cursos.
import { normalizarRepo } from '@/features/comunidade/enviar'
import type { Downloads } from '@/features/app-ponte/links'

interface Link {
  nome: string
  url: string
}

export interface Patrocinio {
  nome: string
  url: string
  texto: string
  textoEn: string
  ate: string
}

export interface ConfigPublica {
  marca: { nome: string; slogan: string; sloganEn: string; url: string; prefixoCodigo: string }
  apoio: { githubSponsors: string; pix: { chave: string; nome: string; cidade: string }; outros: Link[] }
  afiliados: { aviso: string; avisoEn: string; nuvem: Link; amazonTag: string; lojaPecas: Link }
  patrocinios: Patrocinio[]
  anuncieEmail: string
  pro: { nome: string; proUrl: string; proPreco: string }
  comunidade: { repositorio: string }
  analytics: { nome: string; token: string }
  app: { downloads: Downloads; porta: number }
  conta: { googleClientIdWeb: string }
  /** Versão 3 ou mais nova do CLI no npm; vazio quando ainda não está publicada. */
  npm: { versao: string }
}

type Bruto = Record<string, unknown>
const obj = (x: unknown): Bruto => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Bruto) : {})
const txt = (x: unknown) => (typeof x === 'string' ? x.trim() : '')
const https = (x: unknown) => (/^https:\/\/\S+$/.test(txt(x)) ? txt(x) : '')
const link = (x: unknown): Link => ({ nome: txt(obj(x).nome), url: https(obj(x).url) })
/** Página do app na Microsoft Store a partir do ID do produto (12 letras e números). */
const urlLoja = (id: unknown) => (/^[0-9A-Z]{12}$/.test(txt(id).toUpperCase()) ? `https://apps.microsoft.com/detail/${txt(id).toUpperCase()}` : '')

export function montarConfigPublica(config: unknown, npm: unknown = {}): ConfigPublica {
  const c = obj(config)
  const marca = obj(c.marca)
  const apoio = obj(c.apoio)
  const pix = obj(apoio.pix)
  const afil = obj(c.afiliados)
  const pro = obj(c.pro)
  const app = obj(c.app)
  const dl = obj(app.downloads)
  return {
    marca: { nome: txt(marca.nome) || 'Specialist Agent', slogan: txt(marca.slogan), sloganEn: txt(obj(c.en).slogan), url: txt(marca.url).replace(/\/$/, ''), prefixoCodigo: txt(marca.prefixoCodigo) || 'SA' },
    apoio: {
      githubSponsors: txt(apoio.githubSponsors),
      pix: { chave: txt(pix.chave), nome: txt(pix.nome), cidade: txt(pix.cidade) },
      outros: (Array.isArray(apoio.outros) ? apoio.outros : []).map(link).filter((o) => o.url),
    },
    afiliados: { aviso: txt(afil.aviso), avisoEn: txt(obj(c.en).avisoAfiliado), nuvem: link(afil.nuvem), amazonTag: txt(afil.amazonTag), lojaPecas: link(afil.lojaPecas) },
    patrocinios: (Array.isArray(c.patrocinios) ? c.patrocinios : []).map((p) => {
      const o = obj(p)
      return { nome: txt(o.nome), url: https(o.url), texto: txt(o.texto), textoEn: txt(o.textoEn), ate: txt(o.ate) }
    }).filter((p) => p.nome && p.url),
    anuncieEmail: txt(c.anuncieEmail),
    pro: { nome: txt(pro.nome), proUrl: https(pro.proUrl), proPreco: txt(pro.proPreco) },
    comunidade: { repositorio: normalizarRepo(obj(c.comunidade).repositorio) },
    analytics: { nome: txt(c.analytics), token: txt(c.analyticsToken) },
    app: { downloads: { win: https(dl.win), mac: https(dl.mac), macIntel: https(dl.macIntel), linux: https(dl.linux), loja: urlLoja(obj(app.loja).windows) }, porta: Number(app.porta) || 47821 },
    conta: { googleClientIdWeb: txt(obj(c.conta).googleClientIdWeb) },
    npm: { versao: /^\d+\./.test(txt(obj(npm).versao)) ? txt(obj(npm).versao) : '' },
  }
}

/** Patrocínios no ar hoje: com nome e link, e antes da data "ate". */
export const patrociniosAtivos = (lista: readonly Patrocinio[], hoje = new Date().toISOString().slice(0, 10)) =>
  lista.filter((p) => !p.ate || p.ate >= hoje)

export const temApoio = (c: ConfigPublica) => !!(c.apoio.githubSponsors || c.apoio.pix.chave || c.apoio.outros.length)
