/** @vitest-environment jsdom */
// The analysis of what is outside the catalog, in the window (manager/analyze-in-the-window.md): where the button is, the
// question before anything, what each answer sends, and a result that shows someone else's text only as text.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { AnalysisErrorCode, AnalysisResult, AnalysisView, Lang } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { drawerTabs } from '../../src/interface/src/features/drawer/ItemDrawer'
import { en, pt } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function setup(lang: Lang = 'pt', analyze?: SaApi['analyze'], stopAnalysis?: SaApi['stopAnalysis']) {
  const demo = createDemoApi()
  const store = createStore({ ...initialState(await demo.boot()), lang, view: 'installed' })
  const sent: unknown[][] = []
  const api = { ...demo, analyze: async (...args: Parameters<SaApi['analyze']>) => (sent.push(args), (analyze ?? demo.analyze)(...args)), ...(stopAnalysis ? { stopAnalysis } : {}) } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  return { store, sent }
}

const HTML = '<img src=x onerror=alert(1)>'
const VIEW: AnalysisView = {
  date: '2026-12-25',
  repo: 'owner/repo',
  commit: 'a'.repeat(40),
  reading: { files: ['SKILL.md', HTML], more: 7, agents: ['SKILL.md'], large: 1, overLimit: 0, binaries: 0, otherSource: 2, skipped: 0, links: 0, partial: true },
  level: 'warning',
  label: 'analyzed',
  layers: [{ id: 'instalacao', read: false, findings: 0 }, { id: 'codigo', read: true, findings: 1 }, { id: 'pacotes', read: false, findings: 0 }],
  checks: [{ id: 'comandos', ok: true }, { id: 'conteudo', ok: false }, { id: 'licenca', ok: null }],
  findings: [{ id: 'sudo', level: 'warning', file: 'run.sh', line: 4, excerpt: HTML }],
  unchecked: [{ eco: 'npm', name: 'x', version: '1.0.0' }],
  facts: null,
  install: { policyInvalid: true, refused: [{ name: 'owner/repo', why: { pt: 'o dono owner é proibido', en: 'the owner owner is forbidden' }, file: '~/.specialist-agent/policy.json' }], blocked: [{ name: 'Item', note: { pt: 'motivo', en: 'reason' } }] },
}

afterEach(cleanup)

const securityOf = async (name: string, tab: string) => {
  const drawer = await screen.findByRole('dialog', { name })
  fireEvent.click(within(drawer).getByRole('tab', { name: tab }))
  return drawer
}

