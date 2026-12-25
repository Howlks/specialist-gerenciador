// The page the server wrote survives hydration (site/site-speed.md R1): a wrapper that changes type after the mount
// makes React build the whole page again, and the largest paint then waits for all the JavaScript.
import { act } from '@testing-library/react'
import { hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Frame } from '@/features/layout/Frame'
import { buildPublicConfig } from '@/lib/config'

let root: Root | null = null
afterEach(() => {
  act(() => root?.unmount())
  root = null
  document.body.innerHTML = ''
})

describe('hydration (site/site-speed.md R1)', () => {
  it.each([
    ['with the Google account on', 'teste.apps.googleusercontent.com'],
    ['without it', ''],
  ])('keeps every element of the generated HTML, %s', async (_name, googleClientIdWeb) => {
    const config = buildPublicConfig({ account: { googleClientIdWeb } })
    const page = <Frame config={config} initialNow={Date.now()}><p id="text">Text of the page</p></Frame>
    const box = document.body.appendChild(document.createElement('div'))
    box.innerHTML = renderToString(page)
    const before = [...box.querySelectorAll('header, main, footer, #text')]
    expect(before.length).toBeGreaterThanOrEqual(4)
    const onRecoverableError = vi.fn()
    await act(async () => {
      root = hydrateRoot(box, page, { onRecoverableError })
    })
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(before.filter((e) => !e.isConnected).map((e) => e.tagName)).toEqual([])
  })
})
