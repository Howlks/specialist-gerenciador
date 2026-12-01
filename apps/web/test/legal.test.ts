import { describe, expect, it } from 'vitest'
import config from '../../../data/config.json'
import { cname, robotsTxt, sitemapXml } from '@/features/arquivos/publicos'
import type { ConfigLegal } from '@/features/legal/comum'
import { paginaPrivacidade } from '@/features/legal/privacidade'
import { paginaSeguranca } from '@/features/legal/seguranca'
import { montarSecurityTxt } from '@/features/legal/security-txt'
import { paginaTermos } from '@/features/legal/termos'
import { paginaTransparencia } from '@/features/legal/transparencia'
import { TEXTOS } from '@/lib/i18n/textos'
import { SEG_IDS } from '@/lib/i18n/seg-ids'

const cfg = config as unknown as ConfigLegal
const ctx = (lang: 'pt' | 'en', extra: Partial<ConfigLegal> = {}, cursos: { checkout?: string }[] = []) => ({ cfg: { ...cfg, ...extra }, lang, cursos })
const numeros = (html: string) => [...html.matchAll(/<h2>(\d+)\. /g)].map((m) => Number(m[1]))
const seguidos = (ns: number[]) => ns.every((n, i) => n === i + 1)

describe('páginas legais', () => {
  it('privacidade mostra o responsável e fala do app para o computador', () => {
    for (const lang of ['pt', 'en'] as const) {
      for (const pg of [paginaPrivacidade(ctx(lang)).corpo, paginaTermos(ctx(lang)).corpo]) {
        expect(pg).toContain('~/.claude/projects')
        expect(pg).toContain('~/.claude.json')
        expect(pg).toContain('127.0.0.1')
        expect(pg).toContain('app.json')
        expect(pg).toMatch(/telemetr/)
      }
    }
    expect(paginaPrivacidade(ctx('pt')).corpo).toContain(String(config.responsavel.nome))
    expect(paginaPrivacidade(ctx('en')).titulo).toBe('Privacy policy')
    expect(paginaTermos(ctx('pt')).corpo).not.toMatch(/sem fins lucrativos/)
  })
  it('seção dos cursos só com área do aluno; numeração sempre em ordem', () => {
    expect(paginaPrivacidade(ctx('pt')).corpo).not.toContain('<h2>8. Cursos')
    const aluno = paginaPrivacidade(ctx('pt', { cursos: { supabaseUrl: 'https://abc.supabase.co' } })).corpo
    expect(aluno).toContain('<h2>8. Cursos</h2>')
    expect(aluno).toContain('veja o item 8')
    expect(seguidos(numeros(aluno)) && numeros(aluno).length === 11).toBe(true)
    expect(paginaPrivacidade(ctx('en', { cursos: { supabaseUrl: 'https://abc.supabase.co' } })).corpo).toContain('<h2>8. Courses</h2>')
  })
  it('termos: 7 dias para desistir só quando há curso à venda', () => {
    const venda = paginaTermos(ctx('pt', {}, [{ checkout: 'https://pay.example' }])).corpo
    expect(venda).toContain('art. 49')
    expect(venda).toContain('<h2>6. Cursos</h2>')
    expect(seguidos(numeros(venda))).toBe(true)
    expect(paginaTermos(ctx('pt')).corpo).not.toContain('art. 49')
  })
  it('conta Google na privacidade só com o login configurado, com o drive.appdata e como apagar', () => {
    expect(paginaPrivacidade(ctx('pt')).corpo).not.toContain('drive.appdata')
    const pt = paginaPrivacidade(ctx('pt', { conta: { googleClientIdWeb: 'x.apps.googleusercontent.com' } })).corpo
    const en = paginaPrivacidade(ctx('en', { conta: { googleClientIdDesktop: 'y.apps.googleusercontent.com' } })).corpo
    for (const pg of [pt, en]) {
      expect(pg).toContain('drive.appdata')
      expect(pg).toContain('specialist-agent.json')
      expect(pg).toContain('myaccount.google.com/permissions')
      expect(seguidos(numeros(pg))).toBe(true)
    }
    expect(pt).toContain('Conta Google')
    expect(en).toContain('Google account')
  })
  it('termos levam à transparência; segurança com as 8 verificações, contato, prazo e security.txt', () => {
    expect(paginaTermos(ctx('pt')).corpo).toContain('href="/transparencia"')
    expect(paginaTermos(ctx('en')).corpo).toContain('href="/transparency"')
    for (const lang of ['pt', 'en'] as const) {
      const pg = paginaSeguranca(ctx(lang)).corpo
      const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
      for (const id of SEG_IDS.checks) expect(pg).toContain(esc(TEXTOS[`seg.c.${id}` as keyof typeof TEXTOS][lang === 'en' ? 1 : 0]))
      expect(pg).toContain('mailto:' + config.responsavel.email)
      expect(pg).toContain('72')
      expect(pg).toContain('/.well-known/security.txt')
    }
    expect(paginaTransparencia(ctx('en')).titulo).toBe('Transparency')
  })
})

