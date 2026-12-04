'use client'
// Why use the manager instead of installing by hand: one click to install, enable, disable, remove and roll back
// a version, with the PC check first and the install plan always in view. The comparison is with doing it by hand, not with other products.
import { useT } from '@/lib/i18n/LanguageProvider'
import { Section } from '@/components/Section'
import s from './WhyManager.module.css'

const ROWS = ['install', 'toggle', 'remove', 'rollback', 'pc', 'plan', 'updates'] as const

export function WhyManager({ id = 'umClique' }: { id?: string }) {
  const T = useT()
  return (
    <Section id={id} title={T.t('oneClick.whyH')} sub={T.t('oneClick.whySub')}>
      <div className={s.scroll}>
        <table className={s.table}>
          <caption className="sr">{T.t('oneClick.tableCap')}</caption>
          <thead>
            <tr>
              <th scope="col">{T.t('oneClick.colTask')}</th>
              <th scope="col">{T.t('oneClick.colApp')}</th>
              <th scope="col">{T.t('oneClick.colHand')}</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((l) => (
              <tr key={l}>
                <th scope="row">{T.t(`oneClick.row.${l}`)}</th>
                <td data-label={T.t('oneClick.colApp')}>{T.t(`oneClick.app.${l}`)}</td>
                <td data-label={T.t('oneClick.colHand')}>{T.t(`oneClick.hand.${l}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">{T.t('oneClick.honest')}</p>
    </Section>
  )
}
