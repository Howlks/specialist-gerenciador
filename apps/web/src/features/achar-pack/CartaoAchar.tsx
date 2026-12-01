'use client'
// "Ache o seu pack" on the home page: the user says what they want to do and the result opens in a window.
import { useState } from 'react'
import { itemPorId, packPorId } from '@/lib/catalogo'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Aviso } from '@/components/Aviso'
import { Botao } from '@/components/Botao'
import { Dialogo } from '@/components/Dialogo'
import { Icone } from '@/components/Icone'
import { useToast } from '@/components/Toast'
import { useGaveta } from '../gaveta/GavetaProvider'
import { CartaoRapido, classesRapido as q } from '../inicio/CartaoRapido'
import { LinhaVeredito } from '../meu-pc/LinhaVeredito'
import { useVeredito } from '../meu-pc/usePC'
import { CartaoPack } from '../packs/CartaoPack'
import { SeloSeguranca } from '../seguranca/SeloSeguranca'
import { useAcoesSetup } from '../setup/useSetup'
import { acharPack, type ResultadoAchar } from './achar'
import s from './CartaoAchar.module.css'

const IDEIAS = ['assist.ideaS1', 'assist.ideaS2', 'assist.ideaS3', 'assist.ideaS4'] as const

function Resultado({ r, fechar }: { r: ResultadoAchar; fechar: () => void }) {
  const T = useT()
  const vered = useVeredito()
  const { abrirItem } = useGaveta()
  const { adicionar } = useAcoesSetup()
  const pack = r.pack ? packPorId(r.pack) : undefined
  const itens = r.ids.flatMap((id) => itemPorId(id) ?? [])
  return (
    <div className={s.resultado}>
      {pack && (
        <>
          <span className="lbl">{T.t('assist.packH')}</span>
          <CartaoPack pack={pack} />
        </>
      )}
      {itens.length > 0 && (
        <>
          <span className="lbl">{T.t(pack ? 'assist.alsoH' : 'assist.itemsH')}</span>
          <ul className={s.escolhas}>
            {itens.map((m) => {
              const v = vered(m)
              return (
                <li key={m.id}>
                  <button type="button" className={s.nome} onClick={() => (fechar(), abrirItem(m.id))}>
                    {T.nome(m)}
                  </button>
                  <span className="note">{T.tx(m, 'sub')}</span>
                  <div className={s.estado}>
                    <LinhaVeredito k={v.k} texto={v.t} dica={v.d} />
                    <SeloSeguranca item={m} />
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="row-btns">
            <Botao variante={pack ? undefined : 'pri'} icone="plug" onClick={() => (fechar(), adicionar(r.ids, T.t('toast.setupPick')))}>
              {T.tn('assist.plugN', itens.length)}
            </Botao>
          </div>
        </>
      )}
    </div>
  )
}

export function CartaoAchar() {
  const T = useT()
  const avisar = useToast()
  const vered = useVeredito()
  const [objetivo, setObjetivo] = useState('')
  const [achado, setAchado] = useState<(ResultadoAchar & { objetivo: string }) | null>(null)
  const [nada, setNada] = useState(false)
  const [aberto, setAberto] = useState(false)
  const buscar = (texto: string) => {
    const t = texto.trim()
    if (t.length < 3) return avisar(T.t('assist.short'))
    const r = acharPack(t, T, (m) => vered(m).k)
    if (!r.pack && !r.ids.length) {
      setAchado(null)
      return setNada(true)
    }
    setNada(false)
    setAchado({ ...r, objetivo: t })
    setAberto(true)
  }
  return (
    <CartaoRapido icone="search" titulo={T.t('assist.label')} rotuloPara="objetivo">
      <form className={s.linha} onSubmit={(e) => (e.preventDefault(), buscar(objetivo))}>
        <input id="objetivo" type="text" autoComplete="off" placeholder={T.t('assist.phShort')} value={objetivo} onChange={(e) => setObjetivo(e.target.value)} />
        <Botao type="submit" variante="pri">
          {T.t('assist.btn')}
        </Botao>
      </form>
      <div className={s.ideias}>
        {IDEIAS.map((k) => (
          <button key={k} type="button" className={s.ideia} onClick={() => (setObjetivo(T.t(k)), buscar(T.t(k)))}>
            {T.t(k)}
          </button>
        ))}
      </div>
      <p className={`note ${q.pe}`}>{T.t('assist.noteShort')}</p>
      <div aria-live="polite">
        {nada && <Aviso>{T.t('assist.none')}</Aviso>}
        {achado && !aberto && (
          <button type="button" className={`link ${s.denovo}`} onClick={() => setAberto(true)}>
            <Icone nome="spark" />
            {T.t('assist.again')}
          </button>
        )}
      </div>
      <Dialogo aberto={aberto && !!achado} aoFechar={() => setAberto(false)} titulo={T.t('assist.resH')} largo>
        <p className={`note ${s.pedido}`}>{T.t('assist.for', { x: achado?.objetivo || '' })}</p>
        {achado && <Resultado r={achado} fechar={() => setAberto(false)} />}
      </Dialogo>
    </CartaoRapido>
  )
}
