// "Instalar com Specialist Agent" seal for other projects' READMEs: the image (SVG, served by the site) and the
// snippet in Markdown or HTML. The seal leads to the item page on the site, it never runs anything on its own: there, the one-click
// button opens the manager, which shows the install plan and asks for confirmation.
import type { Language } from '@/lib/i18n/detect'

export const SEAL_FILE: Record<Language, string> = { pt: '/badge/install-pt.svg', en: '/badge/install.svg' }
const SEAL_TEXT: Record<Language, string> = { pt: 'Instalar com Specialist Agent', en: 'Install with Specialist Agent' }

const base = (site: string) => (site || 'https://specialistagent.com.br').replace(/\/$/, '')

/** Where the seal leads: the item drawer or the pack card, in the chosen language. */
function sealDestination(site: string, target: { item?: string; pack?: string }, lang: Language): string {
  const q = target.pack ? `/packs?pack=${encodeURIComponent(target.pack)}` : `/explore?item=${encodeURIComponent(target.item || '')}`
  return base(site) + q + (lang === 'en' ? '&lang=en' : '')
}

export function sealSnippets(site: string, target: { item?: string; pack?: string }, lang: Language) {
  const img = base(site) + SEAL_FILE[lang]
  const link = sealDestination(site, target, lang)
  const alt = SEAL_TEXT[lang]
  return {
    img,
    link,
    markdown: `[![${alt}](${img})](${link})`,
    html: `<a href="${link}"><img src="${img}" alt="${alt}" height="22"></a>`,
  }
}
