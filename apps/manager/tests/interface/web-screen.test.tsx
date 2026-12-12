/** @vitest-environment jsdom */
// "Na web" screen (on-the-web.md): the disabled mark (R14), "Enviar para o Claude.ai" with the guide in place (R10),
// "Já enviei" (R19), "Mudou desde o envio" (R20), "Enviar todas" (R21) and the connectors (R22), in both languages.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { Entry, OS, WebFile, WebRecord } from '../../src/shared/types'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { CLAUDE_CONNECTORS_URL, CLAUDE_SKILLS_URL, remoteConnectorUrl } from '../../src/interface/src/lib/claude-web'
import { ModalRoot } from '../../src/interface/src/features/modals/ModalRoot'
import { WebBody } from '../../src/interface/src/features/web/WebScreen'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'
import { en, pt } from '../../src/interface/src/i18n'

afterEach(cleanup)

const can = { toggle: true, update: false, remove: true, open: true }
const skill = (id: string, enabled = true): Entry => ({ key: 'skill:' + id, source: 'skill', id, name: id, itemId: null, kind: 'skill', enabled, can, path: '/home/u/.claude/skills/' + id })
const plugin = (id: string, skills: string[]): Entry => ({ key: 'plugin:' + id, source: 'plugin', id, name: id, itemId: null, kind: 'plugin', enabled: true, can, inventory: { skills, commands: [], agents: [], mcp: [] } })
const FOLDER = '/home/u/SpecialistAgent/Para a web'
const zip = (name: string, extra: Partial<WebFile> = {}): WebFile => ({ name, file: `${FOLDER}/${name}.zip`, size: 2048, hash: 'h-' + name, ...extra })

/** An agent in memory: webExport builds every skill of the item, webMarkSent marks them; the calls are recorded. */
async function setup({ lang = 'pt' as 'pt' | 'en', os = 'win' as OS, entries = [] as Entry[], web = [] as WebRecord[], copyOk = true, handoff: withHandoff = true } = {}) {
  const demo = createDemoApi()
  const boot = await demo.boot()
  let records = web.map((w) => ({ ...w, files: w.files.map((f) => ({ ...f })) }))
  const skillsOf = (e: Entry) => (e.source === 'skill' ? [e.id] : e.inventory?.skills || [])
  const api = {
    ...demo,
    webList: vi.fn(async () => records),
    webExport: vi.fn(async (key: string) => {
      const e = entries.find((x) => x.key === key)
      if (!e) return { ok: false as const, code: 'no-item' as const }
      const before = records.find((r) => r.key === key)
      // The agent keeps the upload mark; the content did not change here, so a sent skill stays sent.
      const files = skillsOf(e).map((n) => before?.files.find((f) => f.name === n && f.sentAt) || { ...zip(n), state: 'new' as const })
      records = [{ key, name: e.name, itemId: null, files, at: '2026-12-01' }, ...records.filter((r) => r.key !== key)]
      return { ok: true as const, files, folder: FOLDER }
    }),
    webMarkSent: vi.fn(async (key: string, names: string[], on: boolean) => {
      records = records.map((r) => (r.key !== key ? r : { ...r, files: r.files.map((f) => (names.includes(f.name) && on ? { ...f, sentAt: '2026-12-04', state: 'sent' as const } : f)) }))
      return records
    }),
    copy: vi.fn(async (_text: string) => copyOk),
    open: vi.fn(async (_target: unknown) => true),
  }
  // The tab and the copy started on the click (R10): load gets the page after the build, copy gets the text.
  const handoff = { load: vi.fn((_url: string | null) => undefined), copy: vi.fn(async (text: string | null) => text !== null && copyOk) }
  const openOnClick = vi.fn(() => handoff)
  if (withHandoff) Object.assign(api, { openOnClick })
  const base = initialState(boot)
  const store = createStore({ ...base, lang, os, view: 'web', scan: { ...base.scan, entries }, web: records })
  render(
    <AppProvider store={store} api={api as never}>
      <WebBody />
      <ModalRoot />
    </AppProvider>,
  )
  return { api, store, handoff, openOnClick, T: lang === 'pt' ? pt : en }
}

