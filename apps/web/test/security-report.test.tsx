// The report of each item, /pt/security/<id> and /security/<id> (docs/specs/site/security-and-seals.md R20 to R23): the
// routes, the commit and the hash, the findings by layer, the links, the metadata and the drawer link to it.
import { act, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import * as en from '@/app/(legal-en)/security/[id]/page'
import * as pt from '@/app/(legal-pt)/pt/security/[id]/page'
import { sitemapXml } from '@/features/files/public-files'
import { SecurityReport } from '@/features/security/SecurityReport'
import { SecuritySection } from '@/features/security/SecuritySection'
import { ITEMS, itemById, type Item } from '@/lib/catalog'
import { publicConfig } from '@/lib/data.server'
import { reportLink } from '@/lib/pages'
import { changeState } from '@/lib/state'
import { runsPackage } from '@specialist-agent/core/security-layers'
import { Providers } from './support'

const COMMIT = '2129cb698e2d84db817eeb381d24d0c770a4d7fd'
const SHA = '15696f6d99ab2b1b534595fa4ea8734936f7f5d2c56715ee86a565c6e22743a4'
const CHECKS = ['origem', 'licenca', 'manutencao', 'popular', 'comunidade', 'oficial', 'comandos', 'conteudo']
const security = (over: object = {}, ok: Record<string, boolean | null> = {}) => ({
  level: 'warning',
  checkedAt: '2026-11-01',
  commit: COMMIT,
  files: 1632,
  filesSha256: SHA,
  reading: { read: ok.conteudo === null ? 0 : 1632, large: 0, overLimit: 0, binaries: 0, otherSource: 0, coverage: ok.conteudo === null ? 'none' : 'full', source: 'outside' },
  checks: CHECKS.map((id) => ({ id, ok: id in ok ? ok[id]! : true })),
  findings: [
    { id: 'sudo', level: 'warning' },
    // The catalog never carries a snippet or a line (R23), but the page must not show one if it did.
    { id: 'credenciais', level: 'warning', file: 'skills/a/SKILL.md', linha: 42, trecho: 'SNIPPET-NEVER-SHOWN' },
    { id: 'hooks', level: 'info', file: 'hooks/hooks.json' },
    { id: 'novo', level: 'warning' },
  ],
  ...over,
})
// A plugin through a marketplace: its plan runs no package.
const PLUGIN = itemById('superpowers')!
const withSecurity = (base: Item, s: object | undefined) => ({ ...base, security: s }) as Item
const show = (item: Item, lang: 'pt' | 'en' = 'pt') => render(<SecurityReport item={item} lang={lang} />)
const layers = (c: HTMLElement) => [...c.querySelectorAll('[data-layer]')].map((l) => ({ id: l.getAttribute('data-layer'), read: l.getAttribute('data-read'), text: l.textContent ?? '' }))

afterEach(() => act(() => changeState((e) => ({ ...e, lang: 'pt' }))))

describe('routes (R20)', () => {
  it('one static page per item in each language, and no other', async () => {
    const ids = ITEMS.map((m) => ({ id: m.id }))
    expect(pt.generateStaticParams()).toEqual(ids)
    expect(en.generateStaticParams()).toEqual(ids)
    expect(pt.dynamicParams).toBe(false)
    expect(en.dynamicParams).toBe(false)
    await expect(pt.default({ params: Promise.resolve({ id: 'no-such-item' }) })).rejects.toThrow()
    await expect(en.default({ params: Promise.resolve({ id: 'no-such-item' }) })).rejects.toThrow()
    // Each route renders the report in its own language.
    expect((await pt.default({ params: Promise.resolve({ id: 'superpowers' }) })).props).toMatchObject({ lang: 'pt' })
    expect((await en.default({ params: Promise.resolve({ id: 'superpowers' }) })).props).toMatchObject({ lang: 'en' })
    expect(reportLink('superpowers', 'pt')).toBe('/pt/security/superpowers')
    expect(reportLink('superpowers', 'en')).toBe('/security/superpowers')
  })
  it('the metadata names the item and points at both languages; the reports are not in the sitemap', async () => {
    const url = String(publicConfig().brand.url).replace(/\/$/, '')
    const m = await en.generateMetadata({ params: Promise.resolve({ id: 'superpowers' }) })
    expect(String(m.title)).toContain(PLUGIN.name)
    expect(m.alternates?.canonical).toBe(`${url}/security/superpowers`)
    expect(m.alternates?.languages).toMatchObject({ 'pt-BR': `${url}/pt/security/superpowers`, en: `${url}/security/superpowers`, 'x-default': `${url}/pt/security/superpowers` })
    expect((await pt.generateMetadata({ params: Promise.resolve({ id: 'superpowers' }) })).alternates?.canonical).toBe(`${url}/pt/security/superpowers`)
    expect(sitemapXml(url, '2026-12-11', [])).not.toContain('/security/')
  })
  it('the language link goes to the same report, and a link goes back to the item page', () => {
    const { container, unmount } = show(withSecurity(PLUGIN, security()))
    expect(container.querySelector('a[hreflang="en"]')?.getAttribute('href')).toBe('/security/superpowers')
    expect(screen.getByRole('link', { name: 'Ver a página do item' }).getAttribute('href')).toBe('/items/superpowers?lang=pt')
    unmount()
    const english = show(withSecurity(PLUGIN, security()), 'en')
    expect(english.container.querySelector('a[hreflang="pt-BR"]')?.getAttribute('href')).toBe('/pt/security/superpowers')
    expect(screen.getByRole('link', { name: 'See the item page' }).getAttribute('href')).toBe('/items/superpowers?lang=en')
  })
})

describe('what was read (R21)', () => {
  it('the summary, the label as text, the full commit with its link, the files read and the hash', () => {
    const { container } = show(withSecurity(PLUGIN, security()))
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`Relatório da análise: ${PLUGIN.name}`)
    const body = container.textContent ?? ''
    expect(body).toContain('A análise automática achou pontos para você revisar antes de instalar.')
    expect(body).toMatch(/Analisado em .+\./)
    expect(body).toContain('Pode instalar uma versão mais nova')
    expect(body).toContain('a instalação pega a versão mais recente do autor')
    const commit = screen.getByText(COMMIT)
    expect(commit.tagName).toBe('CODE')
    expect(commit.closest('a')?.getAttribute('href')).toBe(`https://github.com/${PLUGIN.repo}/tree/${COMMIT}`)
    expect(commit.closest('a')?.textContent).toContain('ver no GitHub')
    expect(screen.getByRole('heading', { level: 2, name: 'O que foi lido' })).toBeTruthy()
    expect(body).toContain('1.632')
    expect(screen.getByText(SHA).tagName).toBe('CODE')
    expect(body).toContain('em ordem de caminho')
  })
  it('the curation note, and the summary says the curation set the level', () => {
    const { container } = show(withSecurity(PLUGIN, security({ reviewed: { level: 'ok', note: 'O aviso vem de outro plugin.' } })))
    expect(container.textContent).toContain('A curadoria revisou a análise e não achou problemas.')
    expect(container.textContent).toContain('O aviso vem de outro plugin.')
    // Curation kept the level: the summary still says it reviewed (R4).
    expect(show(withSecurity(PLUGIN, security({ reviewed: { level: 'warning', note: '' } }))).container.textContent).toContain('Revisado pela curadoria.')
  })
  // 122 of the 144 items have their code read with no released commit yet (security-phase-2 R17).
  const unreleased = { commit: undefined, files: undefined, filesSha256: undefined, reading: { read: 232, coverage: 'full' } }
  it('the code read with no released commit: says the commit is not released, with the files read, and no link or hash', () => {
    const { container } = show(withSecurity(PLUGIN, security(unreleased)))
    expect(container.textContent).toContain('O commit lido ainda não foi liberado')
    expect(container.textContent).toContain('232')
    expect(container.querySelector('a[href^="https://github.com/"]')).toBeNull()
    expect(container.textContent).not.toContain('sha256')
    expect(container.textContent).not.toContain('O código não foi lido')
  })
  it('the code not read: says so, with no file count', () => {
    const { container } = show(withSecurity(PLUGIN, security({ ...unreleased, reading: { read: 0, coverage: 'none' } }, { conteudo: null })))
    expect(container.textContent).toContain('O código não foi lido')
    expect(container.textContent).not.toContain('232')
    expect(container.textContent).not.toContain('ainda não foi liberado')
  })
  it('a commit that is not 40 hex does not show', () => {
    const { container } = show(withSecurity(PLUGIN, security({ commit: 'b5b01ac4f889' })))
    expect(container.textContent).toContain('O commit lido ainda não foi liberado')
    expect(container.textContent).not.toContain('b5b01ac4f889')
  })
  it('without `security`, says it was not analyzed and shows no layer', () => {
    const { container } = show(withSecurity(PLUGIN, undefined))
    expect(container.textContent).toContain('Este item ainda não foi analisado.')
    expect(layers(container)).toEqual([])
  })
})

