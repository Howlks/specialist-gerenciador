'use client'
// On opening any page: detects the PC on the first visit, takes the old links (/#explorar) to the
// new pages and loads the setup from a shared link (?setup=SA-...).
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { existeItem, packPorId } from '@/lib/catalogo'
import { idsDoCodigo } from '@/lib/codigos'
import { useIdioma } from '@/lib/i18n/IdiomaProvider'
import { useGaveta } from '../gaveta/GavetaProvider'
import { detectarNaPrimeiraVisita } from '../meu-pc/usePC'
import { useAcoesSetup } from '../setup/useSetup'

const ROTAS_ANTIGAS: Record<string, string> = {
  inicio: '/',
  explorar: '/explorar',
  pacotes: '/packs',
  packs: '/packs',
  setup: '/setup',
  'como-funciona': '/como-funciona',
  cursos: '/',
}

/** "#explorar" -> "/explorar"; a hash that is not from an old screen returns "". */
export function rotaDoHash(hash: string): string {
  const base = hash.replace(/^#/, '').split(/[#/]/)[0]
  return ROTAS_ANTIGAS[base] ?? ''
}

export function EfeitosDeUrl() {
  const router = useRouter()
  const { T, pronto } = useIdioma()
  const { adicionar } = useAcoesSetup()
  const { abrirItem } = useGaveta()
  const feito = useRef(false)
  // only on the first page open, after the language is known (the warning comes out in the right language)
  useEffect(() => {
    if (!pronto || feito.current) return
    feito.current = true
    detectarNaPrimeiraVisita()
    const u = new URL(location.href)
    const codigo = u.searchParams.get('setup')
    if (codigo) {
      const ids = idsDoCodigo(codigo)
      if (ids.length) adicionar(ids, T.t('toast.setupLink'))
      u.searchParams.delete('setup')
      history.replaceState(history.state, '', u.pathname + u.search + u.hash)
    }
    // Seal links: ?item=<id> opens the item drawer; ?pack=<id> scrolls to the pack card.
    const item = u.searchParams.get('item')
    if (item && existeItem(item)) abrirItem(item)
    const pack = u.searchParams.get('pack')
    if (pack && packPorId(pack)) setTimeout(() => document.getElementById(`pack-${pack}`)?.scrollIntoView({ block: 'center' }), 300)
    const destino = rotaDoHash(u.hash)
    if (destino) router.replace(destino + u.search)
  }, [pronto, T, adicionar, router, abrirItem])
  return null
}
