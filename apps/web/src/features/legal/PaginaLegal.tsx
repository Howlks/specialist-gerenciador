// Legal page in the requested language: simple header, the text generated from the config and the footer.
import type { Metadata } from 'next'
import { CATALOGO } from '@/lib/catalogo'
import { CONFIG_BRUTA } from '@/lib/dados.server'
import { dataLonga } from '@/lib/formato'
import { ORDEM_PAGINAS, PAGINAS, type PaginaLegal as Pagina } from '@/lib/paginas'
import { CuboPartes } from '@/components/Marca'
import { UI, type ConfigLegal, type ContextoLegal, type PaginaGerada } from './comum'
import { paginaPrivacidade } from './privacidade'
import { paginaSeguranca } from './seguranca'
import { paginaTermos } from './termos'
import { paginaTransparencia } from './transparencia'
import s from './LegalLayout.module.css'

type Lang = 'pt' | 'en'
const GERADORES: Record<Pagina, (ctx: ContextoLegal) => PaginaGerada> = {
  termos: paginaTermos,
  privacidade: paginaPrivacidade,
  transparencia: paginaTransparencia,
  seguranca: paginaSeguranca,
}
const CFG = CONFIG_BRUTA as ConfigLegal
const PARTES = { topo: '', esq: '', dir: '', f1: '', f2: '' }

const gerarPagina = (pagina: Pagina, lang: Lang) => GERADORES[pagina]({ cfg: CFG, lang })

export function metadadosLegal(pagina: Pagina, lang: Lang): Metadata {
  const { titulo, descricao } = gerarPagina(pagina, lang)
  const url = String(CFG.marca.url || '').replace(/\/$/, '')
  const p = PAGINAS[pagina]
  return {
    title: `${titulo} · ${CFG.marca.nome}`,
    description: descricao,
    alternates: url ? { canonical: `${url}/${p[lang]}`, languages: { 'pt-BR': `${url}/${p.pt}`, en: `${url}/${p.en}`, 'x-default': `${url}/${p.pt}` } } : undefined,
    icons: { icon: { url: '/favicon.svg', type: 'image/svg+xml' }, apple: '/apple-touch-icon.png' },
  }
}

export function PaginaLegal({ pagina, lang }: { pagina: Pagina; lang: Lang }) {
  const ui = UI[lang]
  const outro: Lang = lang === 'en' ? 'pt' : 'en'
  const { titulo, corpo } = gerarPagina(pagina, lang)
  return (
    <div className={s.pagina}>
      <div className={s.wrap}>
        <header className={s.topo}>
          <a className={s.marca} href={ui.inicio}>
            <svg viewBox="5 10.9 54 54" aria-hidden="true">
              <CuboPartes cls={PARTES} />
            </svg>
            <span>
              Specialist <b>Agent</b>
            </span>
          </a>
          <nav className={s.nav}>
            {ORDEM_PAGINAS.map((p, i) => (
              <a key={p} href={`/${PAGINAS[p][lang]}`} aria-current={p === pagina ? 'page' : undefined}>
                {ui.nav[i]}
              </a>
            ))}
            <a className={s.idioma} href={`/${PAGINAS[pagina][outro]}`} hrefLang={ui.outro.hreflang} lang={ui.outro.lang}>
              {ui.outro.nome}
            </a>
          </nav>
        </header>
        <main>
          <h1 className={s.titulo}>{titulo}</h1>
          <p className={s.muted}>{ui.atualizado(dataLonga(CATALOGO.atualizadoEm, lang))}</p>
          <div className={s.corpo} dangerouslySetInnerHTML={{ __html: corpo }} />
        </main>
        <footer className={s.rodape}>{ui.rodape(CFG.marca.nome)}</footer>
      </div>
    </div>
  )
}
