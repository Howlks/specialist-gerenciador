import { useState } from 'react'
import { type NotifyPermission, requestNotify, notifyPermission } from '../../lib/notify'
import { Spinner } from '../../components/Badges'
import { PathText, SectionHeader } from '../../components/Blocks'
import { Button, linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Select } from '../../components/Field'
import { Icon } from '../../components/Icon'
import { Segmented } from '../../components/Segmented'
import { siteUrl } from '../../lib/catalog'
import { useActions, useI18n, useUi } from '../../state/context'
import type { Settings, Theme } from '../../../../shared/types'
import { AccountCard } from '../account/AccountCard'
import { useUpdateLine } from '../updates/UpdateBanner'
import { TopBar } from '../shell/TopBar'
import { TeamSection } from '../team/Policy'
import { GitBackupSection } from './GitBackup'
import { OwnTrashRow } from './OwnTrashRow'
import { SettingRow, SettingsList, SwitchRow, legalClass } from './SettingRow'

const REMOVE = 'specialist-agent agent uninstall'

export function SettingsTop() {
  const { t } = useI18n()
  return <TopBar title={t('nav.settings')} />
}

function UpdateStatus() {
  const { t } = useI18n()
  const a = useActions()
  const update = useUi((s) => s.update)
  if (update.status === 'checking')
    return (
      <Button small disabled>
        <Spinner />
        {t('upd.checking')}
      </Button>
    )
  if (update.status === 'ready')
    return (
      <Button small variant="pri" onClick={a.updateInstall}>
        {t('upd.restart')}
      </Button>
    )
  return (
    <Button small icon="refresh" onClick={() => void a.updateCheck()}>
      {t('upd.check')}
    </Button>
  )
}

/**
 * "Avisar quando uma tarefa terminar". With the notifications blocked in the browser, it does not turn on and says where to allow them. When turning on
 * with the permission undecided, it asks on the click and only turns on if the user allows it. The click follows what the switch shows,
 * not the saved setting: on and blocked shows as off, and the click after allowing through the padlock turns it on.
 */
function NotifyRow({ on, save }: { on: boolean; save: (notify: boolean) => void }) {
  const { t } = useI18n()
  const [perm, setPerm] = useState<NotifyPermission>(notifyPermission)
  const denied = perm === 'denied'
  const shown = on && !denied
  return (
    <SwitchRow
      title={t('set.notify')}
      sub={denied ? t('set.notifyBlocked') : t('set.notifySub')}
      checked={shown}
      onChange={() => {
        const now = notifyPermission()
        setPerm(now)
        if (shown) return save(false)
        if (now === 'denied') return
        if (now !== 'default') return on ? undefined : save(true)
        void requestNotify().then((r) => {
          setPerm(r)
          if (r === 'granted' && !on) save(true)
        })
      }}
    />
  )
}

export function SettingsBody() {
  const { t, rel } = useI18n()
  const updateLine = useUpdateLine()
  const a = useActions()
  const st = useUi((s) => s.settings)
  const autoLang = useUi((s) => s.autoLang)
  const paths = useUi((s) => s.paths)
  const version = useUi((s) => s.version)
  const os = useUi((s) => s.os)
  const update = useUi((s) => s.update)
  const catalog = useUi((s) => s.catalog)
  const flip = (k: keyof Settings) => void a.saveSettings({ [k]: !st[k] })
  const dataDir = (paths.home || '') + (os === 'win' ? '\\' : '/') + '.specialist-agent'
  return (
    <>
      <AccountCard />
      <SettingsList>
        <SettingRow title={t('set.lang')} sub={t('set.langSub')}>
          <Select
            label={t('set.lang')}
            value={st.lang}
            onChange={(lang) => void a.saveSettings({ lang: lang as Settings['lang'] })}
            options={[
              { value: 'auto', label: `${t('set.auto')} (${autoLang === 'en' ? 'English' : 'Português'})` },
              { value: 'pt', label: 'Português' },
              { value: 'en', label: 'English' },
            ]}
          />
        </SettingRow>
        <SettingRow title={t('set.theme')} sub={t('set.themeSub')}>
          <Segmented<Theme>
            label={t('set.theme')}
            value={st.theme}
            onChange={(theme) => void a.saveSettings({ theme })}
            options={(['auto', 'light', 'dark'] as const).map((v) => ({ value: v, label: t(`theme.${v}`) }))}
          />
        </SettingRow>
        <SettingRow title={t('set.base')} sub={t('set.baseSub')}>
          <PathText>{paths.base}</PathText>
          <Button small onClick={() => void a.pickBase()}>
            {t('a.change')}
          </Button>
        </SettingRow>
        <SwitchRow title={t('set.auto.check')} sub={st.lastCheck ? t('check.last', rel(st.lastCheck)) : t('set.auto.checkSub')} checked={st.autoCheck} onChange={() => flip('autoCheck')} />
        <NotifyRow on={st.notify} save={(notify) => void a.saveSettings({ notify })} />
        {!update.manual && <SwitchRow title={t('upd.setting')} sub={t('upd.settingSub')} checked={st.autoUpdate} onChange={() => flip('autoUpdate')} />}
      </SettingsList>
      <GitBackupSection />
      <TeamSection />
      <SectionHeader title={t('set.about')} />
      <SettingsList>
        <SettingRow title={`Specialist Agent ${version}`} sub={update.manual ? t('upd.manualSub') : updateLine(update) || t('set.aboutSub')}>
          <UpdateStatus />
          <ExternalLink href={siteUrl(catalog)} className={linkButtonClass()}>
            <Icon name="globe" />
            {t('side.site')}
          </ExternalLink>
        </SettingRow>
        <SettingRow title={t('set.data')} sub={t('set.dataSub')}>
          <Button small icon="folder" onClick={() => a.open({ path: dataDir })}>
            {t('a.open')}
          </Button>
        </SettingRow>
        <SettingRow title={t('set.windows')} sub={t('set.windowsSub')}>
          <Button small onClick={() => void a.disconnectOthers()}>
            {t('set.windowsGo')}
          </Button>
        </SettingRow>
        <OwnTrashRow />
        <SettingRow title={t('set.remove')} sub={t('set.removeSub')}>
          <PathText>{REMOVE}</PathText>
          <Button small icon="copy" onClick={() => void a.copy(REMOVE)}>
            {t('a.copy')}
          </Button>
        </SettingRow>
      </SettingsList>
      <p className={legalClass}>{t('legal')}</p>
    </>
  )
}
