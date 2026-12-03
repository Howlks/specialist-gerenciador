/** @vitest-environment jsdom */
// Google account (#139): the window tells the agent when it gets focus back, so it syncs with the Drive.
import { describe, expect, test, vi } from 'vitest'
import { connectEvents } from '../../src/interface/src/state/events'

describe('account: window focus (#139)', () => {
  test('the window back in focus calls accountFocus; after disconnecting the events, it no longer calls (R5)', () => {
    const accountFocus = vi.fn(async () => null)
    const api = { on: () => () => undefined, accountFocus }
    const off = connectEvents({ get: () => ({}), set: () => undefined } as never, api as never, {} as never)
    window.dispatchEvent(new Event('focus'))
    expect(accountFocus).toHaveBeenCalledTimes(1)
    off()
    window.dispatchEvent(new Event('focus'))
    expect(accountFocus).toHaveBeenCalledTimes(1)
  })
})
