// Selo "Instalar com Specialist Agent" para o README de outros projetos: a imagem (SVG, servida pelo site) e o
// trecho em Markdown ou HTML. O selo leva para a página do item no site, nunca roda nada sozinho: lá, o botão de um
// clique abre o gerenciador, que mostra o plano e pede confirmação.
import type { Idioma } from '@/lib/i18n/detectar'

export const ARQUIVO_SELO: Record<Idioma, string> = { pt: '/selo/instalar.svg', en: '/selo/install.svg' }
const TEXTO_SELO: Record<Idioma, string> = { pt: 'Instalar com Specialist Agent', en: 'Install with Specialist Agent' }

const base = (site: string) => (site || 'https://specialistagent.com.br').replace(/\/$/, '')

/** Para onde o selo leva: a gaveta do item ou o card do pack, no idioma escolhido. */
export function destinoDoSelo(site: string, alvo: { item?: string; pack?: string }, lang: Idioma): string {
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
