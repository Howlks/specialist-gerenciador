// The two addresses of every page of the site: `/explore` in English and `/pt/explore` in Portuguese
// (site/language.md R17). Every route of the (site) group has a twin in (site-pt)/pt; a test compares the two folders.

/** The first segment of each route of the (site) group ('' is the home page). A new page adds its own here. */
export const SITE_SEGMENTS: readonly string[] = ['', 'account', 'badge', 'community', 'compare', 'create-skill', 'creators', 'explore', 'help', 'how-it-works', 'items', 'marketplace-calculator', 'news', 'newsletter', 'pack', 'packs', 'profiles', 'recommended', 'report', 'setup', 'support']

/** A page of the site, and not a file (`/feed.xml`), a legal page (which has its own two addresses) or an example. */
export const isSiteRoute = (href: string): boolean => /^\/(?!\/)/.test(href) && SITE_SEGMENTS.includes(href.slice(1).split(/[/?#]/)[0]!)

/** The Portuguese address of a route: `/explore?q=x` to `/pt/explore?q=x`, `/` to `/pt`. */
export const ptRoute = (route: string): string => '/pt' + (/^\/(?=$|[?#])/.test(route) ? route.slice(1) : route)

/** The route without the language: `/pt/explore` to `/explore`, `/pt` to `/`. */
export const plainRoute = (pathname: string): string => (/^\/pt\/?$/.test(pathname) ? '/' : pathname.replace(/^\/pt(?=\/)/, ''))