import { describe, expect, it } from 'vitest'
import config from '../../../data/config.json'
import { cname, robotsTxt, sitemapXml } from '@/features/files/public-files'
import { renumber, type LegalConfig } from '@/features/legal/common'
import { driveShareText, privacyPage } from '@/features/legal/privacy'
import { legalMetadata } from '@/features/legal/LegalPage'
import { securityPage } from '@/features/legal/security'
import { buildSecurityTxt } from '@/features/legal/security-txt'
import { termsPage } from '@/features/legal/terms'
import { transparencyPage } from '@/features/legal/transparency'
import { TEXTS } from '@/lib/i18n/texts'
import { SECURITY_IDS } from '@/lib/i18n/security-ids'

const cfg = config as unknown as LegalConfig
const ctx = (lang: 'pt' | 'en', extra: Partial<LegalConfig> = {}, courses: { checkout?: string }[] = []) => ({ cfg: { ...cfg, ...extra }, lang, courses })
const numbers = (html: string) => [...html.matchAll(/<h2(?: id="[\w-]+")?>(\d+)\. /g)].map((m) => Number(m[1]))
const PIX = { funding: { githubSponsors: '', pix: { key: 'apoio@example.org' } } }
const SPONSORS_AND_PIX = { funding: { githubSponsors: 'someone', pix: { key: 'apoio@example.org' } } }
const consecutive = (ns: number[]) => ns.every((n, i) => n === i + 1)
// Sign-in is configured in data/config.json; tests about other sections turn it off so their numbering stays fixed.
const NO_ACCOUNT = { account: { googleClientIdWeb: '', googleClientIdDesktop: '' } }
// Pix and GitHub Sponsors are on in data/config.json; tests about the text without donations turn them off.
const NO_SUPPORT = { funding: { githubSponsors: '', pix: { key: '' }, others: [] } }

