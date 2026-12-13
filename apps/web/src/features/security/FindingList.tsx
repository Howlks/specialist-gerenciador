// A list of findings, the same in the drawer and in the report: the text, the file, the package and up to 5 advisory ids,
// never a snippet or a line (site/security-and-seals.md R8, R17, R23). The translator comes from the caller: the drawer
// follows the page language, the report has its own.
import type { SecurityFinding } from '@/lib/catalog'
import type { Translator } from '@/lib/i18n/translate'
import { findingLevel, findingText } from './security'
import s from './FindingList.module.css'

export function FindingList({ list, T }: { list: SecurityFinding[]; T: Translator }) {
  return (
    <ul className={s.findings}>
      {list.map((a, i) => {
        const nv = findingLevel(a)
        const file = typeof a.file === 'string' ? a.file.trim() : ''
        const pkg = typeof a.package === 'string' ? a.package.trim() : ''
        const advisories = Array.isArray(a.advisories) ? a.advisories.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 5) : []
        return (
          <li key={`${a.id}-${i}`} className={[s.finding, nv !== 'atencao' && s[nv]].filter(Boolean).join(' ')}>
            <span>
              <span className="sr">{T.t(`security.nv.${nv}`)}: </span>
              {findingText(a, T)}
            </span>
            {file && <code>{file}</code>}
            {pkg && <code>{pkg}</code>}
            {advisories.length > 0 && (
              <span>
                {advisories.map((x, j) => (
                  <span key={x}>
                    {j > 0 && ', '}
                    <code>{x}</code>
                  </span>
                ))}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
