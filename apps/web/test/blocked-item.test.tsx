// An item curation blocked (security-phase-2 R13): the add and install buttons are disabled with the reason, pack actions
// and the setup scripts leave it out. The item is a real one marked blocked here, in memory: no real item is blocked.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { itemById, packById, type Item } from '@/lib/catalog'
import { changeState, readState } from '@/lib/state'
import { AppLinks } from '@/features/app/AppLinks'
import { ItemCard } from '@/features/catalog/ItemCard'
import { ItemHeader } from '@/features/drawer/ItemDrawer'
import { macLines } from '@/features/installer/mac'
import { winLines } from '@/features/installer/windows'
import { PackCard } from '@/features/packs/PackCard'
import { blockedReason, isBlocked } from '@/features/security/security'
import { forInstall } from '@/features/setup/resolve'
import { EN, PT, Providers } from './support'

const PACK = packById('agencia')!
const target = itemById(PACK.mods[0]!)!
const rest = PACK.mods.slice(1)
let saved: Item['security']

beforeEach(() => {
  saved = target.security
  target.security = { ...(saved || {}), reviewed: { blocked: true, note: 'motivo da curadoria', noteEn: 'curation reason' } }
})
afterEach(() => {
  target.security = saved
  act(() => changeState((e) => ({ ...e, setup: [], have: [], lang: 'pt' })))
})

describe('a blocked item on the site (security-phase-2 R13)', () => {
  it('the rule and the reason, in both languages', () => {
    expect(isBlocked(target)).toBe(true)
    expect(blockedReason(target, PT)).toBe('Bloqueado pela curadoria: motivo da curadoria')
    expect(blockedReason(target, EN)).toBe('Blocked by curation: curation reason')
    target.security = saved
    expect(isBlocked(target)).toBe(false)
    expect(blockedReason(target, PT)).toBe('')
  })

  it('the drawer header: "Adicionar ao setup" disabled, with the reason it points to', () => {
    render(<Providers><ItemHeader item={target} /></Providers>)
    const add = screen.getByRole('button', { name: 'Adicionar ao setup' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    const reason = document.getElementById(add.getAttribute('aria-describedby')!)!
    expect(reason.textContent).toBe('Bloqueado pela curadoria: motivo da curadoria')
    fireEvent.click(add)
    expect(readState().setup).toEqual([])
  })

  it('in English: "Add to setup" disabled with "Blocked by curation" and the English note', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><ItemHeader item={target} /></Providers>)
    const add = screen.getByRole('button', { name: 'Add to setup' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
    expect(document.getElementById(add.getAttribute('aria-describedby')!)!.textContent).toBe('Blocked by curation: curation reason')
  })

  it('one already in the setup can still come out', () => {
    act(() => changeState((e) => ({ ...e, setup: [target.id] })))
    render(<Providers><ItemHeader item={target} /></Providers>)
    const on = screen.getByRole('button', { name: 'No seu setup' }) as HTMLButtonElement
    expect(on.disabled).toBe(false)
    fireEvent.click(on)
    expect(readState().setup).toEqual([])
  })

  it('the card: the add button says it is blocked and is disabled', () => {
    render(<Providers><ItemCard item={target} /></Providers>)
    const button = screen.getByRole('button', { name: `${PT.name(target)}: Bloqueado pela curadoria: motivo da curadoria` }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    expect(button.textContent).toBe('Bloqueado pela curadoria')
  })

  it('the one-click Install is disabled with the reason; Remove still works', () => {
    render(<Providers><AppLinks ids={[target.id]} remove={[target.id]} blocked={blockedReason(target, PT)} /></Providers>)
    const install = screen.getByRole('button', { name: /Instalar com um clique/ }) as HTMLButtonElement
    expect(install.disabled).toBe(true)
    expect(document.getElementById(install.getAttribute('aria-describedby')!)!.textContent).toBe('Bloqueado pela curadoria: motivo da curadoria')
    expect((screen.getByRole('button', { name: /Remover/ }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('the pack: the add skips it and names it', () => {
    render(<Providers><PackCard pack={PACK} /></Providers>)
    const card = document.getElementById(`pack-${PACK.id}`)!
    expect(within(card).getByText(`Bloqueado pela curadoria, fica fora do setup: ${PT.name(target)}.`)).toBeTruthy()
    fireEvent.click(within(card).getByRole('button', { name: /^Adicionar/ }))
    expect(readState().setup).toEqual(rest)
  })

  it('the pack in English', () => {
    act(() => changeState((e) => ({ ...e, lang: 'en' })))
    render(<Providers><PackCard pack={PACK} /></Providers>)
    expect(screen.getByText(`Blocked by curation, left out of the setup: ${EN.name(target)}.`)).toBeTruthy()
  })

  it('a pack whose only missing item is blocked: the add button is disabled', () => {
    act(() => changeState((e) => ({ ...e, have: rest })))
    render(<Providers><PackCard pack={PACK} /></Providers>)
    const add = within(document.getElementById(`pack-${PACK.id}`)!).getByRole('button', { name: 'Adicionar ao setup' }) as HTMLButtonElement
    expect(add.disabled).toBe(true)
  })

  it('the setup scripts leave it out, even saved in the setup, and an item\'s own script skips it', () => {
    const list = [target, ...rest.map((id) => itemById(id)!)]
    expect(forInstall(list, () => false, true).map((m) => m.id)).toEqual(rest)
    const ctx = { T: PT, brand: 'nvidia' as const, date: '02/11/2026' }
    const win = winLines(target, ctx)
    expect(win).toContain(`Write-Host "${PT.name(target)} foi bloqueado pela curadoria. Pulado." -ForegroundColor DarkYellow`)
    expect(win.join('\n')).not.toMatch(/git clone|claude plugin|npx/)
    expect(macLines(target, { ...ctx, T: EN }).join('\n')).toContain(`${EN.name(target)} is blocked by curation. Skipped.`)
  })
})