describe('findings by layer (R22, R23)', () => {
  it('the layers in order, each with its findings or "Nenhum aviso", and no `pacotes` for a plan with no package', () => {
    const { container } = show(withSecurity(PLUGIN, security()))
    const list = layers(container)
    expect(list.map((l) => [l.id, l.read])).toEqual([['instalacao', 'true'], ['instrucoes', 'true'], ['codigo', 'true'], ['reputacao', 'true']])
    const [inst, instr, code, rep] = list
    expect(inst!.text).toContain('Conferido')
    expect(inst!.text).toContain('Pede a senha de administrador do computador.')
    expect(instr!.text).toContain('skills/a/SKILL.md')
    expect(code!.text).toContain('hooks/hooks.json')
    // Read this time: no word about an earlier reading.
    expect(code!.text).not.toContain('leitura anterior')
    expect(rep!.text).toContain('Projeto novo, com menos de 500 estrelas.')
    const empty = show(withSecurity(PLUGIN, security({ findings: [] })))
    expect(layers(empty.container).every((l) => l.text.includes('Nenhum aviso.'))).toBe(true)
  })
  it('a layer that did not run is "Não conferido", and still lists a finding it has', () => {
    const { container } = show(withSecurity(PLUGIN, security({}, { conteudo: null })))
    const list = layers(container)
    expect(list.filter((l) => l.read === 'false').map((l) => l.id)).toEqual(['instrucoes', 'codigo'])
    const code = within(container.querySelector('[data-layer="codigo"]') as HTMLElement)
    expect(code.getByText('Não conferido')).toBeTruthy()
    expect(code.getByText('hooks/hooks.json').tagName).toBe('CODE')
    expect(list.find((l) => l.id === 'codigo')!.text).not.toContain('leitura anterior')
    // Said once, above the layers, with the commit it comes from.
    expect(container.textContent).toContain('O código não foi lido na última análise. O resultado mostrado vem de uma leitura anterior, do commit 2129cb6 (1.632 arquivos).')
    const unreleasedToo = show(withSecurity(PLUGIN, security({ commit: undefined, files: undefined, filesSha256: undefined }, { conteudo: null })))
    expect(layers(unreleasedToo.container).find((l) => l.id === 'codigo')!.text).toContain('Os avisos abaixo vêm de uma leitura anterior.')
    // A layer not read and with no finding never says "Nenhum aviso".
    const empty = layers(show(withSecurity(PLUGIN, security({ findings: [] }, { conteudo: null }))).container)
    for (const id of ['instrucoes', 'codigo']) expect(empty.find((l) => l.id === id)!.text, id).not.toContain('Nenhum aviso')
    expect(empty.find((l) => l.id === 'codigo')!.text).not.toContain('leitura anterior')
  })
  it('`pacotes` shows when the plan runs a package, or when a finding names one, with its package and advisories', () => {
    const npx = ITEMS.find((m) => runsPackage(m.i))!
    expect(npx).toBeTruthy()
    const ran = show(withSecurity(npx, security({ findings: [] })))
    expect(layers(ran.container).map((l) => l.id)).toEqual(['instalacao', 'instrucoes', 'codigo', 'pacotes', 'reputacao'])
    ran.unmount()
    const cited = show(withSecurity(PLUGIN, security({ findings: [{ id: 'pacote-vulneravel', level: 'warning', package: 'npm:x@1.0.0', advisories: ['GHSA-aaaa-bbbb-cccc', 'CVE-2026-1'] }] })))
    const pkgs = within(cited.container.querySelector('[data-layer="pacotes"]') as HTMLElement)
    expect(pkgs.getByText('npm:x@1.0.0').tagName).toBe('CODE')
    expect(pkgs.getByText('CVE-2026-1').tagName).toBe('CODE')
  })
  it('never a snippet or a line', () => {
    const { container } = show(withSecurity(PLUGIN, security()))
    expect(container.innerHTML).not.toContain('SNIPPET-NEVER-SHOWN')
    const finding = [...container.querySelectorAll('li')].find((li) => li.textContent?.includes('skills/a/SKILL.md'))!
    expect(finding.textContent).not.toContain('42')
  })
  it('in English', () => {
    const { container } = show(withSecurity(PLUGIN, security({}, { conteudo: null })), 'en')
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`Analysis report: ${PLUGIN.name}`)
    expect(container.textContent).toContain('1,632')
    expect(container.textContent).toContain('Not checked')
    expect(container.textContent).toContain('Install commands')
    // With no code read, the label is nao-analisado.
    expect(container.textContent).toContain('Code not read.')
  })
})

describe('the drawer links to the report (R5)', () => {
  it('in the current language', () => {
    const shown = () =>
      render(
        <Providers>
          <SecuritySection item={withSecurity(PLUGIN, security())} />
        </Providers>,
      )
    const a = shown()
    expect(screen.getByRole('link', { name: 'Ver o relatório completo' }).getAttribute('href')).toBe('/pt/security/superpowers')
    a.unmount()
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    shown()
    expect(screen.getByRole('link', { name: 'See the full report' }).getAttribute('href')).toBe('/security/superpowers')
  })
})
