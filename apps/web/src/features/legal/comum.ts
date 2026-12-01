// Common pieces of the legal pages (terms, privacy, transparency and security), generated at build
// from data/config.json. Changing the responsible party, the e-mail or the CNPJ there updates every page.
import cursosPublicos from '../../../../../catalog/cursos.json'
import { TEXTOS, temChave } from '@/lib/i18n/textos'
import { PAGINAS } from '@/lib/paginas'

export { PAGINAS }

export interface ConfigLegal {
  marca: { nome: string; url?: string }
  responsavel?: { nome?: string; cnpj?: string; email?: string }
  analytics?: string
  comunidade?: { repositorio?: string; giscus?: { repo?: string; repoId?: string; categoria?: string; categoriaId?: string } }
  cursos?: { supabaseUrl?: string; login?: string[] }
  conta?: { googleClientIdWeb?: string; googleClientIdDesktop?: string }
}

export interface CursoPublico {
  checkout?: string
  modulos?: { aulas?: { video?: string }[] }[]
}

export interface ContextoLegal {
  cfg: ConfigLegal
  lang: 'pt' | 'en'
  cursos?: CursoPublico[]
}

export interface PaginaGerada {
  titulo: string
  descricao: string
  corpo: string
}

export const esc = (t: unknown) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

/** The same texts as the site, so the security page says the same as the seals. */
export const texto = (chave: string, lang: 'pt' | 'en') => {
  if (!temChave(chave)) return chave
  const par = TEXTOS[chave] as readonly [string, string]
  return String((lang === 'en' && par[1]) || par[0])
}

/** Optional sections change the count: the <h2> titles are numbered again, in the order they appear. */
export const renumerar = (html: string) => {
  let n = 0
  return html.replace(/<h2>\d+\. /g, () => `<h2>${++n}. `)
}

/** The student area only exists when Supabase is configured; video and purchase depend on the courses. */
export const alunoLigado = (cfg: ConfigLegal) => !!(cfg.cursos && String(cfg.cursos.supabaseUrl || '').trim())
export const loginDe = (cfg: ConfigLegal): string[] => {
  const l = Array.isArray(cfg.cursos?.login) ? cfg.cursos.login.filter((x) => x === 'google' || x === 'email') : []
  return l.length ? l : ['google', 'email']
}
const cursosDe = (ctx: ContextoLegal): CursoPublico[] => (Array.isArray(ctx.cursos) ? ctx.cursos : (cursosPublicos.cursos as CursoPublico[]))
export const temVideo = (ctx: ContextoLegal) => cursosDe(ctx).some((c) => (c.modulos || []).some((m) => (m.aulas || []).some((a) => a.video)))
export const temVenda = (ctx: ContextoLegal) => cursosDe(ctx).some((c) => !!c.checkout)
/** giscus comments turned on (the four fields filled): the privacy policy gets the comments section. */
export const comentariosLigados = (cfg: ConfigLegal) => {
  const g = cfg.comunidade?.giscus || {}
  return !!(String(g.repo || '').trim() && String(g.repoId || '').trim() && String(g.categoria || '').trim() && String(g.categoriaId || '').trim())
}
/** Sign in with Google (site or app) configured: the privacy policy gets the account section. */
export const contaLigada = (cfg: ConfigLegal) => !!(String(cfg.conta?.googleClientIdWeb || '').trim() || String(cfg.conta?.googleClientIdDesktop || '').trim())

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

export const idioma = (ctx: ContextoLegal): 'pt' | 'en' => (ctx.lang === 'en' ? 'en' : 'pt')

export function responsavel(cfg: ConfigLegal, lang: 'pt' | 'en') {
  const r = cfg.responsavel || {}
  const partes = [esc(r.nome || UI[lang].responsavel)]
  if (r.cnpj) partes.push('CNPJ ' + esc(r.cnpj))
  return partes.join(', ')
}

export function contato(cfg: ConfigLegal, lang: 'pt' | 'en') {
  const email = cfg.responsavel?.email
  return email ? `<a href="mailto:${esc(email)}">${esc(email)}</a>` : UI[lang].contato
}
