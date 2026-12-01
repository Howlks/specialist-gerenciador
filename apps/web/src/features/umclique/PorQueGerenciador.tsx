'use client'
// Why use the manager instead of installing by hand: one click to install, enable, disable, remove and roll back
// a version, with the PC check first and the install plan always in view. The comparison is with doing it by hand, not with other products.
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Secao } from '@/components/Secao'
import s from './PorQueGerenciador.module.css'

const LINHAS = ['install', 'toggle', 'remove', 'rollback', 'pc', 'plan', 'updates'] as const

export function PorQueGerenciador({ id = 'umClique' }: { id?: string }) {
  const T = useT()
  return (
    <Secao id={id} titulo={T.t('uc.whyH')} sub={T.t('uc.whySub')}>
      <div className={s.rolagem}>
        <table className={s.tabela}>
          <caption className="sr">{T.t('uc.tableCap')}</caption>
          <thead>
            <tr>
              <th scope="col">{T.t('uc.colTask')}</th>
              <th scope="col">{T.t('uc.colApp')}</th>
              <th scope="col">{T.t('uc.colHand')}</th>
            </tr>
          </thead>
          <tbody>
            {LINHAS.map((l) => (
              <tr key={l}>
                <th scope="row">{T.t(`uc.row.${l}`)}</th>
                <td data-rotulo={T.t('uc.colApp')}>{T.t(`uc.app.${l}`)}</td>
                <td data-rotulo={T.t('uc.colHand')}>{T.t(`uc.hand.${l}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">{T.t('uc.honest')}</p>
    </Secao>
  )
}
