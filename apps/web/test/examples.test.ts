// The real example pages (docs/specs/site/example-pages.md): registry, pages, honest captions, recordings.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import config from '../../../data/config.json'
import { itemById, packById } from '@/lib/catalog'
import { EXAMPLES, MAKING_OF, MAKING_OF_ANCHOR, MAKING_OF_COMMON, exampleCaption, exampleClip, exampleForPack, exampleHref, madeWithPack } from '@/features/examples/examples'
import { makingOfFeed } from '@/features/examples/making-of-feed'
import { GET } from '@/app/examples/making-of.json/route'
import { EN, PT } from './support'

const PUBLIC = join(__dirname, '..', 'public')
const page = (slug: string) => readFileSync(join(PUBLIC, 'examples', slug, 'index.html'), 'utf8')
const attr = (html: string, name: string) => html.match(new RegExp(`id="sa-bar"[^>]*\\s${name}="([^"]*)"`))?.[1]?.replace(/&#39;/g, "'")

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]))
}

describe('examples: registry (R1)', () => {
  it('each example names a catalog pack and only items of that pack', () => {
    expect(EXAMPLES.map((x) => x.slug)).toEqual(['3d-landing', 'browser-game', 'ai-images', 'app-database'])
    for (const x of EXAMPLES) {
      const pack = packById(x.pack)
      expect(pack, x.pack).toBeTruthy()
      for (const id of x.madeWith) {
        expect(itemById(id), id).toBeTruthy()
        expect(pack!.mods, `${x.slug}: ${id}`).toContain(id)
      }
      expect(exampleForPack(x.pack)).toBe(x)
      expect(exampleHref(x.slug)).toBe(`/examples/${x.slug}/`)
      expect(exampleHref(x.slug, 'en')).toBe(`/examples/${x.slug}/?lang=en`)
    }
  })
})

