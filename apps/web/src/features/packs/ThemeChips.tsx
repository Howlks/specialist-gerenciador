'use client'
// Pack theme chips ("Todos", "Jogos", "Design"...), with the count for each.
import { PACKS, THEMES, themeColor, type Pack } from '@/lib/catalog'
import { changeState, useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Chip, Chips } from '@/components/Chip'

export function useSelectedTheme(): string {
  const { tema } = useAppState()
  return THEMES.includes(tema) ? tema : ''
}

/** packs: the ones that pass the filters (the counts follow the search and the filters). */
export function ThemeChips({ packs = PACKS }: { packs?: readonly Pack[] }) {
  const T = useT()
  const current = useSelectedTheme()
  const choose = (v: string) => changeState((e) => ({ ...e, tema: v }))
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