const rowOf = (name: string) => screen.getByText(name).closest('[role="row"]') as HTMLElement
/** A row button by its visible text: the screen reader name adds the skill's or connector's name after :  (R23). */
const btn = (text: string) => new RegExp('^' + text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(: |$)')

test('a disabled skill is still offered with the disabled mark, in both languages (R14)', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const entries = [skill('desligada', false), skill('ligada'), skill('levada', false)]
    const web = [{ key: 'skill:levada', name: 'levada', itemId: null, at: '2026-12-01', files: [zip('levada', { sentAt: '2026-12-01', state: 'sent' })] }]
    const { T } = await setup({ lang, entries, web })
    const mark = lang === 'pt' ? 'desativado' : 'disabled'
    const name = (n: string) => screen.getByText(n).closest('b') as HTMLElement
    expect(within(name('desligada')).getByText(mark).getAttribute('title')).toMatch(lang === 'pt' ? /outra conta/ : /separate account/)
    expect(within(name('levada')).getByText(mark)).toBeTruthy()
    expect(within(name('ligada')).queryByText(mark)).toBeNull()
    // The disabled one has the send button like the enabled one; the sent one is in "Já no Claude.ai".
    expect(screen.getAllByRole('button', { name: btn(T['web.send'] as string) }).length).toBe(2)
    expect(screen.getByText(T['web.sentH'] as string)).toBeTruthy()
    cleanup()
  }
})

test('"Enviar para o Claude.ai": opens the tab on the click, builds, copies the full path, loads the skills page, shows the file and the guide in place (R10)', async () => {
  for (const [lang, os] of [['pt', 'win'], ['en', 'mac'], ['pt', 'linux']] as const) {
    const { api, store, handoff, openOnClick, T } = await setup({ lang, os, entries: [skill('revisar')] })
    fireEvent.click(within(rowOf('revisar')).getByRole('button', { name: btn(T['web.send'] as string) }))
    await waitFor(() => expect(screen.getByText(T['web.guideH'] as string)).toBeTruthy())
    const path = `${FOLDER}/revisar.zip`
    expect(api.webExport).toHaveBeenCalledWith('skill:revisar')
    // The tab and the copy start on the click itself, before the build: the browser neither blocks the tab nor refuses the copy.
    expect(openOnClick.mock.invocationCallOrder[0]!).toBeLessThan(api.webExport.mock.invocationCallOrder[0]!)
    expect(handoff.copy).toHaveBeenCalledWith(path)
    expect(api.copy).not.toHaveBeenCalled()
    expect(handoff.load.mock.calls).toEqual([[CLAUDE_SKILLS_URL]])
    expect(api.open.mock.calls.map((c) => c[0])).toEqual([{ reveal: path }])
    expect(handoff.copy.mock.invocationCallOrder[0]!).toBeLessThan(handoff.load.mock.invocationCallOrder[0]!)
    // The steps for this system, the path and "Já enviei".
    expect(screen.getByText(T['web.g1'] as string)).toBeTruthy()
    expect(screen.getByText(T[os === 'mac' ? 'web.g2mac' : 'web.g2win'] as string)).toBeTruthy()
    expect(screen.getByText(os === 'mac' ? /Cmd\+Shift\+G/ : /Ctrl\+V/)).toBeTruthy()
    expect(screen.getByText(T['web.copied'] as string)).toBeTruthy()
    expect(screen.getByText(path)).toBeTruthy()
    const guide = screen.getByRole('cell', { name: T['web.guideH'] as string })
    fireEvent.click(within(guide).getByRole('button', { name: btn(T['web.markSent'] as string) }))
    await waitFor(() => expect(store.get().webGuide).toBeNull())
    expect(api.webMarkSent).toHaveBeenCalledWith('skill:revisar', ['revisar'], true)
    // Sent: the row moves to "Já no Claude.ai".
    await waitFor(() => expect(within(rowOf('revisar')).getByRole('button', { name: btn(T['web.forget'] as string) })).toBeTruthy())
    cleanup()
  }
})

