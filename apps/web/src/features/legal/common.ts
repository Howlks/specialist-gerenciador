// Common pieces of the legal pages (terms, privacy, transparency and security), generated at build
// from data/config.json. Changing the responsible party, the e-mail or the CNPJ there updates every page.
import publicCourses from '../../../../../catalog/courses.json'
import { normalizeRepo } from '@/features/community/submit'
import { buildPublicConfig } from '@/lib/config'
import { TEXTS, hasKey } from '@/lib/i18n/texts'
import { PAGES } from '@/lib/pages'

export { PAGES }

export interface LegalConfig {
  brand: { name: string; url?: string }
  owner?: { name?: string; cnpj?: string; email?: string }
  analytics?: string
  community?: { repository?: string; tips?: boolean; social?: boolean; giscus?: { repo?: string; repoId?: string; category?: string; categoryId?: string } }
  courses?: { supabaseUrl?: string; login?: string[] }
  account?: { googleClientIdWeb?: string; googleClientIdDesktop?: string }
  funding?: { githubSponsors?: string; pix?: { key?: string }; others?: unknown[] }
}

export interface PublicCourse {
  checkout?: string
  modules?: { lessons?: { video?: string }[] }[]
}

export interface LegalContext {
  cfg: LegalConfig
  lang: 'pt' | 'en'
  courses?: PublicCourse[]
  /** Sending and opening a pack through Drive is on (it needs the build key, so it comes from the public config; site/drive-share.md R9). */
  driveShare?: boolean
}

export interface GeneratedPage {
  title: string
  description: string
  body: string
}

export const esc = (t: unknown) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

/** The same texts as the site, so the security page says the same as the seals. */
export const text = (key: string, lang: 'pt' | 'en') => {
  if (!hasKey(key)) return key
  const pair = TEXTS[key] as readonly [string, string]
  return String((lang === 'en' && pair[1]) || pair[0])
}

/**
 * Optional sections change the count: the <h2> titles are numbered again, in the order they appear. A cross-reference
 * is written as {{ref:<id>}} and becomes the final number of the <h2 id="<id>">, so it never points to the wrong section.
 */
export const renumber = (html: string) => {
  let n = 0
  const numbers = new Map<string, number>()
  const numbered = html.replace(/<h2( id="([\w-]+)")?>\d+\. /g, (_, attr: string | undefined, id: string | undefined) => {
    n++
    if (id) numbers.set(id, n)
    return `<h2${attr ?? ''}>${n}. `
  })
  return numbered.replace(/\{\{ref:([\w-]+)\}\}/g, (_, id: string) => {
    const target = numbers.get(id)
    if (!target) throw new Error(`Legal page: the cross-reference {{ref:${id}}} has no section with that id.`)
    return String(target)
  })
}

/** Host of the site (from brand.url), as the agent passages name it. */
export const siteHost = (cfg: LegalConfig) => {
  try {
    return new URL(String(cfg.brand.url || '')).hostname || 'specialistagent.com.br'
  } catch {
    return 'specialistagent.com.br'
  }
}

/** The support channels turned on in `funding`, with the same rules as the site (`buildPublicConfig`). */
export function supportChannels(cfg: LegalConfig) {
  const a = buildPublicConfig({ funding: cfg.funding }).funding
  return { sponsors: !!a.githubSponsors, pix: !!a.pix.key, others: a.others.length > 0 }
}

/** The names of the support channels turned on, for a sentence: "GitHub Sponsors e Pix"; empty with none. */
export function supportNames(cfg: LegalConfig, lang: 'pt' | 'en') {
  const s = supportChannels(cfg)
  const names = [s.sponsors && 'GitHub Sponsors', s.pix && 'Pix', s.others && (lang === 'en' ? 'other ways' : 'outros meios')].filter(Boolean) as string[]
  const and = lang === 'en' ? ' and ' : ' e '
  return names.length > 1 ? `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}` : names.join('')
}

