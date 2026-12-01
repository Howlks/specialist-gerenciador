// Common pieces of the legal pages (terms, privacy, transparency and security), generated at build
// from data/config.json. Changing the responsible party, the e-mail or the CNPJ there updates every page.
import publicCourses from '../../../../../catalog/cursos.json'
import { TEXTS, hasKey } from '@/lib/i18n/texts'
import { PAGINAS } from '@/lib/pages'

export { PAGINAS }

export interface LegalConfig {
  marca: { nome: string; url?: string }
  responsavel?: { nome?: string; cnpj?: string; email?: string }
  analytics?: string
  comunidade?: { repositorio?: string; giscus?: { repo?: string; repoId?: string; categoria?: string; categoriaId?: string } }
  cursos?: { supabaseUrl?: string; login?: string[] }
  conta?: { googleClientIdWeb?: string; googleClientIdDesktop?: string }
}

export interface PublicCourse {
  checkout?: string
  modulos?: { aulas?: { video?: string }[] }[]
}

export interface LegalContext {
  cfg: LegalConfig
  lang: 'pt' | 'en'
  cursos?: PublicCourse[]
}

export interface GeneratedPage {
  titulo: string
  descricao: string
  corpo: string
}

export const esc = (t: unknown) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

/** The same texts as the site, so the security page says the same as the seals. */
export const text = (key: string, lang: 'pt' | 'en') => {
  if (!hasKey(key)) return key
  const pair = TEXTS[key] as readonly [string, string]
  return String((lang === 'en' && pair[1]) || pair[0])
}

/** Optional sections change the count: the <h2> titles are numbered again, in the order they appear. */
export const renumber = (html: string) => {
  let n = 0
  return html.replace(/<h2>\d+\. /g, () => `<h2>${++n}. `)
}

/** The student area only exists when Supabase is configured; video and purchase depend on the courses. */
export const studentAreaOn = (cfg: LegalConfig) => !!(cfg.cursos && String(cfg.cursos.supabaseUrl || '').trim())
export const loginMethods = (cfg: LegalConfig): string[] => {
  const l = Array.isArray(cfg.cursos?.login) ? cfg.cursos.login.filter((x) => x === 'google' || x === 'email') : []
  return l.length ? l : ['google', 'email']
}
const coursesOf = (ctx: LegalContext): PublicCourse[] => (Array.isArray(ctx.cursos) ? ctx.cursos : (publicCourses.cursos as PublicCourse[]))
export const hasVideo = (ctx: LegalContext) => coursesOf(ctx).some((c) => (c.modulos || []).some((m) => (m.aulas || []).some((a) => a.video)))
export const hasSale = (ctx: LegalContext) => coursesOf(ctx).some((c) => !!c.checkout)
/** giscus comments turned on (the four fields filled): the privacy policy gets the comments section. */
export const commentsOn = (cfg: LegalConfig) => {
  const g = cfg.comunidade?.giscus || {}
  return !!(String(g.repo || '').trim() && String(g.repoId || '').trim() && String(g.categoria || '').trim() && String(g.categoriaId || '').trim())
}
/** Sign in with Google (site or app) configured: the privacy policy gets the account section. */
export const accountOn = (cfg: LegalConfig) => !!(String(cfg.conta?.googleClientIdWeb || '').trim() || String(cfg.conta?.googleClientIdDesktop || '').trim())

export const UI = {
  pt: {
    nav: ['Termos', 'Privacidade', 'Transparência', 'Segurança'],
    outro: { nome: 'English', lang: 'en', hreflang: 'en' },
    atualizado: (d: string) => `Atualizado em ${d}.`,
    rodape: (n: string) => `${n} não é afiliado à Anthropic. Claude e Claude Code são marcas da Anthropic. Os projetos do catálogo pertencem aos seus autores.`,
    inicio: '/',
    responsavel: 'o responsável pelo projeto',
    contato: 'pelos canais do projeto no GitHub',
  },
  en: {
    nav: ['Terms', 'Privacy', 'Transparency', 'Security'],
    outro: { nome: 'Português', lang: 'pt-BR', hreflang: 'pt-BR' },
    atualizado: (d: string) => `Updated on ${d}.`,
    rodape: (n: string) => `${n} is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic. Catalog projects belong to their authors.`,
    inicio: '/?lang=en',
    responsavel: 'the project owner',
    contato: "through the project's channels on GitHub",
  },
} as const

export const language = (ctx: LegalContext): 'pt' | 'en' => (ctx.lang === 'en' ? 'en' : 'pt')

export function responsibleParty(cfg: LegalConfig, lang: 'pt' | 'en') {
  const r = cfg.responsavel || {}
  const parts = [esc(r.nome || UI[lang].responsavel)]
  if (r.cnpj) parts.push('CNPJ ' + esc(r.cnpj))
  return parts.join(', ')
}

export function contact(cfg: LegalConfig, lang: 'pt' | 'en') {
  const email = cfg.responsavel?.email
  return email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : UI[lang].contato
}
