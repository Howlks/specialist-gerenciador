/** @vitest-environment jsdom */
// A janela inteira no modo demonstração: telas, gaveta, plano de instalação, fila, conta e idioma.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function mount(initialRequest: { ids: string[]; from: 'site' } | null = null) {
  const api = createDemoApi()
  const boot = await api.boot()
  const store = createStore({ ...initialState(boot), lang: 'pt' })
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={initialRequest} />
    </AppProvider>,
  )
  return { api, store }
}

const nav = (name: RegExp) => fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name }))

afterEach(cleanup)

describe('janela em modo demonstração', () => {
  test('mostra os instalados com status e o botão de atualizar tudo', async () => {
    await mount()
    expect(screen.getByRole('heading', { level: 1, name: 'Instalados' })).toBeTruthy()
    expect(screen.getAllByRole('row').length).toBeGreaterThan(10)
    // Tabela para o leitor de tela: cada coluna de cada linha é célula ou título de coluna.
    expect(screen.getAllByRole('columnheader').length).toBeGreaterThan(0)
    for (const linha of screen.getAllByRole('row')) for (const c of Array.from(linha.children)) expect(['cell', 'columnheader']).toContain(c.getAttribute('role'))
    expect(screen.getByRole('button', { name: /Atualizar tudo \(3\)/ })).toBeTruthy()
    expect(screen.getAllByText(/Atualização/).length).toBeGreaterThan(0)
  })

  test('cada tela do menu abre com o próprio título', async () => {
    await mount()
    const screens: [RegExp, string][] = [
      [/Na web/, 'Na web'],
      [/Descobrir/, 'Descobrir'],
      [/Packs/, 'Packs'],
      [/Uso/, 'Uso'],
      [/Fila/, 'Fila'],
      [/Meu PC/, 'Meu PC'],
      [/Ajustes/, 'Ajustes'],
    ]
    for (const [button, title] of screens) {
      nav(button)
      expect(await screen.findByRole('heading', { level: 1, name: title })).toBeTruthy()
    }
  })

  test('link com id fora do catálogo avisa em vez de sumir', async () => {
    await mount({ ids: ['nao-existe', 'superpowers'], from: 'site' })
    expect(await screen.findByText(/Não achei no catálogo: nao-existe/)).toBeTruthy()
    expect(await screen.findByRole('dialog')).toBeTruthy()
    cleanup()
    await mount({ ids: ['SA-XXXX'], from: 'site' })
    expect(await screen.findByText(/Não achei no catálogo: SA-XXXX/)).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('a linha abre a gaveta de detalhes e o Esc fecha', async () => {
    await mount()
    fireEvent.click(screen.getByText('Superpowers'))
    const drawer = await screen.findByRole('dialog', { name: 'Superpowers' })
    expect(within(drawer).getByText('O que ele faz')).toBeTruthy()
    expect(within(drawer).getByText('Segurança')).toBeTruthy()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })

  test('instalar pelo Descobrir: plano, confirmação e a tarefa na Fila', async () => {
    const { store } = await mount()
    nav(/Descobrir/)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'context7' } })
    const card = (await screen.findAllByRole('article'))[0]!
    fireEvent.click(within(card).getByRole('button', { name: 'Instalar' }))
    const plan = await screen.findByRole('dialog', { name: /Instalar 1 item/ })
    fireEvent.click(within(plan).getByRole('button', { name: /^Instalar 1/ }))
    await waitFor(() => expect(store.get().view).toBe('activity'))
    expect(await screen.findByText(/Instalar 1 item/)).toBeTruthy()
    await waitFor(() => expect(['done', 'manual']).toContain(store.get().jobs[0]?.state), { timeout: 8000 })
  }, 10000)

  test('uso avançado: o aviso aparece no cartão e o plano só instala depois de confirmar a leitura', async () => {
    await mount()
    nav(/Descobrir/)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'frida' } })
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByText('Frida'))!
    expect(within(card).getByText('Uso avançado')).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: 'Instalar' }))
    const plan = await screen.findByRole('dialog', { name: /Instalar/ })
    expect(within(plan).getAllByText(/aparelho de teste/).length).toBeGreaterThan(0)
    const instalar = within(plan).getByRole('button', { name: /^Instalar \d/ }) as HTMLButtonElement
    expect(instalar.disabled).toBe(true)
    fireEvent.click(within(plan).getByRole('checkbox', { name: /Li os avisos de uso avançado/ }))
    expect(instalar.disabled).toBe(false)
  })

  test('uso avançado pelo pack: a Ghidra sozinha também pede a confirmação, com o aviso do pack', async () => {
    await mount()
    nav(/Descobrir/)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'ghidra' } })
    const card = (await screen.findAllByRole('article')).find((a) => within(a).queryByRole('heading', { name: /^Ghidra/ }))!
    fireEvent.click(within(card).getByRole('button', { name: 'Instalar' }))
    const plan = await screen.findByRole('dialog', { name: /Instalar/ })
    expect(within(plan).getByText(/Programas do PC por dentro:/)).toBeTruthy()
    expect((within(plan).getByRole('button', { name: /^Instalar \d/ }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('ligar e desligar mostra o item ocupado até a tarefa terminar', async () => {
    await mount()
    const sw = screen.getByRole('switch', { name: /Superpowers/ })
    fireEvent.click(sw)
    await waitFor(() => expect(screen.getByRole('switch', { name: /Superpowers/ }).getAttribute('aria-busy')).toBe('true'))
    await waitFor(() => expect(screen.getByRole('switch', { name: /Superpowers/ }).getAttribute('aria-checked')).toBe('false'), { timeout: 4000 })
  })

  test('conta: entrar, ver os escolhidos no site e confirmar antes de apagar do Drive', async () => {
    await mount()
    nav(/Ajustes/)
    fireEvent.click(await screen.findByRole('button', { name: 'Entrar com Google' }))
    expect(await screen.findByText('voce@exemplo.com', {}, { timeout: 3000 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Apagar meus dados do Drive/ }))
    expect(await screen.findByRole('dialog', { name: /Apagar seus dados do Drive/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    nav(/Instalados/)
    expect(await screen.findByRole('heading', { name: 'Escolhidos no site' })).toBeTruthy()
  })

  test('enquanto procura o que está instalado, mostra o cubo e a explicação', async () => {
    const { store } = await mount()
    act(() => store.set((s) => ({ scan: { ...s.scan, entries: [], scannedAt: null } })))
    expect(await screen.findByRole('heading', { name: /Procurando/ })).toBeTruthy()
  })

  test('versão nova do agente: pronta para reiniciar, disponível para baixar ou, fora da instalação, como atualizar', async () => {
    const { store } = await mount()
    act(() => store.set({ update: { status: 'ready', version: '9.9.9', percent: 100, manual: false } }))
    expect(await screen.findByText('Versão 9.9.9 pronta')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reiniciar e atualizar' })).toBeTruthy()
    act(() => store.set({ update: { status: 'available', version: '9.9.9', percent: null, manual: false } }))
    expect(await screen.findByText('Versão 9.9.9 disponível')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Baixar' })).toBeTruthy()
    act(() => store.set({ update: { status: 'available', version: '9.9.9', percent: null, manual: true } }))
    expect(await screen.findByRole('button', { name: 'Como atualizar' })).toBeTruthy()
  })

  test('trocar o idioma muda os textos da janela', async () => {
    await mount()
    nav(/Ajustes/)
    fireEvent.change(await screen.findByRole('combobox', { name: 'Idioma' }), { target: { value: 'en' } })
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
    expect(within(screen.getByRole('navigation')).getByRole('button', { name: /Installed/ })).toBeTruthy()
  })
})
