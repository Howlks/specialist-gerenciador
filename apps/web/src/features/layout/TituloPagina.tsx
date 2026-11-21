'use client'
// Título da aba no idioma da pessoa. O HTML gerado sai em português (metadata de cada página); no navegador,
// o título segue o idioma escolhido, inclusive com ?lang=en e depois de cada troca de página.
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { useConfig } from '@/lib/config-contexto'
import { useT } from '@/lib/i18n/IdiomaProvider'
import type { Chave } from '@/lib/i18n/textos'
import type { Tradutor } from '@/lib/i18n/traduzir'

const TITULOS: Record<string, Chave> = {
  '/explorar': 'nav.explorar',
  '/packs': 'nav.packs',
  '/setup': 'nav.setup',
  '/como-funciona': 'nav.como',
  '/selo': 'tit.selo',
  '/apoie': 'tit.apoie',
}

/** "Explore · Specialist Agent"; o início e as rotas sem título próprio ficam só com a marca. */
export function tituloDa(rota: string, T: Tradutor, marca: string): string {
  const chave = TITULOS[rota.replace(/\/+$/, '') || '/']
  return chave ? `${T.t(chave)} · ${marca}` : marca
}

export function TituloPagina() {
  const T = useT()
  const rota = usePathname() || '/'
  const { marca } = useConfig()
  useEffect(() => {
    const titulo = tituloDa(rota, T, marca.nome)
    const aplicar = () => {
      if (document.title !== titulo) document.title = titulo
    }
    aplicar()
    // O Next troca o <title> depois da navegação: volta para o título no idioma certo.
    const obs = new MutationObserver(aplicar)
    obs.observe(document.head, { subtree: true, childList: true, characterData: true })
    return () => obs.disconnect()
  }, [rota, T, marca.nome])
  return null
}
