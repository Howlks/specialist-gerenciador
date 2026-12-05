// UX audit, the styles the window tests cannot read (vitest leaves the CSS empty in jsdom): text contrast in light and dark
// (installed-screen.md R32), the row outline inside the table and the name cut without the marks (R31, R16), the pack foot
// that wraps (packs-screen.md R5) and the Discover empty state across the grid (discover-screen.md R18).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'

const ROOT = join(import.meta.dirname, '../../../..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8').replace(/\r\n/g, '\n')
const ui = (p: string) => read('apps/manager/src/interface/src/' + p)
const brand = read('packages/brand/tokens.css')
const app = ui('styles/app-tokens.css')

/** Body of the first rule with this selector. */
function block(css: string, selector: string) {
  const at = css.indexOf(selector)
  expect(at, selector).toBeGreaterThanOrEqual(0)
  return css.slice(css.indexOf('{', at) + 1, css.indexOf('}', at))
}
const vars = (body: string) => Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;\n]+?)\s*(?:;|\n|$)/g)].map((m) => [m[1]!, m[2]!]))

/** The window's colors in a theme: the brand's, then the window's on top, with var() resolved. */
function theme(dark: boolean) {
  const v: Record<string, string> = {
    ...vars(block(brand, dark ? ':root[data-theme="dark"]' : ':root{')),
    ...vars(block(app, dark ? ':root[data-theme="dark"] {' : ':root {')),
  }
  const get = (k: string): string => {
    const x = v[k]
    expect(x, k).toBeTruthy()
    const ref = /^var\((--[\w-]+)\)$/.exec(x!)
    return ref ? get(ref[1]!) : x!
  }
  return get
}

const lum = (hex: string) =>
  [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    .reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i]!, 0)
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

const BACKS = ['--bg', '--surface', '--raise', '--panel', '--side', '--code', '--copper-soft', '--ok-soft', '--slow-soft', '--no-soft', '--info-soft']
const PAIRS: [string, string[]][] = [
  ['--ink', BACKS],
  ['--muted', BACKS],
  ['--faint', BACKS],
  ['--up-text', ['--copper-soft', '--surface', '--panel']],
  ['--ok-text', ['--ok-soft', '--surface']],
  ['--slow-text', ['--slow-soft', '--surface']],
  ['--no', ['--no-soft', '--surface']],
  ['--info', ['--info-soft']],
]

describe('text contrast (installed-screen.md R32)', () => {
  test('every text color reaches 4.5:1 on its backgrounds, in light and dark', () => {
    for (const dark of [false, true]) {
      const get = theme(dark)
      for (const [text, backs] of PAIRS)
        for (const back of backs) expect(ratio(get(text), get(back)), `${dark ? 'dark' : 'light'} ${text} on ${back}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('the brand alone fails, so the window override is what passes', () => {
    const brandFaint = vars(block(brand, ':root{'))['--faint']!
    expect(ratio(brandFaint, theme(false)('--panel'))).toBeLessThan(4.5)
  })

  test('the dark tones from the system and from the setting are the same', () => {
    expect(vars(block(app, ':root:not([data-theme="light"]) {'))).toEqual(vars(block(app, ':root[data-theme="dark"] {')))
  })

  test('the soft pills and the open tab count use the text tones', () => {
    const badges = ui('components/Badges.module.css')
    expect(badges).toContain('.ok { background: var(--ok-soft); color: var(--ok-text) }')
    expect(badges).toContain('.up { background: var(--copper-soft); color: var(--up-text) }')
    expect(badges).toContain('.stale { background: var(--slow-soft); color: var(--slow-text) }')
    expect(ui('features/installed/Installed.module.css')).toContain('.tabCount { background: var(--copper-soft); color: var(--up-text) }')
  })
})

describe('layout rules', () => {
  test('a focused row shows its outline inside the table, and only the name is cut (installed-screen.md R31, R16)', () => {
    const table = ui('components/Table.module.css')
    expect(table).toMatch(/\.table \{[^}]*overflow: hidden/)
    expect(table).toContain('.row:focus-visible { outline-offset: -2px }')
    expect(table).toMatch(/\.marked > \.nmText \{[^}]*text-overflow: ellipsis/)
    expect(table).toMatch(/\.marked > \* \{ flex: none \}/)
  })

  test('the pack foot wraps and the Discover empty state spans the grid (packs-screen.md R5, discover-screen.md R18)', () => {
    expect(ui('features/packs/Packs.module.css')).toMatch(/\.foot \{[^}]*flex-wrap: wrap/)
    expect(ui('features/discover/Discover.module.css')).toContain('.grid > .none { grid-column: 1 / -1 }')
  })
})
