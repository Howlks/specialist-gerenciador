/** @vitest-environment jsdom */
// The label next to the seal and the date line of the analysis (drawer-and-media.md R12, security-phase-2 R13 and R15).
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { securityLabel } from '@specialist-agent/core/filters'
import type { CatalogItem } from '../../src/shared/catalog'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { SecuritySection } from '../../src/interface/src/features/drawer/SecuritySection'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

afterEach(cleanup)

const COMMIT = 'c0ffee1' + '0'.repeat(33)

async function show(lang: 'pt' | 'en', pick: (items: CatalogItem[]) => CatalogItem, installed?: { npm: string; version: string }) {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang })
  const item = pick(boot.catalog.items as CatalogItem[])
  render(
    <AppProvider store={store} api={api}>
      <SecuritySection item={item} installed={installed} />
    </AppProvider>,
  )
  return item
}

/** A catalog item whose seal is not risco, with the analysis changed by `security`. */
const withSecurity = (security: (s: NonNullable<CatalogItem['security']>) => NonNullable<CatalogItem['security']>) => (items: CatalogItem[]) => {
  const m = items.find((x) => x.security?.level === 'ok' && !x.security.reviewed && x.i.t === 'cmd' && securityLabel(x) === 'analyzed')!
  return { ...m, security: security({ ...m.security!, reviewed: undefined }) }
}

/** What the scan writes when it could not read the code: the check has no result and the reading says so. */
const unreadCode = (s: NonNullable<CatalogItem['security']>) => ({ ...s, reading: { read: 0, large: 0, overLimit: 0, binaries: 0, otherSource: 0, coverage: 'none' }, checks: s.checks.map((c) => (c.id === 'conteudo' ? { ...c, ok: null } : c)) })

const LABELS = {
  pt: ['Bloqueado pela curadoria', 'Código não lido', 'Instala uma versão fixa', 'Pode instalar uma versão mais nova'],
  en: ['Blocked by curation', 'Code not read', 'Installs a pinned version', 'May install a newer version'],
} as const

describe('the label next to the seal', () => {
  test.each(['pt', 'en'] as const)('each label with its tooltip, in %s', async (lang) => {
    const cases: [number, (items: CatalogItem[]) => CatalogItem][] = [
      [0, withSecurity((s) => ({ ...s, reviewed: { blocked: true } }))],
      [1, withSecurity(unreadCode)],
      // The released commit of a skill folder (the demo gives the roblox skill one).
      [2, (items) => items.find((x) => x.id === 'roblox')!],
      [3, withSecurity((s) => s)],
    ]
    for (const [i, pick] of cases) {
      await show(lang, pick)
      const pill = screen.getByText(LABELS[lang][i]!)
      expect(pill.getAttribute('title')).toBeTruthy()
      for (const other of LABELS[lang].filter((_, j) => j !== i)) expect(screen.queryByText(other)).toBeNull()
      cleanup()
    }
  })

  test('the badge of a card: "Código não lido" in the place of "Analisado", beside "Revise antes"', async () => {
    const unread = (level: string) => withSecurity((s) => ({ ...unreadCode(s), level }) as typeof s)
    await show('pt', unread('ok'))
    expect(screen.getAllByText('Código não lido')).toHaveLength(1)
    expect(screen.queryByText('Analisado')).toBeNull()
    cleanup()
    await show('pt', unread('warning'))
    expect(screen.getByText('Revise antes')).toBeTruthy()
    expect(screen.getAllByText('Código não lido')).toHaveLength(1)
  })

  test('an npm program at another version than the one the app installs never shows as analyzed', async () => {
    const pinned = (level: string) => (items: CatalogItem[]) => ({ ...withSecurity((s) => ({ ...s, level }) as typeof s)(items), i: { t: 'cmd', c: ['npm install -g sobe@1.2.3'] } }) as CatalogItem
    await show('pt', pinned('ok'), { npm: 'sobe', version: '1.3.0' })
    expect(screen.queryByText('Analisado')).toBeNull()
    expect(screen.queryByText('Pode instalar uma versão mais nova')).toBeNull()
    expect(screen.getByText('Versão não analisada')).toBeTruthy()
    expect(screen.getByText(/Você tem a versão 1\.3\.0, e o app instala a 1\.2\.3/)).toBeTruthy()
    cleanup()
    await show('en', pinned('warning'), { npm: 'sobe', version: '1.3.0' })
    expect(screen.getByText('Version not analyzed')).toBeTruthy()
    expect(screen.getByText('Review first')).toBeTruthy()
    cleanup()
    await show('pt', pinned('ok'), { npm: 'sobe', version: '1.2.3' })
    expect(screen.getByText('Analisado')).toBeTruthy()
    expect(screen.queryByText('Versão não analisada')).toBeNull()
  })

  test('risco: no second pill, the seal already says it', async () => {
    const m = await show('pt', withSecurity((s) => ({ ...s, level: 'risk' })))
    expect(securityLabel(m)).toBe('risk')
    for (const label of LABELS.pt) expect(screen.queryByText(label)).toBeNull()
  })
})