describe('legal pages', () => {
  it('each page has a share card with the image of the site, and a description that says what it answers (R30)', () => {
    for (const page of ['terms', 'privacy', 'transparency', 'security'] as const) {
      for (const lang of ['pt', 'en'] as const) {
        const meta = legalMetadata(page, lang)
        expect(String(meta.description).length, `${page} ${lang}`).toBeGreaterThanOrEqual(70)
        expect(String(meta.description).length, `${page} ${lang}`).toBeLessThanOrEqual(200)
        expect(meta.openGraph).toMatchObject({ title: meta.title, description: meta.description, images: ['/og.png'], locale: lang === 'pt' ? 'pt_BR' : 'en_US' })
        expect(meta.twitter).toEqual({ card: 'summary_large_image' })
      }
    }
  })
  it('says what the program does: 8 checks with changes looked for daily, its own Node.js, and the settings of each AI it reads', () => {
    for (const lang of ['pt', 'en'] as const) {
      const all = [privacyPage(ctx(lang)), termsPage(ctx(lang)), securityPage(ctx(lang))].map((p) => p.body).join('\n')
      expect(all).not.toMatch(/robô passa cada projeto|bot runs every project|quando o computador não tem|computer doesn't have it|computer has no Node/)
      expect(all).toContain(lang === 'pt' ? 'cópia própria do Node.js' : 'its own copy of Node.js')
      for (const folder of ['~/.claude.json', '~/.cursor', '~/.codex', '~/.agents/skills']) expect(all).toContain(folder)
      const screen = ['nums.checks', 'faq.sealA', 'how.trustD', 'trust.1T', 'trust.1D'].map((k) => (TEXTS as unknown as Record<string, string[]>)[k]![lang === 'pt' ? 0 : 1]!)
      for (const text of screen) expect(text).not.toMatch(/8 verificações todo dia|automáticas todo dia|que rodam todo dia|segurança, todo dia|8 checks every day|automatic checks every day|which run every day|checks, every day/)
    }
  })
  it('privacy shows the responsible party and covers the desktop app', () => {
    for (const lang of ['pt', 'en'] as const) {
      for (const pg of [privacyPage(ctx(lang)).body, termsPage(ctx(lang)).body]) {
        expect(pg).toContain('~/.claude/projects')
        expect(pg).toContain('~/.claude.json')
        expect(pg).toContain('127.0.0.1')
        expect(pg).toContain('app.json')
        expect(pg).toMatch(/telemetr/)
      }
    }
    // What the agent asks the network for, the live GitHub counts of the manager window included (manager/community.md R16).
    for (const pg of [privacyPage(ctx('pt')).body, termsPage(ctx('pt')).body]) {
      expect(pg).toContain('community.json')
      expect(pg).toContain('o agente pergunta à API pública do GitHub os dois números públicos do repositório do projeto')
      expect(pg).toContain('sem cookie e sem token')
    }
    for (const pg of [privacyPage(ctx('en')).body, termsPage(ctx('en')).body]) {
      expect(pg).toContain('community.json')
      expect(pg).toContain("the agent asks GitHub's public API for the two public numbers of the project's repository")
      expect(pg).toMatch(/no cookie and no token/)
    }
    expect(privacyPage(ctx('pt')).body).toContain(String(config.owner.name))
    expect(privacyPage(ctx('en')).title).toBe('Privacy policy')
    expect(termsPage(ctx('pt')).body).not.toMatch(/sem fins lucrativos/)
  })
  it('community tips: the section only with community.tips on, in both languages, and the agent names tips.json (community-tips R21)', () => {
    const on = { pt: privacyPage(ctx('pt')).body, en: privacyPage(ctx('en')).body }
    expect(on.pt).toMatch(/<h2>\d+\. Dicas da comunidade<\/h2>/)
    expect(on.pt).toContain('feche a issue no GitHub')
    expect(on.pt).toContain('Dicas da comunidade: você publica a dica numa issue do GitHub')
    expect(on.en).toMatch(/<h2>\d+\. Community tips<\/h2>/)
    expect(on.en).toContain('close the issue on GitHub')
    for (const lang of ['pt', 'en'] as const) {
      const body = privacyPage(ctx(lang)).body
      const section = body.slice(body.search(/Dicas da comunidade<\/h2>|Community tips<\/h2>/)).split('</ul>')[0]!
      expect(section).not.toMatch(/\bsegur[oa]\b|\bsafe\b|\bsecure\b/i)
      expect(consecutive(numbers(body))).toBe(true)
      expect(body).toContain('tips.json')
    }
    const off = { community: { ...cfg.community, tips: false } }
    for (const lang of ['pt', 'en'] as const) expect(privacyPage(ctx(lang, off)).body).not.toMatch(/Dicas da comunidade|Community tips/)
  })
  it('links to videos and posts: the section only with community.social on, with the removal route (social-links R11)', () => {
    const [pt, en] = [privacyPage(ctx('pt')).body, privacyPage(ctx('en')).body]
    expect(pt).toMatch(/<h2 id="links">\d+\. Links para vídeos e posts<\/h2>/)
    expect(pt).toContain('Pedir remoção')
    expect(pt).toContain('as sugestões de links')
    expect(en).toMatch(/<h2 id="links">\d+\. Links to videos and posts<\/h2>/)
    expect(en).toContain('Request removal')
    for (const body of [pt, en]) expect(consecutive(numbers(body))).toBe(true)
    const off = { community: { ...cfg.community, social: false } }
    for (const lang of ['pt', 'en'] as const) expect(privacyPage(ctx(lang, off)).body).not.toMatch(/Links para vídeos|Links to videos|link suggestions|sugestões de links/)
  })
  it('courses section only with a student area; numbering always in order', () => {
    expect(privacyPage(ctx('pt')).body).not.toContain('Cursos</h2>')
    const student = privacyPage(ctx('pt', { courses: { supabaseUrl: 'https://abc.supabase.co' }, ...PIX, ...NO_ACCOUNT })).body
    expect(student).toContain('<h2 id="cursos">8. Cursos</h2>')
    expect(student).toContain('veja o item 8')
    // giscus and the tips are on in data/config.json, so Comments and then Community tips come right after Courses.
    expect(student).toContain('<h2>9. Comentários</h2>')
    expect(student).toContain('<h2>10. Dicas da comunidade</h2>')
    expect(consecutive(numbers(student)) && numbers(student).length === 16).toBe(true)
    expect(privacyPage(ctx('en', { courses: { supabaseUrl: 'https://abc.supabase.co' }, ...PIX, ...NO_ACCOUNT })).body).toContain('<h2 id="cursos">8. Courses</h2>')
    // Without donations the section before it goes away, and the reference follows the new number.
    const noSupport = privacyPage(ctx('pt', { courses: { supabaseUrl: 'https://abc.supabase.co' }, ...NO_ACCOUNT, ...NO_SUPPORT })).body
    expect(noSupport).toContain('<h2 id="cursos">7. Cursos</h2>')
    expect(noSupport).toContain('veja o item 7')
    expect(consecutive(numbers(noSupport)) && numbers(noSupport).length === 15).toBe(true)
  })
  it('terms: 7 days to withdraw only when a course is for sale', () => {
    const sale = termsPage(ctx('pt', {}, [{ checkout: 'https://pay.example' }])).body
    expect(sale).toContain('art. 49')
    expect(sale).toContain('<h2>8. Cursos</h2>')
    expect(consecutive(numbers(sale))).toBe(true)
    expect(termsPage(ctx('pt')).body).not.toContain('art. 49')
    // Student area on and no course for sale: the Courses section, without the 7 days (R9).
    for (const lang of ['pt', 'en'] as const) {
      const student = termsPage(ctx(lang, { courses: { supabaseUrl: 'https://abc.supabase.co' } })).body
      expect(student).toMatch(/Cursos<\/h2>|Courses<\/h2>/)
      expect(student).not.toMatch(/art\. 49|article 49|7 dias|7 days/)
    }
  })
  it('with no e-mail, the contact keeps the sentence whole and links to the community repository issues (R4)', () => {
    const noEmail = { owner: { name: 'Fulano' }, community: { repository: 'https://github.com/someone/repo' } }
    for (const lang of ['pt', 'en'] as const) {
      const pages = [termsPage(ctx(lang, noEmail)).body, securityPage(ctx(lang, noEmail)).body, privacyPage(ctx(lang, noEmail)).body]
      const all = pages.join('\n')
      expect(all).not.toMatch(/em pelos|at through|para pelos|to through|mailto:/)
      for (const pg of pages) expect(pg).toContain('<a href="https://github.com/someone/repo/issues">')
    }
    expect(termsPage(ctx('pt', noEmail)).body).toContain('Fale com a gente <a href="https://github.com/someone/repo/issues">pelos canais do projeto no GitHub</a>.')
    expect(securityPage(ctx('en', noEmail)).body).toContain(`Write to us <a href="https://github.com/someone/repo/issues">through the project's channels on GitHub</a> and tell us`)
    expect(termsPage(ctx('pt', { owner: { name: 'Fulano' } })).body).toContain('<a href="https://github.com/Howlks/specialist-gerenciador/issues">')
    expect(termsPage(ctx('en')).body).toContain(`Contact us at <a href="mailto:${config.owner.email}">`)
    expect(securityPage(ctx('pt')).body).toContain(`Escreva para <a href="mailto:${config.owner.email}">`)
  })
  it('the agent passages name the host of brand.url', () => {
    for (const lang of ['pt', 'en'] as const) {
      const pages = termsPage(ctx(lang, { brand: { name: 'X', url: 'https://example.org' } })).body + privacyPage(ctx(lang, { brand: { name: 'X', url: 'https://example.org' } })).body
      expect(pages).toContain('example.org (')
      expect(pages).not.toContain('specialistagent.com.br')
    }
  })
  it('cross-references point to the section with that id, with every optional section on and off (R20)', () => {
    const options: Partial<LegalConfig>[] = [{}, { courses: { supabaseUrl: 'https://abc.supabase.co' } }, { account: { googleClientIdWeb: 'x' } }, SPONSORS_AND_PIX, { community: { repository: '', giscus: { repo: 'a/b', repoId: 'R_x1', category: 'c', categoryId: 'DIC_x1' } } }]
    const combos = options.flatMap((a, i) => options.slice(i).map((b) => ({ ...a, ...b })))
    for (const extra of combos) {
      for (const lang of ['pt', 'en'] as const) {
        for (const sale of [[], [{ checkout: 'https://pay.example' }]]) {
          for (const pg of [privacyPage(ctx(lang, extra, sale)).body, termsPage(ctx(lang, extra, sale)).body]) {
            expect(pg).not.toContain('{{ref:')
            const ids = new Map([...pg.matchAll(/<h2 id="([\w-]+)">(\d+)\. /g)].map((m) => [m[1]!, m[2]!]))
            const refs = [...pg.matchAll(/(?:veja o item|contato do item|responsabilidade do item|see section|contact in section|liability rules in section) (\d+)/g)].map((m) => m[1]!)
            expect(refs.length).toBeGreaterThan(0)
            for (const r of refs) expect([...ids.values()]).toContain(r)
            if (ids.has('hospedagem')) expect(pg).toMatch(new RegExp(`(?:veja o item|see section) ${ids.get('hospedagem')}\\)`))
            if (ids.has('contato')) expect(pg).toMatch(new RegExp(`(?:contato do item|contact in section) ${ids.get('contato')}\\.`))
            if (ids.has('responsabilidade')) expect(pg).toMatch(new RegExp(`(?:responsabilidade do item|liability rules in section) ${ids.get('responsabilidade')} `))
            if (ids.has('cursos') && pg.includes('student area')) expect(pg).toContain(`see section ${ids.get('cursos')})`)
            if (ids.has('cursos') && pg.includes('área do aluno, para quem')) expect(pg).toContain(`veja o item ${ids.get('cursos')})`)
            expect(consecutive(numbers(pg))).toBe(true)
          }
        }
      }
    }
    expect(() => renumber('<h2>1. A</h2> {{ref:nada}}')).toThrow(/nada/)
  })
  it('Google account in privacy only with sign-in configured, with drive.appdata, the library backups and how to delete', () => {
    expect(privacyPage(ctx('pt', NO_ACCOUNT)).body).not.toContain('drive.appdata')
    // data/config.json has both client IDs since 2026-12-03, so the real privacy policy has the section.
    expect(privacyPage(ctx('pt')).body).toContain('drive.appdata')
    const pt = privacyPage(ctx('pt', { account: { googleClientIdWeb: 'x.apps.googleusercontent.com' } })).body
    const en = privacyPage(ctx('en', { account: { googleClientIdDesktop: 'y.apps.googleusercontent.com' } })).body
    for (const pg of [pt, en]) {
      expect(pg).toContain('drive.appdata')
      expect(pg).toContain('specialist-agent.json')
      expect(pg).toContain('myaccount.google.com/permissions')
      // signing out on the site never revokes: only deleting the Drive data does, on every computer (R8)
      expect(pg).not.toMatch(/revogado no Google|revoked at Google/)
    }
    expect(pt).toContain('sem avisar o Google')
    expect(en).toContain('without telling Google')
    for (const pg of [pt, en]) {
      // The library backups the desktop app sends on a click, without secrets, and deleted with the rest (R8, R26).
      expect(pg).toContain('specialist-agent-backup.json')
      expect(pg).toMatch(/cópias da biblioteca inclusive|library backups included/)
      // Only the known formats are found: the page does not promise that every secret stays out (R8).
      expect(pg).toMatch(/tokens e chaves nos formatos conhecidos|tokens and keys in known formats/)
      expect(pg).not.toMatch(/tira os segredos|takes out secrets/)
      // The language is not synced through the account (site-google-account decision): the file does not store it.
      expect(pg).not.toMatch(/Claude\.ai e o idioma|Claude\.ai and your language/)
      expect(consecutive(numbers(pg))).toBe(true)
    }
    expect(pt).toContain('Conta Google')
    expect(en).toContain('Google account')
  })
  it('the drive.file line only with the Drive share on, inside the Google account section (drive-share R9)', () => {
    // off by default: the build key SA_GOOGLE_PICKER_KEY is not set
    for (const lang of ['pt', 'en'] as const) expect(privacyPage(ctx(lang)).body).not.toContain('drive.file')
    const on = (lang: 'pt' | 'en') => privacyPage({ ...ctx(lang), driveShare: true }).body
    const pt = on('pt')
    const en = on('en')
    expect(pt).toContain('<code>drive.file</code>')
    expect(pt).toMatch(/só nesse clique/)
    expect(pt).toMatch(/não é guardada no navegador/)
    expect(en).toContain('<code>drive.file</code>')
    expect(en).toMatch(/only in that click/)
    expect(en).toMatch(/isn't stored in the browser/)
    for (const pg of [pt, en]) {
      // inside the account section, before the Limited Use statement
      const section = pg.slice(pg.indexOf('id="conta"'))
      expect(section.indexOf('drive.file')).toBeGreaterThan(0)
      expect(section.indexOf('drive.file')).toBeLessThan(section.indexOf('api-services-user-data-policy'))
      expect(consecutive(numbers(pg))).toBe(true)
    }
    for (const line of Object.values(driveShareText)) expect(line).not.toMatch(/\b(seguro|segura|safe|secure)\b/i)
    // with no account configured, the Drive line has no section to go in
    expect(privacyPage({ ...ctx('pt', NO_ACCOUNT), driveShare: true }).body).not.toContain('drive.file')
  })
  it('terms link to transparency; security with the 8 checks, contact, deadline and security.txt', () => {
    expect(termsPage(ctx('pt')).body).toContain('href="/pt/transparency"')
    expect(termsPage(ctx('en')).body).toContain('href="/transparency"')
    for (const lang of ['pt', 'en'] as const) {
      const pg = securityPage(ctx(lang)).body
      const esc = (x: string) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
      for (const id of SECURITY_IDS.checks) expect(pg).toContain(esc(TEXTS[`security.c.${id}` as keyof typeof TEXTS][lang === 'en' ? 1 : 0]))
      expect(pg).toContain('mailto:' + config.owner.email)
      expect(pg).toContain('72')
      expect(pg).toContain('/.well-known/security.txt')
    }
    expect(transparencyPage(ctx('en')).title).toBe('Transparency')
  })
  it('security: the check runs every day, and every per-level warning text is on the page', () => {
    const levelKeys = Object.keys(TEXTS).filter((k) => /^security\.f\.[^.]+\.(risk|warning|info)$/.test(k))
    expect(levelKeys.length).toBeGreaterThanOrEqual(5)
    for (const k of ['how.trustD', 'trust.1T', 'trust.1D'] as const) expect(TEXTS[k].join(' ')).not.toMatch(/semana|week/i)
    for (const lang of ['pt', 'en'] as const) {
      const pg = securityPage(ctx(lang)).body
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
    expect(sec).toContain(`Contact: mailto:${config.owner.email}\n`)
    expect(expires > Date.now() && expires < Date.now() + 367 * 864e5).toBe(true)
    expect(sec).toContain('Preferred-Languages: pt, en\n')
    expect(sec).toContain(`Canonical: ${config.brand.url}/.well-known/security.txt\n`)
    expect(sec).toContain(`Policy: ${config.brand.url}/security\n`)
    expect(buildSecurityTxt({ cfg, now: new Date('2026-11-01T15:00:00Z') })).toContain('Expires: 2027-11-01T00:00:00.000Z')
    expect(buildSecurityTxt({ cfg: { brand: { name: 'x', url: 'https://x.example' } } }).startsWith('Contact: https://x.example/security')).toBe(true)
    expect(buildSecurityTxt({ cfg: { brand: { name: 'x' } } })).toBe('')
  })
  it('sitemap with the pages in both languages, robots and CNAME', () => {
    const sm = sitemapXml(config.brand.url, '2026-11-01')
    for (const u of ['/terms', '/privacy', '/transparency', '/pt/terms', '/pt', '/pt/explore', '/pt/packs/agencia', '/pt/security', '/security', '/explore', '/support', '/how-it-works', '/badge', '/packs/agencia']) expect(sm).toContain(`<loc>${config.brand.url}${u}</loc>`)
    expect(sm).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
    expect(sm).toContain(`hreflang="en" href="${config.brand.url}/security"`)
    expect(robotsTxt(config.brand.url)).toContain(`Sitemap: ${config.brand.url}/sitemap.xml`)
    expect(cname(config.brand.url)).toBe('specialistagent.com.br\n')
    expect(cname('https://fulano.github.io/x')).toBe('')
  })
})

describe('no ads, and comments only when turned on', () => {
  it('transparency and terms cover donations and affiliates, with no paid sponsorship or Pro for sale', () => {
    for (const lang of ['pt', 'en'] as const) {
      const pg = transparencyPage(ctx(lang, SPONSORS_AND_PIX)).body + termsPage(ctx(lang, SPONSORS_AND_PIX)).body
      expect(pg).toMatch(/Pix/)
      expect(pg).toContain('GitHub Sponsors')
      expect(pg).toMatch(/afiliado|affiliate/)
      expect(pg).not.toMatch(/Patrocinado|Sponsored|Anuncie|advertise|Versão Pro|Pro version/)
    }
    expect(transparencyPage(ctx('pt')).body).toContain('href="/pt/support"')
  })
  it('the legal pages name only the support channels turned on in funding (R21)', () => {
    for (const lang of ['pt', 'en'] as const) {
      const none = [transparencyPage(ctx(lang, NO_SUPPORT)), termsPage(ctx(lang, NO_SUPPORT)), privacyPage(ctx(lang, NO_SUPPORT))].map((p) => p.body).join('\n')
      expect(none).not.toMatch(/Pix|GitHub Sponsors/)
      expect(none).toMatch(/ainda não estão abertas|not open yet/)
      expect(privacyPage(ctx(lang, NO_SUPPORT)).body).not.toMatch(/<h2>\d+\. (Doações|Donations)/)
      // The real config names both channels.
      expect(privacyPage(ctx(lang)).body).toMatch(/GitHub Sponsors[\s\S]*Pix/)
      const pix = [transparencyPage(ctx(lang, PIX)), termsPage(ctx(lang, PIX)), privacyPage(ctx(lang, PIX))].map((p) => p.body).join('\n')
      expect(pix).toMatch(/Pix/)
      expect(pix).not.toContain('GitHub Sponsors')
      expect(privacyPage(ctx(lang, PIX)).body).toMatch(/<h2>\d+\. (Doações|Donations)/)
    }
  })
  it('privacy gets the comments section only with giscus configured (on in data/config.json)', () => {
    const off = { community: { repository: '', giscus: { repo: '', repoId: '', category: '', categoryId: '' } } }
    const giscus = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_x1', category: 'Pacotes', categoryId: 'DIC_x1' }
    for (const lang of ['pt', 'en'] as const) {
      expect(privacyPage(ctx(lang, off)).body).not.toContain('giscus')
      for (const pg of [privacyPage(ctx(lang)).body, privacyPage(ctx(lang, { community: { repository: '', giscus } })).body]) {
        expect(pg).toContain('giscus.app')
        expect(consecutive(numbers(pg))).toBe(true)
      }
    }
  })
})

describe('LGPD review (site/legal-pages.md R22 to R27)', () => {
  const OFF = { ...NO_ACCOUNT, ...NO_SUPPORT, community: { repository: '', giscus: { repo: '', repoId: '', category: '', categoryId: '' } } }
  it('privacy lists purpose, legal basis and retention only for the uses turned on (R22)', () => {
    const all = privacyPage(ctx('pt', { courses: { supabaseUrl: 'https://abc.supabase.co' } })).body
    for (const use of ['Mensagens que você manda', 'Conta Google:', 'Comentários:', 'GitHub Sponsors:', 'Pix:', 'Área do aluno:']) expect(all).toContain(use)
    expect(all).toMatch(/art\. 7º, I\)/)
    const bare = privacyPage(ctx('pt', OFF)).body
    expect(bare).toContain('Mensagens que você manda')
    for (const use of ['Conta Google:', 'Comentários:', 'GitHub Sponsors:', 'Pix:', 'Área do aluno:']) expect(bare).not.toContain(use)
    expect(privacyPage(ctx('en', OFF)).body).toContain('What we use data for, legal basis and retention')
  })
  it('privacy names the outside services and that they are mainly in the United States (R23)', () => {
    for (const lang of ['pt', 'en'] as const) {
      const pg = privacyPage(ctx(lang)).body
      for (const s of ['GitHub, Inc.', 'npm', 'nodejs.org', 'Google LLC', 'giscus.app', 'YouTube']) expect(pg).toContain(s)
      expect(pg).toMatch(lang === 'pt' ? /principalmente nos Estados Unidos/ : /mainly in the United States/)
      expect(pg).toMatch(/<code>npx<\/code>/)
      expect(privacyPage(ctx(lang, OFF)).body).not.toMatch(/Google LLC|giscus/)
    }
  })
  it('hosting logs are GitHub Pages logs the project does not keep, with no Marco Civil promise (R24)', () => {
    const pt = privacyPage(ctx('pt')).body
    expect(pt).toContain('O site é hospedado no GitHub Pages')
    expect(pt).toContain('Nós não recebemos nem guardamos esses registros')
    expect(pt).not.toContain('Marco Civil')
    expect(privacyPage(ctx('en')).body).not.toContain('Civil Framework')
  })
  it('the contact is the privacy channel with no DPO, and rights are free with a 15-day answer (R25)', () => {
    const pt = privacyPage(ctx('pt')).body
    expect(pt).toContain('Resolução CD/ANPD nº 2/2022, art. 11')
    expect(pt).toContain('respondemos em até 15 dias')
    expect(privacyPage(ctx('en')).body).toContain('we answer within 15 days')
  })
  it('the Google account section has the Limited Use sentence and where the app keeps the permission (R26)', () => {
    for (const lang of ['pt', 'en'] as const) {
      const pg = privacyPage(ctx(lang)).body
      expect(pg).toContain('https://developers.google.com/terms/api-services-user-data-policy')
      expect(pg).toMatch(lang === 'pt' ? /Uso Limitado/ : /Limited Use/)
      expect(privacyPage(ctx(lang, NO_ACCOUNT)).body).not.toContain('api-services-user-data-policy')
    }
  })
  it('terms keep consumer rights, limit liability within the law and name Brazilian law; children section (R27)', () => {
    const pt = termsPage(ctx('pt')).body
    expect(pt).toContain('nos limites permitidos pela lei')
    expect(pt).toMatch(/<h2>\d+\. Lei aplicável<\/h2>/)
    expect(pt).toContain('Código de Defesa do Consumidor')
    const en = termsPage(ctx('en')).body
    expect(en).toContain('to the extent the law allows')
    expect(en).toMatch(/<h2>\d+\. Applicable law<\/h2>/)
    expect(consecutive(numbers(pt)) && consecutive(numbers(en))).toBe(true)
    expect(privacyPage(ctx('pt')).body).toContain('não para crianças e adolescentes')
  })
})
describe('kept by a private individual, donations only (site/legal-pages.md R28)', () => {
  const CNPJ = { owner: { name: 'Empresa Ltda', cnpj: '12.345.678/0001-95', email: 'x@example.org' } }
  it('with no CNPJ, terms, transparency and privacy say a private individual keeps the project and Howlks is not a company', () => {
    for (const pg of [termsPage(ctx('pt')).body, transparencyPage(ctx('pt')).body]) {
      expect(pg).toContain(`${config.owner.name}, pessoa física`)
      expect(pg).toContain('Howlks é o nome da organização do projeto no GitHub, não uma empresa')
    }
    for (const pg of [termsPage(ctx('en')).body, transparencyPage(ctx('en')).body]) {
      expect(pg).toContain('a private individual')
      expect(pg).toContain('Howlks is the name of the project')
    }
    expect(privacyPage(ctx('pt')).body).toContain(`${config.owner.name}, pessoa física.`)
    expect(transparencyPage(ctx('pt')).body).toContain('As doações e as comissões de afiliado são recebidas por essa pessoa')
    // With a CNPJ the pages name the company and drop the individual note.
    for (const lang of ['pt', 'en'] as const) {
      const pages = [termsPage(ctx(lang, CNPJ)), transparencyPage(ctx(lang, CNPJ)), privacyPage(ctx(lang, CNPJ))].map((p) => p.body).join('\n')
      expect(pages).not.toMatch(/pessoa física|private individual|não uma empresa|not a company/)
      expect(pages).toContain('CNPJ 12.345.678/0001-95')
    }
  })
  it('donations are gifts with nothing in return, with a way to return one sent by mistake', () => {
    const pt = termsPage(ctx('pt')).body
    expect(pt).toContain('As doações são presentes voluntários para a pessoa física que mantém o projeto')
    expect(pt).toContain('não compram produto, serviço, suporte, prioridade nem posição na vitrine')
    expect(pt).toContain('combinar a devolução')
    expect(termsPage(ctx('en')).body).toContain('Donations are voluntary gifts to the private individual')
    expect(termsPage(ctx('pt', NO_SUPPORT)).body).not.toContain('presentes voluntários')
    expect(transparencyPage(ctx('pt')).body).toContain('presentes voluntários, sem contrapartida')
    expect(privacyPage(ctx('pt')).body).toContain('<h2>7. Doações</h2>')
    expect(privacyPage(ctx('pt')).body).toMatch(/Doações por Pix [^<]*vão para a conta da pessoa responsável \(item 1\)/)
    expect(TEXTS['supportPage.donateSub'][0]).toContain('pessoa física')
    expect(TEXTS['support.note'][1]).toContain('buys nothing in return')
    // Nothing for sale is announced on /support until there is a company.
    expect(Object.keys(TEXTS)).not.toContain('supportPage.soonSub')
  })
  it('terms cover the third-party projects, the specialist, backups, seals, a free service and severability', () => {
    const pt = termsPage(ctx('pt')).body
    for (const s of [
      'licença MIT',
      'não controla esses projetos',
      'podem estar erradas ou desatualizadas',
      'O pedido de retirada feito pelo autor é atendido sem precisar de motivo',
      'As sugestões do especialista',
      'Não são recomendação profissional',
      'quem escreve as respostas é a IA',
      'cópia de segurança',
      'checagens automáticas e limitadas',
      'podem mudar, ficar fora do ar ou ser encerrados a qualquer momento',
      'o restante continua valendo',
      'nem endossado por eles',
    ])
      expect(pt).toContain(s)
    expect(pt).toContain('href="https://github.com/Howlks/specialist-gerenciador"')
    const en = termsPage(ctx('en')).body
    for (const s of ['MIT license', 'has no control over these projects', "The specialist's suggestions", 'not professional advice', 'Back up your files', 'the rest still applies']) expect(en).toContain(s)
    expect(consecutive(numbers(pt)) && consecutive(numbers(en))).toBe(true)
  })
})

describe('privacy: links to GitHub and the GitHub username (R23)', () => {
  it('a click on a link to GitHub tells GitHub the site address, the domain only, and we count nothing; the username stays in the browser', () => {
    const site = { brand: { name: 'X', url: 'https://example.org' } }
    const pt = privacyPage(ctx('pt', site)).body
    const en = privacyPage(ctx('en', site)).body
    expect(pt).toContain('Quando você clica num link para o GitHub, o navegador conta ao GitHub o endereço do site (example.org), só o domínio, e não a página em que você estava.')
    expect(pt).toContain('Nós não contamos esses cliques nem essas visitas.')
    expect(pt).toContain('Se você digitar o seu usuário do GitHub na página "Minha conta", ele fica só neste navegador: não vai para o seu Drive nem para nós.')
    expect(en).toContain("When you click a link to GitHub, your browser tells GitHub the website's address (example.org), only the domain and not the page you were on.")
    expect(en).toContain("We don't count these clicks or visits.")
    expect(en).toContain('If you type your GitHub username on the "My account" page, it stays only in this browser: it goes neither to your Drive nor to us.')
  })
})
