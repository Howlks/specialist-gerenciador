'use client'
// Tab title in the user's language. The generated HTML comes out in Portuguese (metadata of each page); in the browser,
// the title follows the chosen language, including with ?lang=en and after each page change.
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

/** "Explore · Specialist Agent"; the home page and the routes without their own title keep only the brand. */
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
    // Next replaces the <title> after navigation: goes back to the title in the right language.
    const obs = new MutationObserver(aplicar)
    obs.observe(document.head, { subtree: true, childList: true, characterData: true })
    return () => obs.disconnect()
  }, [rota, T, marca.nome])
  return null
}
