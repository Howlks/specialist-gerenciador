import { act, fireEvent, render, screen, within } from '@testing-library/react'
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
import { Explorar } from '@/features/explorar/Explorar'
import { Comunidade } from '@/features/comunidade/Comunidade'
import { AvisoAvancado } from '@/features/avancado/AvisoAvancado'
import { CartaoPack } from '@/features/packs/CartaoPack'
import { Apoie } from '@/features/apoio/Apoie'
import { Comentarios } from '@/features/gaveta/Comentarios'
import { Rodape } from '@/features/layout/Rodape'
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
  it('item que só existe em packs de uso avançado leva o aviso do pack; item também num pack comum não', () => {
    render(<Provedores><AvisoAvancado item={itemPorId('ghidra')!} /><AvisoAvancado item={itemPorId('chrome-devtools')!} /></Provedores>)
    const avisos = screen.getAllByRole('note')
    expect(avisos).toHaveLength(1)
    expect(avisos[0]!.textContent).toMatch(/Programas do PC por dentro:/)
  })
  it('pack do tema reversa e pack com item marcado mostram o aviso', () => {
    const { container } = render(<Provedores><CartaoPack pack={packPorId('reversa-pc')!} /><CartaoPack pack={packPorId('games-agentes')!} /><CartaoPack pack={packPorId('canal')!} /></Provedores>)
    expect(container.textContent).toMatch(/Engenharia reversa de programas/)
    expect(container.textContent).toMatch(/Tem item de uso avançado: Universal Modder/)
    expect(screen.getAllByText('Uso avançado: leia antes de instalar')).toHaveLength(2)
  })
})

describe('página Apoie', () => {
  it('sem Pix nem GitHub Sponsors: "em breve", sem link quebrado; sem afiliado ligado avisa', () => {
    const { container } = render(<Provedores><Apoie /></Provedores>)
    expect(screen.getByRole('heading', { level: 1, name: 'Apoie o Specialist Agent' })).toBeTruthy()
    expect(within(screen.getByRole('article', { name: 'Pix' })).getByText('Em breve')).toBeTruthy()
    expect(within(screen.getByRole('article', { name: 'GitHub Sponsors' })).getByText('Em breve')).toBeTruthy()
    expect(container.querySelector('a[href=""], a:not([href])')).toBeNull()
    expect(container.querySelector('a[href*="github.com/sponsors"]')).toBeNull()
    expect(container.textContent).toMatch(/Nenhum programa de afiliado está ligado agora/)
    expect(container.textContent).toMatch(/Sem anúncios/)
  })
  it('com Pix, GitHub Sponsors e afiliado: QR gerado aqui, link do Sponsors e o afiliado marcado', () => {
    const config = montarConfigPublica({
      apoio: { githubSponsors: 'Howlks', pix: { chave: '123e4567-e12b-12d1-a456-426655440000', nome: 'Howlks', cidade: 'Sao Paulo' } },
      afiliados: { aviso: 'Link de afiliado: pode render comissão.', nuvem: { nome: 'RunPod', url: 'https://runpod.example/?ref=x' } },
    })
    const { container } = render(<Provedores config={config}><Apoie /></Provedores>)
    expect(screen.getByRole('link', { name: /Apoiar pelo GitHub Sponsors/ }).getAttribute('href')).toBe('https://github.com/sponsors/Howlks')
    expect((screen.getByRole('textbox', { name: 'Pix copia e cola' }) as HTMLTextAreaElement).value).toMatch(/^000201.*br\.gov\.bcb\.pix/)
    const afiliado = screen.getByRole('link', { name: /GPU na nuvem \(RunPod\)/ })
    expect(afiliado.getAttribute('rel')).toContain('sponsored')
    expect(afiliado.closest('li')!.textContent).toMatch(/link de afiliado/)
    expect(container.textContent).not.toMatch(/Em breveAinda não está ligado/)
  })
})

describe('comentários (giscus)', () => {
  it('sem o config do giscus, a área de comentários não aparece', () => {
    const { container } = render(<Provedores><Comentarios item={itemPorId('ollama')!} /></Provedores>)
    expect(screen.queryByRole('heading', { name: 'Comentários' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Ver comentários' })).toBeNull()
    expect(container.querySelector('script, .giscus')).toBeNull()
  })
  it('com o config, só carrega o giscus.app depois do clique, com o termo fixo do pacote', () => {
    const giscus = { repo: 'Howlks/specialist-gerenciador', repoId: 'R_kgDOabc123', categoria: 'Pacotes', categoriaId: 'DIC_kwDOabc123' }
    const { container } = render(<Provedores config={montarConfigPublica({ comunidade: { giscus } })}><Comentarios item={itemPorId('ollama')!} /></Provedores>)
    expect(container.querySelector('script')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Ver comentários' }))
    const sc = container.querySelector('script')!
    expect(sc.getAttribute('src')).toBe('https://giscus.app/client.js')
    expect(sc.getAttribute('data-term')).toBe('pacote:ollama')
    expect(sc.getAttribute('data-mapping')).toBe('specific')
    expect(sc.getAttribute('data-repo-id')).toBe('R_kgDOabc123')
    expect(sc.getAttribute('data-loading')).toBe('lazy')
  })
})

describe('Meu setup', () => {
  it('vazio, o título da página é o h1', () => {
    act(() => mudarEstado((e) => ({ ...e, setup: [] })))
    render(<Provedores><MeuSetup /></Provedores>)
    expect(screen.getByRole('heading', { level: 1, name: 'Seu setup está vazio' })).toBeTruthy()
  })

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

describe('Explorar', () => {
  it('a conta de projetos novos escondidos some quando a busca não acha nada', () => {
    render(<Provedores><Explorar /></Provedores>)
    expect(screen.getByText(/projetos novos escondidos/)).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzqqqxx' } })
    expect(screen.queryByText(/novos? escondidos?/)).toBeNull()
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
  it('npx só com a versão 3 no npm; o Pro nunca aparece à venda', () => {
    const { container } = render(<Provedores config={montarConfigPublica({ pro: { proUrl: 'https://pro.example', proPreco: 'R$ 29' } }, { versao: '3.0.0' })}><Terminal /></Provedores>)
    expect(container.textContent).toContain('npx specialist-agent catalogo')
    expect(container.textContent).not.toMatch(/Pro|R\$ 29/)
    expect(container.querySelector('a[href="https://pro.example"]')).toBeNull()
  })
  it('rodapé sem "Anuncie aqui" e com o link para a página de apoio', () => {
    const { container } = render(<Provedores config={montarConfigPublica({ anuncieEmail: 'anuncie@exemplo.com' })}><Rodape /></Provedores>)
    expect(container.textContent).not.toMatch(/Anuncie|Advertise/)
    expect(screen.getByRole('link', { name: 'Apoie o projeto' }).getAttribute('href')).toBe('/apoie')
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
