// Prévia e vídeos de criadores: regras do catálogo, o cartão que só carrega o player no clique e a política de frames.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { playerDoVideo, videosDoPack, videosParaMostrar, type VideoCriador } from '@specialist-agent/core/midia'
import { validarCatalogo, validarPrevia, validarVideos } from '../../../scripts/validar.mjs'
import { itemPorId, packPorId, ITENS, PACKS } from '@/lib/catalogo'
import { CSP_SITE } from '@/lib/csp'
import { CartaoVideo, Videos } from '@/features/midia/CartaoVideo'
import { Previa } from '@/features/midia/Previa'
import { CartaoPack } from '@/features/packs/CartaoPack'
import { Provedores } from './apoio'

const RAIZ = join(__dirname, '..', '..', '..')
const ler = (p: string) => JSON.parse(readFileSync(join(RAIZ, p), 'utf8'))

const video: VideoCriador = { url: 'https://www.youtube.com/watch?v=UtSSMs6ObqY', titulo: 'Learn Ollama in 15 Minutes', criador: 'Tech With Tim', canal: 'https://www.youtube.com/@TechWithTim', idioma: 'en', verificado: '2026-11-09' }
const imagem = (src: string) => ({ src, alt: 'Uma página de preços simples', altEn: 'A simple pricing page' })
const previa = {
  antes: imagem('/previas/agencia/antes.webp'),
  depois: imagem('/previas/agencia/depois.webp'),
  tarefa: 'Crie uma página de preços com três planos.',
  tarefaEn: 'Build a pricing page with three plans.',
  credito: { autor: 'Specialist Agent', licenca: 'proprio' },
}
const existe = () => 1000

describe('regras da prévia', () => {
  it('aceita a prévia completa com arquivos do próprio site', () => {
    expect(validarPrevia(previa, 'pack x', { tamanho: existe })).toEqual([])
    expect(validarPrevia({ ...previa, clipe: { ...imagem('/previas/agencia/clipe.mp4'), segundos: 12 } }, 'pack x', { tamanho: existe })).toEqual([])
  })
  it('recusa link para fora, arquivo que falta ou grande, sem alt e licença fora da lista', () => {
    const erros = (p: unknown, tamanho: (s: string) => number | null = existe) => validarPrevia(p, 'pack x', { tamanho }).join('\n')
    expect(erros({ ...previa, antes: imagem('https://outro.site/imagem.webp') })).toMatch(/sem link para fora/)
    expect(erros(previa, () => null)).toMatch(/não existe/)
    expect(erros(previa, () => 900 * 1024)).toMatch(/passa de 400 KB/)
    expect(erros({ ...previa, depois: { src: '/previas/agencia/depois.webp', alt: 'x' } })).toMatch(/"alt" e "altEn"/)
    expect(erros({ ...previa, depois: previa.antes })).toMatch(/mesma imagem/)
    expect(erros({ ...previa, credito: { autor: 'Fulano', licenca: 'CC-BY-NC-4.0' } })).toMatch(/licenca/)
    expect(erros({ ...previa, credito: { autor: 'Fulano', licenca: 'CC-BY-4.0' } })).toMatch(/fonte/)
    expect(erros({ ...previa, clipe: { ...imagem('/previas/agencia/clipe.mp4'), segundos: 90 } })).toMatch(/1 a 20/)
    expect(erros({ ...previa, extra: 1 })).toMatch(/não existe/)
  })
})

describe('regras dos vídeos', () => {
  it('só YouTube e Instagram, com título, criador, canal e data', () => {
    expect(validarVideos([video], 'item x')).toEqual([])
    const ig = { url: 'https://www.instagram.com/reel/C9abcdEFG/', titulo: 'Demo', criador: 'Ana', canal: 'https://www.instagram.com/ana.dev/', verificado: '2026-11-09' }
    expect(validarVideos([ig], 'item x')).toEqual([])
    expect(validarVideos([{ ...video, url: 'https://vimeo.com/1' }], 'item x').join()).toMatch(/youtube/)
    expect(validarVideos([{ ...video, url: 'https://youtu.be/UtSSMs6ObqY' }], 'item x').join()).toMatch(/url/)
    expect(validarVideos([{ ...video, canal: 'https://exemplo.com' }], 'item x').join()).toMatch(/canal/)
    expect(validarVideos([{ ...video, verificado: undefined }], 'item x').join()).toMatch(/verificado/)
    expect(validarVideos([video, video], 'item x').join()).toMatch(/repetido/)
    expect(validarVideos([], 'item x').join()).toMatch(/lista/)
  })
  it('o catálogo migrou o campo antigo e tem 20 ou mais vídeos conferidos', () => {
    const cat = ler('data/catalogo.json')
    expect(cat.itens.filter((m: { video?: string }) => m.video)).toEqual([])
    const todos = cat.itens.flatMap((m: { videos?: VideoCriador[] }) => m.videos || [])
    expect(todos.length).toBeGreaterThanOrEqual(20)
    expect(todos.every((v: VideoCriador) => /^\d{4}-\d{2}-\d{2}$/.test(v.verificado) && playerDoVideo(v.url))).toBe(true)
    // Os 12 links antigos continuam lá, agora com título, criador e canal.
    for (const [id, yt] of [['floorplan', 'NTUUzC7L_NQ'], ['context7', '-ls0D-rtET4'], ['phaser', 'XLhi9IW0rxg']]) {
      expect(itemPorId(id)!.videos!.some((v) => v.url === `https://www.youtube.com/watch?v=${yt}`)).toBe(true)
    }
    const velho = { ...cat, itens: cat.itens.map((m: Record<string, unknown>, i: number) => (i ? m : { ...m, video: 'https://youtu.be/NTUUzC7L_NQ' })) }
    expect(validarCatalogo({ catalogo: velho, estatisticas: null }).join()).toMatch(/virou "videos"/)
  })
  it('player oficial sem tocar sozinho e os do idioma da página primeiro', () => {
    expect(playerDoVideo(video.url)).toBe('https://www.youtube-nocookie.com/embed/UtSSMs6ObqY')
    expect(playerDoVideo('https://www.instagram.com/p/C9abcdEFG/')).toBe('https://www.instagram.com/p/C9abcdEFG/embed')
    expect(playerDoVideo('https://www.youtube.com/watch?v=UtSSMs6ObqY&autoplay=1')).toBeNull()
    const pt = { ...video, url: 'https://www.youtube.com/watch?v=XzEc6teAufU', idioma: 'pt' as const }
    expect(videosParaMostrar([video, pt], 'pt')[0]).toBe(pt)
    expect(videosDoPack({}, [{ videos: [video] }, { videos: [pt] }, {}], 'en')).toEqual([video, pt])
  })
})

