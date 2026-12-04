// The state saved in this browser, shared by the open tabs of the site.
import { describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { ITEMS } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { STATE_KEY } from '@/lib/storage'

const [a, b] = ITEMS.map((i) => i.id)

describe('state shared between tabs', () => {
  it('reads again what another tab wrote and keeps its unknown fields on the next write', () => {
    const { result } = renderHook(() => useAppState())
    act(() => changeState((e) => ({ ...e, setup: [a] })))
    expect(result.current.setup).toEqual([a])

    // Another tab writes a different setup and a field from a newer version
    localStorage.setItem(STATE_KEY, JSON.stringify({ setup: [b], novo: 7 }))
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: STATE_KEY }))
    })
    expect(result.current.setup).toEqual([b])

    act(() => changeState((e) => ({ ...e, disclaimerAccepted: true })))
    const saved = JSON.parse(localStorage.getItem(STATE_KEY) || '{}')
    expect(saved).toMatchObject({ setup: [b], disclaimerAccepted: true, novo: 7 })
  })

  it('ignores a write to another key', () => {
    const { result } = renderHook(() => useAppState())
    act(() => changeState((e) => ({ ...e, setup: [a] })))
    localStorage.setItem(STATE_KEY, JSON.stringify({ setup: [b] }))
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'sa-account' }))
    })
    expect(result.current.setup).toEqual([a])
  })
})
