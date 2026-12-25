// The item guide in the "Instalar" tab (core/item-guide.md R11): what the item is, how it works, what changes on this
// computer (hidden once it is installed) and what the analysis read. The sentences are the core's, the same as the site's.
import { itemGuide } from '@specialist-agent/core/guide'
import { guideText, guideTitles } from '@specialist-agent/core/guide-texts'
import type { CatalogItem } from '../../../../shared/catalog'
import { useI18n, useUi } from '../../state/context'
import s from './ItemGuide.module.css'

export function ItemGuide({ item, installed }: { item: CatalogItem; installed: boolean }) {
  const { lang } = useI18n()
  const os = useUi((st) => st.os)
  const paths = useUi((st) => st.paths)
  const join = (...parts: string[]) => parts.join(os === 'win' ? '\\' : '/')
  const { whatItIs, howItWorks, intro, changes, notes, security } = guideText(itemGuide(item, { os, base: paths.base, home: paths.home, claudeDir: paths.claudeDir, join, lang }), lang)
  const titles = guideTitles(lang)
  const lists: [string, string[]][] = [
    [titles.read, security.read],
    [titles.notRead, security.notRead],
    [titles.never, security.neverChecked],
  ]
  return (
    <>
      {whatItIs && (
        <div>
          <h3>{titles.heading}</h3>
          <p>
            <b>{whatItIs}</b> {howItWorks}
          </p>
        </div>
      )}
      {!installed && (
        <div>
          <h3>{titles.changes}</h3>
          <p>{intro}</p>
          {changes.length > 0 && (
            <ol className={s.changes}>
              {changes.map((c, i) => (
                <li key={i}>
                  {c.text}
                  {c.detail && (c.kind === 'manual' ? <span>{c.detail}</span> : <code>{c.detail}</code>)}
                </li>
              ))}
            </ol>
          )}
          {notes.length > 0 && (
            <ul className={s.list}>
              {notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div>
        <h3>{titles.analysis}</h3>
        <p>
          {security.summary} {security.version}
        </p>
        {security.read.length + security.notRead.length > 0 && (
          <details className={s.more}>
            <summary>{titles.more}</summary>
            {lists
              .filter(([, lines]) => lines.length > 0)
              .map(([label, lines]) => (
                <div key={label}>
                  <b>{label}</b>
                  <ul className={s.list}>
                    {lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
          </details>
        )}
      </div>
    </>
  )
}
