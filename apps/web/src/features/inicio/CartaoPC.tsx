'use client'
// Cartão "Meu PC" do início: o computador e quantos programas rodam bem, no limite ou não rodam.
import { useRouter } from 'next/navigation'
import { ITENS, LIMITE_ESTRELAS } from '@/lib/catalogo'
import { mudarEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { limparFiltros } from '../explorar/filtros'
import { useJanelas } from '../janelas/JanelasProvider'
import { pcConhecido, pcLongo } from '../meu-pc/pc'
import { usePC, useVeredito } from '../meu-pc/usePC'
import { CartaoRapido, classesRapido as q } from './CartaoRapido'
import s from './CartaoPC.module.css'

export function CartaoPC() {
  const T = useT()
  const pc = usePC()
  const vered = useVeredito()
  const { abrir } = useJanelas()
  const router = useRouter()
  const conta = { ok: 0, slow: 0, no: 0, none: 0 }
  for (const m of ITENS) {
    if (!m.env.includes('app') || m.gh.estrelas < LIMITE_ESTRELAS) continue
    const k = vered(m).k
    conta[k === 'addon' ? 'ok' : k]++
  }
  const sabe = pcConhecido(pc) && !conta.none
  const soOsQueRodam = () => {
    mudarEstado((e) => ({ ...e, f: { ...limparFiltros(e.f), fits: true } }))
    router.push('/explorar')
  }
  return (
    <CartaoRapido icone="chip" titulo={T.t('pc.myPC')}>
      {pcConhecido(pc) && <p className={q.sub}>{pcLongo(pc, T)}</p>}
      {sabe ? (
        <>
          <div className={s.pilha} role="img" aria-label={T.t('pcs.aria', { ok: conta.ok, slow: conta.slow, no: conta.no })}>
            <i className={s.ok} style={{ flex: conta.ok }} />
            <i className={s.slow} style={{ flex: conta.slow }} />
            <i className={s.no} style={{ flex: conta.no }} />
          </div>
          <div className={s.legenda}>
            <span className={s.ok}>{T.t('pcs.ok', { n: conta.ok })}</span>
            <span className={s.slow}>{T.t('pcs.slow', { n: conta.slow })}</span>
            <span className={s.no}>{T.t('pcs.no', { n: conta.no })}</span>
          </div>
        </>
      ) : (
        <p className="note">{pc.os === 'mobile' ? T.t('pcs.mobile') : T.t('pcs.tell')}</p>
      )}
      <div className={`row-btns ${q.pe}`}>
        <Botao tamanho="sm" icone="chip" onClick={() => abrir('pc')}>
          {T.t('pcs.adjust')}
        </Botao>
        {pcConhecido(pc) && (
          <button type="button" className="link" onClick={soOsQueRodam}>
            {T.t('pcs.fits')}
          </button>
        )}
      </div>
    </CartaoRapido>
  )
}