describe('examples: pages (R2 to R5)', () => {
  it('no text under 11 px on the app and on the image studio (R8)', () => {
    for (const slug of ['app-database', 'ai-images']) {
      const css = readFileSync(join(PUBLIC, 'examples', slug, 'style.css'), 'utf8')
      const sizes = [...css.matchAll(/font(?:-size)?:[^;{}]*?(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]))
      expect(sizes.length, slug).toBeGreaterThan(20)
      expect(sizes.filter((n) => n < 11), slug).toEqual([])
    }
  })
  it('each page has its canonical, the two languages and a share image that exists (R13)', () => {
    for (const x of EXAMPLES) {
      const html = page(x.slug)
      const url = `${config.brand.url}${exampleHref(x.slug)}`
      expect(html).toContain(`<link rel="canonical" href="${url}">`)
      for (const [lang, href] of [['pt-BR', `${url}?lang=pt`], ['en', `${url}?lang=en`], ['x-default', url]]) expect(html).toContain(`<link rel="alternate" hreflang="${lang}" href="${href}">`)
      const image = /<meta property="og:image" content="([^"]+)">/.exec(html)![1]!
      expect(image.startsWith(`${config.brand.url}/`)).toBe(true)
      expect(existsSync(join(PUBLIC, image.slice(config.brand.url.length))), image).toBe(true)
      expect(html).toContain('<meta name="twitter:card" content="summary_large_image">')
    }
  })
  it('each page exists with the shell, and its bar names the catalog pack', () => {
    for (const x of EXAMPLES) {
      const html = page(x.slug)
      expect(html).toContain('/examples/shared/example.js')
      expect(html).toContain('/examples/shared/example.css')
      expect(attr(html, 'data-pack')).toBe(x.pack)
      const pack = packById(x.pack)!
      expect(attr(html, 'data-pack-pt')).toBe(pack.name)
      expect(attr(html, 'data-pack-en')).toBe(pack.en?.name || pack.name)
      expect(attr(html, 'data-relation')).toBe(madeWithPack(x) ? 'made' : 'related')
    }
  })
  it('the bar names only the items really used, and a related example never names the pack as the maker', () => {
    for (const x of EXAMPLES) {
      const html = page(x.slug)
      const pt = attr(html, 'data-made-pt')!
      const en = attr(html, 'data-made-en')!
      const pack = packById(x.pack)!
      for (const id of pack.mods) {
        const m = itemById(id)!
        const used = x.madeWith.includes(id)
        if (used) expect(pt, `${x.slug} pt names ${m.name}`).toContain(m.name)
        else expect(pt, `${x.slug} pt does not name ${m.name}`).not.toContain(m.name)
      }
      if (madeWithPack(x)) {
        expect(pt).toMatch(/^Feito no Claude Code com /)
        expect(en).toMatch(/^Made in Claude Code with /)
      } else {
        expect(pt).toContain('não foi usado')
        expect(en).toContain('was not used')
      }
    }
  })
  it('the site caption follows the same rule (exampleCaption)', () => {
    const [landing, game, images, app] = EXAMPLES
    expect(exampleCaption(landing!, PT)).toBe('Feito no Claude Code com Frontend Design, UI UX Pro Max, Skills do Emil Kowalski e Impeccable, deste pack.')
    expect(exampleCaption(landing!, EN)).toBe("Made in Claude Code with Frontend Design, UI UX Pro Max, Emil Kowalski's skills, and Impeccable from this pack.")
    expect(exampleCaption(game!, PT)).toBe('Feito no Claude Code com UI UX Pro Max e Chrome DevTools MCP, deste pack.')
    expect(exampleCaption(app!, PT)).toBe('Feito no Claude Code com Frontend Design, deste pack.')
    const related = exampleCaption(images!, PT)
    expect(related).toBe('Feito com IA para este exemplo, sem usar este pack.')
    expect(related).not.toContain(packById(images!.pack)!.name)
    expect(exampleCaption(images!, EN)).toBe('Made with AI for this example, without this pack.')
  })
  it('a madeWith item the catalog took out of the pack drops from the caption instead of breaking the page', () => {
    const landing = EXAMPLES[0]!
    expect(exampleCaption({ ...landing, madeWith: ['frontend-design', 'no-such-item'] }, PT)).toBe('Feito no Claude Code com Frontend Design, deste pack.')
    expect(exampleCaption({ ...landing, madeWith: ['no-such-item'] }, EN)).toBe('Made with AI for this example, without this pack.')
  })
  it('no page loads anything from another origin', () => {
    for (const x of EXAMPLES) {
      for (const f of files(join(PUBLIC, 'examples', x.slug)).filter((p) => /\.(html|css|js|mjs)$/.test(p))) {
        // The canonical and the alternates name an address; the browser loads nothing from them (R13).
        const text = readFileSync(f, 'utf8').replace(/<link rel="(?:canonical|alternate)"[^>]*>/g, '')
        const urls = [...text.matchAll(/(?:src|href)\s*=\s*["'](https?:)?\/\/[^"']+/gi), ...text.matchAll(/url\(\s*["']?https?:\/\//gi), ...text.matchAll(/(?:import|from)\s*\(?\s*["']https?:\/\//gi), ...text.matchAll(/fetch\(\s*["']https?:\/\//gi)]
        expect(urls.map((m) => m[0]), f).toEqual([])
      }
    }
  })
})