describe('cartão do vídeo', () => {
  it('antes do clique, nada do YouTube; depois, só o player oficial com referência estrita', () => {
    const { container } = render(<Provedores><CartaoVideo video={video} /></Provedores>)
    expect(container.querySelector('iframe')).toBeNull()
    expect(container.querySelector('img')).toBeNull()
    expect(screen.getByRole('link', { name: 'Ver no site original' }).getAttribute('href')).toBe(video.url)
    expect(screen.getByRole('link', { name: /Canal: Tech With Tim/ }).getAttribute('href')).toBe(video.canal)
    fireEvent.click(screen.getByRole('button', { name: /Assistir aqui: Learn Ollama/ }))
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/UtSSMs6ObqY')
    expect(frame.getAttribute('src')).not.toMatch(/autoplay/)
    expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
    expect(frame.getAttribute('allow')).not.toMatch(/autoplay/)
  })
  it('lista com o aviso de que só carrega no clique', () => {
    render(<Provedores><Videos videos={videosParaMostrar(itemPorId('ollama')!.videos, 'pt')} id="v" /></Provedores>)
    expect(screen.getByRole('heading', { name: 'Vídeos de quem usa' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Assistir aqui/ }).length).toBeGreaterThanOrEqual(2)
  })
})

describe('prévia na tela', () => {
  it('sem prévia, diz o que instala e faz', () => {
    render(<Provedores><Previa id="p" resumo="Instala 3 itens: Ollama, Open WebUI, AnythingLLM." /></Provedores>)
    expect(screen.getByRole('heading', { name: 'Ainda sem prévia' })).toBeTruthy()
    expect(screen.getByText(/Instala 3 itens/)).toBeTruthy()
  })
  it('com prévia, antes e depois com alt, e o crédito', () => {
    render(<Provedores><Previa id="p" previa={{ ...previa, clipe: { ...imagem('/previas/agencia/clipe.mp4'), segundos: 12 } }} resumo="" /></Provedores>)
    expect(screen.getAllByRole('img').map((i) => i.getAttribute('src'))).toEqual(['/previas/agencia/antes.webp', '/previas/agencia/depois.webp'])
    expect(screen.getByText(/feitas pelo Specialist Agent/)).toBeTruthy()
    const clipe = document.querySelector('video')!
    expect(clipe.muted).toBe(true)
    expect(clipe.autoplay).toBe(false)
  })
  it('o pack mostra a prévia (ou o vazio) e os vídeos dos itens', () => {
    render(<Provedores><CartaoPack pack={packPorId('ia-local')!} /></Provedores>)
    fireEvent.click(screen.getByText('Prévia e vídeos'))
    expect(screen.getByText(/Instala 3 itens: Ollama/)).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Assistir aqui/ }).length).toBeGreaterThanOrEqual(2)
  })
})

describe('política de conteúdo do site', () => {
  it('frames só do player oficial, do login do Google e do giscus', () => {
    const frames = CSP_SITE.split('; ').find((d) => d.startsWith('frame-src'))!
    expect(frames.split(' ').slice(1).sort()).toEqual(['https://accounts.google.com', 'https://giscus.app', 'https://www.instagram.com', 'https://www.youtube-nocookie.com'])
    expect(CSP_SITE).toContain("object-src 'none'")
    expect(CSP_SITE).not.toMatch(/youtube\.com(?!-)|\*/)
  })
  it('o catálogo inteiro passa nas regras', () => {
    expect(ITENS.length).toBeGreaterThan(100)
    expect(PACKS.length).toBeGreaterThan(10)
    expect(validarCatalogo({ catalogo: ler('data/catalogo.json'), estatisticas: ler('data/estatisticas.json') })).toEqual([])
  })
})
