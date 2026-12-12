// UX audit, the styles the window tests cannot read (vitest leaves the CSS empty in jsdom): text contrast in light and dark
// (installed-screen.md R34), the row outline inside the table and the name cut without the marks (R33, R16), the pack foot
// that wraps (packs-screen.md R5) and the Discover empty state across the grid (discover-screen.md R18).
import { readdirSync, readFileSync } from 'node:fs'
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
  ['--copper-text', BACKS.filter((b) => !b.endsWith('-soft') || b === '--copper-soft')],
]

/** The pairs as they show on screen, after the CSS rules that use them (no fade is left in between, see the opacity test). */
const ON_SCREEN: [string, string, string][] = [
  ['chip count, not pressed (Chip.module.css .n inherits the chip color)', '--muted', '--surface'],
  ['chip label and count, pressed', '--bg', '--ink'],
  ['disabled item name (Table.module.css .off .nm b)', '--muted', '--surface'],
  ['disabled item source line (Table.module.css .nm small)', '--faint', '--surface'],
  ['"desativado" mark (Badges.module.css .tag, .tagOff)', '--muted', '--surface'],
  ['link on the page (global.css a)', '--copper-text', '--bg'],
  ['suggestion eyebrow (Installed.module.css .why)', '--copper-text', '--surface'],
  ['"Prévia e vídeos" on a pack card (Media.module.css .more summary)', '--copper-text', '--surface'],
  ['check strip label (Blocks.module.css .strip)', '--copper-text', '--copper-soft'],
  ['selected tab count (Tabs.module.css .count)', '--copper-text', '--copper-soft'],
]

describe('text contrast (installed-screen.md R34)', () => {
  test('every text color reaches 4.5:1 on its backgrounds, in light and dark', () => {
    for (const dark of [false, true]) {
      const get = theme(dark)
      for (const [text, backs] of PAIRS)
        for (const back of backs) expect(ratio(get(text), get(back)), `${dark ? 'dark' : 'light'} ${text} on ${back}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('the pairs as they show on screen reach 4.5:1, in light and dark', () => {
    for (const dark of [false, true]) {
      const get = theme(dark)
      for (const [what, text, back] of ON_SCREEN) expect(ratio(get(text), get(back)), `${dark ? 'dark' : 'light'} ${what}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  test('the rules behind those pairs use the tones above, with no fade', () => {
    expect(ui('components/Chip.module.css')).toMatch(/\.n \{ font-size: 11px; font-weight: 700 \}/)
    expect(ui('components/Table.module.css')).toContain('.off .nm b { color: var(--muted) }')
    expect(ui('styles/global.css')).toContain('a { color: var(--copper-text) }')
    expect(ui('features/installed/Installed.module.css')).toMatch(/\.why \{[^}]*color: var\(--copper-text\)/)
    expect(ui('features/media/Media.module.css')).toMatch(/\.more summary \{[^}]*color: var\(--copper-text\)/)
    expect(ui('components/Blocks.module.css')).toContain('.strip > span:first-child { color: var(--copper-text) }')
  })

  test('no text in the window is faded with opacity: only disabled or busy controls, and entrance or pulse animations', () => {
    const dir = join(ROOT, 'apps/manager/src/interface/src')
    const files = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.css'))
    expect(files.length).toBeGreaterThan(10)
    const faded: string[] = []
    for (const f of files) {
      // Keyframes animate an element in or pulse a loading sign: they are not a resting color.
      const css = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
      for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const m = /(?:^|;|\s)opacity\s*:\s*([\d.]+)/.exec(body!)
        if (!m || Number(m[1]) === 0 || Number(m[1]) >= 1) continue
        if (/:disabled|aria-busy/.test(sel!)) continue
        faded.push(`${f}: ${sel!.trim()} { opacity: ${m[1]} }`)
      }
    }
    expect(faded).toEqual([])
  })

  test('copper text uses --copper-text: --copper alone is under 4.5:1 on --bg, --panel and --copper-soft in light', () => {
    const get = theme(false)
    expect(ratio(get('--copper'), get('--bg'))).toBeLessThan(4.5)
    const dir = join(ROOT, 'apps/manager/src/interface/src')
    const files = (readdirSync(dir, { recursive: true }) as string[]).filter((f) => f.endsWith('.css'))
    const copperText: string[] = []
    for (const f of files) {
      const css = readFileSync(join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
      for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
        // An icon (svg) only needs 3:1; the logo word is the brand mark.
        if (/(?:^|;|\s)color\s*:\s*var\(--copper\)/.test(body!) && !/svg|\.brand/.test(sel!)) copperText.push(`${f}: ${sel!.trim()}`)
    }
    expect(copperText).toEqual([])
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
  test('a focused row shows its outline inside the table, and only the name is cut (installed-screen.md R33, R16)', () => {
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

describe('usability review 2: the narrow window and the queue arrow', () => {
  /** The rules inside the narrow window's media block. */
  const narrow = (css: string) => css.slice(css.indexOf('@media (max-width: 760px)'))

  test('an idle row in Usage keeps the name wide in a narrow window (usage.md R28)', () => {
    const table = narrow(ui('components/Table.module.css'))
    expect(table).toContain('.row.idle { grid-template-columns: 46px minmax(0, 1fr) auto }')
    // The kind and the last use are the columns the narrow window hides.
    expect(table).toContain('.row > div:nth-child(3), .row > div:nth-child(4), .row > div:nth-child(6) { display: none }')
  })

  test('a section title keeps its line and the subtitle goes below it in a narrow window (app-window-pwa-no-agent.md R27)', () => {
    const blocks = narrow(ui('components/Blocks.module.css'))
    expect(blocks).toContain('.sectionH { flex-wrap: wrap; row-gap: 4px }')
    expect(blocks).toContain('.sectionH h2 { flex: none; max-width: 100% }')
  })

  test('a settings row keeps its text readable and sends the controls below it in a narrow window (settings.md R22)', () => {
    const settings = narrow(ui('features/settings/Settings.module.css'))
    expect(settings).toContain('.row { flex-wrap: wrap }')
    expect(settings).toContain('.text { flex: 1 1 240px }')
  })

  test('the queue arrow is a plain button that turns up when the job is open (job-queue.md R31)', () => {
    const css = ui('features/activity/Activity.module.css')
    expect(css).toMatch(/\.toggle \{[^}]*border: 0; background: transparent/)
    expect(css).toContain('.toggle[aria-expanded="true"] svg { transform: rotate(180deg) }')
  })

  test('a memory the agent would refuse shows its reason in the no tone, and the field is marked (my-pc.md R17)', () => {
    expect(ui('features/pc/Pc.module.css')).toContain('.err { display: block; color: var(--no); font-weight: 600 }')
    expect(ui('components/Field.module.css')).toContain('.num[aria-invalid="true"] { border-color: var(--no) }')
  })
})