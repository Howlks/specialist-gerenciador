'use client'
// "No terminal também": the CLI on npm, only when version 3 is already published.
import { hasSupport } from '@/lib/config'
import { useConfig } from '@/lib/config-context'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Section } from '@/components/Section'
import { Tag } from '@/components/Tag'
import { useWindows } from '../windows/WindowsProvider'
import s from './Terminal.module.css'

// The commands are in English in both languages, as the CLI names them.
const COMMANDS = { pt: ['catalog', 'combos', 'install agentes-jogo', 'pc'], en: ['catalog', 'packs', 'install agentes-jogo', 'pc'] }

export function Terminal() {
  const T = useT()
  const config = useConfig()
  const { abrir } = useWindows()
  const { npm } = config
  if (!npm.versao) return null
  return (
    <Section id="terminal" titulo={T.t('home.casaH')}>
      <div className={s.casa}>
        <div>
          <Tag tipo="casa">{T.t('tag.house')}</Tag>
          <h3>{T.t('casa.h')}</h3>
          <p className={`note ${s.texto}`}>{T.t('casa.p')}</p>
          <div className={`row-btns ${s.botoes}`}>
            {hasSupport(config) && (
              <Button icone="heart" onClick={() => abrir('apoio')}>
                {T.t('apoio.btn')}
              </Button>
            )}
            <Button href="/como-funciona">{T.t('nav.como')}</Button>
          </div>
        </div>
        <pre className={s.term}>{COMMANDS[T.lang].map((c) => `npx specialist-agent ${c}`).join('\n')}</pre>
      </div>
    </Section>
  )
}
