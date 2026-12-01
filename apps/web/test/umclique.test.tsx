// One click on the site: specialist-agent:// link, detection that it opened and the usual path when it does not open.
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { readLink } from '@specialist-agent/core/link'
import { CATALOGO, itemPorId } from '@/lib/catalogo'
import { linkAcao } from '@/features/app/links'
import { abrirPeloProtocolo, alvosDoLink, linkUmClique } from '@/features/app/protocolo'
import { Provedores } from './apoio'

const indice = {
  byId: Object.fromEntries(CATALOGO.itens.map((m) => [m.id, m])),
  packById: Object.fromEntries(CATALOGO.pacotes.map((p) => [p.id, p])),
} as unknown as Parameters<typeof readLink>[1]

/** Fake window: stores the address and lets the test fire blur. */
function janelaFalsa() {
  const ouvintes = new Map<string, () => void>()
  const doc = { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() }
  const w = {
    document: doc,
    location: { href: '' },
    addEventListener: (n: string, f: () => void) => ouvintes.set(n, f),
    removeEventListener: (n: string) => ouvintes.delete(n),
  }
  return { w: w as unknown as Window, sair: () => ouvintes.get('blur')?.(), href: () => w.location.href }
}

describe('links do site', () => {
  it('o pack inteiro vai como combo, lista grande como código SA-, e o agente aceita os dois', () => {
    expect(linkUmClique('instalar', ['ollama'], 'ia-local')).toBe('specialist-agent://instalar?ids=combo%3Aia-local')
    expect(readLink(linkUmClique('instalar', ['ollama'], 'ia-local'), indice)?.ids).toEqual(CATALOGO.pacotes.find((p) => p.id === 'ia-local')!.mods)
    const muitos = CATALOGO.itens.slice(0, 35).map((m) => m.id)
    expect(alvosDoLink(muitos)[0]!.startsWith('SA-')).toBe(true)
    expect(readLink(linkUmClique('instalar', muitos), indice)?.ids).toEqual(muitos)
    expect(readLink(linkUmClique('remover', ['ollama']), indice)).toEqual({ acao: 'remover', alvos: ['ollama'], ids: ['ollama'] })
    expect(linkAcao('remover', ['ollama'], 47821)).toBe('http://127.0.0.1:47821/?remover=ollama')
  })

  it('abriu quando a página perde o foco; não abriu quando nada acontece', async () => {
    const a = janelaFalsa()
    const p = abrirPeloProtocolo('specialist-agent://instalar?ids=ollama', { w: a.w, espera: 1000 })
    expect(a.href()).toBe('specialist-agent://instalar?ids=ollama')
    a.sair()
    await expect(p).resolves.toBe(true)
    const b = janelaFalsa()
    await expect(abrirPeloProtocolo('specialist-agent://instalar?ids=ollama', { w: b.w, espera: 10 })).resolves.toBe(false)
  })
})

describe('botões Instalar e Remover', () => {
  it('sem gerenciador, mostra o endereço local de sempre', async () => {
    vi.useFakeTimers()
    const { LinksApp } = await import('@/features/app/LinksApp')
    render(
      <Provedores>
        <LinksApp ids={[itemPorId('ollama')!.id]} remover={['ollama']} />
      </Provedores>,
    )
    // jsdom does not navigate to specialist-agent://: the page does not lose focus and the time runs out.
    const erro = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    fireEvent.click(screen.getByRole('button', { name: /Remover/ }))
    await act(async () => {
      vi.advanceTimersByTime(2000)
    })
    vi.useRealTimers()
    erro.mockRestore()
    await waitFor(() => expect(screen.getByText(/não abriu pelo link/)).toBeTruthy())
    expect(screen.getByRole('link', { name: 'Remover no gerenciador' }).getAttribute('href')).toBe('http://127.0.0.1:47821/?remover=ollama')
    expect(screen.getByRole('button', { name: /Instalar com um clique/ })).toBeTruthy()
  })
})