test('when the browser refuses the copy, the guide says so and offers "Copiar caminho" (R10)', async () => {
  const { api, handoff, T } = await setup({ entries: [skill('revisar')], copyOk: false })
  fireEvent.click(screen.getByRole('button', { name: btn(T['web.send'] as string) }))
  await waitFor(() => expect(screen.getByText(T['web.copyFail'] as string)).toBeTruthy())
  expect(handoff.copy).toHaveBeenCalledWith(`${FOLDER}/revisar.zip`)
  fireEvent.click(screen.getByRole('button', { name: T['web.copyPath'] as string }))
  await waitFor(() => expect(api.copy).toHaveBeenCalledTimes(1))
  expect(api.copy).toHaveBeenLastCalledWith(`${FOLDER}/revisar.zip`)
})

test('a window without the click tab (the demo) copies first and then opens the page, as before (R10)', async () => {
  const { api, T } = await setup({ entries: [skill('revisar')], handoff: false })
  fireEvent.click(screen.getByRole('button', { name: btn(T['web.send'] as string) }))
  await waitFor(() => expect(screen.getByText(T['web.guideH'] as string)).toBeTruthy())
  const path = `${FOLDER}/revisar.zip`
  expect(api.copy).toHaveBeenCalledWith(path)
  expect(api.open.mock.calls.map((c) => c[0])).toEqual([{ url: CLAUDE_SKILLS_URL }, { reveal: path }])
  expect(api.copy.mock.invocationCallOrder[0]!).toBeLessThan(api.open.mock.invocationCallOrder[0]!)
})

test('without the window key nothing is copied or opened, and the tab of the click closes (R10, R12)', async () => {
  const { api, handoff, T, store } = await setup({ entries: [skill('revisar')] })
  api.webExport.mockResolvedValueOnce(null as never)
  fireEvent.click(screen.getByRole('button', { name: btn(T['web.send'] as string) }))
  await waitFor(() => expect(handoff.load).toHaveBeenCalledWith(null))
  expect(handoff.copy).toHaveBeenCalledWith(null)
  expect(api.copy).not.toHaveBeenCalled()
  expect(api.open).not.toHaveBeenCalled()
  expect(store.get().webGuide).toBeNull()
})

test('a window known to lack the key opens no tab at all, not even for a moment, on either button (R10, R21)', async () => {
  const entries = [skill('revisar'), skill('outra')]
  const { api, openOnClick, T, store } = await setup({ entries })
  store.set({ needWindow: true })
  api.webExport.mockResolvedValue(null as never)
  fireEvent.click(within(rowOf('revisar')).getByRole('button', { name: btn(T['web.send'] as string) }))
  await waitFor(() => expect(api.webExport).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByRole('button', { name: (T['web.sendAll'] as (n: number) => string)(2) }))
  await waitFor(() => expect(api.webExport).toHaveBeenCalledTimes(2))
  expect(openOnClick).not.toHaveBeenCalled()
  expect(api.copy).not.toHaveBeenCalled()
  expect(api.open).not.toHaveBeenCalled()
})

