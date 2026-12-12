// What the site uses from data/config.json. Only these fields reach the browser:
// nothing about the responsible party (name, e-mail, CNPJ), none of the course keys.
import { readContributors, type Contributor } from '@/features/community/hub'
import { normalizeRepo } from '@/features/community/submit'
import { readDiscussionSlugs, type DiscussionSlugs } from '@specialist-agent/core/discussions'

interface Link {
  nome: string
  url: string
}

/** giscus comments on each package: stored in GitHub Discussions. Empty shows nothing. */
interface Giscus {
  repo: string
  repoId: string
  categoria: string
  categoriaId: string
}

export interface PublicConfig {
  marca: { nome: string; slogan: string; sloganEn: string; url: string }
  apoio: { githubSponsors: string; pix: { chave: string; nome: string; cidade: string }; outros: Link[] }
  afiliados: { aviso: string; avisoEn: string; nuvem: Link; amazonTag: string; lojaPecas: Link }
  /** discord: the server invite, only https://discord.gg/<code> or https://discord.com/invite/<code>; empty hides it. */
  comunidade: { repositorio: string; giscus: Giscus; discord: string }
  analytics: { nome: string; token: string }
  /**
   * The local agent: version and the Release package (empty before the first published version). marketplaceOpen: only
   * `true` turns on the marketplace row of "Instalar na sua IA" (site/install-with-ai.md R11).
   */
  app: { versao: string; agente: { url: string; sha256: string }; porta: number; marketplaceOpen: boolean }
  /**
   * googlePickerAppId: the Google Cloud project number for the Picker; googlePickerKey: the browser key, only from the
   * build variable SA_GOOGLE_PICKER_KEY (never from the repository). Either one empty hides the Drive share (site/drive-share.md R1).
   */
  conta: { googleClientIdWeb: string; googlePickerAppId: string; googlePickerKey: string }
  /** Version 3 or newer of the CLI on npm; empty while it is not published yet. */
  npm: { versao: string }
  /** The product repository on GitHub and its stars and forks at build time (null when the data step had no internet). */
  github: GitHubRepo
  /** The community page's contributors from the build (null when the data step had no internet or the list is empty). */
  contributors: Contributor[] | null
  /** The Discussions category slugs read by the build; the new English slugs when it had no token (community-hub.md R6). */
  discussions: DiscussionSlugs
  /** The help page of the pack pages' "Ajuda" tab: only an https address; empty hides the tab (site/pack-page.md R7). */
  help: { url: string }
}

export interface GitHubRepo {
  repo: string
  stars: number | null
  forks: number | null
}

type Raw = Record<string, unknown>
const obj = (x: unknown): Raw => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Raw) : {})
const txt = (x: unknown) => (typeof x === 'string' ? x.trim() : '')
const https = (x: unknown) => (/^https:\/\/\S+$/.test(txt(x)) ? txt(x) : '')
const link = (x: unknown): Link => ({ nome: txt(obj(x).nome), url: https(obj(x).url) })
/** Agent package with its sha256, only from this repository's Releases: Howlks/specialist-gerenciador or the old name HerbertJulio/specialist-agent (owner transition), never Howlks/specialist-agent (another repository). Same rule as isPackageUrl in apps/manager/src/agent/agent-package.ts. */
function agentPackage(x: unknown) {
  const url = txt(obj(x).url)
  const sha256 = txt(obj(x).sha256).toLowerCase()
  const ok = /^https:\/\/github\.com\/(?:Howlks\/specialist-gerenciador|HerbertJulio\/specialist-agent)\/releases\/download\/v[0-9]+\.[0-9]+\.[0-9]+\/[A-Za-z0-9][A-Za-z0-9._-]*\.tgz$/.test(url) && /^[0-9a-f]{64}$/.test(sha256)
  return ok ? { url, sha256 } : { url: '', sha256: '' }
}

/** The manager's local port: an integer from 1 to 65535, anything else becomes the default 47821. */
function port(x: unknown): number {
  const p = typeof x === 'string' && x.trim() ? Number(x) : x
  return typeof p === 'number' && Number.isInteger(p) && p >= 1 && p <= 65535 ? p : 47821
}

/** What the site build reads from its environment: only the Picker browser key. */
export interface BuildEnv {
  SA_GOOGLE_PICKER_KEY?: string
}

