import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { itemPorId, packPorId } from '@/lib/catalogo'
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
import { AvisoAvancado } from '@/features/avancado/AvisoAvancado'
import { CartaoPack } from '@/features/packs/CartaoPack'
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

describe('uso avançado', () => {
  it('o item marcado tem o selo e o aviso de risco; o x64dbg-mcp ensina a fechar a rede', () => {
    render(<Provedores><CartaoItem item={itemPorId('frida')!} /><AvisoAvancado item={itemPorId('x64dbg-mcp')!} /><AvisoAvancado item={itemPorId('ollama')!} /></Provedores>)
    expect(screen.getAllByText('Uso avançado').length).toBeGreaterThan(0)
    const aviso = screen.getByRole('note', { name: /Uso avançado: leia antes de instalar/ })
    expect(aviso.textContent).toMatch(/127\.0\.0\.1/)
    expect(screen.getAllByRole('note')).toHaveLength(1)
  })
  it('pack do tema reversa e pack com item marcado mostram o aviso', () => {
    const { container } = render(<Provedores><CartaoPack pack={packPorId('reversa-pc')!} /><CartaoPack pack={packPorId('games-agentes')!} /><CartaoPack pack={packPorId('canal')!} /></Provedores>)
    expect(container.textContent).toMatch(/Engenharia reversa de programas/)
    expect(container.textContent).toMatch(/Tem item de uso avançado: Universal Modder/)
    expect(screen.getAllByText('Uso avançado: leia antes de instalar')).toHaveLength(2)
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
  const comAgente = montarConfigPublica({ marca: { url: 'https://specialistagent.com.br' }, app: { versao: '3.2.0', agente: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) } } })
  it('sem o agente publicado: nada de comando de instalação, faixa do gerenciador ou "em breve"', () => {
    const { container } = render(<Provedores><CartaoInstalar /><FaixaApp /><Terminal /></Provedores>)
    expect(container.textContent).not.toMatch(/em breve|coming soon|Instalar o Specialist Agent|instalar\.ps1/i)
    expect(screen.getByRole('link', { name: 'Ir para Meu setup' })).toBeTruthy()
    expect(container.textContent).not.toContain('npx specialist-agent')
  })
  it('com o agente publicado: o comando de instalação e o botão aparecem', () => {
    const { container } = render(<Provedores config={comAgente}><CartaoInstalar /><FaixaApp /></Provedores>)
    expect(screen.getAllByText(/Instalar o Specialist Agent/).length).toBeGreaterThan(0)
    expect(container.textContent).toMatch(/irm https:\/\/specialistagent\.com\.br\/instalar\.ps1 \| iex|curl -fsSL https:\/\/specialistagent\.com\.br\/instalar\.sh \| sh/)
    expect(screen.getAllByRole('link', { name: /Abrir o gerenciador/ })[0]!.getAttribute('href')).toBe('http://127.0.0.1:47821/')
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
