// The files the item share image needs at build time (site/share.md R8): the brand fonts in WOFF (next/og does not read
// WOFF2) and the logo. Read once from packages/brand; the build and the tests run from apps/web.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const BRAND = join(process.cwd(), '..', '..', 'packages', 'brand')

type Font = { name: string; data: Buffer; weight: 500 | 700; style: 'normal' }

let files: Promise<{ fonts: Font[]; logo: string }> | undefined

/** The three fonts of the image and the logo SVG. */
export function itemImageFiles() {
  files ??= (async () => {
    const font = async (name: string, file: string, weight: 500 | 700): Promise<Font> => ({ name, data: await readFile(join(BRAND, 'og-fonts', file)), weight, style: 'normal' })
    const fonts = await Promise.all([
      font('Unbounded', 'unbounded-latin-700-normal.woff', 700),
      font('Figtree', 'figtree-latin-500-normal.woff', 500),
      font('JetBrains Mono', 'jetbrains-mono-latin-500-normal.woff', 500),
    ])
    return { fonts, logo: await readFile(join(BRAND, 'logos', 'logo.svg'), 'utf8') }
  })()
  return files
}