describe('examples: how each one was made (R12)', () => {
  const filled = (pair: readonly [string, string] | undefined) => !!pair && pair[0].trim() !== '' && pair[1].trim() !== ''
  it('each example has its prompts in order and the skills and tools, with what each did, in both languages', () => {
    for (const x of EXAMPLES) {
      const story = MAKING_OF[x.slug]
      expect(story, x.slug).toBeTruthy()
      expect(story.prompts.length, x.slug).toBeGreaterThanOrEqual(1)
      expect(x.prompts, x.slug).toBe(story.prompts.length)
      expect(x.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)
      for (const p of story.prompts) {
        expect(p.text.trim().length, x.slug).toBeGreaterThan(40)
        expect(filled(p.who), x.slug).toBe(true)
        // A page prompt says in short what it asks; an image prompt has its image, ratio and native size.
        expect(p.image ? !!p.image.file && !!p.image.ratio && !!p.image.size : filled(p.summary), x.slug).toBe(true)
        // Local folders and the people behind them stay out.
        expect(p.text).not.toMatch(/[A-Z]:\\|\\Users\\|AppData|scratchpad/i)
      }
      expect(story.tools.length, x.slug).toBeGreaterThanOrEqual(1)
      for (const t of story.tools) {
        expect(!!t.item !== !!t.name, `${x.slug}: a tool is either a catalog item or a named tool`).toBe(true)
        if (t.item) expect(itemById(t.item), t.item).toBeTruthy()
        expect(filled(t.did), x.slug).toBe(true)
      }
      for (const o of story.outside) expect(filled(o), x.slug).toBe(true)
      // The demo window shows one step per tool, in the same order.
      expect(x.steps.length, x.slug).toBe(story.tools.length)
      for (const s of x.steps) expect(filled(s.did), `${x.slug}: ${s.name}`).toBe(true)
    }
  })
  it('the story agrees with the caption: the pack items it lists are exactly the ones in madeWith', () => {
    for (const x of EXAMPLES) {
      const pack = packById(x.pack)!
      const used = MAKING_OF[x.slug].tools.flatMap((t) => (t.item && pack.mods.includes(t.item) ? [t.item] : []))
      expect([...used].sort(), x.slug).toEqual([...x.madeWith].sort())
    }
  })
  it('the game lists its controls; the image example gives each image prompt with its file', () => {
    expect(MAKING_OF['browser-game'].controls!.length).toBeGreaterThanOrEqual(5)
    const images = MAKING_OF['ai-images'].prompts.filter((p) => p.image)
    expect(images.map((p) => p.image!.file)).toEqual(['vase', 'vase-wide', 'cup', 'valley'])
    for (const p of images) expect(existsSync(join(PUBLIC, 'examples', 'ai-images', 'img', `${p.image!.file}-720.webp`)), p.image!.file).toBe(true)
  })
  it('the pages read it from /examples/making-of.json: names from the catalog, pack items not used, the shared notes', async () => {
    const feed = makingOfFeed()
    const app = feed.examples['app-database']!
    expect(app.tools.map((t) => [t.name[0], t.inPack])).toEqual([
      ['Frontend Design', true],
      ['Chrome DevTools MCP', false],
    ])
    expect(app.notUsed.map((n) => n[0])).toEqual(['Supabase MCP', 'Superpowers', 'Playwright MCP'])
    expect(feed.examples['ai-images']!.related).toBe(true)
    expect(feed.examples['ai-images']!.notUsed).toHaveLength(packById('imagem')!.mods.length)
    expect(feed.examples['3d-landing']!.tools.find((t) => t.name[0] === 'Skills do Emil Kowalski')!.name[1]).toBe("Emil Kowalski's skills")
    for (const x of EXAMPLES) expect(feed.examples[x.slug]!.outside.slice(0, MAKING_OF_COMMON.outside.length)).toEqual([...MAKING_OF_COMMON.outside])
    const res = GET()
    expect(res.headers.get('content-type')).toContain('application/json')
    expect(JSON.parse(await res.text())).toEqual(JSON.parse(JSON.stringify(feed)))
    // The shared shell fetches that address and opens the panel from the same anchor the site links to.
    const shell = readFileSync(join(PUBLIC, 'examples', 'shared', 'example.js'), 'utf8')
    expect(shell).toContain("fetch('/examples/making-of.json'")
    expect(shell).toContain(`var ANCHOR = '${MAKING_OF_ANCHOR}'`)
    expect(exampleHref('browser-game', 'en', MAKING_OF_ANCHOR)).toBe('/examples/browser-game/?lang=en#how-it-was-made')
  })
})

describe('examples: recordings (R11)', () => {
  it('each example has its recording in both languages, at most 900 KB per file', () => {
    for (const x of EXAMPLES) {
      for (const lang of ['pt', 'en']) {
        const clip = exampleClip(x.slug, lang)
        for (const p of [clip.webm, clip.mp4, clip.poster]) {
          const file = join(PUBLIC, p)
          expect(existsSync(file), p).toBe(true)
          expect(statSync(file).size, p).toBeLessThanOrEqual(900 * 1024)
        }
      }
    }
  })
})
