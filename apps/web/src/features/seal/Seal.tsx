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

function Snippet({ text, label }: { text: string; label: string }) {
  const T = useT()
  const notify = useToast()
  const field = useRef<HTMLPreElement>(null)
  const copySnippet = async () => {
    const r = await copy(text, field.current)
    notify(T.t(r === 'ok' ? 'seal.copied' : 'app.copyManual'))
  }
  return (
    <div className={s.snippet}>
      <pre ref={field} tabIndex={0} aria-label={label}>
        {text}
      </pre>
      <Button size="sm" variant="pri" icon="copy" onClick={() => void copySnippet()}>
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
    <div className="screen">
      <div>
        <h1 className={s.title}>{T.t('seal.h')}</h1>
        <p className={s.lede}>{T.t('seal.lede')}</p>
      </div>
      <div className={s.example}>
        <img src={SEAL_FILE[lang]} alt={lang === 'en' ? 'Install with Specialist Agent' : 'Instalar com Specialist Agent'} height={22} />
      </div>
      <section className={s.box} aria-labelledby="seal-make">
        <h2 id="seal-make">{T.t('seal.makeH')}</h2>
        <label className={s.field}>
          <span className="lbl">{T.t('seal.pick')}</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <optgroup label={T.t('seal.items')}>
              {ITEMS.map((m) => (
                <option key={m.id} value={`item:${m.id}`}>
                  {T.name(m)}
                </option>
              ))}
            </optgroup>
            <optgroup label={T.t('seal.packs')}>
              {PACKS.map((p) => (
                <option key={p.id} value={`pack:${p.id}`}>
                  {T.tx(p, 'name')}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <div className={s.row}>
          <Segmented<Language> label={T.t('seal.lang')} value={lang} onChange={setLang} options={[{ value: 'pt', label: 'Português' }, { value: 'en', label: 'English' }]} />
          <Segmented<Format> label={T.t('seal.format')} value={format} onChange={setFormat} options={[{ value: 'markdown', label: 'Markdown' }, { value: 'html', label: 'HTML' }]} />
        </div>
        <Snippet text={format === 'markdown' ? t.markdown : t.html} label={T.t('seal.codeAria')} />
        <p className="note">
          {T.t('seal.goes')}{' '}
          <a className="link" href={t.link}>
            {t.link.replace(/^https?:\/\//, '')}
          </a>
        </p>
      </section>
      <section className={s.box} aria-labelledby="seal-rules">
        <h2 id="seal-rules">{T.t('seal.rulesH')}</h2>
        <ul className={s.rules}>
          <li>{T.t('seal.r1')}</li>
          <li>{T.t('seal.r2')}</li>
          <li>{T.t('seal.r3')}</li>
          <li>{T.t('seal.r4')}</li>
        </ul>
      </section>
    </div>
  )
}
