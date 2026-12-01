import { useState } from 'react'
import type { PlacaInformada } from '../../../../shared/types'
import { Button } from '../../components/Button'
import { NumberField, Select } from '../../components/Field'
import { useActions, useI18n, useUi } from '../../state/context'
import { SettingRow, SettingsList } from '../settings/SettingRow'

const MARCAS = ['nvidia', 'amd', 'intel', 'apple', 'none'] as const

/** Correct the GPU and its memory when the detection gets it wrong (Windows, for example, only reports up to 4 GB). */
export function FixGpu() {
  const { t } = useI18n()
  const a = useActions()
  const placa = useUi((s) => s.settings.placa)
  const [gpu, setGpu] = useState(placa?.gpu || '')
  const [vram, setVram] = useState(placa?.vram != null ? String(placa.vram) : '')
  const n = Number(vram.replace(',', '.'))
  const vramOk = vram.trim() === '' || (Number.isFinite(n) && n >= 0 && n <= 1024)
  const salvar = () => {
    const nova: PlacaInformada = {}
    if (gpu) nova.gpu = gpu
    if (vram.trim() !== '') nova.vram = n
    void a.saveSettings({ placa: Object.keys(nova).length ? nova : null })
  }
  const limpar = () => {
    setGpu('')
    setVram('')
    void a.saveSettings({ placa: null })
  }
  return (
    <SettingsList>
      <SettingRow title={t('pc.fix')} sub={t('pc.fixSub')}>
        <Select label={t('pc.fixGpu')} value={gpu} onChange={setGpu} options={[{ value: '', label: t('pc.fixDetected') }, ...MARCAS.map((m) => ({ value: m, label: t('pc.brand', m) }))]} />
        <NumberField label={t('pc.fixVram')} value={vram} onChange={setVram} />
        <Button small disabled={!vramOk} onClick={salvar}>
          {t('pc.fixSave')}
        </Button>
        {placa && (
          <Button small onClick={limpar}>
            {t('pc.fixReset')}
          </Button>
        )}
      </SettingRow>
    </SettingsList>
  )
}
