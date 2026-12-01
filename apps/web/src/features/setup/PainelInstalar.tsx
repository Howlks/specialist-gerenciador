'use client'
// "Instalar" panel of My setup: the app (or "Já tem o app?"), the weight on Claude, the warnings and the scripts.
import type { Item } from '@/lib/catalogo'
import { mudarEstado, useEstado } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Rico } from '@/lib/i18n/Rico'
import { Aviso } from '@/components/Aviso'
import { AvisoSetupAvancado } from '../avancado/AvisoAvancado'
import { CartaoApp } from '../app/CartaoApp'
import { useTemApp } from '../app/useTemApp'
import { useVeredito } from '../meu-pc/usePC'
import { comRisco } from '../seguranca/seguranca'
import { infoContexto } from './resolver'
import { Scripts } from './Scripts'
import s from './MeuSetup.module.css'

function Avisos({ todos, aInstalar }: { todos: Item[]; aInstalar: Item[] }) {
  const T = useT()
  const vered = useVeredito()
  const { os: salvo } = useEstado()
  const os = salvo === 'mac' ? 'mac' : 'win'
  const nomes = (l: Item[]) => l.map((m) => T.nome(m)).join(', ')
  const risco = comRisco(todos)
  const ruins = aInstalar.filter((m) => vered(m).k === 'no')
  const lentos = aInstalar.filter((m) => vered(m).k === 'slow')
  const pulados = aInstalar.filter((m) => !m.os[os])
  const grandes = aInstalar.filter((m) => m.models && m.os[os])
  return (
    <>
      <AvisoSetupAvancado itens={aInstalar} />
      {risco.length > 0 && <Aviso tipo="no">{T.t('seg.setRisk', { x: nomes(risco) })}</Aviso>}
      {ruins.length > 0 && <Aviso tipo="no">{T.t('set.wBad', { x: nomes(ruins) })}</Aviso>}
      {lentos.length > 0 && <Aviso>{T.t('set.wSlow', { x: nomes(lentos) })}</Aviso>}
      {pulados.length > 0 && <Aviso>{T.t('set.wSkip', { os: T.osN(os), x: nomes(pulados) })}</Aviso>}
      {grandes.length > 0 && <Aviso>{T.t('set.wBig', { x: nomes(grandes) })}</Aviso>}
    </>
  )
}

function PesoNoClaude({ lista }: { lista: Item[] }) {
  const T = useT()
  const c = infoContexto(lista, T)
  return (
    <div>
      <span className="lbl">{T.t('set.ctxL')}</span>
      <div className={s.medidor}>
        <i className={s[c.k]} style={{ width: `${c.pct}%` }} />
      </div>
      <div className={s.medidorLegenda}>
        <b>{c.rotulo}</b>
        <span className="note">{T.t('set.ctxEst')}</span>
      </div>
      <p className="note">
        <Rico texto={T.t('set.ctxNote')} />
      </p>
    </div>
  )
}

interface Props {
  todos: Item[]
  aInstalar: Item[]
  instalados: Item[]
}

/** With an empty setup, the panel shows only the app (or "Já tem o app?"). */
export function PainelVazio() {
  const T = useT()
  return (
    <aside className={s.painel}>
      <h2>{T.t('set.appH')}</h2>
      <CartaoApp ids={[]} />
    </aside>
  )
}

export function PainelInstalar({ todos, aInstalar, instalados }: Props) {
  const T = useT()
  const { incl } = useEstado()
  const temApp = useTemApp()
  const doClaude = todos.filter((m) => !m.env.includes('app'))
  return (
    <aside className={s.painel}>
      <h2>{T.t('set.appH')}</h2>
      <CartaoApp ids={aInstalar.map((m) => m.id)} />
      {doClaude.length > 0 && <PesoNoClaude lista={todos} />}
      <Avisos todos={todos} aInstalar={aInstalar} />
      {instalados.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={incl} onChange={(e) => mudarEstado((x) => ({ ...x, incl: e.target.checked }))} />
          <span>{T.tn('set.incl', instalados.length)}</span>
        </label>
      )}
      <Scripts lista={aInstalar} pulados={incl ? [] : instalados} principal={!temApp} />
    </aside>
  )
}
