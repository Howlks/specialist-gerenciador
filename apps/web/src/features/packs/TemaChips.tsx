'use client'
// Pack theme chips ("Todos", "Jogos", "Design"...), with the count for each.
import { PACKS, TEMAS, corTema, type Pack } from '@/lib/catalogo'
import { mudarEstado, useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Chip, Chips } from '@/components/Chip'

export function useTema(): string {
  const { tema } = useEstado()
  return TEMAS.includes(tema) ? tema : ''
}

/** packs: the ones that pass the filters (the counts follow the search and the filters). */
export function TemaChips({ packs = PACKS }: { packs?: readonly Pack[] }) {
  const T = useT()
  const atual = useTema()
  const escolher = (v: string) => mudarEstado((e) => ({ ...e, tema: v }))
  return (
    <Chips rotulo={T.t('pk.themesAria')}>
      <Chip ativo={atual === ''} aoClicar={() => escolher('')} contagem={packs.length}>
        {T.t('pk.all')}
      </Chip>
      {TEMAS.map((id) => (
        <Chip key={id} ativo={atual === id} aoClicar={() => escolher(id)} cor={corTema(id)} contagem={packs.filter((p) => p.tema === id).length}>
          {T.temaL(id)}
        </Chip>
      ))}
    </Chips>
  )
}
