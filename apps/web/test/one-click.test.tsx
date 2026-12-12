// One click on the site: specialist-agent:// link, detection that it opened and the usual path when it does not open.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { buildLink, readLink } from '@specialist-agent/core/link'
import { CATALOG, itemById } from '@/lib/catalog'
import { actionLink } from '@/features/app/links'
import { openThroughProtocol, linkTargets, oneClickLink } from '@/features/app/protocol'
import { buildPublicConfig } from '@/lib/config'
import { changeState } from '@/lib/state'
import { PT, Providers, pc } from './support'

const index = {
  byId: Object.fromEntries(CATALOG.itens.map((m) => [m.id, m])),
  packById: Object.fromEntries(CATALOG.pacotes.map((p) => [p.id, p])),
} as unknown as Parameters<typeof readLink>[1]

/** Fake window: stores the address and lets the test fire blur. */
function fakeWindow() {
  const listeners = new Map<string, () => void>()
  const doc = { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() }
  const w = {
    document: doc,
    location: { href: '' },
    addEventListener: (n: string, f: () => void) => listeners.set(n, f),
    removeEventListener: (n: string) => listeners.delete(n),
  }
  return { w: w as unknown as Window, sair: () => listeners.get('blur')?.(), href: () => w.location.href }
}

/** The config with the agent published (R1). */
const WITH_AGENT = buildPublicConfig({ app: { versao: '3.2.0', agente: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) } } })

describe('site links', () => {
  it('the whole pack goes as a combo, a large list as an SA- code, and the agent accepts both', () => {
    // Until the owner's cutover (planned/english-names.md, P2) the buttons carry the 3.2.0 action name, which every agent reads.
    expect(oneClickLink('install', ['ollama'], 'ia-local')).toBe(buildLink('install', ['combo:ia-local'], { legacy: true }))
    expect(oneClickLink('install', ['ollama'], 'ia-local')).not.toBe(buildLink('install', ['combo:ia-local']))
    expect(readLink(oneClickLink('install', ['ollama'], 'ia-local'), index)?.ids).toEqual(CATALOG.pacotes.find((p) => p.id === 'ia-local')!.mods)
    const many = CATALOG.itens.slice(0, 35).map((m) => m.id)
    expect(linkTargets(many)[0]!.startsWith('SA-')).toBe(true)
    expect(readLink(oneClickLink('install', many), index)?.ids).toEqual(many)
    expect(readLink(oneClickLink('remove', ['ollama']), index)).toEqual({ action: 'remove', targets: ['ollama'], ids: ['ollama'] })
    // The local address also keeps the 3.2.0 parameter name until the cutover (planned/english-names.md R11).
    expect(actionLink('remove', ['ollama'], 47821)).toBe('http://127.0.0.1:47821/?remover=ollama')
  })

  it('opened when the page loses focus; not opened when nothing happens', async () => {
    const a = fakeWindow()
    const p = openThroughProtocol('specialist-agent://install?ids=ollama', { w: a.w, waitMs: 1000 })
    expect(a.href()).toBe('specialist-agent://install?ids=ollama')
    a.sair()
    await expect(p).resolves.toBe(true)
    const b = fakeWindow()
    await expect(openThroughProtocol('specialist-agent://install?ids=ollama', { w: b.w, waitMs: 10 })).resolves.toBe(false)
  })
})

describe('Install and Remove buttons', () => {
  it('without the manager, it shows the usual local address', async () => {
    vi.useFakeTimers()
    const { AppLinks } = await import('@/features/app/AppLinks')
    render(
      <Providers>
        <AppLinks ids={[itemById('ollama')!.id]} remove={['ollama']} />
      </Providers>,
    )
    // jsdom does not navigate to specialist-agent://: the page does not lose focus and the time runs out.
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fireEvent.click(screen.getByRole('button', { name: /Remover/ }))
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    vi.useRealTimers()
    error.mockRestore()
    await waitFor(() => expect(screen.getByText(/não abriu pelo link/)).toBeTruthy())
    expect(screen.getByRole('link', { name: 'Remover no gerenciador' }).getAttribute('href')).toBe('http://127.0.0.1:47821/?remover=ollama')
    expect(screen.getByRole('button', { name: /Instalar com um clique/ })).toBeTruthy()
  })

  it('on a phone, the drawer links and the pack page have no Install or Remove, only the notice and "Como instalar" (R11)', async () => {
    const { AppLinks } = await import('@/features/app/AppLinks')
    const { PackPage } = await import('@/features/packs/PackPage')
    // The pack page shows the one-click links in the manager row of "Instalar na sua IA" (site/install-with-ai.md R3).
    changeState((e) => ({ ...e, pc: pc({ os: 'mobile' }), ia: 'gerenciador' }))
    render(
      <Providers config={WITH_AGENT}>
        <AppLinks ids={['ollama']} ask remove={['ollama']} />
        <PackPage id="ia-local" />
      </Providers>,
    )
    expect(screen.queryByRole('button', { name: /Instalar com um clique/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^Remover/ })).toBeNull()
    expect(screen.getAllByText(PT.t('app.mobile'))).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: /Como instalar/ })).toHaveLength(2)
  })

  it('the pack card has no one-click links, even with the agent: they live on the pack page (R15, R18)', async () => {
    const { PackCard } = await import('@/features/packs/PackCard')
    const pack = CATALOG.pacotes.find((p) => p.id === 'ia-local')!
    render(
      <Providers config={WITH_AGENT}>
        <PackCard pack={pack} />
      </Providers>,
    )
    expect(screen.queryByRole('button', { name: /Instalar com um clique|Como instalar|^Remover/ })).toBeNull()
    expect(screen.getByRole('link', { name: /^Instalar o pack/ }).getAttribute('href')).toBe('/packs/ia-local')
  })
})
