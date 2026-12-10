// The tab title of a page whose title is not in the script every page loads: the page gives it while it is on the
// screen, and PageTitle puts it in the tab in the chosen language (site/newsletter.md R7).

export interface OwnTitle {
  /** The route the title is for, as in `/newsletter/2026-W50`. */
  route: string
  pt: string
  /** Empty when the page has no English title: the Portuguese one shows. */
  en: string
}

let current: OwnTitle | null = null
const listeners = new Set<() => void>()

export const ownTitle = (): OwnTitle | null => current

export function setOwnTitle(title: OwnTitle | null): void {
  current = title
  for (const f of listeners) f()
}

/** The page of `route` left. A page that leaves after the next one gave its title takes nothing back. */
export function clearOwnTitle(route: string): void {
  if (current?.route === route) setOwnTitle(null)
}

export function subscribeOwnTitle(f: () => void): () => void {
  listeners.add(f)
  return () => {
    listeners.delete(f)
  }
}
