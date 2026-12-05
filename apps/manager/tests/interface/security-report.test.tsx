/** @vitest-environment jsdom */
// "Relatório de segurança" on the Installed screen (security-report.md R9, R11): the button opens the view with every
// section of the report, "Salvar" asks the agent, and no text says "seguro" or "safe" outside the fixed warning.
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import type { SaApi } from '../../src/shared/api'
import type { Lang } from '../../src/shared/types'
import { App } from '../../src/interface/src/App'
import { createDemoApi } from '../../src/interface/src/api/demo'
import { demoSecurityReport } from '../../src/interface/src/api/demo/security-report'
import { en, pt } from '../../src/interface/src/i18n'
import { AppProvider } from '../../src/interface/src/state/context'
import { createStore, initialState } from '../../src/interface/src/state/store'

const report = () => ({
  ...demoSecurityReport({ version: '3.6.0', catalogDate: '2026-12-04', today: '2026-12-05' }),
  atRisk: [{ ai: 'claude' as const, kind: 'skill' as const, name: 'sql-helper', scope: 'user' as const, catalogId: 'sql-helper', seal: 'risco' as const, checkedAt: '2026-12-02', findings: { risco: 1 } }],
  bypass: [{ source: 'user' as const, file: '~/.claude/settings.json' }],
})

async function setup(lang: Lang = 'pt', over: Partial<SaApi> = {}) {
  const demo = createDemoApi()
  const store = createStore({ ...initialState(await demo.boot()), lang })
  const saved: number[] = []
  const api = { ...demo, securityReport: async () => report(), saveSecurityReport: async () => (saved.push(1), { ok: true as const, path: '~/Documentos/specialist-agent-security-report-2026-12-05.md' }), ...over } as SaApi
  render(
    <AppProvider store={store} api={api}>
      <App />
    </AppProvider>,
  )
  return { saved }
}

afterEach(() => cleanup())

describe('security report view', () => {
  test('the button opens the view with every section; Salvar asks the agent (pt)', async () => {
    const { saved } = await setup('pt')
    fireEvent.click(await screen.findByRole('button', { name: /Relatório de segurança/ }))
    const dialog = await screen.findByRole('dialog', { name: /Relatório de segurança/ })
    await within(dialog).findByText('Data: 2026-12-05 · Versão: 3.6.0 · Catálogo: 2026-12-04')
    for (const title of ['Em risco (1)', 'Sinais na configuração (2)', 'Do catálogo (3)', 'Fora do catálogo (2)', 'Ganchos do Claude Code (2)', 'Regras de permissão do Claude Code (3)', 'bypassPermissions como modo padrão (1)', 'Regras de permissão amplas (1)'])
      expect(within(dialog).getByRole('heading', { name: title })).toBeTruthy()
    expect(within(dialog).getAllByText('não lido')).toHaveLength(2)
    expect(within(dialog).getByText(/“Analisado” não quer dizer “seguro”/)).toBeTruthy()
    expect(within(dialog).getAllByText('~/.claude/settings.json').length).toBeGreaterThan(0)
    expect(within(dialog).getAllByText('ampla').length).toBe(2)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(saved).toEqual([1]))
    await screen.findByText(/Relatório salvo em ~\/Documentos/)
  })

  test('Salvar stays off while a save runs: a second click asks the agent nothing', async () => {
    let finish: (v: { ok: true; path: string }) => void = () => {}
    const calls: number[] = []
    await setup('pt', { saveSecurityReport: () => (calls.push(1), new Promise((resolve) => (finish = resolve))) })
    fireEvent.click(await screen.findByRole('button', { name: /Relatório de segurança/ }))
    const dialog = await screen.findByRole('dialog', { name: /Relatório de segurança/ })
    await within(dialog).findByText('Data: 2026-12-05 · Versão: 3.6.0 · Catálogo: 2026-12-04')
    const save = within(dialog).getByRole('button', { name: 'Salvar' }) as HTMLButtonElement
    fireEvent.click(save)
    await waitFor(() => expect(save.disabled).toBe(true))
    expect(save.getAttribute('aria-busy')).toBe('true')
    fireEvent.click(save)
    expect(calls).toEqual([1])
    finish({ ok: true, path: '~/r.md' })
    await waitFor(() => expect(save.disabled).toBe(false))
    expect(calls).toEqual([1])
  })

  test('in English, and a report that fails to build says so', async () => {
    await setup('en', { securityReport: async () => Promise.reject(new Error('x')) })
    fireEvent.click(await screen.findByRole('button', { name: /Security report/ }))
    const dialog = await screen.findByRole('dialog', { name: /Security report/ })
    await within(dialog).findByText(/Could not build the report/)
    expect((within(dialog).getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(true)
  })

  test('no report text says seguro, safe or secure outside the fixed warning, in both languages (R11)', () => {
    for (const d of [pt, en] as Record<string, unknown>[]) {
      const keys = Object.keys(d).filter((k) => k.startsWith('rep.'))
      expect(keys.length).toBeGreaterThan(40)
      for (const k of keys) {
        if (k === 'rep.warnAnalyzed') continue
        const v = d[k]
        const text = typeof v === 'function' ? String(v('a', 'b', 'c')) : String(v)
        expect(text, k).not.toMatch(/\bsegur[oa]s?\b|\bsafe\b|\bsecure\b/i)
      }
    }
  })
})
