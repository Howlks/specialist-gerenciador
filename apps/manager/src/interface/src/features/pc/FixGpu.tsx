import { useId, useState } from 'react'
import type { ReportedGpu } from '../../../../shared/types'
import { Button } from '../../components/Button'
import { NumberField, Select } from '../../components/Field'
import { useActions, useI18n, useUi } from '../../state/context'
import { SettingRow, SettingsList } from '../settings/SettingRow'
import css from './Pc.module.css'

const BRANDS = ['nvidia', 'amd', 'intel', 'apple', 'none'] as const

/** Correct the GPU and its memory when the detection gets it wrong (Windows, for example, only reports up to 4 GB). */
export function FixGpu() {
  const { t } = useI18n()
  const a = useActions()
  const reportedGpu = useUi((s) => s.settings.reportedGpu)
  const [gpu, setGpu] = useState(reportedGpu?.gpu || '')
  const [vram, setVram] = useState(reportedGpu?.vram != null ? String(reportedGpu.vram) : '')
  const errId = useId()
  const n = Number(vram.replace(',', '.'))
  const vramOk = vram.trim() === '' || (Number.isFinite(n) && n >= 0 && n <= 1024)
  // Each click says what happened (my-pc.md R17): the save and the way back to the detected card.
  const save = async () => {
    const next: ReportedGpu = {}
    if (gpu) next.gpu = gpu
    if (vram.trim() !== '') next.vram = n
    if (await a.saveSettings({ reportedGpu: Object.keys(next).length ? next : null })) a.toast(t('pc.fixSaved'))
  }
  const clear = async () => {
    setGpu('')
    setVram('')
    if (await a.saveSettings({ reportedGpu: null })) a.toast(t('pc.fixBack'))
  }
  return (
    <SettingsList>
      <SettingRow
        title={t('pc.fix')}
        sub={
          <>
            {t('pc.fixSub')}
            {!vramOk && (
              <span id={errId} role="alert" className={css.err}>
                {t('pc.fixVramBad')}
              </span>
            )}
          </>
        }
      >
        <Select label={t('pc.fixGpu')} value={gpu} onChange={setGpu} options={[{ value: '', label: t('pc.fixDetected') }, ...BRANDS.map((m) => ({ value: m, label: t('pc.brand', m) }))]} />
        <NumberField label={t('pc.fixVram')} placeholder="GB" value={vram} onChange={setVram} invalid={!vramOk} describedBy={vramOk ? undefined : errId} />
        <Button small disabled={!vramOk} onClick={() => void save()}>
          {t('pc.fixSave')}
        </Button>
        {reportedGpu && (
          <Button small onClick={() => void clear()}>
            {t('pc.fixReset')}
          </Button>
        )}
      </SettingRow>
    </SettingsList>
  )
}
