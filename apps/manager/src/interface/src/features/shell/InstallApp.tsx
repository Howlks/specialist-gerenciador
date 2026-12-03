import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { onInstallChange, installAsApp, canInstall } from '../../pwa'
import { useI18n } from '../../state/context'
import s from './Sidebar.module.css'

/** "Instalar como app": appears when the browser offers it (Chrome and Edge) and the window is not the installed app yet. */
export function InstallApp() {
  const { t } = useI18n()
  const [can, setCan] = useState(canInstall)
  useEffect(() => onInstallChange(() => setCan(canInstall())), [])
  if (!can) return null
  return (
    <button type="button" className={s.instalar} onClick={() => void installAsApp()} title={t('pwa.installSub')}>
      <Icon name="box" />
      {t('pwa.install')}
    </button>
  )
}
