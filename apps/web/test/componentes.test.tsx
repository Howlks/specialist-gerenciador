import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { itemPorId } from '@/lib/catalogo'
import { montarConfigPublica } from '@/lib/config'
import { lerEstado, mudarEstado } from '@/lib/estado'
import { Rico } from '@/lib/i18n/Rico'
import { CartaoItem } from '@/features/catalogo/CartaoItem'
import { Cabecalho } from '@/features/layout/Cabecalho'
import { FaixaApp } from '@/features/inicio/FaixaApp'
import { CartaoInstalar } from '@/features/inicio/CartaoInstalar'
import { Terminal } from '@/features/inicio/Terminal'
import { MeuSetup } from '@/features/setup/MeuSetup'
import { Comunidade } from '@/features/comunidade/Comunidade'
import { Provedores } from './apoio'

describe('Rico', () => {
  it('troca <b>, <em> e {marcadores} sem innerHTML', () => {
    const { container } = render(<Rico texto="<b>Oi</b> {x} e <em>tchau</em>" pecas={{ x: <i>meio</i> }} />)
    expect(container.innerHTML).toBe('<b>Oi</b> <i>meio</i> e <em>tchau</em>')
  })
})

describe('cartão de item', () => {
  it('plugar põe no setup e avisa', () => {
    render(<Provedores><CartaoItem item={itemPorId('superpowers')!} /></Provedores>)
    fireEvent.click(screen.getByRole('button', { name: /Plugar Superpowers/ }))
    expect(lerEstado().setup).toEqual(['superpowers'])
    expect(screen.getByRole('status').textContent).toMatch(/Superpowers/)
    expect(screen.getByRole('button', { pressed: true }).textContent).toMatch(/Plugado/)
  })
})

describe('Meu setup', () => {
  it('lista os itens por grupo e só libera o download depois do termo', () => {
    act(() => mudarEstado((e) => ({ ...e, setup: ['superpowers', 'ollama'] })))
    render(<Provedores><MeuSetup /></Provedores>)
    expect(screen.getByRole('heading', { name: 'Meu setup' })).toBeTruthy()
    expect(screen.getAllByText('Mais detalhes')).toHaveLength(2)
    const baixar = screen.getByRole('button', { name: 'Baixar instalador' }) as HTMLButtonElement
    expect(baixar.disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox', { name: /Li e aceito/ }))
    expect((screen.getByRole('button', { name: 'Baixar instalador' }) as HTMLButtonElement).disabled).toBe(false)
  })
})

describe('sem "em breve": o que aparece depende do config', () => {
  const comApp = montarConfigPublica({ app: { downloads: { win: 'https://github.com/x/releases/download/a/app.exe' } } })
  it('sem instalador publicado: nada de botão de download, faixa do app ou "em breve"', () => {
    const { container } = render(<Provedores><CartaoInstalar /><FaixaApp /><Terminal /></Provedores>)
    expect(container.textContent).not.toMatch(/em breve|coming soon|Baixar o app/i)
    expect(screen.getByRole('link', { name: 'Ir para Meu setup' })).toBeTruthy()
    expect(container.textContent).not.toContain('npx specialist-agent')
  })
  it('com instalador publicado: o botão aparece', () => {
    render(<Provedores config={comApp}><CartaoInstalar /><FaixaApp /></Provedores>)
    expect(screen.getAllByText(/Baixar o app/).length).toBeGreaterThan(0)
  })
  it('npx só com a versão 3 no npm; Pro só com o link', () => {
    const { container } = render(<Provedores config={montarConfigPublica({ pro: { proUrl: 'https://pro.example' } }, { versao: '3.0.0' })}><Terminal /></Provedores>)
    expect(container.textContent).toContain('npx specialist-agent catalogo')
    expect(screen.getByRole('link', { name: 'Conhecer o Pro' })).toBeTruthy()
  })
  it('apoio escondido sem Pix nem GitHub Sponsors', () => {
    const { rerender } = render(<Provedores><Cabecalho /></Provedores>)
    expect(screen.queryByRole('button', { name: /Apoiar/ })).toBeNull()
    rerender(<Provedores config={montarConfigPublica({ apoio: { githubSponsors: 'fulano' } })}><Cabecalho /></Provedores>)
    expect(screen.getByRole('button', { name: /Apoiar|Apoie/ })).toBeTruthy()
  })
  it('vitrine da comunidade vazia convida a enviar o primeiro setup', () => {
    render(<Provedores><Comunidade /></Provedores>)
    expect(screen.getByRole('button', { name: 'Enviar meu setup' })).toBeTruthy()
  })
})
