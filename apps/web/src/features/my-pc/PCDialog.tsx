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
export function changeField(pc: PC, field: 'os' | 'brand' | 'vram' | 'ram' | 'disk', value: string): PC {
  // The disk space does not change the detected GPU.
  if (field === 'disk') return { ...pc, disk: value }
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
  if (pc.disk) next.disk = pc.disk
  return next
}

function Field({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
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
  const { current, close } = useWindows()
  const { pc } = useAppState()
  const change = (field: 'os' | 'brand' | 'vram' | 'ram' | 'disk') => (v: string) => savePC(changeField(pc, field, v))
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
    <Dialog open={current === 'pc'} onClose={close} title={T.t('pc.myPC')} actions={<Button variant="pri" onClick={close}>{T.t('ui.done')}</Button>}>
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
        <Field label={T.t('pc.fOs')} value={pc.os === 'mobile' ? '' : pc.os} onChange={change('os')}>
          {unknownOption}
          <option value="win">Windows</option>
          <option value="mac">Mac</option>
          <option value="linux">Linux</option>
        </Field>
        <Field label={T.t('pc.fBrand')} value={pc.brand} onChange={change('brand')}>
          {unknownOption}
          {(['nvidia', 'amd', 'intel', 'apple', 'none'] as const).map((b) => (
            <option key={b} value={b}>{T.t(`pc.o.${b}`)}</option>
          ))}
        </Field>
        <Field label={T.t('pc.fVram')} value={pc.vram} onChange={change('vram')}>
          {unknownOption}
          <option value="0">{T.t('pc.o.int')}</option>
          {gbOptions(VRAM, pc.vram)}
        </Field>
        <Field label={T.t('pc.fRam')} value={pc.ram} onChange={change('ram')}>
          {unknownOption}
          {gbOptions(RAM, pc.ram)}
        </Field>
        <Field label={T.t('pc.fDisco')} value={pc.disk || ''} onChange={change('disk')}>
          {unknownOption}
          {gbOptions(DISK, pc.disk || '')}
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
