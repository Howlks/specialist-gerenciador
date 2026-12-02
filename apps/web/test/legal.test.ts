import { describe, expect, it } from 'vitest'
import config from '../../../data/config.json'
import { cname, robotsTxt, sitemapXml } from '@/features/files/public-files'
import type { LegalConfig } from '@/features/legal/common'
import { privacyPage } from '@/features/legal/privacy'
import { securityPage } from '@/features/legal/security'
import { buildSecurityTxt } from '@/features/legal/security-txt'
import { termsPage } from '@/features/legal/terms'
import { transparencyPage } from '@/features/legal/transparency'
import { TEXTS } from '@/lib/i18n/texts'
import { SECURITY_IDS } from '@/lib/i18n/security-ids'

const cfg = config as unknown as LegalConfig
const ctx = (lang: 'pt' | 'en', extra: Partial<LegalConfig> = {}, cursos: { checkout?: string }[] = []) => ({ cfg: { ...cfg, ...extra }, lang, cursos })
const numbers = (html: string) => [...html.matchAll(/<h2>(\d+)\. /g)].map((m) => Number(m[1]))
const consecutive = (ns: number[]) => ns.every((n, i) => n === i + 1)

describe('legal pages', () => {
  it('privacy shows the responsible party and covers the desktop app', () => {
    for (const lang of ['pt', 'en'] as const) {
      for (const pg of [privacyPage(ctx(lang)).corpo, termsPage(ctx(lang)).corpo]) {
        expect(pg).toContain('~/.claude/projects')
        expect(pg).toContain('~/.claude.json')
        expect(pg).toContain('127.0.0.1')
        expect(pg).toContain('app.json')
        expect(pg).toMatch(/telemetr/)
      }
    }
    expect(privacyPage(ctx('pt')).corpo).toContain(String(config.responsavel.nome))
    expect(privacyPage(ctx('en')).titulo).toBe('Privacy policy')
    expect(termsPage(ctx('pt')).corpo).not.toMatch(/sem fins lucrativos/)
  })
  it('courses section only with a student area; numbering always in order', () => {
    expect(privacyPage(ctx('pt')).corpo).not.toContain('<h2>8. Cursos')
    const student = privacyPage(ctx('pt', { cursos: { supabaseUrl: 'https://abc.supabase.co' } })).corpo
    expect(student).toContain('<h2>8. Cursos</h2>')
    expect(student).toContain('veja o item 8')
    expect(consecutive(numbers(student)) && numbers(student).length === 11).toBe(true)
    expect(privacyPage(ctx('en', { cursos: { supabaseUrl: 'https://abc.supabase.co' } })).corpo).toContain('<h2>8. Courses</h2>')
  })
  it('terms: 7 days to withdraw only when a course is for sale', () => {
    const sale = termsPage(ctx('pt', {}, [{ checkout: 'https://pay.example' }])).corpo
    expect(sale).toContain('art. 49')
    expect(sale).toContain('<h2>6. Cursos</h2>')
    expect(consecutive(numbers(sale))).toBe(true)
    expect(termsPage(ctx('pt')).corpo).not.toContain('art. 49')
  })
  it('Google account in privacy only with sign-in configured, with drive.appdata and how to delete', () => {
    expect(privacyPage(ctx('pt')).corpo).not.toContain('drive.appdata')
    const pt = privacyPage(ctx('pt', { conta: { googleClientIdWeb: 'x.apps.googleusercontent.com' } })).corpo
    const en = privacyPage(ctx('en', { conta: { googleClientIdDesktop: 'y.apps.googleusercontent.com' } })).corpo
    for (const pg of [pt, en]) {
      expect(pg).toContain('drive.appdata')
      expect(pg).toContain('specialist-agent.json')
      expect(pg).toContain('myaccount.google.com/permissions')
      expect(consecutive(numbers(pg))).toBe(true)
    }
    expect(pt).toContain('Conta Google')
    expect(en).toContain('Google account')
  })
  it('terms link to transparency; security with the 8 checks, contact, deadline and security.txt', () => {
    expect(termsPage(ctx('pt')).corpo).toContain('href="/transparencia"')
    expect(termsPage(ctx('en')).corpo).toContain('href="/transparency"')
    for (const lang of ['pt', 'en'] as const) {
      const pg = securityPage(ctx(lang)).corpo
      const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
      for (const id of SECURITY_IDS.checks) expect(pg).toContain(esc(TEXTS[`seg.c.${id}` as keyof typeof TEXTS][lang === 'en' ? 1 : 0]))
      expect(pg).toContain('mailto:' + config.responsavel.email)
      expect(pg).toContain('72')
      expect(pg).toContain('/.well-known/security.txt')
    }
    expect(transparencyPage(ctx('en')).titulo).toBe('Transparency')
  })
  it('security: the check runs every day, and every per-level warning text is on the page', () => {
    const levelKeys = Object.keys(TEXTS).filter((k) => /^seg\.f\.[^.]+\.(risco|atencao|info)$/.test(k))
    expect(levelKeys.length).toBeGreaterThanOrEqual(5)
    for (const k of ['cf.trustD', 'trust.1T', 'trust.1D'] as const) expect(TEXTS[k].join(' ')).not.toMatch(/semana|week/i)
    for (const lang of ['pt', 'en'] as const) {
      const pg = securityPage(ctx(lang)).corpo
      expect(pg).not.toMatch(/toda semana|every week/i)
      expect(pg).toMatch(lang === 'en' ? /every day/ : /todo dia/)
      const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
      for (const k of levelKeys) expect(pg).toContain(esc(TEXTS[k as keyof typeof TEXTS][lang === 'en' ? 1 : 0]))
    }
  })
})

