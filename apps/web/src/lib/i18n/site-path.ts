'use client'
// The links and the current route on a page with a Portuguese address (site/language.md R18): the code always writes the
// plain route (`/explore`), and these hooks add or take off `/pt`.
import { useMemo } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { isSiteRoute, plainRoute, ptRoute } from '../site-path'
import { useLanguage } from './LanguageProvider'

/** Gives a route the address of the language the page is on; anything that is not a page of the site stays as it is. */
export function useLocalPath(): (href: string) => string {
  const { address } = useLanguage()
  return address === 'pt' ? toPortuguese : same
}
const same = (href: string) => href
const toPortuguese = (href: string) => (isSiteRoute(href) ? ptRoute(href) : href)

/** The current route without `/pt`, to compare with the routes of the code. */
export function useSiteRoute(): string {
  return plainRoute(usePathname() || '/')
}

/** `push` and `replace` that stay in the language of the address. */
export function useSiteRouter(): { push: (href: string) => void; replace: (href: string) => void } {
  const router = useRouter()
  const local = useLocalPath()
  return useMemo(() => ({ push: (href: string) => router.push(local(href)), replace: (href: string) => router.replace(local(href)) }), [router, local])
}