describe('the date line', () => {
  test('with security.commit: the date and the first 7 hex of the commit, in pt and en', async () => {
    await show('pt', withSecurity((s) => ({ ...s, checkedAt: '2026-11-03', commit: COMMIT })))
    expect(screen.getByText('analisado em 3 de novembro de 2026, no commit c0ffee1')).toBeTruthy()
    cleanup()
    await show('en', withSecurity((s) => ({ ...s, checkedAt: '2026-11-03', commit: COMMIT })))
    expect(screen.getByText('analyzed on November 3, 2026, at commit c0ffee1')).toBeTruthy()
  })

  test('without security.commit: only the date', async () => {
    await show('pt', withSecurity((s) => ({ ...s, checkedAt: '2026-11-03', commit: undefined })))
    expect(screen.getByText('analisado em 3 de novembro de 2026')).toBeTruthy()
    expect(screen.queryByText(/no commit/)).toBeNull()
    cleanup()
    await show('en', withSecurity((s) => ({ ...s, checkedAt: '2026-11-03', commit: undefined })))
    expect(screen.getByText('analyzed on November 3, 2026')).toBeTruthy()
  })
})

describe('what was read (R12)', () => {
  const reading = { read: 12, large: 3, overLimit: 0, binaries: 1, otherSource: 0, coverage: 'partial', source: 'outside' }

  test('the block, in pt and en, and the content check speaks of code', async () => {
    await show('pt', withSecurity((s) => ({ ...s, reading })))
    expect(screen.getByText('O que foi lido')).toBeTruthy()
    expect(screen.getByText(/Leitura parcial: 12 arquivos\. Ficou de fora: 3 arquivos com mais de 300 KB; 1 programa já compilado\./)).toBeTruthy()
    expect(screen.getByText('Código do repositório analisado')).toBeTruthy()
    cleanup()
    await show('en', withSecurity((s) => ({ ...s, reading })))
    expect(screen.getByText(/Partial reading: 12 files\. Left out: 3 files over 300 KB; 1 compiled program\./)).toBeTruthy()
    expect(screen.getByText('Repository code analyzed')).toBeTruthy()
  })

  test('without security.reading there is no block', async () => {
    await show('pt', withSecurity((s) => ({ ...s, reading: undefined })))
    expect(screen.queryByText('O que foi lido')).toBeNull()
  })
})

test('the origin of the npm packages, in pt and en, and nothing without security.packages (package-provenance R4)', async () => {
  const packages = [{ package: 'npm:x@1.0.0', provenance: 'declared', builtFrom: 'other/repo' }]
  await show('pt', withSecurity((s) => ({ ...s, packages })))
  expect(screen.getByText('Origem dos pacotes')).toBeTruthy()
  expect(screen.getByText(/um repositório diferente do deste projeto/)).toBeTruthy()
  cleanup()
  await show('en', withSecurity((s) => ({ ...s, packages })))
  expect(screen.getByText('This is what npm declares. The signature was not checked.')).toBeTruthy()
  cleanup()
  await show('pt', withSecurity((s) => ({ ...s, packages: undefined })))
  expect(screen.queryByText('Origem dos pacotes')).toBeNull()
})
