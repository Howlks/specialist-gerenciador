// Part of the drawer about the catalog item, one piece per tab (drawer-and-media.md R25): what it does, the PC and the
// preview in "Visão geral"; how to use and the catalog actions in "Instalar"; the numbers, the note, the packs and the
// community tips in "Detalhes". The videos and the security have their own tabs.
import { sendTipUrl, tipsFor } from '@specialist-agent/core/community-tips'
import type { MeasuredConnector } from '@specialist-agent/core/connector-tools'
import { isPrivate } from '@specialist-agent/core/private-catalog'
import type { CatalogItem } from '../../../../shared/catalog'
import { VerdictTag } from '../../components/Badges'
import { ActionsRow, Banner, Facts } from '../../components/Blocks'
import { Button, linkButtonClass } from '../../components/Button'
import { ExternalLink } from '../../components/ExternalLink'
import { Icon } from '../../components/Icon'
import { Minis } from '../../components/Minis'
import { useVerdict } from '../../hooks/useVerdict'
import { blockedReason } from '../../lib/catalog'
import { useActions, useI18n, useUi } from '../../state/context'
import { AdvancedItemNotice } from '../advanced/AdvancedNotice'
import { CloudOffer } from '../pc/CloudOffer'
import { ConnectorTools } from './ConnectorTools'
import { ItemGuide } from './ItemGuide'
import { Preview, Score } from '../media/Media'
import s from './Details.module.css'

/**
 * "Visão geral": what it does, the advanced-use warning, the powers, a connector's tools (R28, with the installed
 * connector's measurement when opened by key), the PC verdict (R14) and the preview (R15, R16).
 */
