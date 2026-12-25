'use client'
// "Instalar na sua IA" (site/install-with-ai.md): asks once which AI the user has and shows the path that AI accepts, item
// by item. The site only shows the path: the user copies and runs it, and nothing changes on the computer through the site.
// The manager row is the caller's one-click links (`manager`), so the drawer, the pack page and My setup keep their own.
import { useId, useRef, type ReactNode } from 'react'
import { PACKS, type Item } from '@/lib/catalog'
import { useConfig } from '@/lib/config-context'
import { changeState, useAppState } from '@/lib/state'
import { useT } from '@/lib/i18n/LanguageProvider'
import type { Translator } from '@/lib/i18n/translate'
import { copy } from '@/lib/external-scripts'
import { Button, buttonClasses } from '@/components/Button'
import { useToast } from '@/components/Toast'
import { launchWords } from '@specialist-agent/core/ai-recipe'
import { aiChoices, effectiveAI, noPathReasons, webAiName, webPlan, type SkillIndex, type SkillZip, type WebAI, type WebPath } from '@specialist-agent/core/web-install'
import { SecuritySeal } from '../security/SecuritySeal'
import { isBlocked } from '../security/security'
import { hasAgent } from './links'
import { useSkillIndex } from './skill-index'
import s from './InstallWithAI.module.css'

interface Props {
  /** One item (drawer) or the list of a pack or My setup, in order. */
  items: readonly Item[]
  /** The manager row: the "Instalar" one-click links, shown only with `gerenciador`. */
  manager?: ReactNode
  /** Level of the section heading. */
  level?: 2 | 3
}

/** The name of an AI on the screen, from the core's list; the manager has its own text. */
const nameOf = (ai: WebAI, T: Translator) => (ai === 'gerenciador' ? T.t('iwa.ai.gerenciador') : webAiName(ai))

const chooseAI = (ia: WebAI | '') => changeState((e) => (e.ia === ia ? e : { ...e, ia }))

/** The whole command text, then the copy button (R6). */
function Commands({ label, commands, path }: { label: string; commands: readonly string[]; path: 'commands' | 'marketplace' | 'marketplace-add' | 'link' | 'address' }) {
  const T = useT()
  const notify = useToast()
  const field = useRef<HTMLPreElement>(null)
  const text = commands.join('\n')
  const copyText = async () => {
    const r = await copy(text, field.current)
    notify(T.t(r === 'ok' ? 'app.copied' : 'app.copyManual'))
  }
  return (
    <div className={s.line}>
      <pre ref={field} className={s.cmd} tabIndex={0} aria-label={label} data-path={path}>
        {text}
      </pre>
      <Button size="sm" variant="pri" icon="copy" onClick={() => void copyText()}>
        {T.t('iwa.copy')}
      </Button>
    </div>
  )
}

