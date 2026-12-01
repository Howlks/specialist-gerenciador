'use client'
// Seal page: what it is, the preview and the snippet to paste in the README, for a catalog item or pack.
import { useRef, useState } from 'react'
import { ITEMS, PACKS } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import type { Language } from '@/lib/i18n/detect'
import { useT } from '@/lib/i18n/LanguageProvider'
import { copy } from '@/lib/external-scripts'
import { Button } from '@/components/Button'
import { Segmented } from '@/components/Segmented'
import { useToast } from '@/components/Toast'
import { SEAL_FILE, sealSnippets } from './snippets'
import s from './Seal.module.css'

type Format = 'markdown' | 'html'

function Snippet({ texto, rotulo }: { texto: string; rotulo: string }) {
  const T = useT()
  const notify = useToast()
  const field = useRef<HTMLPreElement>(null)
  const copySnippet = async () => {
    const r = await copy(texto, field.current)
    notify(T.t(r === 'ok' ? 'selo.copied' : 'app.copyManual'))
  }
  return (
    <div className={s.trecho}>
      <pre ref={field} tabIndex={0} aria-label={rotulo}>
        {texto}
      </pre>
      <Button tamanho="sm" variante="pri" icone="copy" onClick={() => void copySnippet()}>
        {T.t('app.copy')}
      </Button>
    </div>
  )
}

export function Seal() {
  const T = useT()
  const { marca } = useConfig()
  const [target, setTarget] = useState('item:superpowers')
  // The seal language follows the page's (only known after opening) until the user picks another.
  const [chosen, setLang] = useState<Language | null>(null)
  const lang = chosen ?? T.lang
  const [format, setFormat] = useState<Format>('markdown')
  const [type, id] = target.split(':') as ['item' | 'pack', string]
  const t = sealSnippets(marca.url, type === 'pack' ? { pack: id } : { item: id }, lang)
  return (
    <div className="tela">
      <div>
        <h1 className={s.titulo}>{T.t('selo.h')}</h1>
        <p className={s.lede}>{T.t('selo.lede')}</p>
      </div>
      <div className={s.exemplo}>
        <img src={SEAL_FILE[lang]} alt={lang === 'en' ? 'Install with Specialist Agent' : 'Instalar com Specialist Agent'} height={22} />
      </div>
      <section className={s.caixa} aria-labelledby="selo-gerar">
        <h2 id="selo-gerar">{T.t('selo.makeH')}</h2>
        <label className={s.campo}>
          <span className="lbl">{T.t('selo.pick')}</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <optgroup label={T.t('selo.items')}>
              {ITEMS.map((m) => (
                <option key={m.id} value={`item:${m.id}`}>
                  {T.nome(m)}
                </option>
              ))}
            </optgroup>
            <optgroup label={T.t('selo.packs')}>
              {PACKS.map((p) => (
                <option key={p.id} value={`pack:${p.id}`}>
                  {T.tx(p, 'name')}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <div className={s.linha}>
          <Segmented<Language> rotulo={T.t('selo.lang')} valor={lang} aoMudar={setLang} opcoes={[{ valor: 'pt', rotulo: 'Português' }, { valor: 'en', rotulo: 'English' }]} />
          <Segmented<Format> rotulo={T.t('selo.format')} valor={format} aoMudar={setFormat} opcoes={[{ valor: 'markdown', rotulo: 'Markdown' }, { valor: 'html', rotulo: 'HTML' }]} />
        </div>
        <Snippet texto={format === 'markdown' ? t.markdown : t.html} rotulo={T.t('selo.codeAria')} />
        <p className="note">
          {T.t('selo.goes')}{' '}
          <a className="link" href={t.link}>
            {t.link.replace(/^https?:\/\//, '')}
          </a>
        </p>
      </section>
      <section className={s.caixa} aria-labelledby="selo-regras">
        <h2 id="selo-regras">{T.t('selo.rulesH')}</h2>
        <ul className={s.regras}>
          <li>{T.t('selo.r1')}</li>
          <li>{T.t('selo.r2')}</li>
          <li>{T.t('selo.r3')}</li>
          <li>{T.t('selo.r4')}</li>
        </ul>
      </section>
    </div>
  )
}
