// Every page of the site, in its two addresses (site/language.md R17, R18): one h1, headings that never skip a level, no
// link that leaves /pt, and text colors that read on every background, in light and dark.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ReactElement } from 'react'
import { render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { encodeProfile } from '@specialist-agent/core/codes'
import { AccountPage } from '@/features/account/AccountPage'
import { CommunityHub } from '@/features/community/CommunityHub'
import { CreatorPage } from '@/features/community/CreatorPage'
import { CreatorsIndex } from '@/features/community/CreatorsIndex'
import { CREATOR_PAGES } from '@/features/community/creator-pages'
import { ComparePage } from '@/features/compare/ComparePage'
import { CreateSkillPage } from '@/features/create-skill/CreateSkillPage'
import { EcosystemReportList, EcosystemReportPage } from '@/features/ecosystem/EcosystemReport'
import { Explore } from '@/features/explore/Explore'
import { Help } from '@/features/help/Help'
import { Home } from '@/features/home/Home'
import { HowItWorks } from '@/features/how-it-works/HowItWorks'
import { ItemPage } from '@/features/items/ItemPage'
import { CalculatorPage } from '@/features/marketplace-calculator/CalculatorPage'
import { NewsPage } from '@/features/news/NewsPage'
import { PackPage } from '@/features/packs/PackPage'
import { Packs } from '@/features/packs/Packs'
import { ReceivedPack } from '@/features/packs/ReceivedPack'
import { CURATED_PROFILES } from '@/features/profiles/data'
import { Profiles } from '@/features/profiles/Profiles'
import { Recommended } from '@/features/recommended/Recommended'
import { Seal } from '@/features/seal/Seal'
import { MySetup } from '@/features/setup/MySetup'
import { Support } from '@/features/support/Support'
import { ITEMS } from '@/lib/catalog'
import { setupCode } from '@/lib/codes'
import { SITE_ROUTES } from '@/lib/seo'
import { isSiteRoute } from '@/lib/site-path'
import { REPORT } from './ecosystem-fixture'
import { Providers } from './support'

const SRC = join(__dirname, '..', 'src')
const agent = ITEMS.find((m) => m.i.t === 'agentfile')!

/** [address, page]. An item of each kind of guide, and a code of each kind for the shared page. */
const PAGES: readonly (readonly [string, ReactElement])[] = [
  ['/', <Home />],
  ['/explore', <Explore />],
  ['/news', <NewsPage entries={[]} />],
  ['/setup', <MySetup />],
  ['/how-it-works', <HowItWorks />],
  ['/badge', <Seal />],
  ['/create-skill', <CreateSkillPage />],
  ['/marketplace-calculator', <CalculatorPage />],
  ['/account', <AccountPage />],
  ['/compare?items=superpowers,playwright-mcp', <ComparePage />],
  ['/community', <CommunityHub />],
  ['/creators', <CreatorsIndex people={[{ login: 'someone', avatar: '', roles: ['tip'], packs: [], profiles: [], tips: [] }]} />],
  [`/creators/${CREATOR_PAGES[0]!.slug}`, <CreatorPage slug={CREATOR_PAGES[0]!.slug} />],
  ['/recommended', <Recommended />],
  ['/support', <Support />],
  ['/help', <Help />],
  ['/profiles', <Profiles />],
  ['/packs', <Packs />],
  ['/packs/agencia', <PackPage id="agencia" />],
  ['/items/superpowers', <ItemPage id="superpowers" />],
  ['/items/playwright-mcp', <ItemPage id="playwright-mcp" />],
  [`/items/${agent.id}`, <ItemPage id={agent.id} />],
  ['/report', <EcosystemReportList quarters={[REPORT.quarter]} />],
  [`/report/${REPORT.quarter}`, <EcosystemReportPage report={REPORT} />],
  ['/pack', <ReceivedPack />],
  [`/pack?c=${setupCode(['superpowers', 'playwright-mcp'])}&n=Setup%20da%20Ana`, <ReceivedPack />],
  [`/pack?c=${encodeProfile(CURATED_PROFILES[0]!)}`, <ReceivedPack />],
]

afterEach(() => history.replaceState(null, '', '/'))

it('every indexed page is in the list', () => {
  const listed = PAGES.map(([address]) => address.split('?')[0])
  expect(['/', ...SITE_ROUTES].filter((r) => !listed.includes(r))).toEqual([])
})

describe.each(PAGES)('%s', (address, page) => {
  it.each(['', '/pt'] as const)('under "%s": one h1, no skipped level, and every link in the language of the address', async (prefix) => {
    history.replaceState(null, '', prefix + address)
    const { container } = render(<Providers address={prefix ? 'pt' : undefined}>{page}</Providers>)
    await waitFor(() => expect(container.querySelector('h1')).toBeTruthy())
    const levels = Array.from(container.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((h) => Number(h.tagName[1]))
    expect(levels[0]).toBe(1)
    expect(levels.filter((n) => n === 1)).toHaveLength(1)
    expect(levels.filter((n, i) => i > 0 && n > levels[i - 1]! + 1), levels.join(' ')).toEqual([])
    const inside = Array.from(container.querySelectorAll('a[href]')).map((a) => a.getAttribute('href')!)
    if (prefix) expect(inside.filter((h) => isSiteRoute(h))).toEqual([])
    else expect(inside.filter((h) => /^\/pt(?:$|\/)/.test(h) && !/^\/pt\/(?:terms|privacy|security|transparency)/.test(h))).toEqual([])
  })
})

describe('text contrast', () => {
  const tokens = readFileSync(join(SRC, '..', '..', '..', 'packages', 'brand', 'tokens.css'), 'utf8')
  const dark = tokens.indexOf('@media')
  const themes = { light: tokens.slice(0, dark), dark: tokens.slice(dark) }
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  }
  const contrast = (a: string, b: string) => {
    const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
    return (x! + 0.05) / (y! + 0.05)
  }

  it.each(['light', 'dark'] as const)('%s: the text tones reach 4.5:1 on every background', (theme) => {
    const color = (name: string) => new RegExp(`--${name}:(#[0-9a-f]{6})`).exec(themes[theme])![1]!
    for (const text of ['ink', 'muted', 'copper-2'])
      for (const background of ['bg', 'surface', 'raise', 'panel', 'code', 'copper-soft']) expect(contrast(color(text), color(background)), `${text} on ${background}`).toBeGreaterThanOrEqual(4.5)
  })

  it.each(['light', 'dark'] as const)('%s: the seal text reaches 4.5:1 on its own tint', (theme) => {
    const color = (name: string) => new RegExp(`--${name}:(#[0-9a-f]{6})`).exec(themes[theme])![1]!
    const css = readFileSync(join(SRC, 'features', 'security', 'SecuritySeal.module.css'), 'utf8')
    const text = Number(/[;{]color:color-mix\(in srgb,var\(--k\) (\d+)%,var\(--ink\)\)/.exec(css)![1]) / 100
    const tint = Number(/background:color-mix\(in srgb,var\(--k\) (\d+)%,transparent\)/.exec(css)![1]) / 100
    const mix = (a: string, b: string, part: number) =>
      `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * part + parseInt(b.slice(i, i + 2), 16) * (1 - part)).toString(16).padStart(2, '0')).join('')}`
    for (const state of ['ok', 'slow', 'no'])
      for (const background of ['bg', 'surface', 'raise', 'panel'])
        expect(contrast(mix(color(state), color('ink'), text), mix(color(state), color(background), tint)), `${state} on ${background}`).toBeGreaterThanOrEqual(4.5)
  })

  it('no text uses --faint or --copper, which do not reach it: only icons, marks and the brand', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css') && !f.endsWith('Logo.module.css'))
    const found = files.flatMap((f) =>
      [...readFileSync(join(SRC, f), 'utf8').matchAll(/([^{}]*)\{([^{}]*)\}/g)]
        .filter(([, selector, rule]) => /(?:^|;)\s*color:var\(--(?:faint|copper)\)/.test(rule!) && !/svg\s*$|icon|::before|::after|h1 em|\.brand b/i.test(selector!))
        .map(([, selector]) => `${f}: ${selector!.trim()}`),
    )
    expect(found).toEqual([])
  })
})