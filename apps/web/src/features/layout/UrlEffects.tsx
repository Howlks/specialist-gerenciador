'use client'
// On opening any page: detects the PC on the first visit, takes the old links (/#explorar) to the
// new pages and loads the setup from a shared link (?setup=SA-...).
import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { itemExists, packById } from '@/lib/catalog'
import { codeIds } from '@/lib/codes'
import { useLanguage } from '@/lib/i18n/LanguageProvider'
import { useDrawer } from '../drawer/DrawerProvider'
import { detectOnFirstVisit } from '../my-pc/usePC'
import { useSetupActions } from '../setup/useSetup'

const OLD_ROUTES: Record<string, string> = {
  inicio: '/',
  explorar: '/explorar',
  pacotes: '/packs',
  packs: '/packs',
  setup: '/setup',
  'como-funciona': '/como-funciona',
  cursos: '/',
}

/** "#explorar" -> "/explorar"; a hash that is not from an old screen returns "". */
export function hashRoute(hash: string): string {
  const base = hash.replace(/^#/, '').split(/[#/]/)[0]
  return OLD_ROUTES[base] ?? ''
}

export function UrlEffects() {
  const router = useRouter()
  const { T, pronto } = useLanguage()
  const { adicionar } = useSetupActions()
  const { abrirItem } = useDrawer()
  const done = useRef(false)
  // only on the first page open, after the language is known (the warning comes out in the right language)
  useEffect(() => {
    if (!pronto || done.current) return
    done.current = true
    detectOnFirstVisit()
    const u = new URL(location.href)
    const code = u.searchParams.get('setup')
    if (code) {
      const ids = codeIds(code)
      if (ids.length) adicionar(ids, T.t('toast.setupLink'))
      u.searchParams.delete('setup')
      history.replaceState(history.state, '', u.pathname + u.search + u.hash)
    }
    // Seal links: ?item=<id> opens the item drawer; ?pack=<id> scrolls to the pack card.
    const item = u.searchParams.get('item')
    if (item && itemExists(item)) abrirItem(item)
    const pack = u.searchParams.get('pack')
    if (pack && packById(pack)) setTimeout(() => document.getElementById(`pack-${pack}`)?.scrollIntoView({ block: 'center' }), 300)
    const destination = hashRoute(u.hash)
    if (destination) router.replace(destination + u.search)
  }, [pronto, T, adicionar, router, abrirItem])
  return null
}