export function CatalogOverview({ item: m, measured }: { item: CatalogItem; measured?: MeasuredConnector }) {
  const { t, tx, powers, lab } = useI18n()
  const v = useVerdict(m)
  const list = powers(m)
  return (
    <>
      <div>
        <h3>{t('d.about')}</h3>
        <p>
          <b>{tx(m, 'sub')}.</b> {tx(m, 'what')}
        </p>
      </div>
      {isPrivate(m) && (
        <Banner tone="warn" icon="alert">
          {t('priv.note')}
        </Banner>
      )}
      <AdvancedItemNotice item={m} />
      {list.length > 0 && (
        <div>
          <h3>{t('d.powers')}</h3>
          <ul className={s.powers}>
            {list.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      <ConnectorTools item={m} measured={measured} />
      {v && v.k !== 'addon' && (
        <div>
          <h3>{t('d.pc')}</h3>
          <VerdictTag kind={v.k} label={v.t} />
          {v.from && <p className={s.small}>{t('v.from', tx(v.from, 'name'))}</p>}
        </div>
      )}
      {v?.k === 'no' && <CloudOffer />}
      <Preview preview={m.preview} summary={t('pv.emptyItem', lab('kinds', m.kind), tx(m, 'what'))} />
      <Score item={m} />
    </>
  )
}

/** "Instalar": the item guide (core/item-guide.md R11), how to use (R20) and the catalog actions (R11). */
export function CatalogInstall({ item: m, installed, manageKey }: { item: CatalogItem; installed: boolean; manageKey: string | null }) {
  const { t, tx, lang } = useI18n()
  const a = useActions()
  const brand = useUi((st) => st.hw?.pc?.brand)
  const os = useUi((st) => st.os)
  const run = tx(m, 'run')
  // Curation blocked it (security-phase-2 R13): Instalar is disabled, with the reason under the buttons.
  const blocked = blockedReason(m, t('security.label.blocked'), lang)
  return (
    <>
      <ItemGuide item={m} installed={installed} />
      {run && (
        <div>
          <h3>{t('d.howto')}</h3>
          <p className={s.run}>{run.replace(/\{TORCH\}/g, brand === 'nvidia' && os !== 'mac' ? 'cuda' : 'cpu')}</p>
        </div>
      )}
      <ActionsRow>
        {!installed && (
          <>
            <Button variant="pri" disabled={!!blocked} aria-describedby={blocked ? `blocked-${m.id}` : undefined} onClick={() => void a.openPlan([m.id], 'app')}>
              {t('a.install')}
            </Button>
            <Button icon="check" onClick={() => void a.mark(m.id)}>
              {t('a.mark')}
            </Button>
          </>
        )}
        {installed && manageKey && <Button onClick={() => a.openEntry(manageKey)}>{t('a.manage')}</Button>}
        {m.repo && (
          <ExternalLink href={'https://github.com/' + m.repo} className={linkButtonClass(undefined, false)}>
            <Icon name="gh" />
            GitHub
          </ExternalLink>
        )}
      </ActionsRow>
      {!installed && blocked && (
        <p id={`blocked-${m.id}`} className={s.small} data-blocked="">
          {blocked}
        </p>
      )}
    </>
  )
}

/** "Detalhes": the numbers (R10), the note, the packs that contain it and the community tips. */
export function CatalogFacts({ item: m }: { item: CatalogItem }) {
  const { t, tx, ptx, rel, fmtNum, level, envShort } = useI18n()
  const a = useActions()
  const catalog = useUi((st) => st.catalog)
  const g = m.gh || {}
  const note = tx(m, 'note')
  const packs = catalog.packs.filter((p) => p.mods.includes(m.id))
  return (
    <>
      <Facts
        items={[
          [t('d.stars'), fmtNum(g.stars)],
          [t('d.contrib'), fmtNum(g.contributors)],
          [t('d.license'), g.license || '—'],
          [t('d.push'), g.push ? rel(g.push) : '—'],
          [t('d.level'), level(m.lvl)],
          [t('d.where2'), <span className={s.envs}>{m.env.map(envShort).join(', ')}</span>],
        ]}
      />
      {note && (
        <Banner tone="warn" icon="alert">
          {note}
        </Banner>
      )}
      {packs.length > 0 && (
        <div>
          <h3>{t('d.packs')}</h3>
          <Minis items={packs.map((p) => ({ key: p.id, label: ptx(p, 'name') }))} onPick={() => a.nav('packs')} />
        </div>
      )}
      {/* A tip goes to a public issue with the item's id: never for a private one (core/private-catalog.md R16). */}
      {!isPrivate(m) && <CatalogTips item={m} />}
    </>
  )
}

/**
 * "Dicas da comunidade" (operations/community-tips.md R16): the tips the agent has for this item, as plain text, with the
 * login, the date and the issue link, and the "Enviar uma dica" form. Off in the tips file: nothing shows (R14).
 */
export function CatalogTips({ item: m }: { item: CatalogItem }) {
  const { t, fmtDay } = useI18n()
  const file = useUi((st) => st.tips)
  if (!file?.enabled) return null
  const tips = tipsFor(file, 'item', m.id)
  const send = sendTipUrl(file.repository, 'item', m.id)
  return (
    <div>
      <h3>{t('tips.h')}</h3>
      {tips.length ? (
        <ul className={s.tips}>
          {tips.map((tip) => (
            <li key={tip.number}>
              {/* Third-party text: always a plain text node, never markup or a link. */}
              <p>{tip.text}</p>
              <span className={s.small}>
                {t('tips.by', tip.author)}
                {tip.createdAt && ` · ${fmtDay(tip.createdAt)}`}
                {' · '}
                <ExternalLink href={tip.url}>{t('tips.github')}</ExternalLink>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className={s.small}>{t('tips.empty')}</p>
      )}
      {send && (
        <ActionsRow>
          <ExternalLink href={send} className={linkButtonClass(undefined, false)}>
            <Icon name="gh" />
            {t('tips.send')}
          </ExternalLink>
        </ActionsRow>
      )}
    </div>
  )
}