test('"Enviar todas (n)": builds every pending item, copies the folder, opens it and the skills page, and lists one "Já enviei" per file (R21)', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const entries = [skill('a'), plugin('p@m', ['b', 'c'])]
    const web = [{ key: 'plugin:p@m', name: 'p', itemId: null, at: '2026-11-01', files: [zip('c', { sentAt: '2026-11-01', state: 'sent' })] }]
    const { api, handoff, openOnClick, T } = await setup({ lang, entries, web })
    // a and b are pending; c is already in Claude.ai.
    fireEvent.click(screen.getByRole('button', { name: (T['web.sendAll'] as (n: number) => string)(2) }))
    const dialog = await screen.findByRole('dialog')
    expect(api.webExport.mock.calls.map((c) => c[0]).sort()).toEqual(['plugin:p@m', 'skill:a'])
    expect(openOnClick.mock.invocationCallOrder[0]!).toBeLessThan(api.webExport.mock.invocationCallOrder[0]!)
    expect(handoff.copy).toHaveBeenCalledWith(FOLDER)
    expect(handoff.load.mock.calls).toEqual([[CLAUDE_SKILLS_URL]])
    expect(api.open.mock.calls.map((c) => c[0])).toEqual([{ path: FOLDER }])
    expect(within(dialog).getByText(T['web.copiedFolder'] as string)).toBeTruthy()
    expect(within(dialog).getByText(T['web.g3Many'] as string)).toBeTruthy()
    const items = within(dialog).getAllByRole('listitem').filter((li) => li.textContent?.includes('.zip'))
    expect(items.map((li) => within(li).getByText(/\.zip$/).textContent).sort()).toEqual(['a.zip', 'b.zip'])
    fireEvent.click(within(items.find((li) => li.textContent?.includes('b.zip'))!).getByRole('button', { name: btn(T['web.markSent'] as string) }))
    await waitFor(() => expect(api.webMarkSent).toHaveBeenCalledWith('plugin:p@m', ['b'], true))
    await waitFor(() => expect(within(dialog).getByText(T['web.sentOk'] as string)).toBeTruthy())
    cleanup()
  }
})

test('a skill that changed since the upload goes to the top with "Mudou desde o envio" and "Enviar de novo" (R20)', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const entries = [skill('alfa'), skill('zeta')]
    const web = [{ key: 'skill:zeta', name: 'zeta', itemId: null, at: '2026-11-01', files: [zip('zeta', { sentAt: '2026-11-01', sentHash: 'old', state: 'changed' })] }]
    const { T } = await setup({ lang, entries, web })
    const todo = screen.getAllByRole('table')[0]!
    const names = within(todo)
      .getAllByRole('row')
      .map((r) => r.querySelector('b')?.firstChild?.textContent)
    expect(names).toEqual(['zeta', 'alfa'])
    const row = rowOf('zeta')
    expect(within(row).getByText(T['web.changed'] as string).closest('[title]')?.getAttribute('title')).toBe(T['web.changedTip'])
    expect(within(row).getByRole('button', { name: btn(T['web.sendAgain'] as string) })).toBeTruthy()
    cleanup()
  }
})

test('every row button carries the skill, the file or the connector in its name, in both languages (R23)', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const mcp: Entry = { key: 'mcp:supabase', source: 'mcp', id: 'supabase', name: 'supabase', itemId: null, kind: 'mcp', enabled: true, transport: 'http', description: 'https://mcp.supabase.com/mcp', can }
    const entries = [skill('alfa'), skill('zeta'), skill('beta'), mcp]
    const web = [{ key: 'skill:zeta', name: 'zeta', itemId: null, at: '2026-11-01', files: [zip('zeta', { sentAt: '2026-11-01', state: 'sent' })] }]
    const { T } = await setup({ lang, entries, web })
    const named = (k: keyof typeof T, name: string) => (T['a.named'] as (a: string, b: string) => string)(T[k] as string, name)
    expect(within(rowOf('alfa')).getByRole('button', { name: named('web.send', 'alfa') })).toBeTruthy()
    expect(within(rowOf('zeta')).getByRole('button', { name: named('web.show', 'zeta') })).toBeTruthy()
    expect(within(rowOf('zeta')).getByRole('button', { name: named('web.forget', 'zeta') })).toBeTruthy()
    expect(within(rowOf('supabase')).getByRole('button', { name: named('web.copyUrl', 'supabase') })).toBeTruthy()
    // The checklist of "Enviar todas": one "Já enviei" per file, each with its file.
    fireEvent.click(screen.getByRole('button', { name: (T['web.sendAll'] as (n: number) => string)(2) }))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByRole('button', { name: named('web.markSent', 'alfa.zip') })).toBeTruthy()
    expect(within(dialog).getByRole('button', { name: named('web.markSent', 'beta.zip') })).toBeTruthy()
    cleanup()
  }
})