describe('arquivos públicos', () => {
  it('security.txt com contato e validade de um ano', () => {
    const sec = montarSecurityTxt({ cfg })
    const expira = Date.parse((sec.match(/^Expires: (.+)$/m) || [])[1])
    expect(sec).toContain(`Contact: mailto:${config.responsavel.email}\n`)
    expect(expira > Date.now() && expira < Date.now() + 367 * 864e5).toBe(true)
    expect(sec).toContain('Preferred-Languages: pt, en\n')
    expect(sec).toContain(`Canonical: ${config.marca.url}/.well-known/security.txt\n`)
    expect(sec).toContain(`Policy: ${config.marca.url}/seguranca\n`)
    expect(montarSecurityTxt({ cfg, agora: new Date('2026-11-01T15:00:00Z') })).toContain('Expires: 2027-11-01T00:00:00.000Z')
    expect(montarSecurityTxt({ cfg: { marca: { nome: 'x', url: 'https://x.example' } } }).startsWith('Contact: https://x.example/seguranca')).toBe(true)
    expect(montarSecurityTxt({ cfg: { marca: { nome: 'x' } } })).toBe('')
  })
  it('sitemap com as páginas nos dois idiomas, robots e CNAME', () => {
    const sm = sitemapXml(config.marca.url, '2026-11-01')
    for (const u of ['/terms', '/privacy', '/transparency', '/termos', '/?lang=en', '/seguranca', '/security', '/explorar', '/apoie']) expect(sm).toContain(`<loc>${config.marca.url}${u}</loc>`)
    expect(sm).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
    expect(sm).toContain(`hreflang="en" href="${config.marca.url}/security"`)
    expect(robotsTxt(config.marca.url)).toContain(`Sitemap: ${config.marca.url}/sitemap.xml`)
    expect(cname(config.marca.url)).toBe('specialistagent.com.br\n')
    expect(cname('https://fulano.github.io/x')).toBe('')
  })
})

describe('sem anúncios e com comentários só quando ligados', () => {
  it('transparência e termos falam de doação e afiliado, sem patrocínio pago nem Pro à venda', () => {
    for (const lang of ['pt', 'en'] as const) {
      const pg = paginaTransparencia(ctx(lang)).corpo + paginaTermos(ctx(lang)).corpo
      expect(pg).toMatch(/Pix/)
      expect(pg).toMatch(/afiliado|affiliate/)
      expect(pg).not.toMatch(/Patrocinado|Sponsored|Anuncie|advertise|Versão Pro|Pro version/)
    }
    expect(paginaTransparencia(ctx('pt')).corpo).toContain('href="/apoie"')
  })
  it('privacidade só ganha a seção dos comentários com o giscus configurado', () => {
    expect(paginaPrivacidade(ctx('pt')).corpo).not.toContain('giscus')
    const giscus = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_x1', categoria: 'Pacotes', categoriaId: 'DIC_x1' }
    for (const lang of ['pt', 'en'] as const) {
      const pg = paginaPrivacidade(ctx(lang, { comunidade: { repositorio: '', giscus } })).corpo
      expect(pg).toContain('giscus.app')
      expect(seguidos(numeros(pg))).toBe(true)
    }
  })
})
