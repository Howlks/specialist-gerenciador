// The share image of an item page (docs/specs/site/share.md R6 to R8).
import { describe, expect, it } from 'vitest'
import { ITEMS, itemById } from '@/lib/catalog'
import { buildPublicConfig } from '@/lib/config'
import { PAGE_IMAGES, itemImage, itemMetadata, routeMetadata } from '@/lib/seo'
import { GET as PAGE, generateStaticParams as pageParams } from '@/app/og/pages/[file]/route'
import { clip, itemImageText } from '@/features/share/item-image'
import { GET, generateStaticParams } from '@/app/og/items/[file]/route'

const page = (file: string) => PAGE(new Request(`https://example.org/og/pages/${file}`), { params: Promise.resolve({ file }) })
describe('the pages people pass on (site/share.md R10)', () => {
  it('one image per page, which its metadata points to; another name gives 404', async () => {
    expect(pageParams()).toEqual(PAGE_IMAGES.map((p) => ({ file: `${p}.png` })))
    const brand = buildPublicConfig({}).brand
    for (const p of PAGE_IMAGES) expect(routeMetadata(brand, `/${p}`).openGraph?.images).toEqual([`/og/pages/${p}.png`])
    expect(routeMetadata(brand, '/explore').openGraph?.images).toEqual(['/og.png'])
    expect((await page('nao-existe.png')).status).toBe(404)
  })
  it('is a 1200 by 630 PNG', async () => {
    const png = Buffer.from(await (await page('pack.png')).arrayBuffer())
    expect(png.subarray(1, 4).toString()).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630])
  })
})

const at = (file: string) => GET(new Request(`https://example.org/og/items/${file}`), { params: Promise.resolve({ file }) })

describe('the item share image (R6 to R8)', () => {
  it('one file per catalog item, /og/items/<id>.png, and the item page points its share image to it', () => {
    expect(generateStaticParams()).toEqual(ITEMS.map((m) => ({ file: `${m.id}.png` })))
    const item = itemById('superpowers')!
    expect(itemImage(item.id)).toBe('/og/items/superpowers.png')
    expect(itemMetadata(buildPublicConfig({}).brand, item).openGraph?.images).toEqual(['/og/items/superpowers.png'])
  })

  it('the text: the kind, the name, what it does cut at 120 characters on a word, and the repository', () => {
    const item = itemById('superpowers')!
    const x = itemImageText({ ...item, what: 'palavra '.repeat(30) })
    expect(x.kind).toBe('Plugin')
    expect(x.name).toBe('Superpowers')
    expect(x.nameSize).toBe(84)
    expect(x.what.length).toBeLessThanOrEqual(120)
    expect(x.what.endsWith('palavra…')).toBe(true)
    expect(x.repo).toBe(item.repo)
    expect(itemImageText({ ...item, name: 'Um nome bem mais comprido' }).nameSize).toBe(64)
    expect(itemImageText({ ...item, name: 'mitmproxy2swagger' }).nameSize).toBe(54)
    expect(itemImageText({ ...item, name: 'Ollama' }).nameSize).toBe(96)
    expect(clip('  curto  ', 10)).toBe('curto')
    expect(clip('abc, def. ghi', 10)).toBe('abc, def…')
  })

  // The drawing itself needs Node's own Uint8Array, which jsdom replaces: test/export.test.ts checks the PNG files of the
  // build, and the build stops without them (scripts/post-build.mjs).
  it('an id outside the catalog gives 404', async () => {
    expect((await at('nao-existe.png')).status).toBe(404)
  })
})
