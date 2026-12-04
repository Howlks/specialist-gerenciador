'use client'
// Pack theme chips ("Todos", "Jogos", "Design"...), with the count for each.
import { useEffect, useRef } from 'react'
import { PACKS, THEMES, themeColor, type Pack } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Chip, Chips } from '@/components/Chip'

export function useSelectedTheme(): string {
  const { theme } = useAppState()
  return THEMES.includes(theme) ? theme : ''
}

function writeThemeUrl(theme: string) {
  try {
    const u = new URL(location.href)
    if ((u.searchParams.get('theme') || '') === theme) return
    if (theme) u.searchParams.set('theme', theme)
    else u.searchParams.delete('theme')
    history.replaceState(history.state, '', u.pathname + u.search + u.hash)
  } catch {
    // no history: the theme only applies on this screen
  }
}

/** Packs page: the theme also goes to the URL as `theme=<id>` (the copied link opens with it).
 *  On open, a valid `?theme=` wins over the saved theme and becomes the chosen one. */
export function useThemeInUrl(theme: string) {
  const read = useRef(false)
  useEffect(() => {
    if (!read.current) {
      read.current = true
      const fromUrl = new URLSearchParams(location.search).get('theme') || ''
      if (THEMES.includes(fromUrl) && fromUrl !== theme) {
        changeState((e) => ({ ...e, theme: fromUrl }))
        return
      }
    }
    writeThemeUrl(theme)
  }, [theme])
}

/** packs: the ones that pass the filters (the counts follow the search and the filters). */
export function ThemeChips({ packs = PACKS }: { packs?: readonly Pack[] }) {
  const T = useT()
  const current = useSelectedTheme()
  const choose = (v: string) => changeState((e) => ({ ...e, theme: v }))
  return (
    <Chips rotulo={T.t('pk.themesAria')}>
      <Chip ativo={current === ''} aoClicar={() => choose('')} contagem={packs.length}>
        {T.t('pk.all')}
      </Chip>
      {THEMES.map((id) => (
        <Chip key={id} ativo={current === id} aoClicar={() => choose(id)} cor={themeColor(id)} contagem={packs.filter((p) => p.tema === id).length}>
          {T.temaL(id)}
        </Chip>
      ))}
    </Chips>
  )
}
