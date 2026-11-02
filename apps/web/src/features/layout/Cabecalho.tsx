'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useConfig } from '@/lib/config-contexto'
import { temApoio } from '@/lib/config'
import { useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { Marca } from '@/components/Marca'
import { PilulaApp } from '../app-ponte/PilulaApp'
import { BotaoConta } from '../conta/BotaoConta'
import { useJanelas } from '../janelas/JanelasProvider'
import { PilulaPC } from '../meu-pc/PilulaPC'
import { SeletorIdioma } from './SeletorIdioma'
import s from './Cabecalho.module.css'

const ROTAS = [
  { href: '/', chave: 'nav.inicio' },
  { href: '/explorar', chave: 'nav.explorar' },
  { href: '/packs', chave: 'nav.packs' },
  { href: '/setup', chave: 'nav.setup' },
  { href: '/como-funciona', chave: 'nav.como' },
] as const

export function Cabecalho() {
  const T = useT()
  const atual = usePathname()
  const config = useConfig()
  const { setup } = useEstado()
  const { abrir } = useJanelas()
  return (
    <header className={`${s.topo} gutter`}>
      <div className={`wrap ${s.linha}`}>
        <span className={s.marca}>
          <Marca rotulo={T.t('brand.aria')} animada />
        </span>
        <nav className={s.nav} aria-label={T.t('nav.aria')}>
          {ROTAS.map((r) => (
            <Link key={r.href} href={r.href} aria-current={atual === r.href ? 'page' : undefined}>
              {T.t(r.chave)}
              {r.href === '/setup' && setup.length > 0 && <span className={s.contagem}>{setup.length}</span>}
            </Link>
          ))}
        </nav>
        <div className={s.ferramentas}>
          {temApoio(config) && (
            <Botao tamanho="sm" icone="heartFull" className={s.apoio} onClick={() => abrir('apoio')}>
              {T.t('apoio.btn')}
            </Botao>
          )}
          <PilulaApp className={s.app} />
          <SeletorIdioma className={s.idioma} />
          <PilulaPC className={s.pc} />
          <BotaoConta className={s.conta} />
        </div>
      </div>
    </header>
  )
}
