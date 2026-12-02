import { useState } from 'react'
import type { ReportedGpu } from '../../../../shared/types'
import { Button } from '../../components/Button'
import { NumberField, Select } from '../../components/Field'
import { useActions, useI18n, useUi } from '../../state/context'
import { SettingRow, SettingsList } from '../settings/SettingRow'

const BRANDS = ['nvidia', 'amd', 'intel', 'apple', 'none'] as const

/** Correct the GPU and its memory when the detection gets it wrong (Windows, for example, only reports up to 4 GB). */
export function FixGpu() {
  const { t } = useI18n()
  const a = useActions()
  const reportedGpu = useUi((s) => s.settings.placa)
  const [gpu, setGpu] = useState(reportedGpu?.gpu || '')
  const [vram, setVram] = useState(reportedGpu?.vram != null ? String(reportedGpu.vram) : '')
  const n = Number(vram.replace(',', '.'))
  const vramOk = vram.trim() === '' || (Number.isFinite(n) && n >= 0 && n <= 1024)
  const save = () => {
    const next: ReportedGpu = {}
    if (gpu) next.gpu = gpu
    if (vram.trim() !== '') next.vram = n
    void a.saveSettings({ placa: Object.keys(next).length ? next : null })
  }
  const clear = () => {
    setGpu('')
    setVram('')
    void a.saveSettings({ placa: null })
  }
  return (
    <SettingsList>
      <SettingRow title={t('pc.fix')} sub={t('pc.fixSub')}>
        <Select label={t('pc.fixGpu')} value={gpu} onChange={setGpu} options={[{ value: '', label: t('pc.fixDetected') }, ...BRANDS.map((m) => ({ value: m, label: t('pc.brand', m) }))]} />
        <NumberField label={t('pc.fixVram')} value={vram} onChange={setVram} />
        <Button small disabled={!vramOk} onClick={save}>
          {t('pc.fixSave')}
        </Button>
        {reportedGpu && (
          <Button small onClick={clear}>
            {t('pc.fixReset')}
          </Button>
        )}
      </SettingRow>
    </SettingsList>
  )
}