test('connectors: an online one copies its address and opens the Claude.ai connectors; a local one says it only runs here (R22)', async () => {
  for (const lang of ['pt', 'en'] as const) {
    const mcp = (id: string, transport: string, description: string): Entry => ({ key: 'mcp:' + id, source: 'mcp', id, name: id, itemId: null, kind: 'mcp', enabled: true, transport, description, can })
    const entries = [mcp('supabase', 'http', 'https://mcp.supabase.com/mcp'), mcp('playwright', 'stdio', 'npx @playwright/mcp@latest')]
    const { api, T } = await setup({ lang, entries })
    fireEvent.click(within(rowOf('supabase')).getByRole('button', { name: btn(T['web.copyUrl'] as string) }))
    await waitFor(() => expect(api.copy).toHaveBeenCalledWith('https://mcp.supabase.com/mcp'))
    expect(within(rowOf('supabase')).getByRole('link', { name: T['web.openConnectors'] as string }).getAttribute('href')).toBe(CLAUDE_CONNECTORS_URL)
    expect(within(rowOf('playwright')).getByText(T['web.conLocal'] as string)).toBeTruthy()
    expect(within(rowOf('playwright')).queryByRole('button')).toBeNull()
    cleanup()
  }
})

test('only an https address on a public host counts as an online connector (R22)', () => {
  const at = (transport: string, description: string) => remoteConnectorUrl({ source: 'mcp', transport, description })
  expect(at('http', 'https://mcp.supabase.com/mcp')).toBe('https://mcp.supabase.com/mcp')
  expect(at('sse', 'https://example.com/sse')).toBe('https://example.com/sse')
  for (const local of ['http://127.0.0.1:9876', 'https://localhost:3000/mcp', 'https://192.168.0.10/mcp', 'https://10.0.0.2/mcp', 'https://172.20.1.1/mcp', 'https://[::1]/mcp', 'https://pc.local/mcp', 'https://intranet/mcp', 'http://mcp.example.com/mcp'])
    expect(at('http', local), local).toBeNull()
  expect(at('stdio', 'https://example.com/mcp')).toBeNull()
  expect(remoteConnectorUrl({ source: 'plugin', transport: 'http', description: 'https://example.com/mcp' })).toBeNull()
})

test('every "Na web" text exists in Portuguese and in English, and the Claude.ai menus keep their names', () => {
  const keys = Object.keys(pt).filter((k) => k.startsWith('web.'))
  for (const k of keys) {
    const p = pt[k as keyof typeof pt]
    const e = en[k as keyof typeof en]
    expect(typeof e, k).toBe(typeof p)
    const text = (v: unknown) => (typeof v === 'function' ? (v as (x: unknown) => string)(2) : String(v))
    expect(text(e).length, k).toBeGreaterThan(0)
  }
  expect(Object.keys(en).filter((k) => k.startsWith('web.')).sort()).toEqual(keys.sort())
  for (const T of [pt, en]) {
    expect(T['web.g1']).toMatch(/\+ › Create skill › Upload a skill/)
    expect(T['web.why']).toMatch(/Claude\.ai/)
    expect(T['web.g2mac']).toMatch(/Cmd\+Shift\+G/)
    expect(T['web.g2win']).toMatch(/Ctrl\+V/)
    expect(T['web.conHow']).toMatch(/\+ Add › Add custom connector/)
  }
})