/** The student area only exists when Supabase is configured; video and purchase depend on the courses. */
export const studentAreaOn = (cfg: LegalConfig) => !!(cfg.courses && String(cfg.courses.supabaseUrl || '').trim())
export const loginMethods = (cfg: LegalConfig): string[] => {
  const l = Array.isArray(cfg.courses?.login) ? cfg.courses.login.filter((x) => x === 'google' || x === 'email') : []
  return l.length ? l : ['google', 'email']
}
const coursesOf = (ctx: LegalContext): PublicCourse[] => (Array.isArray(ctx.courses) ? ctx.courses : (publicCourses.courses as PublicCourse[]))
export const hasVideo = (ctx: LegalContext) => coursesOf(ctx).some((c) => (c.modules || []).some((m) => (m.lessons || []).some((a) => a.video)))
export const hasSale = (ctx: LegalContext) => coursesOf(ctx).some((c) => !!c.checkout)
/** giscus comments turned on (the four fields filled): the privacy policy gets the comments section. */
export const commentsOn = (cfg: LegalConfig) => {
  const g = cfg.community?.giscus || {}
  return !!(String(g.repo || '').trim() && String(g.repoId || '').trim() && String(g.category || '').trim() && String(g.categoryId || '').trim())
}
/** Community tips turned on (`community.tips` true): the privacy policy gets the tips section (community-tips R21). */
export const tipsOn = (cfg: LegalConfig) => cfg.community?.tips === true
/** Links to videos and posts turned on (`community.social` true): the privacy policy gets their section (social-links R11). */
export const socialOn = (cfg: LegalConfig) => cfg.community?.social === true
/** Sign in with Google (site or app) configured: the privacy policy gets the account section. */
export const accountOn = (cfg: LegalConfig) => !!(String(cfg.account?.googleClientIdWeb || '').trim() || String(cfg.account?.googleClientIdDesktop || '').trim())

export const UI = {
  pt: {
    nav: ['Termos', 'Privacidade', 'Transparência', 'Segurança'],
    other: { name: 'English', lang: 'en', hreflang: 'en' },
    updated: (d: string) => `Atualizado em ${d}.`,
    footer: (n: string) => `${n} não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic. Os projetos do catálogo pertencem aos seus autores.`,
    home: '/pt',
    owner: 'o responsável pelo projeto',
    contact: 'pelos canais do projeto no GitHub',
  },
  en: {
    nav: ['Terms', 'Privacy', 'Transparency', 'Security'],
    other: { name: 'Português', lang: 'pt-BR', hreflang: 'pt-BR' },
    updated: (d: string) => `Updated on ${d}.`,
    footer: (n: string) => `${n} is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic. Catalog projects belong to their authors.`,
    home: '/?lang=en',
    owner: 'the project owner',
    contact: "through the project's channels on GitHub",
  },
} as const

export const language = (ctx: LegalContext): 'pt' | 'en' => (ctx.lang === 'en' ? 'en' : 'pt')

/**
 * With no CNPJ the project is kept by a private individual: the GitHub organization (Howlks) is only a name, not a
 * company, and every donation goes to that person (legal-pages R28).
 */
export const isIndividual = (cfg: LegalConfig) => !String(cfg.owner?.cnpj || '').trim()

/** The GitHub organization or account that holds the project's repository ("Howlks"). */
export const repoOwner = (cfg: LegalConfig) => normalizeRepo(cfg.community?.repository).split('/')[0]

export function responsibleParty(cfg: LegalConfig, lang: 'pt' | 'en') {
  const r = cfg.owner || {}
  const parts = [esc(r.name || UI[lang].owner)]
  if (r.cnpj) parts.push('CNPJ ' + esc(r.cnpj))
  else if (r.name) parts.push(lang === 'en' ? 'a private individual' : 'pessoa física')
  return parts.join(', ')
}

/**
 * Who keeps the project, for terms and transparency: with no CNPJ, a private individual, and the GitHub organization
 * is only the project's name. Empty with a CNPJ (the responsible party then names the company).
 */
export function individualNote(cfg: LegalConfig, lang: 'pt' | 'en') {
  if (!isIndividual(cfg)) return ''
  const who = esc(cfg.owner?.name || UI[lang].owner)
  const org = esc(repoOwner(cfg))
  return lang === 'en'
    ? `${esc(cfg.brand.name)} is a personal project kept by ${who}, a private individual. ${org} is the name of the project's organization on GitHub, not a company: it has no company registration (CNPJ) and sells no products or services.`
    : `O ${esc(cfg.brand.name)} é um projeto pessoal, mantido por ${who}, pessoa física. ${org} é o nome da organização do projeto no GitHub, não uma empresa: não tem CNPJ e não vende produtos nem serviços.`
}

/**
 * The contact: the e-mail from the config or, with none, "pelos canais do projeto no GitHub", linked to the issues of
 * the community repository (community R12).
 */
export function contact(cfg: LegalConfig, lang: 'pt' | 'en') {
  const email = cfg.owner?.email
  if (email) return `<a href="mailto:${esc(email)}">${esc(email)}</a>`
  return `<a href="https://github.com/${esc(normalizeRepo(cfg.community?.repository))}/issues">${UI[lang].contact}</a>`
}

/**
 * The contact inside a sentence: the e-mail after its preposition ("em", "para", "at") or, with no e-mail, the
 * channels text, which carries its own ("pelos canais…", "through the…").
 */
export function contactPhrase(cfg: LegalConfig, lang: 'pt' | 'en', preposition: string) {
  return cfg.owner?.email ? `${preposition} ${contact(cfg, lang)}` : contact(cfg, lang)
}
