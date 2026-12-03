'use client'
// "Meu PC" window: what was detected, the fields to adjust by hand and how to find out the GPU.
import type { ReactNode } from 'react'
import { useAppState, type PC } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import { Button } from '@/components/Button'
import { Dialog } from '@/components/Dialog'
import { useToast } from '@/components/Toast'
import { useWindows } from '../windows/WindowsProvider'
import { autodetect } from './detection'
import { gpuLabel, longPc, noteText } from './pc'
import { savePC } from './usePC'
import s from './PCDialog.module.css'

const VRAM = ['2', '3', '4', '6', '8', '10', '11', '12', '16', '20', '24', '32']
const RAM = ['4', '8', '16', '32', '64', '128']
const DISK = ['10', '20', '50', '100', '200', '500', '1000']

/** Changes a field by hand: the detected GPU and the warning go away, because they no longer apply. */
export function changeField(pc: PC, field: 'os' | 'brand' | 'vram' | 'ram' | 'disco', value: string): PC {
  // The disk space does not change the detected GPU.
  if (field === 'disco') return { ...pc, disco: value }
  const updated = { ...pc, [field]: value, note: '', src: 'manual' } as PC
  if (field === 'brand') {
    if (value === 'none') updated.vram = '0'
    if (value === 'apple') updated.vram = ''
  }
  if (field === 'brand' || field === 'vram') {
    updated.gpu = ''
    updated.lap = 0
  }
  return updated
}

/**
 * "Detectar de novo": the detection replaces system, GPU and notes, but keeps what the browser cannot read:
 * the free disk and, when the detection has no RAM (the browser reports 8 GB or more, or nothing), the RAM already set.
 */
export function withDetection(pc: PC, d: Omit<PC, 'src'>): PC {
  const next: PC = { ...d, ram: d.ram || pc.ram, src: 'auto' }
  if (pc.disco) next.disco = pc.disco
  return next
}

function Field({ rotulo, valor, aoMudar, children }: { rotulo: string; valor: string; aoMudar: (v: string) => void; children: ReactNode }) {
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
function gbOptions(list: string[], current: string) {
  const all = current && !list.includes(current) && current !== '0' ? [...list, current] : list
  return all.map((v) => <option key={v} value={v}>{v} GB</option>)
}

export function PCDialog() {
  const T = useT()
  const notify = useToast()
  const { janela, fechar } = useWindows()
  const { pc } = useAppState()
  const change = (field: 'os' | 'brand' | 'vram' | 'ram' | 'disco') => (v: string) => savePC(changeField(pc, field, v))
  const detect = () => {
    const d = autodetect()
    if (d.brand) {
      savePC(withDetection(pc, d))
      notify(T.t('pc.detected', { x: gpuLabel(d, true, T) }))
    } else notify(T.t('pc.notDetected'))
  }
  const source = pc.src === 'auto' ? T.t('pc.srcAuto') : pc.src ? T.t('pc.srcManual') : ''
  const unknownOption = <option value="">{T.t('pc.dunno')}</option>
  return (
    <Dialog aberto={janela === 'pc'} aoFechar={fechar} titulo={T.t('pc.myPC')} acoes={<Button variante="pri" onClick={fechar}>{T.t('ui.done')}</Button>}>
      <p className="note">{T.t('pc.dlgNote')}</p>
      <div className={s.detectado}>
        {pc.gpu || pc.brand ? (
          <span>
            {source}: <b>{longPc(pc, T)}</b>
          </span>
        ) : (
          <span>{T.t('pc.noDetect')}</span>
        )}
        {pc.note && <span className="note">{noteText(pc.note, T)}</span>}
        <span>
          <button type="button" className="link" onClick={detect}>
            {T.t('pc.detectAgain')}
          </button>
        </span>
      </div>
      <div className={s.campos}>
        <Field rotulo={T.t('pc.fOs')} valor={pc.os === 'mobile' ? '' : pc.os} aoMudar={change('os')}>
          {unknownOption}
          <option value="win">Windows</option>
          <option value="mac">Mac</option>
          <option value="linux">Linux</option>
        </Field>
        <Field rotulo={T.t('pc.fBrand')} valor={pc.brand} aoMudar={change('brand')}>
          {unknownOption}
          {(['nvidia', 'amd', 'intel', 'apple', 'none'] as const).map((b) => (
            <option key={b} value={b}>{T.t(`pc.o.${b}`)}</option>
          ))}
        </Field>
        <Field rotulo={T.t('pc.fVram')} valor={pc.vram} aoMudar={change('vram')}>
          {unknownOption}
          <option value="0">{T.t('pc.o.int')}</option>
          {gbOptions(VRAM, pc.vram)}
        </Field>
        <Field rotulo={T.t('pc.fRam')} valor={pc.ram} aoMudar={change('ram')}>
          {unknownOption}
          {gbOptions(RAM, pc.ram)}
        </Field>
        <Field rotulo={T.t('pc.fDisco')} valor={pc.disco || ''} aoMudar={change('disco')}>
          {unknownOption}
          {gbOptions(DISK, pc.disco || '')}
        </Field>
      </div>
      <details className={s.ajuda}>
        <summary>{T.t('pc.howQ')}</summary>
        <ol>
          {(['pc.how1', 'pc.how2', 'pc.how3', 'pc.how4', 'pc.how5'] as const).map((k) => (
            <li key={k}>{T.t(k)}</li>
          ))}
        </ol>
      </details>
    </Dialog>
  )
}
