/** @vitest-environment jsdom */
// The "Perfis" screen in demo mode (manager/profiles-screen.md) and the cache warning (manager/cache-cost-warning.md).
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { INSTALL_AIS, canFilterTools } from '@specialist-agent/core/ais'
import type { SaApi, SaEvents } from '../../src/shared/api'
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

  test('the tools of a connector: unmarking one says so in the confirmation, none does not save, and storing it drops the choice', async () => {
    const { store } = await mount()
    fireEvent.click(button('Novo perfil'))
    fireEvent.change(screen.getByLabelText('Nome'), { target: { value: 'Teste' } })
    fireEvent.change(screen.getByLabelText('Para que serve'), { target: { value: 'Um teste.' } })
    const list = screen.getByRole('list', { name: /^Ferramentas de Playwright/, hidden: true })
    const row = list.closest('details')!
    const boxes = within(list).getAllByRole('checkbox', { hidden: true }) as HTMLInputElement[]
    expect(boxes.every((x) => x.checked)).toBe(true)
    fireEvent.click(within(row).getByRole('button', { name: 'Desmarcar todas', hidden: true }))
    expect(button('Salvar perfil').disabled).toBe(true)
    expect(screen.getAllByText(/Marque ao menos uma ferramenta de Playwright/).length).toBeGreaterThan(0)
    fireEvent.click(boxes[0]!)
    expect(row.querySelector('summary')!.textContent).toMatch(new RegExp(`fica 1 de ${boxes.length}`))
    fireEvent.click(button('Salvar perfil'))
    const card = (await screen.findByRole('heading', { level: 3, name: /^Teste/ })).closest('li')!
    expect(Object.values(store.get().profiles!.profiles.find((p) => p.id === 'teste')!.tools ?? {})).toEqual([[boxes[0]!.closest('label')!.querySelector('code')!.textContent]])
    fireEvent.click(within(card).getByRole('button', { name: /^Aplicar: / }))
    const dialog = await screen.findByRole('dialog', { name: /Aplicar o perfil Teste/ })
    expect(await within(dialog).findByText(new RegExp(`1 de ${boxes.length}`))).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    fireEvent.click(within(card).getByRole('button', { name: /^Editar: / }))
    fireEvent.change(screen.getByRole('combobox', { name: /^O que o perfil faz com Playwright/ }), { target: { value: 'stored' } })
    expect(screen.queryByRole('list', { name: /^Ferramentas de Playwright/, hidden: true })).toBeNull()
    fireEvent.click(button('Salvar perfil'))
    await waitFor(() => expect(store.get().profiles!.profiles.find((p) => p.id === 'teste')!.tools).toEqual({}))
  })

  test('a pack theme never reads as the category of the same name, and each AI says whether it can lose one tool at a time', async () => {
    const { store } = await mount()
    fireEvent.click(within(screen.getByRole('heading', { level: 3, name: /^Terminal/ }).closest('li')!).getByRole('button', { name: /^Editar: / }))
    const chips = within(await screen.findByRole('group', { name: 'Categorias do catálogo' })).getAllByRole('button').map((x) => x.textContent)
    expect(chips).toEqual(expect.arrayContaining(['Terminal e mods', 'Packs: Terminal e mods']))
    expect(new Set(chips).size).toBe(chips.length)
    const { ais } = store.get().profiles!
    expect(ais.map((x) => x.ai)).toEqual([...INSTALL_AIS])
    for (const x of ais) expect([x.ai, x.toolFilter]).toEqual([x.ai, canFilterTools(x.ai)])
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

describe('a request of the terminal (core/profile-requests.md)', () => {
  async function withRequests() {
    let send: (r: SaEvents['profileRequest']) => void = () => undefined
    let answered: (r: SaEvents['profileAnswered']) => void = () => undefined
    const m = await mount((api) => {
      const on = api.on.bind(api)
      api.on = ((ev: keyof SaEvents, fn: (d: never) => void) => {
        if (ev === 'profileRequest') send = fn as typeof send
        if (ev === 'profileAnswered') answered = fn as typeof answered
        return on(ev, fn as never)
      }) as typeof api.on
    })
    return { ...m, send: (r: SaEvents['profileRequest']) => act(() => send(r)), answered: (r: SaEvents['profileAnswered']) => act(() => answered(r)) }
  }

  test('goes to "Perfis" and opens the confirmation; the same one again changes nothing', async () => {
    const { store, send } = await withRequests()
    act(() => store.set({ view: 'usage' }))
    send({ profile: { id: 'web', ai: 'claude' } })
    const dialog = await screen.findByRole('dialog', { name: /no Claude Code\?$/ })
    expect(store.get().view).toBe('profiles')
    send({ profile: { id: 'web', ai: 'claude' } })
    expect(store.get().nextProfile).toBeNull()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    send({ restore: { ai: 'claude' } })
    expect(await screen.findByRole('dialog', { name: 'Voltar o Claude Code ao estado de antes?' })).toBeTruthy()
  })

  test('waits for the open confirmation to close, and leaves when another window changed that AI', async () => {
    const { store, send, api } = await withRequests()
    act(() => store.set({ modal: { type: 'erase' } }))
    send({ profile: { id: 'web', ai: 'claude' } })
    expect(store.get().modal).toEqual({ type: 'erase' })
    act(() => store.set({ modal: null }))
    await screen.findByRole('dialog', { name: /no Claude Code\?$/ })
    // Another window applies: the plan here is an old one.
    const c = (await api.profilePreview('web', 'claude'))!
    await act(async () => void (await api.profileApply('web', 'claude', { enable: c.enable.map((i) => i.id), store: c.store.map((i) => i.id) })))
    expect(store.get().modal).toBeNull()
  })

  test('a no in one window leaves the others, open or waiting; what the person opened by a click stays (R6)', async () => {
    const answers: unknown[] = []
    const one = await withRequests()
    one.api.dismissProfileRequest = async (r) => (answers.push(r), null)
    const request = { profile: { id: 'web', ai: 'claude' as const } }
    one.send(request)
    fireEvent.click(within(await screen.findByRole('dialog', { name: /no Claude Code\?$/ })).getByRole('button', { name: 'Cancelar' }))
    expect(answers).toEqual([request])
    // The other window, with the event of that answer.
    one.send(request)
    await screen.findByRole('dialog', { name: /no Claude Code\?$/ })
    one.answered({ restore: { ai: 'claude' } })
    expect(one.store.get().modal).toMatchObject({ type: 'profile' })
    one.answered(request)
    expect(one.store.get().modal).toBeNull()
    act(() => one.store.set({ modal: { type: 'erase' } }))
    one.send(request)
    expect(one.store.get().nextProfile).toMatchObject({ id: 'web' })
    one.answered(request)
    expect(one.store.get().nextProfile).toBeNull()
    // Opened by a click: the no of another window is not about it, and closing it answers nothing.
    act(() => one.store.set({ modal: { type: 'profile', target: { mode: 'apply', id: 'web', ai: 'claude' }, change: null } }))
    one.answered(request)
    expect(one.store.get().modal).toMatchObject({ type: 'profile' })
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(one.store.get().modal).toBeNull()
    expect(answers).toHaveLength(1)
  })

  test('a window that cannot confirm ignores it', async () => {
    const { store, send } = await withRequests()
    act(() => store.set({ needWindow: true }))
    send({ profile: { id: 'web', ai: 'claude' } })
    expect(store.get().modal).toBeNull()
  })
})

test('the id and the words of a draft', () => {
  expect(idFrom('  Edição de VÍDEO!! ')).toBe('edicao-de-video')
  expect(idFrom('a'.repeat(31) + ' b')).toBe('a'.repeat(31))
  expect(wordsFrom(' sql, csv;sql\nxlsx ')).toEqual(['sql', 'csv', 'xlsx'])
})