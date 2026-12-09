/** @vitest-environment jsdom */
// Discover: the same filters as the site, with counts, status on the computer, free disk and the filter in the window's #.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount() {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang: 'pt' })
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return { store }
}

const total = () => Number(/(\d+) projetos?/.exec(screen.getByText(/^\d+ projetos?$/).textContent || '')?.[1])
const group = (name: string) => screen.getByRole('group', { name: name })

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
})

describe('Discover', () => {
  test('groups with counts, values that add up, status on the computer and clear all', async () => {
    await mount()
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Descobrir/ }))
    await screen.findByRole('heading', { level: 1, name: 'Descobrir' })
    const all = total()
    expect(screen.queryByRole('group', { name: 'Tipo' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }))
    for (const g of ['No meu computador', 'Tipo', 'Funciona com', 'Para que serve', 'Sistema', 'Placa de vídeo', 'Segurança', 'Vídeo e prévia', 'Licença', 'Linguagem do código', 'Tamanho para baixar', 'Internet', 'Conta ou chave']) expect(group(g), g).toBeTruthy()
    const skill = within(group('Tipo')).getByRole('button', { name: /^Skill/ })
    const n = Number(skill.textContent!.replace(/\D+/g, ''))
    fireEvent.click(skill)
    expect(total()).toBe(n)
    expect(location.hash).toBe('#discover?kind=skill')
    fireEvent.click(within(group('Tipo')).getByRole('button', { name: /^Plugin/ }))
    expect(total()).toBeGreaterThan(n)
    fireEvent.click(screen.getByRole('button', { name: 'Limpar tudo' }))
    expect(total()).toBe(all)
    // The demo has 4 items with an update (one by its released commit).
    fireEvent.click(within(group('No meu computador')).getByRole('button', { name: /Com atualização/ }))
    expect(total()).toBe(4)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'superpowrs' } })
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
  })

  test('a checked value whose count drops to 0 stays enabled and unchecks on click; an unchecked one with 0 is disabled (R5)', async () => {
    await mount()
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Descobrir/ }))
    await screen.findByRole('heading', { level: 1, name: 'Descobrir' })
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }))
    fireEvent.click(within(group('Tipo')).getByRole('button', { name: /^Skill/ }))
    // A search that nothing matches takes every count to 0.
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'nada-casa-com-isto-zzz' } })
    const skill = within(group('Tipo')).getByRole('button', { name: /^Skill/, pressed: true }) as HTMLButtonElement
    expect(skill.textContent!.replace(/\D+/g, '')).toBe('0')
    expect(skill.disabled).toBe(false)
    expect((within(group('Tipo')).getByRole('button', { name: /^Plugin/ }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(skill)
    expect(within(group('Tipo')).getByRole('button', { name: /^Skill/ }).getAttribute('aria-pressed')).toBe('false')
    expect(location.hash).not.toContain('kind=skill')
  })

  test('the #discover link opens the screen with the filter, and the free disk shows in My PC', async () => {
    history.replaceState(null, '', '/#discover?ai=cursor&os=linux')
    await mount()
    expect(await screen.findByRole('heading', { level: 1, name: 'Descobrir' })).toBeTruthy()
    expect(within(group('Funciona com')).getByRole('button', { name: /^Cursor/, pressed: true })).toBeTruthy()
    expect(within(group('Sistema')).getByRole('button', { name: /^Linux/, pressed: true })).toBeTruthy()
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Meu PC/ }))
    expect(await screen.findByText('Livre no disco')).toBeTruthy()
    expect(location.hash).toBe('')
  })
})
