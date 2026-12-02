'use client'
// "Meu PC" card on the home page: the computer and how many programs run well, at the limit or do not run.
import { useRouter } from 'next/navigation'
import { ITEMS, STAR_THRESHOLD } from '@/lib/catalog'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { useWindows } from '../windows/WindowsProvider'
import { pcIsKnown, longPc } from '../my-pc/pc'
import { usePC, useVerdict } from '../my-pc/usePC'
import { QuickCard, quickClasses as q } from './QuickCard'
import s from './PCCard.module.css'

export function PCCard() {
  const T = useT()
  const pc = usePC()
  const verdictOf = useVerdict()
  const { abrir } = useWindows()
  const router = useRouter()
  const account = { ok: 0, slow: 0, no: 0, none: 0 }
  for (const m of ITEMS) {
    if (!m.env.includes('app') || m.gh.estrelas < STAR_THRESHOLD) continue
    const k = verdictOf(m).k
    account[k === 'addon' ? 'ok' : k]++
  }
  const knows = pcIsKnown(pc) && !account.none
  const onlyRunnable = () => {
    router.push('/explorar?cabe=1')
  }
  return (
    <QuickCard icone="chip" titulo={T.t('pc.myPC')}>
      {pcIsKnown(pc) && <p className={q.sub}>{longPc(pc, T)}</p>}
      {knows ? (
        <>
          <div className={s.pilha} role="img" aria-label={T.t('pcs.aria', { ok: account.ok, slow: account.slow, no: account.no })}>
            <i className={s.ok} style={{ flex: account.ok }} />
            <i className={s.slow} style={{ flex: account.slow }} />
            <i className={s.no} style={{ flex: account.no }} />
          </div>
          <div className={s.legenda}>
            <span className={s.ok}>{T.t('pcs.ok', { n: account.ok })}</span>
            <span className={s.slow}>{T.t('pcs.slow', { n: account.slow })}</span>
            <span className={s.no}>{T.t('pcs.no', { n: account.no })}</span>
          </div>
        </>
      ) : (
        <p className="note">{pc.os === 'mobile' ? T.t('pcs.mobile') : T.t('pcs.tell')}</p>
      )}
      <div className={`row-btns ${q.pe}`}>
        <Button tamanho="sm" icone="chip" onClick={() => abrir('pc')}>
          {T.t('pcs.adjust')}
        </Button>
        {pcIsKnown(pc) && (
          <button type="button" className="link" onClick={onlyRunnable}>
            {T.t('pcs.fits')}
          </button>
        )}
      </div>
    </QuickCard>
  )
}