export function buildPublicConfig(config: unknown, npm: unknown = {}, repo: unknown = {}, env: BuildEnv = {}): PublicConfig {
  const c = obj(config)
  const brand = obj(c.marca)
  const support = obj(c.apoio)
  const pix = obj(support.pix)
  const aff = obj(c.afiliados)
  const app = obj(c.app)
  return {
    marca: { nome: txt(brand.nome) || 'Specialist Agent', slogan: txt(brand.slogan), sloganEn: txt(obj(c.en).slogan), url: txt(brand.url).replace(/\/$/, '') },
    apoio: {
      githubSponsors: txt(support.githubSponsors),
      pix: { chave: txt(pix.chave), nome: txt(pix.nome), cidade: txt(pix.cidade) },
      outros: (Array.isArray(support.outros) ? support.outros : []).map(link).filter((o) => o.url),
    },
    afiliados: { aviso: txt(aff.aviso), avisoEn: txt(obj(c.en).avisoAfiliado), nuvem: link(aff.nuvem), amazonTag: txt(aff.amazonTag), lojaPecas: link(aff.lojaPecas) },
    comunidade: { repositorio: normalizeRepo(obj(c.comunidade).repositorio), giscus: giscus(obj(c.comunidade).giscus, obj(obj(repo).discussions).giscusCategory), discord: discordInvite(obj(c.comunidade).discord) },
    analytics: { nome: txt(c.analytics), token: txt(c.analyticsToken) },
    app: { versao: /^\d+\.\d+\.\d+$/.test(txt(app.versao)) ? txt(app.versao) : '', agente: agentPackage(app.agente), porta: port(app.porta), marketplaceOpen: app.marketplaceOpen === true },
    conta: {
      googleClientIdWeb: txt(obj(c.conta).googleClientIdWeb),
      googlePickerAppId: /^\d{4,24}$/.test(txt(obj(c.conta).googlePickerAppId)) ? txt(obj(c.conta).googlePickerAppId) : '',
      googlePickerKey: /^[\w-]{20,100}$/.test(txt(env.SA_GOOGLE_PICKER_KEY)) ? txt(env.SA_GOOGLE_PICKER_KEY) : '',
    },
    npm: { versao: /^\d+\./.test(txt(obj(npm).versao)) ? txt(obj(npm).versao) : '' },
    github: githubRepo(repo),
    contributors: readContributors(obj(repo).contributors),
    discussions: readDiscussionSlugs(obj(obj(repo).discussions).slugs),
    help: { url: https(obj(c.help).url) },
  }
}

/** The product repository (owner/name) and its counts; a count that is not a whole number of 0 or more is unknown. */
export function githubRepo(x: unknown): GitHubRepo {
  const r = obj(x)
  const count = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)
  const repo = /^[\w.-]+\/[\w.-]+$/.test(txt(r.repo)) ? txt(r.repo) : 'Howlks/specialist-gerenciador'
  return { repo, stars: count(r.stars), forks: count(r.forks) }
}

/**
 * giscus: repository "owner/repo" and the repository and category ids (giscus.app shows the ids). giscus finds an item's
 * conversation by the category name, so the name the build read by the category id ("current", community-hub.md R14)
 * wins over the config's: the comments keep working after the owner renames the category.
 */
function giscus(x: unknown, current?: unknown): Giscus {
  const g = obj(x)
  const id = (v: unknown) => (/^[\w=-]{4,}$/.test(txt(v)) ? txt(v) : '')
  const categoriaId = id(g.categoriaId)
  const categoria = (categoriaId && txt(current).length <= 100 && txt(current)) || txt(g.categoria)
  return { repo: /^[\w.-]+\/[\w.-]+$/.test(txt(g.repo)) ? txt(g.repo) : '', repoId: id(g.repoId), categoria, categoriaId }
}

/** Comments only show with the four giscus fields filled (after turning on Discussions). */
export const giscusOn = (c: Pick<PublicConfig, 'comunidade'>) => {
  const g = c.comunidade.giscus
  return !!(g.repo && g.repoId && g.categoria && g.categoriaId)
}

/** Sending and opening a pack through Drive: the account, the Picker app id and the browser key (site/drive-share.md R1). */
export const driveShareOn = (c: Pick<PublicConfig, 'conta'>) => !!(c.conta.googleClientIdWeb && c.conta.googlePickerAppId && c.conta.googlePickerKey)

export const hasSupport = (c: PublicConfig) => !!(c.apoio.githubSponsors || c.apoio.pix.chave || c.apoio.outros.length)

/** The Discord invite (community-hub.md R7): only https://discord.gg/<code> or https://discord.com/invite/<code>, else empty. */
export function discordInvite(x: unknown): string {
  return /^https:\/\/(?:discord\.gg|discord\.com\/invite)\/[A-Za-z0-9-]{2,64}$/.test(txt(x)) ? txt(x) : ''
}
