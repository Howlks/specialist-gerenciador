// The 3D logo cube (home-page.md R25): it follows "reduce motion" while the page is open, and a lost WebGL context
// brings the still logo back. WebGL itself is faked: jsdom has none.
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LogoCube } from '@/components/LogoCube'

const cube = vi.hoisted(() => ({ handle: { stop: vi.fn(), pause: vi.fn() }, lost: undefined as (() => void) | undefined, starts: 0 }))
vi.mock('@/components/cube-gl', () => ({
  startCube: (_canvas: HTMLCanvasElement, _box: HTMLElement, onLost?: () => void) => {
    cube.starts++
    cube.lost = onLost
    return cube.handle
  },
}))

class FakeObserver {
  constructor(private cb: IntersectionObserverCallback) {}
  observe() {
    this.cb([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver)
  }
  disconnect() {}
  unobserve() {}
  takeRecords() {
    return []
  }
}

describe('LogoCube', () => {
  let reduce = false
  const listeners = new Set<() => void>()
  const original = window.matchMedia
  const setReduce = (v: boolean) => {
    reduce = v
    act(() => listeners.forEach((f) => f()))
  }
  beforeEach(() => {
    reduce = false
    listeners.clear()
    cube.starts = 0
    cube.lost = undefined
    cube.handle.stop.mockReset()
    cube.handle.pause.mockReset()
    vi.stubGlobal('IntersectionObserver', FakeObserver)
    vi.stubGlobal('requestIdleCallback', (f: () => void) => {
      f()
      return 1
    })
    vi.stubGlobal('cancelIdleCallback', () => undefined)
    window.matchMedia = (media: string) =>
      ({
        get matches() {
          return media.includes('reduce') && reduce
        },
        media,
        addEventListener: (_: string, f: () => void) => listeners.add(f),
        removeEventListener: (_: string, f: () => void) => listeners.delete(f),
      }) as unknown as MediaQueryList
  })
  afterEach(() => {
    // Unmount while the fakes are still there (the shared cleanup runs later).
    cleanup()
    vi.unstubAllGlobals()
    window.matchMedia = original
  })

  const live = (el: HTMLElement) => el.hasAttribute('data-live')

  it('stops when "reduce motion" is turned on, turns again when it is off, and shows the still logo when the context is lost', async () => {
    const { container, unmount } = render(<LogoCube />)
    const box = container.firstElementChild as HTMLElement
    await waitFor(() => expect(live(box)).toBe(true))
    setReduce(true)
    expect(cube.handle.pause).toHaveBeenLastCalledWith(true)
    expect(live(box)).toBe(false)
    setReduce(false)
    expect(cube.handle.pause).toHaveBeenLastCalledWith(false)
    expect(live(box)).toBe(true)
    act(() => cube.lost!())
    expect(live(box)).toBe(false)
    setReduce(true)
    setReduce(false)
    expect(live(box)).toBe(false)
    expect(cube.starts).toBe(1)
    unmount()
    expect(cube.handle.stop).toHaveBeenCalled()
  })

  it('with "reduce motion" on it never starts; turned off, it starts', async () => {
    reduce = true
    const { container } = render(<LogoCube />)
    const box = container.firstElementChild as HTMLElement
    await new Promise((r) => setTimeout(r, 20))
    expect(cube.starts).toBe(0)
    expect(live(box)).toBe(false)
    setReduce(false)
    await waitFor(() => expect(live(box)).toBe(true))
    expect(cube.starts).toBe(1)
  })
})
