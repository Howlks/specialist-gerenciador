import { Banner } from '../../components/Blocks'
import { useI18n, useUi } from '../../state/context'
import s from './Team.module.css'

/** The private catalog that was left out, with why (core/private-catalog.md R9, R17). Its texts come from the file: always plain text. */
export function PrivateProblem() {
  const { t, lang } = useI18n()
  const own = useUi((st) => st.scan.privateCatalog)
  if (!own?.problems.length) return null
  return (
    <Banner tone="warn" icon="alert">
      {t('priv.broken')} {t('priv.brokenHow')}
      {own.problems.map((p, i) => (
        <span key={i} className={s.problem}>
          {p[lang]}
        </span>
      ))}
    </Banner>
  )
}
