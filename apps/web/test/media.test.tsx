// Preview and creator videos: catalog rules, the card that only loads the player on click and the frame policy.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { MAX_PACK_VIDEOS, videoPlayer, videoThumbnail, packVideos, videosToShow, type CreatorVideo } from '@specialist-agent/core/media'
import { publicHash, validateCatalog, validatePreview, validateVideos } from '../../../scripts/validate.mjs'
import { itemById, packById, ITEMS, PACKS } from '@/lib/catalog'
import { CSP_SITE } from '@/lib/csp'
import { VideoCard, Videos } from '@/features/media/VideoCard'
import { Preview } from '@/features/media/Preview'
import { Score } from '@/features/media/Score'
import { PackCard } from '@/features/packs/PackCard'
import { Providers } from './support'

const ROOT = join(__dirname, '..', '..', '..')
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'))

const video: CreatorVideo = { url: 'https://www.youtube.com/watch?v=UtSSMs6ObqY', title: 'Learn Ollama in 15 Minutes', creator: 'Tech With Tim', channel: 'https://www.youtube.com/@TechWithTim', language: 'en', checked: '2026-11-09' }
const image = (src: string) => ({ src, alt: 'Uma página de preços simples', altEn: 'A simple pricing page' })
const preview = {
  before: image('/previas/agencia/antes.webp'),
  after: image('/previas/agencia/depois.webp'),
  task: 'Crie uma página de preços com três planos.',
  taskEn: 'Build a pricing page with three plans.',
  credit: { autor: 'Specialist Agent', licenca: 'proprio' },
}
const exists = () => 1000

