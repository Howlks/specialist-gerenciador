'use client'
// "Meu PC" window: what was detected, the fields to adjust by hand and how to find out the GPU.
import type { ReactNode } from 'react'
import { useEstado, type PC } from '@/lib/estado'
import { useT } from '@/lib/i18n/IdiomaProvider'
import { Botao } from '@/components/Botao'
import { Dialogo } from '@/components/Dialogo'
import { useToast } from '@/components/Toast'
import { useJanelas } from '../janelas/JanelasProvider'
import { autodetectar } from './deteccao'
import { nomePlaca, pcLongo, textoNota } from './pc'
import { salvarPC } from './usePC'
import s from './DialogoPC.module.css'

const VRAM = ['2', '3', '4', '6', '8', '10', '11', '12', '16', '20', '24', '32']
const RAM = ['4', '8', '16', '32', '64', '128']
const DISCO = ['10', '20', '50', '100', '200', '500', '1000']

/** Changes a field by hand: the detected GPU and the warning go away, because they no longer apply. */
export function mudarCampo(pc: PC, campo: 'os' | 'brand' | 'vram' | 'ram' | 'disco', valor: string): PC {
  // The disk space does not change the detected GPU.
  if (campo === 'disco') return { ...pc, disco: valor }
  const novo = { ...pc, [campo]: valor, note: '', src: 'manual' } as PC
  if (campo === 'brand') {
    if (valor === 'none') novo.vram = '0'
    if (valor === 'apple') novo.vram = ''
  }
  if (campo === 'brand' || campo === 'vram') {
    novo.gpu = ''
    novo.lap = 0
  }
  return novo
}

function Campo({ rotulo, valor, aoMudar, children }: { rotulo: string; valor: string; aoMudar: (v: string) => void; children: ReactNode }) {
  return (
    <label>
      <span>{rotulo}</span>
      <select value={valor} onChange={(e) => aoMudar(e.target.value)}>
        {children}
      </select>
    </label>
  )
}

/** GB options; if the saved value is not in the list, it goes in too. */
function opcoesGB(lista: string[], atual: string) {
  const todas = atual && !lista.includes(atual) && atual !== '0' ? [...lista, atual] : lista
  return todas.map((v) => <option key={v} value={v}>{v} GB</option>)
}

export function DialogoPC() {
  const T = useT()
  const avisar = useToast()
  const { janela, fechar } = useJanelas()
  const { pc } = useEstado()
  const mudar = (campo: 'os' | 'brand' | 'vram' | 'ram' | 'disco') => (v: string) => salvarPC(mudarCampo(pc, campo, v))
  const detectar = () => {
    const d = autodetectar()
    if (d.brand) {
      salvarPC({ ...d, src: 'auto' })
      avisar(T.t('pc.detected', { x: nomePlaca(d, true, T) }))
    } else avisar(T.t('pc.notDetected'))
  }
  const origem = pc.src === 'auto' ? T.t('pc.srcAuto') : pc.src ? T.t('pc.srcManual') : ''
  const naoSei = <option value="">{T.t('pc.dunno')}</option>
  return (
    <Dialogo aberto={janela === 'pc'} aoFechar={fechar} titulo={T.t('pc.myPC')} acoes={<Botao variante="pri" onClick={fechar}>{T.t('ui.done')}</Botao>}>
      <p className="note">{T.t('pc.dlgNote')}</p>
      <div className={s.detectado}>
        {pc.gpu || pc.brand ? (
          <span>
            {origem}: <b>{pcLongo(pc, T)}</b>
          </span>
        ) : (
          <span>{T.t('pc.noDetect')}</span>
        )}
        {pc.note && <span className="note">{textoNota(pc.note, T)}</span>}
        <span>
          <button type="button" className="link" onClick={detectar}>
            {T.t('pc.detectAgain')}
          </button>
        </span>
      </div>
      <div className={s.campos}>
        <Campo rotulo={T.t('pc.fOs')} valor={pc.os === 'mobile' ? '' : pc.os} aoMudar={mudar('os')}>
          {naoSei}
          <option value="win">Windows</option>
          <option value="mac">Mac</option>
          <option value="linux">Linux</option>
        </Campo>
        <Campo rotulo={T.t('pc.fBrand')} valor={pc.brand} aoMudar={mudar('brand')}>
          {naoSei}
          {(['nvidia', 'amd', 'intel', 'apple', 'none'] as const).map((b) => (
            <option key={b} value={b}>{T.t(`pc.o.${b}`)}</option>
          ))}
        </Campo>
        <Campo rotulo={T.t('pc.fVram')} valor={pc.vram} aoMudar={mudar('vram')}>
          {naoSei}
          <option value="0">{T.t('pc.o.int')}</option>
          {opcoesGB(VRAM, pc.vram)}
        </Campo>
        <Campo rotulo={T.t('pc.fRam')} valor={pc.ram} aoMudar={mudar('ram')}>
          {naoSei}
          {opcoesGB(RAM, pc.ram)}
        </Campo>
        <Campo rotulo={T.t('pc.fDisco')} valor={pc.disco || ''} aoMudar={mudar('disco')}>
          {naoSei}
          {opcoesGB(DISCO, pc.disco || '')}
        </Campo>
      </div>
      <details className={s.ajuda}>
        <summary>{T.t('pc.howQ')}</summary>
        <ol>
          {(['pc.how1', 'pc.how2', 'pc.how3', 'pc.how4', 'pc.how5'] as const).map((k) => (
            <li key={k}>{T.t(k)}</li>
          ))}
        </ol>
      </details>
    </Dialogo>
  )
}
