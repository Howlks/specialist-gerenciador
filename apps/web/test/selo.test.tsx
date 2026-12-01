// "Instalar com Specialist Agent" seal and the comparison of the manager with doing it by hand.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { sitemapXml } from '@/features/arquivos/publicos'
import { useGaveta } from '@/features/gaveta/GavetaProvider'
import { EfeitosDeUrl } from '@/features/layout/EfeitosDeUrl'
import { Selo } from '@/features/selo/Selo'
import { ARQUIVO_SELO, trechosDoSelo } from '@/features/selo/trechos'
import { PorQueGerenciador } from '@/features/umclique/PorQueGerenciador'
import { mudarEstado } from '@/lib/estado'
import { temChave } from '@/lib/i18n/textos'
import { Provedores } from './apoio'

const PUBLICO = join(__dirname, '..', 'public')

describe('selo', () => {
  it('o trecho leva para a página do item (ou do pack) no site, nunca para um link que instala', () => {
    const t = trechosDoSelo('https://specialistagent.com.br/', { item: 'ollama' }, 'pt')
    expect(t.markdown).toBe('[![Instalar com Specialist Agent](https://specialistagent.com.br/selo/instalar.svg)](https://specialistagent.com.br/explorar?item=ollama)')
    expect(t.html).toBe('<a href="https://specialistagent.com.br/explorar?item=ollama"><img src="https://specialistagent.com.br/selo/instalar.svg" alt="Instalar com Specialist Agent" height="22"></a>')
    const en = trechosDoSelo('', { pack: 'ia-local' }, 'en')
    expect(en.link).toBe('https://specialistagent.com.br/packs?pack=ia-local&lang=en')
    expect(en.img).toBe('https://specialistagent.com.br/selo/install.svg')
    expect(`${t.markdown}${en.html}`).not.toMatch(/specialist-agent:\/\/|127\.0\.0\.1/)
  })

  it('as imagens são SVG próprios, acessíveis e sem nada de fora', () => {
    for (const arq of Object.values(ARQUIVO_SELO)) {
      const svg = readFileSync(join(PUBLICO, arq), 'utf8')
      expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"[^>]*role="img"[^>]*aria-label="[^"]+"/)
      expect(svg).toContain('<title>')
      expect(svg).not.toMatch(/<script|href=|https?:\/\/(?!www\.w3\.org\/2000\/svg)|@import|url\((?!#)/)
      expect(svg.length).toBeLessThan(2000)
    }
  })

  it('a página gera o trecho para o projeto e o formato escolhidos', () => {
    render(<Provedores><Selo /></Provedores>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/Instalar com Specialist Agent/)
    const trecho = screen.getByLabelText('Trecho para colar no README')
    expect(trecho.textContent).toContain('explorar?item=superpowers')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'pack:ia-local' } })
    fireEvent.click(screen.getByRole('button', { name: 'HTML' }))
    expect(screen.getByLabelText('Trecho para colar no README').textContent).toMatch(/^<a href="https:\/\/specialistagent\.com\.br\/packs\?pack=ia-local">/)
  })

  it('em inglês, o selo sai em inglês sem precisar trocar (até a pessoa escolher outro idioma)', () => {
    act(() => mudarEstado((e) => ({ ...e, lang: 'en' })))
    render(<Provedores><Selo /></Provedores>)
    expect(screen.getByLabelText(/snippet|Trecho/i).textContent).toContain('[![Install with Specialist Agent]')
    fireEvent.click(screen.getByRole('button', { name: 'Português' }))
    expect(screen.getByLabelText(/snippet|Trecho/i).textContent).toContain('[![Instalar com Specialist Agent]')
  })
  it('o link do selo abre a gaveta do item; o sitemap tem a página', async () => {
    history.replaceState(null, '', '/explorar?item=ollama')
    function Gaveta() {
      return <output>{useGaveta().itemId || ''}</output>
    }
    render(<Provedores><EfeitosDeUrl /><Gaveta /></Provedores>)
    await waitFor(() => expect(document.querySelector('output')!.textContent).toBe('ollama'))
    expect(sitemapXml('https://specialistagent.com.br', '2026-11-01')).toContain('<loc>https://specialistagent.com.br/selo</loc>')
    history.replaceState(null, '', '/')
  })
})

describe('um clique, comparado com fazer à mão', () => {
  it('tabela com cabeçalhos, as sete tarefas e o aviso honesto', () => {
    render(<Provedores><PorQueGerenciador /></Provedores>)
    const tabela = screen.getByRole('table', { name: 'Gerenciador comparado com fazer à mão' })
    expect(within(tabela).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['Tarefa', 'Com o gerenciador', 'À mão'])
    expect(within(tabela).getAllByRole('rowheader').map((c) => c.textContent)).toEqual(['Instalar', 'Ligar e desligar', 'Remover', 'Voltar versão', 'Roda no meu PC?', 'O que vai rodar', 'Atualizações'])
    expect(screen.getByText(/não instala nada sem você confirmar/)).toBeTruthy()
    for (const l of ['install', 'toggle', 'remove', 'rollback', 'pc', 'plan', 'updates']) for (const p of ['row', 'app', 'hand']) expect(temChave(`uc.${p}.${l}`)).toBe(true)
  })
})
