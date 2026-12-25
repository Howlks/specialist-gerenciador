'use client'
// The item guide in the overview (core/item-guide.md R10): what the item is, how it works, what changes on the computer
// and what the analysis found, in plain words. The sentences are the core's, the same ones the connector gives the AI.
// What was read is said once, in the Security tab.
import { itemGuide } from '@specialist-agent/core/guide'
import { guideText, guideTitles } from '@specialist-agent/core/guide-texts'
import type { CatalogItem } from '@specialist-agent/core/types'
import type { Item } from '@/lib/catalog'
import type { Language } from '@/lib/i18n/detect'
import { useT } from '@/lib/i18n/LanguageProvider'
import { useAppState } from '@/lib/state'
import { usePanelScope } from './panel-scope'
import { SystemSelector, useScriptSystem, type ScriptSystem } from './ScriptItem'
import s from './ItemGuide.module.css'

/** Example folders, as each system writes them: someone who never used a terminal does not know what `~` is. */
function folders(os: ScriptSystem, lang: Language) {
  const user = lang === 'en' ? 'you' : 'você'
  const home = os === 'win' ? `C:\\Users\\${user}` : os === 'mac' ? `/Users/${user}` : `/home/${user}`
  const join = (...parts: string[]) => parts.join(os === 'win' ? '\\' : '/')
  return { home, base: join(home, 'SpecialistAgent'), join }
}

export function ItemGuide({ item }: { item: Item }) {
  const T = useT()
  const os = useScriptSystem()
  const { have } = useAppState()
  const { id, H, level } = usePanelScope()
  const Sub = `h${level + 1}` as 'h3' | 'h4'
  const guide = itemGuide(item as unknown as CatalogItem, { os, lang: T.lang, ...folders(os, T.lang) })
  const text = guideText(guide, T.lang)
  const titles = guideTitles(T.lang)
  const heading = id(`guide-${item.id}`)
  return (
    <section className={s.guide} aria-labelledby={heading}>
      <H id={heading} className={s.h}>
        {titles.heading}
      </H>
      {text.whatItIs && (
        <div className={s.part}>
          <p className={s.lead}>{text.whatItIs}</p>
          <p>{text.howItWorks}</p>
        </div>
      )}
      {/* Already on the computer: what the install would change is no longer news. */}
      {!have.includes(item.id) && (
        <div className={s.part}>
          <div className={s.head}>
            <Sub className={s.sub}>{titles.changes}</Sub>
            <SystemSelector />
          </div>
          <p>{text.intro}</p>
          {text.changes.length > 0 && (
            <ol className={s.changes}>
              {text.changes.map((c, i) => (
                <li key={i}>
                  <span>{c.text}</span>
                  {c.detail && (c.kind === 'manual' ? <span className={s.step}>{c.detail}</span> : <code>{c.detail}</code>)}
                </li>
              ))}
            </ol>
          )}
          {text.notes.length > 0 && (
            <ul className={s.list}>
              {text.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className={s.part}>
        <Sub className={s.sub}>{titles.analysis}</Sub>
        <p>{text.security.summary}</p>
        {text.security.version && <p>{text.security.version}</p>}
        {item.security && <p>{titles.security}</p>}
      </div>
    </section>
  )
}
