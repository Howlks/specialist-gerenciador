// Explorar: filtros combináveis na URL, contagem de cada valor, limpar tudo e busca com erro de digitação.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { filtroVazio } from '@specialist-agent/core/filtros'
import { mudarEstado } from '@/lib/estado'
import { ENTRADAS_ITENS, paraSalvar } from '@/features/explorar/filtros'
import { Explorar } from '@/features/explorar/Explorar'
import { Packs } from '@/features/packs/Packs'
import { Provedores } from './apoio'

const grupo = (nome: RegExp) => screen.getByRole('group', { name: nome })
const contagem = () => Number(/(\d+) projetos?/.exec(screen.getByText(/\d+ projetos?$|\d+ projetos? ·/).textContent || '')?.[1])

afterEach(() => history.replaceState(null, '', '/'))

describe('Explorar', () => {
  it('marcar valores muda a lista, a URL e as contagens; limpar tudo volta ao começo', async () => {
    render(<Provedores><Explorar /></Provedores>)
    const antes = contagem()
    const skill = within(grupo(/^Tipo$/)).getByRole('button', { name: /Skill/ })
    const n = Number(skill.textContent!.replace(/\D+/g, ''))
    fireEvent.click(skill)
    expect(contagem()).toBe(n)
    expect(location.search).toContain('tipo=skill')
    // Os outros tipos continuam com a própria contagem (somam ao marcar).
    const plugin = within(grupo(/^Tipo$/)).getByRole('button', { name: /Plugin/ })
    fireEvent.click(plugin)
    expect(contagem()).toBeGreaterThan(n)
    expect(location.search).toMatch(/tipo=skill%2Cplugin|tipo=skill,plugin/)
    fireEvent.click(within(grupo(/^Sistema$/)).getByRole('button', { name: /^Mac/ }))
    expect(location.search).toContain('so=mac')
    fireEvent.click(screen.getAllByRole('button', { name: 'Limpar tudo' })[0]!)
    expect(contagem()).toBe(antes)
    expect(location.search).toBe('')
  })

  it('abre com o filtro do link e aceita erro de digitação na busca', async () => {
    history.replaceState(null, '', '/explorar?ia=cursor&novos=1')
    render(<Provedores><Explorar /></Provedores>)
    const comCursor = ENTRADAS_ITENS.filter((e) => e.atr.alvo.includes('cursor')).length
    expect(contagem()).toBe(comCursor)
    expect(within(grupo(/^Funciona com$/)).getByRole('button', { name: /Cursor/, pressed: true })).toBeTruthy()
    act(() => history.replaceState(null, '', '/explorar'))
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'playwrite' } })
    expect(screen.getAllByRole('button', { name: /Playwright MCP/ }).length).toBeGreaterThan(0)
    expect(location.search).toContain('q=playwrite')
  })

  it('o filtro salvo neste navegador volta e aparece também na URL (o link copiado mostra a tela)', () => {
    act(() => mudarEstado((e) => ({ ...e, f: paraSalvar({ ...filtroVazio(), f: { so: ['linux'] }, cabe: true }) })))
    render(<Provedores><Explorar /></Provedores>)
    expect(within(grupo(/^Sistema$/)).getByRole('button', { name: /^Linux/, pressed: true })).toBeTruthy()
    expect(location.search).toContain('so=linux')
    expect(location.search).toContain('cabe=1')
  })

  it('cada grupo pedido aparece no painel', () => {
    render(<Provedores><Explorar /></Provedores>)
    for (const g of ['No meu computador', 'Tipo', 'Funciona com', 'Para que serve', 'Sistema', 'Placa de vídeo', 'Segurança', 'Vídeo e prévia', 'Licença', 'Linguagem do código', 'Tamanho para baixar', 'Internet', 'Conta ou chave']) {
      expect(screen.getByText(g, { selector: 'summary span' }), g).toBeTruthy()
    }
    expect(screen.getByRole('checkbox', { name: /Roda no meu PC/ })).toBeTruthy()
    const ordem = screen.getByRole('combobox', { name: 'Ordenar por' })
    expect(within(ordem).getAllByRole('option').map((o) => o.textContent)).toEqual(expect.arrayContaining(['Relevância', 'Mais estrelas', 'Atualizados há pouco', 'Menores primeiro', 'Nome (A a Z)']))
  })
})

describe('Packs', () => {
  it('a busca e os filtros valem para os packs, na URL', () => {
    render(<Provedores><Packs /></Provedores>)
    const todos = document.querySelectorAll('article[id^="pack-"]').length
    fireEvent.click(within(grupo(/^Para que serve$/)).getByRole('button', { name: /^Segurança/ }))
    const seguranca = document.querySelectorAll('article[id^="pack-"]').length
    expect(seguranca).toBeGreaterThan(0)
    expect(seguranca).toBeLessThan(todos)
    expect(location.search).toContain('uso=seguranca')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'andriod' } })
    expect(document.getElementById('pack-reversa-android')).toBeTruthy()
    expect(document.querySelectorAll('article[id^="pack-"]').length).toBeLessThan(seguranca)
  })
})