describe('in the drawer of an installed thing (R3 to R5)', () => {
  test('the question comes first; "sem rede" sends false, "Analisar" sends true, and cancel sends nothing', async () => {
    const { store, sent } = await setup()
    store.set({ drawer: { key: 'skill:commit-helper' } })
    const drawer = await securityOf('commit-helper', 'Segurança')
    fireEvent.click(within(drawer).getByRole('button', { name: 'Analisar neste computador' }))
    let box = await screen.findByRole('dialog', { name: 'Analisar commit-helper?' })
    expect(within(box).getByText(/^Para o npm, o PyPI e o OSV/)).toBeTruthy()
    expect(within(box).queryByText(/^Para o GitHub/)).toBeNull()
    fireEvent.click(within(box).getByRole('button', { name: 'Cancelar' }))
    expect(sent).toEqual([])
    fireEvent.click(within(drawer).getByRole('button', { name: 'Analisar neste computador' }))
    box = await screen.findByRole('dialog', { name: 'Analisar commit-helper?' })
    fireEvent.click(within(box).getByRole('button', { name: 'Analisar sem rede' }))
    expect(within(drawer).getByRole('status').textContent).toBe(pt['ana.wait'])
    fireEvent.click(await within(drawer).findByRole('button', { name: 'Analisar de novo' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Analisar commit-helper?' })).getByRole('button', { name: 'Analisar' }))
    expect(sent).toEqual([[{ key: 'skill:commit-helper' }, false], [{ key: 'skill:commit-helper' }, true]])
    expect(await within(drawer).findByText('SKILL.md:14')).toBeTruthy()
    // The result stays in the tab, and says when the item is no longer the one analyzed.
    expect(within(drawer).queryByText(pt['ana.old'])).toBeNull()
    const scan = store.get().scan
    store.set({ scan: { ...scan, entries: scan.entries.map((e) => (e.key === 'skill:commit-helper' ? { ...e, version: '9.9.9' } : e)) } })
    expect(await within(drawer).findByText(pt['ana.old'])).toBeTruthy()
  })

  test('the tab is there only outside the catalog, for what has something to read', () => {
    const base = { id: 'x', key: 'x', kind: 'x', name: 'x', enabled: null, can: { toggle: false, update: false, remove: false, open: false } } as const
    const has = (source: never, itemId: string | null = null) => drawerTabs({ entry: { ...base, source, itemId } as never, item: null, lang: 'pt', scan: { statuses: {}, previous: {} } }).some((t) => t.id === 'security')
    for (const source of ['plugin', 'skill', 'agent', 'mcp', 'folder']) expect(has(source as never), source).toBe(true)
    for (const source of ['program', 'manual']) expect(has(source as never), source).toBe(false)
    expect(has('skill' as never, 'n8n')).toBe(false)
  })
})

describe('"Analisar um endereço" (R6)', () => {
  const open = async (lang: Lang, analyze?: SaApi['analyze']) => {
    const s = await setup(lang, analyze)
    const d = lang === 'pt' ? pt : en
    fireEvent.click(await screen.findByRole('button', { name: d['ana.address'] as string }))
    const drawer = await screen.findByRole('dialog', { name: d['ana.address'] as string })
    const field = within(drawer).getByRole('textbox', { name: d['ana.url'] as string }) as HTMLInputElement
    const send = async (value: string) => {
      fireEvent.change(field, { target: { value } })
      fireEvent.click(within(drawer).getByRole('button', { name: d['ana.go'] as string }))
    }
    return { ...s, drawer, field, send }
  }

  test('an address in another format is refused in the field, with nothing asked', async () => {
    const { drawer, field, send, sent } = await open('pt')
    await send('https://github.com/owner/repo/tree/main/x')
    expect(within(drawer).getByRole('alert').textContent).toBe(pt['ana.err.address'])
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByRole('dialog', { name: /^Analisar .*\?$/ })).toBeNull()
    expect(sent).toEqual([])
  })

  test('the question lists GitHub and has no way without network; the result shows everything, as text', async () => {
    const { drawer, send, sent } = await open('en', async () => ({ ok: true, analysis: VIEW }))
    await send(' https://github.com/owner/repo.git ')
    const box = await screen.findByRole('dialog', { name: 'Analyze owner/repo?' })
    expect(within(box).getByText(/^To GitHub/)).toBeTruthy()
    expect(within(box).queryByRole('button', { name: 'Analyze without network' })).toBeNull()
    fireEvent.click(within(box).getByRole('button', { name: 'Analyze' }))
    await waitFor(() => expect(within(drawer).getByText('run.sh:4')).toBeTruthy())
    expect(sent).toEqual([[{ url: 'https://github.com/owner/repo' }, true]])
    expect(document.querySelector('img[src="x"]')).toBeNull()
    expect(within(drawer).getAllByText(HTML)).toHaveLength(2)
    const text = drawer.textContent!
    for (const part of ['at commit aaaaaaa', 'Curation did not review it', '9 files read', 'and 7 more', '1 file over 300 KB; 2 code files', 'npm:x@1.0.0', 'the owner owner is forbidden', 'Item: reason', en['ana.policyInvalid'], en['ana.noFacts'], en['ana.foot']]) expect(text).toContain(part)
    expect(within(drawer).getByText('Packages').nextSibling!.textContent).toBe('not checked')
  })

  test('each reason for no result is said in words, in both languages, and a broken call too', async () => {
    const codes: AnalysisErrorCode[] = ['busy', 'no-files', 'address', 'needs-network', 'offline', 'unreadable', 'stopped']
    for (const d of [pt, en] as Record<string, unknown>[]) for (const c of [...codes, 'failed']) expect(typeof d[`ana.err.${c}`], c).toBe('string')
    const { drawer, send } = await open('pt', async () => Promise.reject(new TypeError('x')))
    await send('https://github.com/owner/repo')
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Analisar owner/repo?' })).getByRole('button', { name: 'Analisar' }))
    expect((await within(drawer).findByRole('alert')).textContent).toBe(pt['ana.err.failed'])
  })
})

describe('stop (R10)', () => {
  const start = async (drawer: HTMLElement) => {
    fireEvent.click(within(drawer).getByRole('button', { name: 'Analisar neste computador' }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Analisar commit-helper?' })).getByRole('button', { name: 'Analisar' }))
  }

  test('the same button stops it, asks once, and says it stopped', async () => {
    let end = (_: AnalysisResult) => {}
    let stops = 0
    const { store } = await setup('pt', () => new Promise((r) => (end = r)), async () => (stops++, true))
    store.set({ drawer: { key: 'skill:commit-helper' } })
    const drawer = await securityOf('commit-helper', 'Segurança')
    const button = within(drawer).getByRole('button', { name: 'Analisar neste computador' })
    await start(drawer)
    expect(button.textContent).toBe(pt['ana.stop'])
    fireEvent.click(button)
    fireEvent.click(button)
    expect(stops).toBe(1)
    expect(button.textContent).toBe(pt['ana.stoppingShort'])
    expect(within(drawer).getByRole('status').textContent).toBe(pt['ana.stopping'])
    end({ ok: false, error: 'stopped' })
    await waitFor(() => expect(button.textContent).toBe(pt['ana.button']))
    expect(within(drawer).getByRole('status').textContent).toBe(pt['ana.err.stopped'])
    expect(within(drawer).queryByRole('alert')).toBeNull()
  })

  test('one that runs in another window can be stopped from the answer that says so', async () => {
    let stops = 0
    const { store } = await setup('pt', async () => ({ ok: false, error: 'busy' }), async () => (stops++, true))
    store.set({ drawer: { key: 'skill:commit-helper' } })
    const drawer = await securityOf('commit-helper', 'Segurança')
    await start(drawer)
    fireEvent.click(within(await within(drawer).findByRole('alert')).getByRole('button', { name: pt['ana.stopOther'] }))
    await waitFor(() => expect(within(drawer).queryByRole('alert')).toBeNull())
    expect(stops).toBe(1)
  })
})

test('no text of the analysis promises anything (R9)', () => {
  for (const d of [pt, en] as Record<string, unknown>[])
    for (const [k, v] of Object.entries(d).filter(([k]) => k.startsWith('ana.')))
      expect(typeof v === 'function' ? (v as (...a: unknown[]) => string)(2, 'x') : v, k).not.toMatch(/segur[oa]|\bsafe|\bsecure\b|garantid|guarantee|verificad|verified/i)
})
