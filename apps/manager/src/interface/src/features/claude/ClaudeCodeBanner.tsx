// The Claude Code the agent runs is older than the manager needs: the banner, the reason a failed update gives and the
// buttons (claude-code-version.md R8, R10 to R12).
import { CLAUDE_CODE_MIN, type ClaudeCodeState, type Job, type OS } from '../../../../shared/types'
import { ActionsRow, Banner } from '../../components/Blocks'
import { Button } from '../../components/Button'
import { isActiveJob } from '../../state/derived'
import { useActions, useI18n, useUi } from '../../state/context'
import type { Translate } from '../../i18n'

/** The commands each reason offers to copy. */
export const CLAUDE_COMMANDS = {
  update: 'claude update',
  winget: 'winget upgrade Anthropic.ClaudeCode',
  brew: 'brew upgrade claude-code',
  brewLatest: 'brew upgrade claude-code@latest',
} as const

export const useClaudeCode = () => useUi((s) => s.scan.claudeCode ?? null)
/** An Update Claude job still in the queue or running. */
export const useClaudeUpdating = () => useUi((s) => s.jobs.some((j) => j.kind === 'claude-update' && isActiveJob(j)))

/** What a failed update says, the command to copy and whether the Windows administrator button shows (R11, R12). */
export function claudeReason(cc: ClaudeCodeState, os: OS, t: Translate): { text: string; tail?: string[]; command?: string; second?: string; admin: boolean } | null {
  const r = cc.result
  if (!r || r.kind === 'updated') return null
  const admin = os === 'win'
  switch (r.kind) {
    case 'package-manager':
      if (os === 'win') return { text: t('cc.pmWin'), command: CLAUDE_COMMANDS.winget, admin: false }
      // The claude-code@latest cask is a separate cask: its own command, with its own copy button.
      if (os === 'mac') return { text: t('cc.pmMac'), command: CLAUDE_COMMANDS.brew, second: CLAUDE_COMMANDS.brewLatest, admin: false }
      return { text: t('cc.pmLinux'), admin: false }
    case 'permission':
      return { text: `${t('cc.perm', cc.dir)} ${t(admin ? 'cc.permWin' : 'cc.permUnix')}`, command: CLAUDE_COMMANDS.update, admin }
    case 'busy':
      return { text: t('cc.busy'), admin: false }
    case 'blocked':
      return { text: t('cc.blocked'), admin: false }
    case 'admin-refused':
      return { text: t('cc.refused'), command: CLAUDE_COMMANDS.update, admin }
    case 'admin-still-old':
      return { text: t('cc.stillOld', r.version), command: CLAUDE_COMMANDS.update, admin }
    default:
      return { text: t('cc.other'), tail: r.tail || [], command: CLAUDE_COMMANDS.update, admin: false }
  }
}

/** The "Atualizar o Claude" button, which opens the confirmation. */
export function UpdateClaudeButton() {
  const { t } = useI18n()
  const a = useActions()
  return (
    <Button variant="pri" small onClick={a.askClaudeUpdate}>
      {t('cc.update')}
    </Button>
  )
}

/** Top of every screen: only with claude installed and below the minimum. */
export function ClaudeCodeBanner() {
  const { t } = useI18n()
  const a = useActions()
  const cc = useClaudeCode()
  const os = useUi((s) => s.os)
  const updating = useClaudeUpdating()
  if (!cc?.version || !cc.outdated) return null
  const reason = updating ? null : claudeReason(cc, os, t)
  // Updates blocked on this computer: no button to try again (R11 d).
  const blocked = cc.result?.kind === 'blocked'
  return (
    <>
      <Banner tone="warn" icon="up" action={updating || blocked ? undefined : <UpdateClaudeButton />}>
        {updating ? t('cc.updating') : t('cc.outdated', cc.version, CLAUDE_CODE_MIN)}
      </Banner>
      {reason && (
        <Banner
          tone="bad"
          icon="info"
          alert
          action={
            <ActionsRow>
              {reason.command && (
                <Button small icon="copy" onClick={() => void a.copy(reason.command!)}>
                  {t('a.copy')}
                </Button>
              )}
              {reason.second && (
                <Button small icon="copy" onClick={() => void a.copy(reason.second!)}>
                  {t('cc.copyLatest')}
                </Button>
              )}
              {reason.admin && (
                <Button small onClick={a.askClaudeUpdateAdmin}>
                  {t('cc.admin')}
                </Button>
              )}
              <Button small onClick={() => void a.claudeCheck()}>
                {t('cc.check')}
              </Button>
            </ActionsRow>
          }
        >
          {reason.text}
          {reason.tail && reason.tail.length > 0 && (
            <>
              {' '}
              <code>{reason.tail.join(' · ')}</code> {t('cc.otherRun')}
            </>
          )}
          {reason.command && (
            <>
              {' '}
              <code>{reason.command}</code>
            </>
          )}
          {reason.second && (
            <>
              {' '}
              <code>{reason.second}</code>
            </>
          )}
        </Banner>
      )}
    </>
  )
}

/** A failed plugin job while Claude Code is out of date: the likely cause, with the button (R8). */
export function ClaudeJobHint({ job: j }: { job: Job }) {
  const { t } = useI18n()
  const cc = useClaudeCode()
  const plugin = useUi((s) => j.targets.some((k) => s.scan.entries.find((e) => e.key === k)?.source === 'plugin'))
  if (j.state !== 'error' || !['update', 'enable', 'disable', 'remove'].includes(j.kind) || !plugin || !cc?.version || !cc.outdated) return null
  return (
    <Banner tone="warn" icon="info" action={<UpdateClaudeButton />}>
      {t('cc.jobHint', cc.version, CLAUDE_CODE_MIN)}
    </Banner>
  )
}
