/** @vitest-environment jsdom */
// The "Perfis" screen in demo mode (manager/profiles-screen.md) and the cache warning (manager/cache-cost-warning.md).
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { idFrom, wordsFrom } from '../../src/interface/src/features/profiles/ProfileEditor'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount(patch: (api: SaApi) => void = () => undefined, lang: 'pt' | 'en' = 'pt') {
  const api = createDemoApi()
  patch(api)
  const store = createStore({ ...initialState(await api.boot()), lang })
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={null} />
    </AppProvider>,
  )
  fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: lang === 'pt' ? /Perfis/ : /Profiles/ }))
  await screen.findByRole('tablist', { name: lang === 'pt' ? 'IAs deste computador' : 'AIs on this computer' })
  return { api, store }
}
const button = (name: string | RegExp) => screen.getByRole('button', { name }) as HTMLButtonElement

afterEach(cleanup)

describe('"Perfis"', () => {
  test('a tab per AI with its own numbers, items and profiles', async () => {
    await mount()
    expect(screen.getByRole('table', { name: 'O que o Claude Code carrega' })).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Cursor' }))
    const table = screen.getByRole('table', { name: 'O que o Cursor carrega' })
    expect(within(table).getByText('Chrome DevTools MCP')).toBeTruthy()
    expect(within(table).queryByText('Superpowers')).toBeNull()
  })

  test('apply shows what changes first, cancel changes nothing, and going back undoes it', async () => {
    const { api, store } = await mount()
    const apply = vi.spyOn(api, 'profileApply')
    const names = () => store.get().scan.entries.filter((e) => e.enabled).map((e) => e.key).sort()
    const before = names()
    const open = () => fireEvent.click(screen.getAllByRole('button', { name: /^Aplicar: / })[0]!)
    open()
    let dialog = await screen.findByRole('dialog', { name: /^Aplicar o perfil .* no Claude Code\?$/ })
    await within(dialog).findByRole('heading', { name: /^Vai guardar \(\d+\)$/ })
    // The open session reads everything again (cache-cost-warning.md R8).
    expect(await within(dialog).findByText(/1 sessão aberta no Claude Code: .*48,2 mil tokens/)).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    expect(apply).not.toHaveBeenCalled()
    open()
    dialog = await screen.findByRole('dialog')
    await waitFor(() => expect((within(dialog).getByRole('button', { name: 'Aplicar perfil' }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Aplicar perfil' }))
    await waitFor(() => expect(button('Voltar ao estado de antes')).toBeTruthy(), { timeout: 6000 })
    expect(names()).not.toEqual(before)
    fireEvent.click(button('Voltar ao estado de antes'))
    dialog = await screen.findByRole('dialog', { name: 'Voltar o Claude Code ao estado de antes?' })
    await waitFor(() => expect((within(dialog).getByRole('button', { name: 'Voltar' }) as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(within(dialog).getByRole('button', { name: 'Voltar' }))
    await waitFor(() => expect(names()).toEqual(before), { timeout: 6000 })
  }, 20000)

  test('a new profile: the id comes from the name, the effect shows, and it is saved', async () => {
    await mount()
    fireEvent.click(button('Novo perfil'))
    expect(document.activeElement?.textContent).toBe('Novo perfil')
    expect(button('Salvar perfil').disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Edição de vídeo' } })
    expect((screen.getByLabelText('Nome no terminal') as HTMLInputElement).value).toBe('edicao-de-video')
    fireEvent.change(screen.getByLabelText('Para que serve'), { target: { value: 'Cortes e legendas.' } })
    fireEvent.change(screen.getByLabelText('Palavras que puxam itens'), { target: { value: 'video, legenda' } })
    const choice = screen.getAllByRole('combobox', { name: /^O que o perfil faz com / })[0]!
    fireEvent.change(choice, { target: { value: 'on' } })
    expect(await screen.findByText('Itens que vão para a biblioteca')).toBeTruthy()
    fireEvent.click(button('Salvar perfil'))
    const card = (await screen.findByRole('heading', { level: 3, name: /Edição de vídeo/ })).closest('li')!
    expect(within(card).getByText('Seu')).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: /^Apagar: / }))
    fireEvent.click(within(await screen.findByRole('dialog', { name: /Apagar o perfil/ })).getByRole('button', { name: 'Apagar' }))
    await waitFor(() => expect(screen.queryByRole('heading', { level: 3, name: /Edição de vídeo/ })).toBeNull())
  })

  test('a taken or reserved name in the terminal is refused before saving', async () => {
    await mount()
    fireEvent.click(button('Novo perfil'))
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'X' } })
    fireEvent.change(screen.getByLabelText('Para que serve'), { target: { value: 'x' } })
    for (const [id, error] of [['video', /já é usado/], ['pin', /já é usado/], ['Com Espaço', /letras minúsculas/]] as const) {
      fireEvent.change(screen.getByLabelText('Nome no terminal'), { target: { value: id } })
      expect(button('Salvar perfil').disabled).toBe(true)
      expect(screen.getAllByText(error).length).toBeGreaterThan(0)
    }
  })

  test('the limit and "Sempre ligado" are saved; without the window key the screen stays as it was', async () => {
    const { api } = await mount()
    const limit = screen.getByRole('spinbutton', { name: 'Limite de tokens por conversa no Claude Code' })
    fireEvent.change(limit, { target: { value: '0' } })
    expect(button('Salvar').disabled).toBe(true)
    fireEvent.change(limit, { target: { value: '500' } })
    fireEvent.click(button('Salvar'))
    expect(await screen.findByText(/^passa do limite em ~/)).toBeTruthy()
    const pin = () => screen.getAllByRole('switch', { name: /^Sempre ligado: / })[0]!
    fireEvent.click(pin())
    await waitFor(() => expect(pin().getAttribute('aria-checked')).toBe('true'))
    api.profilePin = async () => null as never
    fireEvent.click(pin())
    await waitFor(() => expect(pin().getAttribute('aria-busy')).toBeNull())
    expect(pin().getAttribute('aria-checked')).toBe('true')
  })

  test('a profiles.json that cannot be read locks the changes and names the file; applying still works', async () => {
    await mount((api) => {
      const read = api.profiles
      api.profiles = async () => ({ ...(await read()), error: '~/.specialist-agent/profiles.json' })
    })
    expect(screen.getByRole('alert').textContent).toContain('~/.specialist-agent/profiles.json')
    expect(button('Novo perfil').disabled).toBe(true)
    expect((screen.getAllByRole('button', { name: /^Aplicar: / })[0] as HTMLButtonElement).disabled).toBe(false)
  })

  test('a failed read of the sessions does not hold the confirmation; in English too', async () => {
    await mount((api) => {
      api.sessions = async () => Promise.reject(new Error('no'))
    }, 'en')
    fireEvent.click(screen.getAllByRole('button', { name: /^Apply: / })[0]!)
    const dialog = await screen.findByRole('dialog', { name: /in Claude Code\?$/ })
    await waitFor(() => expect((within(dialog).getByRole('button', { name: 'Apply profile' }) as HTMLButtonElement).disabled).toBe(false))
    expect(within(dialog).queryByText(/open Claude Code session/)).toBeNull()
  })
})

test('the id and the words of a draft', () => {
  expect(idFrom('  Edição de VÍDEO!! ')).toBe('edicao-de-video')
  expect(idFrom('a'.repeat(31) + ' b')).toBe('a'.repeat(31))
  expect(wordsFrom(' sql, csv;sql\nxlsx ')).toEqual(['sql', 'csv', 'xlsx'])
})