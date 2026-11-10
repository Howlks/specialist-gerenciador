/** @vitest-environment jsdom */
// Descobrir: os mesmos filtros do site, com contagens, situação no computador, disco livre e o filtro no # da janela.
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
const grupo = (nome: string) => screen.getByRole('group', { name: nome })

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
})

describe('Descobrir', () => {
  test('grupos com contagem, valores que somam, situação no computador e limpar tudo', async () => {
    await mount()
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Descobrir/ }))
    await screen.findByRole('heading', { level: 1, name: 'Descobrir' })
    const todos = total()
    expect(screen.queryByRole('group', { name: 'Tipo' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /^Filtros/ }))
    for (const g of ['No meu computador', 'Tipo', 'Funciona com', 'Para que serve', 'Sistema', 'Placa de vídeo', 'Segurança', 'Vídeo e prévia', 'Licença', 'Linguagem do código', 'Tamanho para baixar', 'Internet', 'Conta ou chave']) expect(grupo(g), g).toBeTruthy()
    const skill = within(grupo('Tipo')).getByRole('button', { name: /^Skill/ })
    const n = Number(skill.textContent!.replace(/\D+/g, ''))
    fireEvent.click(skill)
    expect(total()).toBe(n)
    expect(location.hash).toBe('#descobrir?tipo=skill')
    fireEvent.click(within(grupo('Tipo')).getByRole('button', { name: /^Plugin/ }))
    expect(total()).toBeGreaterThan(n)
    fireEvent.click(screen.getByRole('button', { name: 'Limpar tudo' }))
    expect(total()).toBe(todos)
    // A demonstração tem 3 itens com atualização.
    fireEvent.click(within(grupo('No meu computador')).getByRole('button', { name: /Com atualização/ }))
    expect(total()).toBe(3)
    fireEvent.change(screen.getByPlaceholderText(/Buscar/), { target: { value: 'superpowrs' } })
    expect(screen.getAllByRole('article').length).toBeGreaterThan(0)
  })

  test('o link #descobrir abre a tela com o filtro, e o disco livre aparece no Meu PC', async () => {
    history.replaceState(null, '', '/#descobrir?ia=cursor&so=linux')
    await mount()
    expect(await screen.findByRole('heading', { level: 1, name: 'Descobrir' })).toBeTruthy()
    expect(within(grupo('Funciona com')).getByRole('button', { name: /^Cursor/, pressed: true })).toBeTruthy()
    expect(within(grupo('Sistema')).getByRole('button', { name: /^Linux/, pressed: true })).toBeTruthy()
    fireEvent.click(within(screen.getByRole('navigation')).getByRole('button', { name: /Meu PC/ }))
    expect(await screen.findByText('Livre no disco')).toBeTruthy()
    expect(location.hash).toBe('')
  })
})