describe('preview rules', () => {
  it('accepts a complete preview with files from the site itself', () => {
    expect(validatePreview(preview, 'pack x', { tamanho: exists })).toEqual([])
    expect(validatePreview({ ...preview, clip: { ...image('/previas/agencia/clipe.mp4'), segundos: 12 } }, 'pack x', { tamanho: exists })).toEqual([])
  })
  it('refuses an outside link, a missing or large file, no alt and a license not on the list', () => {
    const errors = (p: unknown, tamanho: (s: string) => number | null = exists) => validatePreview(p, 'pack x', { tamanho }).join('\n')
    expect(errors({ ...preview, before: image('https://outro.site/imagem.webp') })).toMatch(/sem link para fora/)
    expect(errors(preview, () => null)).toMatch(/não existe/)
    expect(errors(preview, () => 900 * 1024)).toMatch(/passa de 400 KB/)
    expect(errors({ ...preview, after: { src: '/previas/agencia/depois.webp', alt: 'x' } })).toMatch(/"alt" e "altEn"/)
    expect(errors({ ...preview, after: preview.before })).toMatch(/mesma imagem/)
    expect(errors({ ...preview, credit: { autor: 'Fulano', licenca: 'CC-BY-NC-4.0' } })).toMatch(/licenca/)
    expect(errors({ ...preview, credit: { autor: 'Fulano', licenca: 'CC-BY-4.0' } })).toMatch(/fonte/)
    expect(errors({ ...preview, clip: { ...image('/previas/agencia/clipe.mp4'), segundos: 90 } })).toMatch(/1 a 20/)
    expect(errors({ ...preview, extra: 1 })).toMatch(/não existe/)
  })
  it('the files live in the folder named after the item or pack id (R1)', () => {
    expect(validatePreview(preview, 'pack agencia', { tamanho: exists, id: 'agencia' })).toEqual([])
    const elsewhere = { ...preview, after: image('/previas/outro/depois.webp') }
    expect(validatePreview(elsewhere, 'pack agencia', { tamanho: exists, id: 'agencia' }).join()).toMatch(/"preview.after.src" precisa ficar em \/previas\/agencia\//)
    expect(validatePreview(preview, 'item x', { tamanho: exists, id: 'x' }).join()).toMatch(/precisa ficar em \/previas\/x\//)
    // The catalog passes the item id itself.
    const cat = read('data/catalog.json')
    const first = cat.items[0]
    const withPreview = (preview: unknown) => ({ ...cat, items: [{ ...first, preview }, ...cat.items.slice(1)] })
    const inFolder = { ...preview, before: image(`/previas/${first.id}/antes.webp`), after: image(`/previas/${first.id}/depois.webp`) }
    const options = { stats: null, tamanho: exists, conteudo: (s: string) => s }
    expect(validateCatalog({ catalog: withPreview(inFolder), ...options })).toEqual([])
    expect(validateCatalog({ catalog: withPreview(preview), ...options }).join()).toMatch(new RegExp(`item ${first.id}: "preview.before.src" precisa ficar em /previas/${first.id}/`))
  })
  it('before and after with the same content under two names are the same image (R1)', () => {
    expect(validatePreview(preview, 'pack x', { tamanho: exists, conteudo: () => 'mesmo-hash' }).join()).toMatch(/mesma imagem \(o mesmo arquivo com outro nome\)/)
    expect(validatePreview(preview, 'pack x', { tamanho: exists, conteudo: (s: string) => s })).toEqual([])
    expect(validatePreview(preview, 'pack x', { tamanho: exists, conteudo: () => null })).toEqual([])
    expect(publicHash('/og.png')).toMatch(/^[0-9a-f]{64}$/)
    expect(publicHash('/previas/nao-existe/antes.webp')).toBeNull()
  })
})

describe('video rules', () => {
  it('only YouTube and Instagram, with title, creator, channel and date', () => {
    expect(validateVideos([video], 'item x')).toEqual([])
    const ig = { url: 'https://www.instagram.com/reel/C9abcdEFG/', title: 'Demo', creator: 'Ana', channel: 'https://www.instagram.com/ana.dev/', checked: '2026-11-09' }
    expect(validateVideos([ig], 'item x')).toEqual([])
    expect(validateVideos([{ ...video, url: 'https://vimeo.com/1' }], 'item x').join()).toMatch(/youtube/)
    expect(validateVideos([{ ...video, url: 'https://youtu.be/UtSSMs6ObqY' }], 'item x').join()).toMatch(/url/)
    expect(validateVideos([{ ...video, channel: 'https://exemplo.com' }], 'item x').join()).toMatch(/"channel"/)
    expect(validateVideos([{ ...video, checked: undefined }], 'item x').join()).toMatch(/"checked"/)
    expect(validateVideos([video, video], 'item x').join()).toMatch(/repetido/)
    expect(validateVideos([], 'item x').join()).toMatch(/lista/)
  })
  it('an item lists up to 6 videos, a pack up to the 4 its card shows (R11)', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => ({ ...video, url: `https://www.youtube.com/watch?v=UtSSMs6Obq${'ABCDEFG'[i]}` }))
    expect(MAX_PACK_VIDEOS).toBe(4)
    expect(packVideos({ videos: many(5) }, [], 'pt')).toHaveLength(MAX_PACK_VIDEOS)
    const cat = read('data/catalog.json')
    const errors = (videosOfItem: unknown, videosOfPack: unknown) => validateCatalog({
      catalog: { ...cat, items: [{ ...cat.items[0], videos: videosOfItem }, ...cat.items.slice(1)], packs: [{ ...cat.packs[0], videos: videosOfPack }, ...cat.packs.slice(1)] },
      stats: null,
    }).filter((e: string) => /"videos"/.test(e))
    expect(errors(many(6), many(4))).toEqual([])
    expect(errors(many(7), many(4))).toEqual([`item ${cat.items[0].id}: "videos" precisa ser uma lista de 1 a 6 vídeos`])
    expect(errors(many(6), many(5))).toEqual([`pack ${cat.packs[0].id}: "videos" precisa ser uma lista de 1 a 4 vídeos`])
  })
  it('the catalog migrated the old field and has 20 or more checked videos', () => {
    const cat = read('data/catalog.json')
    expect(cat.items.filter((m: { video?: string }) => m.video)).toEqual([])
    const all = cat.items.flatMap((m: { videos?: CreatorVideo[] }) => m.videos || [])
    expect(all.length).toBeGreaterThanOrEqual(20)
    expect(all.every((v: CreatorVideo) => /^\d{4}-\d{2}-\d{2}$/.test(v.checked) && videoPlayer(v.url))).toBe(true)
    // The 12 old links are still there, now with title, creator and channel.
    for (const [id, yt] of [['floorplan', 'NTUUzC7L_NQ'], ['context7', '-ls0D-rtET4'], ['phaser', 'XLhi9IW0rxg']]) {
      expect(itemById(id)!.videos!.some((v) => v.url === `https://www.youtube.com/watch?v=${yt}`)).toBe(true)
    }
    const old = { ...cat, items: cat.items.map((m: Record<string, unknown>, i: number) => (i ? m : { ...m, video: 'https://youtu.be/NTUUzC7L_NQ' })) }
    expect(validateCatalog({ catalog: old, stats: null }).join()).toMatch(/virou "videos"/)
  })
  it('official player without autoplay, and the ones in the page language first', () => {
    expect(videoPlayer(video.url)).toBe('https://www.youtube-nocookie.com/embed/UtSSMs6ObqY')
    expect(videoPlayer('https://www.instagram.com/p/C9abcdEFG/')).toBe('https://www.instagram.com/p/C9abcdEFG/embed')
    expect(videoPlayer('https://www.youtube.com/watch?v=UtSSMs6ObqY&autoplay=1')).toBeNull()
    expect(videoThumbnail(video.url)).toBe('https://i.ytimg.com/vi/UtSSMs6ObqY/hqdefault.jpg')
    expect(videoThumbnail('https://www.instagram.com/p/C9abcdEFG/')).toBeNull()
    expect(videoThumbnail('https://www.youtube.com/watch?v=UtSSMs6ObqY&autoplay=1')).toBeNull()
    const pt = { ...video, url: 'https://www.youtube.com/watch?v=XzEc6teAufU', language: 'pt' as const }
    expect(videosToShow([video, pt], 'pt')[0]).toBe(pt)
    expect(packVideos({}, [{ videos: [video] }, { videos: [pt] }, {}], 'en')).toEqual([video, pt])
  })
})

