import { useEffect, useState } from 'react'
import { Icon } from '../../components/Icon'
import { aoMudarInstalacao, instalarComoApp, podeInstalar } from '../../pwa'
import { useI18n } from '../../state/context'
import s from './Sidebar.module.css'

/** "Instalar como app": aparece quando o navegador oferece (Chrome e Edge) e a janela ainda não é o app instalado. */
export function InstalarApp() {
  const { t } = useI18n()
  const [pode, setPode] = useState(podeInstalar)
  useEffect(() => aoMudarInstalacao(() => setPode(podeInstalar())), [])
  if (!pode) return null
  return (
    <button type="button" className={s.instalar} onClick={() => void instalarComoApp()} title={t('pwa.installSub')}>
      <Icon name="box" />
      {t('pwa.install')}
    </button>
  )
}
