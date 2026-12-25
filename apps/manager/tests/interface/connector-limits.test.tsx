/** @vitest-environment jsdom */
// The limits of a connector in the install window (manager/install-plan-and-advanced-use.md R24), on the demo.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Lang } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

async function setup(platform: string, lang: Lang = 'en', id = 'comfyui-mcp') {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue(platform)
  const demo = createDemoApi()
  const store = createStore({ ...initialState(await demo.boot()), lang, view: 'discover' })
  const sent: unknown[][] = []
  const api = { ...demo, install: async (...args: Parameters<SaApi['install']>) => (sent.push(args), demo.install(...args)) } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App initialRequest={{ ids: [id], from: 'app' } as never} />
    </AppProvider>,
  )
  return { sent, box: await screen.findByRole('dialog', { name: /^(Install|Instalar) 1/ }) }
}
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('the limits of a connector (R24)', () => {
  test('on Linux: off by default, each list typed, a bad entry named, and the install carries the lists', async () => {
    const { sent, box } = await setup('Linux x86_64')
    const on = within(box).getByRole('checkbox', { name: 'Install with limits' }) as HTMLInputElement
    expect(on.checked).toBe(false)
    expect(within(box).queryByRole('textbox')).toBeNull()
    fireEvent.click(on)
    const go = () => within(box).getByRole('button', { name: /^Install 1/ }) as HTMLButtonElement
    // The plan on screen is still the one with no limits.
    expect(go().disabled).toBe(true)
    fireEvent.change(within(box).getByRole('textbox', { name: 'Network addresses' }), { target: { value: 'https://x.com' } })
    expect(await within(box).findByText(/https:\/\/x\.com: write host or host:port/)).toBeTruthy()
    expect(go().disabled).toBe(true)
    fireEvent.change(within(box).getByRole('textbox', { name: 'Network addresses' }), { target: { value: 'api.github.com, x.com:443' } })
    fireEvent.change(within(box).getByRole('textbox', { name: 'Folders' }), { target: { value: '~/projects' } })
    await waitFor(() => expect(go().disabled).toBe(false), { timeout: 3000 })
    expect(within(box).getByRole('region', { name: 'Plan commands' }).textContent).toContain('sandbox --network api.github.com,x.com:443 --folder ~/projects --env COMFYUI_MCP_PANEL_AUTOINSTALL,COMFYUI_MCP_AUTOUPDATE -- npx')
    expect(within(box).getByText(/with limits/, { selector: 'small' })).toBeTruthy()
    fireEvent.click(go())
    await waitFor(() => expect(sent).toHaveLength(1))
    expect(sent[0]!.slice(4)).toEqual(['claude', { network: ['api.github.com', 'x.com:443'], folders: ['~/projects'], env: [] }])
  })

  test('on Windows and Mac it says in plain words that there are none, and the install goes on without them', async () => {
    for (const [platform, text] of [['Win32', /o Windows não tem uma ferramenta/], ['MacIntel', /foi descontinuada pela Apple/]] as const) {
      const { box } = await setup(platform, 'pt')
      expect(within(box).getByText(text)).toBeTruthy()
      expect(within(box).queryByRole('checkbox', { name: 'Instalar com limites' })).toBeNull()
      expect((within(box).getByRole('button', { name: /^Instalar 1/ }) as HTMLButtonElement).disabled).toBe(false)
      cleanup()
    }
  })
})
