// "Instalar com Specialist Agent" seal for other projects' READMEs: the image (SVG, served by the site) and the
// snippet in Markdown or HTML. The seal leads to the item page on the site, it never runs anything on its own: there, the one-click
// button opens the manager, which shows the install plan and asks for confirmation.
import type { Idioma } from '@/lib/i18n/detectar'

export const ARQUIVO_SELO: Record<Idioma, string> = { pt: '/selo/instalar.svg', en: '/selo/install.svg' }
const TEXTO_SELO: Record<Idioma, string> = { pt: 'Instalar com Specialist Agent', en: 'Install with Specialist Agent' }

const base = (site: string) => (site || 'https://specialistagent.com.br').replace(/\/$/, '')

/** Where the seal leads: the item drawer or the pack card, in the chosen language. */
function destinoDoSelo(site: string, alvo: { item?: string; pack?: string }, lang: Idioma): string {
  const q = alvo.pack ? `/packs?pack=${encodeURIComponent(alvo.pack)}` : `/explorar?item=${encodeURIComponent(alvo.item || '')}`
  return base(site) + q + (lang === 'en' ? '&lang=en' : '')
}

export function trechosDoSelo(site: string, alvo: { item?: string; pack?: string }, lang: Idioma) {
  const img = base(site) + ARQUIVO_SELO[lang]
  const link = destinoDoSelo(site, alvo, lang)
  const alt = TEXTO_SELO[lang]
  return {
    img,
    link,
    markdown: `[![${alt}](${img})](${link})`,
    html: `<a href="${link}"><img src="${img}" alt="${alt}" height="22"></a>`,
  }
}