describe('public files', () => {
  it('security.txt with a contact and a one-year expiry', () => {
    const sec = buildSecurityTxt({ cfg })
    const expires = Date.parse((sec.match(/^Expires: (.+)$/m) || [])[1])
    expect(sec).toContain(`Contact: mailto:${config.responsavel.email}\n`)
    expect(expires > Date.now() && expires < Date.now() + 367 * 864e5).toBe(true)
    expect(sec).toContain('Preferred-Languages: pt, en\n')
    expect(sec).toContain(`Canonical: ${config.marca.url}/.well-known/security.txt\n`)
    expect(sec).toContain(`Policy: ${config.marca.url}/seguranca\n`)
    expect(buildSecurityTxt({ cfg, agora: new Date('2026-11-01T15:00:00Z') })).toContain('Expires: 2027-11-01T00:00:00.000Z')
    expect(buildSecurityTxt({ cfg: { marca: { nome: 'x', url: 'https://x.example' } } }).startsWith('Contact: https://x.example/seguranca')).toBe(true)
    expect(buildSecurityTxt({ cfg: { marca: { nome: 'x' } } })).toBe('')
  })
  it('sitemap with the pages in both languages, robots and CNAME', () => {
    const sm = sitemapXml(config.marca.url, '2026-11-01')
    for (const u of ['/terms', '/privacy', '/transparency', '/termos', '/?lang=en', '/seguranca', '/security', '/explorar', '/apoie']) expect(sm).toContain(`<loc>${config.marca.url}${u}</loc>`)
    expect(sm).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
    expect(sm).toContain(`hreflang="en" href="${config.marca.url}/security"`)
    expect(robotsTxt(config.marca.url)).toContain(`Sitemap: ${config.marca.url}/sitemap.xml`)
    expect(cname(config.marca.url)).toBe('specialistagent.com.br\n')
    expect(cname('https://fulano.github.io/x')).toBe('')
  })
})

describe('no ads, and comments only when turned on', () => {
  it('transparency and terms cover donations and affiliates, with no paid sponsorship or Pro for sale', () => {
    for (const lang of ['pt', 'en'] as const) {
      const pg = transparencyPage(ctx(lang)).corpo + termsPage(ctx(lang)).corpo
      expect(pg).toMatch(/Pix/)
      expect(pg).toMatch(/afiliado|affiliate/)
      expect(pg).not.toMatch(/Patrocinado|Sponsored|Anuncie|advertise|Versão Pro|Pro version/)
    }
    expect(transparencyPage(ctx('pt')).corpo).toContain('href="/apoie"')
  })
  it('privacy gets the comments section only with giscus configured', () => {
    expect(privacyPage(ctx('pt')).corpo).not.toContain('giscus')
    const giscus = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_x1', categoria: 'Pacotes', categoriaId: 'DIC_x1' }
    for (const lang of ['pt', 'en'] as const) {
      const pg = privacyPage(ctx(lang, { comunidade: { repositorio: '', giscus } })).corpo
      expect(pg).toContain('giscus.app')
      expect(consecutive(numbers(pg))).toBe(true)
    }
  })
})