/** A word of the MCP command as the person reads it: a word with a space or a quote comes in JSON quotes. */
const shownWord = (w: string) => (/[\s"']/.test(w) ? JSON.stringify(w) : w)

/**
 * The Cursor or VS Code link (R13): what the AI will run or reach (`command` and `args`, or `url`), then the whole link
 * text with the copy button, then the open button. The seal is in the row head, next to it.
 */
function LinkPath({ ai, name, path }: { ai: 'cursor' | 'vscode'; name: string; path: Extract<WebPath, { kind: 'link' }> }) {
  const T = useT()
  const aiName = webAiName(ai)
  const url = 'url' in path.config
  const config = 'url' in path.config ? path.config.url : launchWords(path.config).map(shownWord).join(' ')
  return (
    <>
      <p className="note">{T.t(url ? 'iwa.mcpUrl' : 'iwa.mcpCmd', { x: aiName })}</p>
      <pre className={s.cmd} tabIndex={0} aria-label={T.t(url ? 'iwa.mcpUrlAria' : 'iwa.mcpCmdAria', { x: name })} data-path="mcp">
        {config}
      </pre>
      <p className="note">{T.t('iwa.linkText')}</p>
      <Commands label={T.t('iwa.linkAria', { x: name })} commands={[path.link]} path="link" />
      <a className={buttonClasses('pri', 'sm', s.open)} href={path.link} data-open={ai}>
        {T.t('iwa.open', { x: aiName })}
      </a>
    </>
  )
}

/**
 * The skill `.zip` files of an item (R6, R15): each whole file name, then its download button. The seal is in the row
 * head, next to it; the upload steps come once, under the list.
 */
function ZipPath({ zips }: { zips: readonly SkillZip[] }) {
  const T = useT()
  return (
    <ul className={s.zips}>
      {zips.map((z) => {
        const name = z.file.slice(z.file.lastIndexOf('/') + 1)
        return (
          <li key={z.file} className={s.line}>
            <code className={s.cmd} data-path="zip">
              {name}
            </code>
            <a className={buttonClasses('pri', 'sm')} href={`/${z.file}`} download={name} aria-label={T.t('iwa.downloadAria', { x: name })}>
              {T.t('iwa.download')}
            </a>
          </li>
        )
      })}
    </ul>
  )
}

function PathRow({ ai, item, path, named }: { ai: Exclude<WebAI, 'gerenciador'>; item: Item; path: Exclude<WebPath, { kind: 'none' | 'manager' }>; named: boolean }) {
  const T = useT()
  return (
    <li className={s.row} data-item={item.id}>
      <div className={s.rowHead}>
        {named && <b>{T.name(item)}</b>}
        <SecuritySeal item={item} />
      </div>
      {path.kind === 'commands' ? (
        <Commands label={T.t('iwa.cmdAria', { x: T.name(item) })} commands={path.commands} path="commands" />
      ) : path.kind === 'marketplace' ? (
        <Commands label={T.t('iwa.cmdAria', { x: T.name(item) })} commands={[path.command]} path="marketplace" />
      ) : path.kind === 'link' ? (
        (ai === 'cursor' || ai === 'vscode') && <LinkPath ai={ai} name={T.name(item)} path={path} />
      ) : path.kind === 'zip' ? (
        <ZipPath zips={path.zips} />
      ) : path.kind === 'address' ? (
        <Commands label={T.t('iwa.mcpUrlAria', { x: T.name(item) })} commands={[path.url]} path="address" />
      ) : (
        <p className={s.builtin}>{T.t('iwa.builtin')}</p>
      )}
    </li>
  )
}

export function InstallWithAI({ items, manager, level = 3 }: Props) {
  const T = useT()
  const { app } = useConfig()
  const { ia: saved } = useAppState()
  const headingId = useId()
  const agent = hasAgent(app)
  const ia = effectiveAI(saved, agent)
  const zips = useSkillIndex(ia === 'claude-web')
  const H = `h${level}` as const
  if (!items.length) return null
  return (
    <section className={s.box} aria-labelledby={headingId} data-install-with-ai="">
      <H id={headingId} className={s.h}>
        {T.t('iwa.h')}
      </H>
      {!ia ? (
        <>
          <p className="note">{T.t('iwa.ask')}</p>
          <div className={s.choices} role="group" aria-label={T.t('iwa.pick')}>
            {aiChoices(agent).map((a) => (
              <Button key={a} size="sm" onClick={() => chooseAI(a)} data-ai={a}>
                {nameOf(a, T)}
              </Button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div className={s.chosen}>
            <span>{T.t('iwa.for', { x: nameOf(ia, T) })}</span>
            <button type="button" className="link" onClick={() => chooseAI('')}>
              {T.t('iwa.change')}
            </button>
          </div>
          {ia === 'gerenciador' ? manager : <Paths ai={ia} items={items} marketplaceOpen={app.marketplaceOpen} zips={zips} />}
        </>
      )}
    </section>
  )
}

/**
 * Item by item, in order; the items with no path together at the end (R5). A blocked item has no path here. The
 * `marketplace add` comes once, at the top, when some item takes the marketplace row (R4).
 */
function Paths({ ai, items, marketplaceOpen, zips }: { ai: Exclude<WebAI, 'gerenciador'>; items: readonly Item[]; marketplaceOpen: boolean; zips: SkillIndex }) {
  const T = useT()
  const open = items.filter((m) => !isBlocked(m))
  const plan = webPlan(ai, open, { marketplaceOpen, packs: PACKS, zips })
  const none = [...plan.none, ...items.filter(isBlocked)]
  const why = noPathReasons(ai, none, PACKS)
  const rest = none.filter((m) => !why.works.includes(m))
  const named = items.length > 1
  return (
    <>
      {plan.add && (
        <div className={s.add}>
          <p className="note">{T.t('iwa.addNote')}</p>
          <Commands label={T.t('iwa.addAria')} commands={[plan.add]} path="marketplace-add" />
        </div>
      )}
      {plan.paths.length > 0 && (
        <>
          <ul className={s.rows}>
            {plan.paths.map(({ item, path }) => (path.kind === 'manager' ? null : <PathRow key={item.id} ai={ai} item={item} path={path} named={named} />))}
          </ul>
          {plan.paths.some((p) => p.path.kind === 'commands' || p.path.kind === 'marketplace') && <p className="note">{T.t('iwa.cmdNote')}</p>}
          {plan.paths.some((p) => p.path.kind === 'link') && <p className="note">{T.t('iwa.linkNote', { x: webAiName(ai) })}</p>}
          {plan.paths.some((p) => p.path.kind === 'address') && <p className="note">{T.t('iwa.addressNote', { x: webAiName(ai) })}</p>}
          {plan.paths.some((p) => p.path.kind === 'zip') && (
            <div className={s.steps} data-steps="zip">
              <p className="note">{T.t('iwa.zipSteps')}</p>
              <ol>
                <li>{T.t('iwa.zipStep1')}</li>
                <li>{T.t('iwa.zipStep2')}</li>
                <li>{T.t('iwa.zipStep3')}</li>
              </ol>
              <p className="note">{T.t('iwa.zipNote')}</p>
            </div>
          )}
        </>
      )}
      {none.length > 0 && (
        <div className={s.none} data-path="none">
          <b>{T.t('iwa.none')}</b>
          {why.works.length > 0 && (
            <>
              <p className="note">{T.tn('iwa.works', why.works.length, { x: webAiName(ai) })}</p>
              <ul className={s.noneList}>
                {why.works.map((m) => (
                  <li key={m.id} data-item={m.id}>
                    <a href={`https://github.com/${m.repo}`} target="_blank" rel="noopener noreferrer">
                      {T.name(m)}
                      <span className="sr"> {T.t('hub.newTab')}</span>
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
          {named && rest.length > 0 && (
            <ul className={s.noneList}>
              {rest.map((m) => (
                <li key={m.id} data-item={m.id}>
                  {T.name(m)}
                </li>
              ))}
            </ul>
          )}
          {(why.claudeOnly || why.today) && <p className="note">{T.t(why.claudeOnly ? 'iwa.claudeOnly' : 'iwa.today')}</p>}
        </div>
      )}
    </>
  )
}
