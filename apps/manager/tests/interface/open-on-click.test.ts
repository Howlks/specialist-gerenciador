/** @vitest-environment jsdom */
// The tab and the copy started on the click itself, before the build (on-the-web.md R10).
import { afterEach, expect, test, vi } from 'vitest'
import { openOnClick } from '../../src/interface/src/api/http'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function fakeTab() {
  return { opener: {} as unknown, closed: false, location: { href: 'about:blank' }, close: vi.fn() }
}

test('the empty tab opens on the click and gets the page later, without the link to this window; null closes it', () => {
  const tab = fakeTab()
  const open = vi.spyOn(window, 'open').mockReturnValue(tab as never)
  const h = openOnClick()
  expect(open).toHaveBeenCalledWith('', '_blank')
  h.load('https://claude.ai/customize/skills')
  expect(tab.location.href).toBe('https://claude.ai/customize/skills')
  expect(tab.opener).toBeNull()
  const other = fakeTab()
  open.mockReturnValue(other as never)
  openOnClick().load(null)
  expect(other.close).toHaveBeenCalled()
  // Only a web address goes into the tab.
  const third = fakeTab()
  open.mockReturnValue(third as never)
  openOnClick().load('javascript:alert(1)')
  expect(third.close).toHaveBeenCalled()
  expect(third.location.href).toBe('about:blank')
})

test('a tab the browser blocked: the page opens the usual way', () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  openOnClick().load('https://claude.ai/customize/skills')
  expect(open).toHaveBeenLastCalledWith('https://claude.ai/customize/skills', '_blank', 'noopener,noreferrer')
})

test('with ClipboardItem, the write starts on the click and takes the text when it arrives', async () => {
  vi.spyOn(window, 'open').mockReturnValue(fakeTab() as never)
  let item: { 'text/plain': Promise<Blob> } | null = null
  class FakeItem {
    constructor(data: { 'text/plain': Promise<Blob> }) {
      item = data
    }
  }
  const write = vi.fn(async (items: FakeItem[]) => {
    expect(items).toHaveLength(1)
    const blob = await item!['text/plain']
    return void (await blob.text())
  })
  const writeText = vi.fn(async () => undefined)
  vi.stubGlobal('ClipboardItem', FakeItem)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { write, writeText } })
  const h = openOnClick()
  // Started during the click, before the text exists.
  expect(write).toHaveBeenCalledTimes(1)
  expect(await h.copy('C:\\Users\\voce\\SpecialistAgent\\Para a web\\x.zip')).toBe(true)
  expect(await (await item!['text/plain']).text()).toBe('C:\\Users\\voce\\SpecialistAgent\\Para a web\\x.zip')
  expect(writeText).not.toHaveBeenCalled()
  // Giving up writes nothing and is not an error.
  const g = openOnClick()
  expect(await g.copy(null)).toBe(false)
})

test('without ClipboardItem, the copy happens when the text arrives', async () => {
  vi.spyOn(window, 'open').mockReturnValue(fakeTab() as never)
  const writeText = vi.fn(async () => undefined)
  vi.stubGlobal('ClipboardItem', undefined)
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
  const h = openOnClick()
  expect(writeText).not.toHaveBeenCalled()
  expect(await h.copy('/home/voce/x.zip')).toBe(true)
  expect(writeText).toHaveBeenCalledWith('/home/voce/x.zip')
})