describe('video card', () => {
  it('before the click, only the thumbnail from i.ytimg.com; after it, only the official player with a strict referrer', () => {
    const { container } = render(<Providers><VideoCard video={video} /></Providers>)
    expect(container.querySelector('iframe')).toBeNull()
    const thumb = container.querySelector('img')!
    expect(thumb.getAttribute('src')).toBe('https://i.ytimg.com/vi/UtSSMs6ObqY/hqdefault.jpg')
    expect(thumb.getAttribute('loading')).toBe('lazy')
    expect(thumb.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(screen.getByRole('link', { name: /Ver no YouTube/ }).getAttribute('href')).toBe(video.url)
    expect(screen.getByRole('link', { name: /Canal: Tech With Tim/ }).getAttribute('href')).toBe(video.channel)
    fireEvent.click(screen.getByRole('button', { name: /Assistir aqui: Learn Ollama/ }))
    const frame = container.querySelector('iframe')!
    expect(frame.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/UtSSMs6ObqY')
    expect(frame.getAttribute('src')).not.toMatch(/autoplay/)
    expect(frame.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin')
    expect(frame.getAttribute('allow')).not.toMatch(/autoplay/)
  })
  it('list with the notice that it loads only on click', () => {
    render(<Providers><Videos videos={videosToShow(itemById('ollama')!.videos, 'pt')} id="v" /></Providers>)
    expect(screen.getByRole('heading', { name: 'Vídeos de quem usa' })).toBeTruthy()
    expect(screen.getAllByRole('button', { name: /Assistir aqui/ }).length).toBeGreaterThanOrEqual(2)
  })
})

describe('preview on screen', () => {
  it('without a preview, nothing shows: no empty state (R8)', () => {
    const { container } = render(<Providers><Preview id="p" /></Providers>)
    expect(container.textContent).toBe('')
  })
  it('with a preview, before and after with alt, and the credit', () => {
    render(<Providers><Preview id="p" preview={{ ...preview, clip: { ...image('/previas/agencia/clipe.mp4'), segundos: 12 } }} /></Providers>)
    expect(Array.from(document.querySelectorAll('img')).map((i) => i.getAttribute('src'))).toEqual(['/previas/agencia/antes.webp', '/previas/agencia/depois.webp'])
    expect(screen.getAllByRole('button', { name: /^Ampliar: (Sem|Com): / })).toHaveLength(2)
    expect(screen.getByText(/feitas pelo Specialist Agent/)).toBeTruthy()
    const clip = document.querySelector('video')!
    expect(clip.muted).toBe(true)
    expect(clip.autoplay).toBe(false)
  })
  it('a pack with videos and no preview: the card\'s box holds only the videos, with no "Ainda sem prévia" (R8)', () => {
    // "agencia" also shows its real example: the box no longer puts "Ainda sem prévia" next to it.
    for (const id of ['ia-local', 'agencia']) {
      const pack = packById(id)!
      expect(pack.preview).toBeUndefined()
      const { container, unmount } = render(<Providers><PackCard pack={pack} /></Providers>)
      expect(screen.queryByText('Prévia e vídeos')).toBeNull()
      fireEvent.click(screen.getByText('Vídeos de quem usa', { selector: 'summary' }))
      expect(screen.getAllByRole('button', { name: /Assistir aqui/ }).length).toBeGreaterThanOrEqual(1)
      expect(container.textContent).not.toMatch(/Ainda sem prévia|Instala \d+ itens/)
      // The summary already names the box: the list inside it has no heading of its own.
      expect(container.querySelector('details h4, details h5')).toBeNull()
      unmount()
    }
  })
  it('a pack with no preview and no video has no box at all (R8)', () => {
    const pack = PACKS.find((p) => !p.preview && packVideos(p, p.mods.flatMap((m) => itemById(m) ?? []), 'pt').length === 0)!
    const { container } = render(<Providers><PackCard pack={pack} /></Providers>)
    expect(container.querySelector('details')).toBeNull()
    expect(screen.queryByText('Prévia e vídeos')).toBeNull()
    expect(screen.queryByText('Vídeos de quem usa')).toBeNull()
  })
  it('a pack with a preview: "Prévia e vídeos" holds the preview and the videos, each with its heading', () => {
    const pack = { ...packById('ia-local')!, preview }
    const { container } = render(<Providers><PackCard pack={pack} /></Providers>)
    fireEvent.click(screen.getByText('Prévia e vídeos'))
    expect(screen.getAllByRole('button', { name: /^Ampliar: (Sem|Com): / })).toHaveLength(2)
    expect(screen.getAllByRole('button', { name: /Assistir aqui/ }).length).toBeGreaterThanOrEqual(2)
    expect([...container.querySelectorAll('details h4')].map((h) => h.textContent)).toEqual(['Prévia: o mesmo pedido sem e com ele', 'Vídeos de quem usa'])
  })
})

describe('measured score (core/eval-score.md R12 to R17)', () => {
  const item = ITEMS.find((m) => m.kind === 'skill')!
  const evaluation = { ...{ task: 'Crie uma página de preços com três planos.', taskEn: 'Build a pricing page with three plans.', model: 'test-model', evaluatedOn: '2026-12-20', commit: 'a'.repeat(40), runs: 10, without: { success: 55, tokens: 12000 }, with: { success: 90, tokens: 9000 } }, gain: 35 }
  it('shows the task, both sides, the gain and the source, and warns when the skill changed', () => {
    render(<Providers><Score item={{ ...item, evaluation, security: { commit: 'b'.repeat(40) } }} id="score" /></Providers>)
    const section = screen.getByRole('region', { name: 'Nota medida' })
    expect(section.textContent).toContain('Crie uma página de preços com três planos.')
    expect(screen.getByRole('row', { name: 'Sem a skill 55% 12.000' })).toBeTruthy()
    expect(screen.getByRole('row', { name: 'Com a skill 90% 9.000' })).toBeTruthy()
    expect(section.textContent).toMatch(/\+35 pontos · −25% de tokens/)
    expect(section.textContent).toContain('10 rodadas, test-model, 20/12/2026')
    expect(section.textContent).toContain('A skill mudou depois desta medida.')
  })
  it('without a measurement nothing shows', () => {
    const { container } = render(<Providers><Score item={{ ...item, evaluation: undefined }} id="score" /></Providers>)
    expect(container.querySelector('section')).toBeNull()
  })
})

describe('site content policy', () => {
  it('frames only from the official player, Google sign-in, the Google Picker and giscus', () => {
    const frames = CSP_SITE.split('; ').find((d) => d.startsWith('frame-src'))!
    expect(frames.split(' ').slice(1).sort()).toEqual(['https://accounts.google.com', 'https://docs.google.com', 'https://giscus.app', 'https://www.instagram.com', 'https://www.youtube-nocookie.com'])
    expect(CSP_SITE).toContain("object-src 'none'")
    expect(CSP_SITE).not.toMatch(/youtube\.com(?!-)|\*/)
  })
  it('the whole catalog passes the rules', () => {
    expect(ITEMS.length).toBeGreaterThan(100)
    expect(PACKS.length).toBeGreaterThan(10)
    expect(validateCatalog({ catalog: read('data/catalog.json'), stats: read('data/stats.json') })).toEqual([])
  })
})
