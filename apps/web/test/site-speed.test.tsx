// What only the browser knows does not push the page (site/site-speed.md R3).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AccountPage } from '@/features/account/AccountPage'
import { AppCard } from '@/features/app/AppCard'
import { ComparePage } from '@/features/compare/ComparePage'
import { phoneScript } from '@/features/layout/phone-script'
import { ReceivedPack } from '@/features/packs/ReceivedPack'
import { detectOS } from '@/features/my-pc/gpu'
import { buildPublicConfig } from '@/lib/config'
import { PT, Providers } from './support'

const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36'
const COMPUTER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
// AppCard only shows once the manager is published.
const config = buildPublicConfig({ app: { version: '3.2.0', agent: { url: 'https://github.com/HerbertJulio/specialist-agent/releases/download/v3.2.0/specialist-agent-3.2.0.tgz', sha256: 'a'.repeat(64) } } })
const box = (html: string) => Object.assign(document.createElement('div'), { innerHTML: html })

describe('phone and computer versions (R3)', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    document.documentElement.classList.remove('phone')
  })

  it('the script before the first paint marks a phone as the site knows it', () => {
    for (const ua of [PHONE, COMPUTER]) {
      document.documentElement.classList.remove('phone')
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)
      new Function(phoneScript())()
      expect(document.documentElement.classList.contains('phone')).toBe(detectOS(ua) === 'mobile')
    }
  })

  it('the generated HTML has both versions of the manager card; in the browser only one is left', () => {
    const note = PT.t('app.mobile')
    const html = box(renderToString(<Providers config={config}><AppCard ids={[]} /></Providers>))
    expect(html.querySelector('[class*="notPhone"]')).toBeTruthy()
    expect(html.querySelector('[class*="phoneOnly"]')).toBeTruthy()
    for (const [ua, phone] of [[PHONE, true], [COMPUTER, false]] as const) {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)
      const { unmount } = render(<Providers config={config}><AppCard ids={[]} /></Providers>)
      expect(!!screen.queryByText(note)).toBe(phone)
      expect(!!screen.queryByText(PT.t('app.cardH'))).toBe(!phone)
      unmount()
    }
  })
})

describe('a page the browser fills (R3)', () => {
  it.each([['/account', <AccountPage key="a" />], ['/compare', <ComparePage key="c" />], ['/pack', <ReceivedPack key="p" />]])('%s: marked in the generated HTML, and no more once it is filled', (_route, page) => {
    expect(box(renderToString(<Providers>{page}</Providers>)).querySelector('[data-filling]')).toBeTruthy()
    render(<Providers>{page}</Providers>)
    expect(document.querySelector('[data-filling]')).toBeNull()
  })

  it('the footer waits for it only with JavaScript', () => {
    const css = readFileSync(join(__dirname, '..', 'src', 'features', 'layout', 'Footer.module.css'), 'utf8')
    expect(css).toContain(':global(html.js body:has([data-filling])) .footer{visibility:hidden}')
  })
})
