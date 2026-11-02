'use client'
// Chips de tema dos packs ("Todos", "Jogos", "Design"…), com a contagem de cada um.
import { PACKS, TEMAS, corTema } from '@/lib/catalogo'
import { mudarEstado, useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Chip, Chips } from '@/components/Chip'

export function useTema(): string {
  const { tema } = useEstado()
  return TEMAS.includes(tema) ? tema : ''
}

export function TemaChips() {
  const T = useT()
  const atual = useTema()
  const escolher = (v: string) => mudarEstado((e) => ({ ...e, tema: v }))
  return (
    <Chips rotulo={T.t('pk.themesAria')}>
      <Chip ativo={atual === ''} aoClicar={() => escolher('')} contagem={PACKS.length}>
        {T.t('pk.all')}
      </Chip>
      {TEMAS.map((id) => (
        <Chip key={id} ativo={atual === id} aoClicar={() => escolher(id)} cor={corTema(id)} contagem={PACKS.filter((p) => p.tema === id).length}>
          {T.temaL(id)}
        </Chip>
      ))}
    </Chips>
  )
}
