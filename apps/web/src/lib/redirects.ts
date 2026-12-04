// The redirect table: the old Portuguese addresses and the English ones that replaced them
// (site/routes-and-static-export.md R17-R20). This is the only source file that may name an old address.

/** Old page routes and their new route. Each one keeps a static redirect page in app/(redirects)/ for good. */
export const REDIRECTS = {
  '/apoie': '/support',
  '/como-funciona': '/how-it-works',
  '/explorar': '/explore',
  '/selo': '/badge',
  '/privacidade': '/pt/privacy',
  '/termos': '/pt/terms',
  '/seguranca': '/pt/security',
  '/transparencia': '/pt/transparency',
} as const

export type OldRoute = keyof typeof REDIRECTS

/**
 * Old public file names and the current file they copy, made by scripts/post-build.mjs from the current file (one
 * source to maintain). The 3.2.0 install commands and old docs run /instalar.ps1 and /instalar.sh; other projects'
 * READMEs embed the /selo/ badges.
 */
export const LEGACY_FILES = {
  'instalar.ps1': 'install.ps1',
  'instalar.sh': 'install.sh',
  'selo/instalar.svg': 'badge/install-pt.svg',
  'selo/install.svg': 'badge/install.svg',
} as const
